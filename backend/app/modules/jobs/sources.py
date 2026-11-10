"""Job sources. Each returns RawJob objects; network errors are isolated per board.

All sources are official/public JSON APIs fetched once a day:
- Greenhouse / Lever / Ashby: public job-board APIs of individual companies
- RemoteOK, Remotive: remote-job aggregators (both ask for attribution: we link back)
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.modules.jobs import companies
from app.modules.jobs.normalize import (
    RawJob,
    classify_workplace,
    html_to_text,
    parse_dt,
    parse_salary,
)

log = logging.getLogger("app.jobs.sources")

TitleFilter = Callable[[str], bool]
USER_AGENT = "LifeOS-JobRadar/0.1 (personal job search; daily fetch)"


@dataclass
class SourceResult:
    name: str
    jobs: list[RawJob] = field(default_factory=list)
    boards_ok: int = 0
    boards_failed: list[str] = field(default_factory=list)
    scanned: int = 0  # postings looked at before the title filter


class Http:
    """Shared client with a concurrency cap and small retry for 5xx/timeouts."""

    def __init__(self, client: httpx.AsyncClient, concurrency: int = 8):
        self.client = client
        self.sem = asyncio.Semaphore(concurrency)

    async def json(self, url: str, params: dict[str, Any] | None = None) -> Any:
        for attempt in range(3):
            async with self.sem:
                try:
                    r = await self.client.get(url, params=params)
                except httpx.TransportError:
                    if attempt == 2:
                        raise
                    await asyncio.sleep(1 + attempt)
                    continue
            if r.status_code >= 500 and attempt < 2:
                await asyncio.sleep(1 + attempt)
                continue
            r.raise_for_status()
            return r.json()


def make_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        timeout=httpx.Timeout(30, connect=10),
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        follow_redirects=True,
    )


async def _per_board(
    name: str,
    boards: list[str],
    fetch_board: Callable[[str], Awaitable[tuple[int, list[RawJob]]]],
) -> SourceResult:
    res = SourceResult(name)

    async def one(token: str) -> None:
        try:
            scanned, jobs = await fetch_board(token)
        except Exception as e:  # one dead board must not kill the run
            log.warning("%s board %s failed: %s", name, token, e)
            res.boards_failed.append(token)
            return
        res.boards_ok += 1
        res.scanned += scanned
        res.jobs.extend(jobs)

    await asyncio.gather(*(one(b) for b in boards))
    return res


# ------------------------------------------------------------------ Greenhouse


async def fetch_greenhouse(http: Http, keep: TitleFilter, boards: list[str]) -> SourceResult:
    base = "https://boards-api.greenhouse.io/v1/boards"

    async def board(token: str) -> tuple[int, list[RawJob]]:
        data = await http.json(f"{base}/{token}/jobs")
        postings = data.get("jobs", [])
        wanted = [p for p in postings if keep(p.get("title", ""))]
        # list endpoint has no description: fetch details only for matching titles
        details = await asyncio.gather(
            *(http.json(f"{base}/{token}/jobs/{p['id']}") for p in wanted),
            return_exceptions=True,
        )
        out = []
        for p, d in zip(wanted, details, strict=True):
            detail = d if isinstance(d, dict) else {}
            desc = html_to_text(detail.get("content"))
            loc = (p.get("location") or {}).get("name")
            lo, hi = parse_salary(desc)
            out.append(
                RawJob(
                    source="greenhouse",
                    external_id=f"{token}:{p['id']}",
                    company=p.get("company_name") or token,
                    title=p["title"].strip(),
                    url=p["absolute_url"],
                    location=loc,
                    workplace=classify_workplace(loc, p["title"]),
                    salary_min=lo,
                    salary_max=hi,
                    description=desc,
                    posted_at=parse_dt(p.get("first_published") or p.get("updated_at")),
                )
            )
        return len(postings), out

    return await _per_board("greenhouse", boards, board)


# ------------------------------------------------------------------ Lever

_LEVER_WP = {"remote": "remote", "hybrid": "hybrid", "onsite": "onsite", "on-site": "onsite"}


async def fetch_lever(http: Http, keep: TitleFilter, boards: list[str]) -> SourceResult:
    async def board(token: str) -> tuple[int, list[RawJob]]:
        postings = await http.json(f"https://api.lever.co/v0/postings/{token}", {"mode": "json"})
        out = []
        for p in postings:
            if not keep(p.get("text", "")):
                continue
            cat = p.get("categories") or {}
            locs = cat.get("allLocations") or [cat.get("location")]
            loc = "; ".join(x for x in locs if x) or None
            sal = p.get("salaryRange") or {}
            desc = (
                "\n\n".join(x for x in (p.get("descriptionPlain"), p.get("additionalPlain")) if x)
                or None
            )
            lo, hi = (sal.get("min"), sal.get("max"))
            if sal.get("interval") not in (None, "per-year-salary") or sal.get("currency") not in (
                None,
                "USD",
            ):
                lo = hi = None
            if lo is None and hi is None:
                lo, hi = parse_salary(desc)
            out.append(
                RawJob(
                    source="lever",
                    external_id=f"{token}:{p['id']}",
                    company=token.replace("-", " ").title(),
                    title=p["text"].strip(),
                    url=p["hostedUrl"],
                    location=loc,
                    country=p.get("country"),
                    workplace=_LEVER_WP.get((p.get("workplaceType") or "").lower())  # type: ignore[arg-type]
                    or classify_workplace(loc),
                    salary_min=lo,
                    salary_max=hi,
                    description=desc,
                    posted_at=parse_dt(p.get("createdAt")),
                )
            )
        return len(postings), out

    return await _per_board("lever", boards, board)


# ------------------------------------------------------------------ Ashby

_ASHBY_WP = {"Remote": "remote", "Hybrid": "hybrid", "OnSite": "onsite"}


def _ashby_salary(comp: dict | None) -> tuple[int | None, int | None, str | None]:
    if not comp:
        return None, None, None
    summary = comp.get("scrapeableCompensationSalarySummary") or comp.get("compensationTierSummary")
    for c in comp.get("summaryComponents") or []:
        if (
            c.get("compensationType") == "Salary"
            and c.get("currencyCode") in (None, "USD")
            and c.get("interval") in (None, "1 YEAR")
        ):
            lo, hi = c.get("minValue"), c.get("maxValue")
            return (int(lo) if lo else None), (int(hi) if hi else None), summary
    lo, hi = parse_salary(summary)
    return lo, hi, summary


async def fetch_ashby(http: Http, keep: TitleFilter, boards: list[str]) -> SourceResult:
    async def board(token: str) -> tuple[int, list[RawJob]]:
        data = await http.json(
            f"https://api.ashbyhq.com/posting-api/job-board/{token}",
            {"includeCompensation": "true"},
        )
        postings = data.get("jobs", [])
        out = []
        for p in postings:
            if not p.get("isListed", True) or not keep(p.get("title", "")):
                continue
            locs = [p.get("location")] + [
                s.get("location") for s in p.get("secondaryLocations") or []
            ]
            loc = "; ".join(x for x in locs if x) or None
            addr = ((p.get("address") or {}).get("postalAddress")) or {}
            lo, hi, summary = _ashby_salary(p.get("compensation"))
            desc = p.get("descriptionPlain") or html_to_text(p.get("descriptionHtml"))
            if lo is None and hi is None:
                lo, hi = parse_salary(desc)
            wp = _ASHBY_WP.get(p.get("workplaceType") or "") or (
                "remote" if p.get("isRemote") else classify_workplace(loc)
            )
            out.append(
                RawJob(
                    source="ashby",
                    external_id=f"{token}:{p['id']}",
                    company=token.replace("-", " ").title(),
                    title=p["title"].strip(),
                    url=p["jobUrl"],
                    location=loc,
                    country=addr.get("addressCountry"),
                    workplace=wp,  # type: ignore[arg-type]
                    salary_min=lo,
                    salary_max=hi,
                    salary_text=summary,
                    description=desc,
                    posted_at=parse_dt(p.get("publishedAt")),
                )
            )
        return len(postings), out

    return await _per_board("ashby", boards, board)


# ------------------------------------------------------------------ RemoteOK


async def fetch_remoteok(http: Http, keep: TitleFilter) -> SourceResult:
    res = SourceResult("remoteok")
    try:
        data = await http.json("https://remoteok.com/api")
    except Exception as e:
        log.warning("remoteok failed: %s", e)
        res.boards_failed.append("remoteok")
        return res
    postings = [p for p in data if isinstance(p, dict) and p.get("id") and p.get("position")]
    res.boards_ok, res.scanned = 1, len(postings)
    for p in postings:
        if not keep(p["position"]):
            continue
        lo, hi = p.get("salary_min") or None, p.get("salary_max") or None
        res.jobs.append(
            RawJob(
                source="remoteok",
                external_id=str(p["id"]),
                company=p.get("company") or "—",
                title=p["position"].strip(),
                url=p.get("url") or p.get("apply_url") or "",
                location=p.get("location") or "Remote",
                workplace="remote",
                salary_min=lo,
                salary_max=hi,
                description=html_to_text(p.get("description")),
                posted_at=parse_dt(p.get("date") or p.get("epoch")),
            )
        )
    return res


# ------------------------------------------------------------------ Remotive


async def fetch_remotive(http: Http, keep: TitleFilter) -> SourceResult:
    res = SourceResult("remotive")
    try:
        data = await http.json("https://remotive.com/api/remote-jobs")
    except Exception as e:
        log.warning("remotive failed: %s", e)
        res.boards_failed.append("remotive")
        return res
    postings = data.get("jobs", [])
    res.boards_ok, res.scanned = 1, len(postings)
    for p in postings:
        if not keep(p.get("title", "")):
            continue
        lo, hi = parse_salary(p.get("salary"))
        res.jobs.append(
            RawJob(
                source="remotive",
                external_id=str(p["id"]),
                company=p.get("company_name") or "—",
                title=p["title"].strip(),
                url=p["url"],
                location=p.get("candidate_required_location") or "Remote",
                workplace="remote",
                salary_min=lo,
                salary_max=hi,
                salary_text=p.get("salary") or None,
                description=html_to_text(p.get("description")),
                posted_at=parse_dt(p.get("publication_date")),
            )
        )
    return res


# ------------------------------------------------------------------ registry


async def fetch_all(enabled: list[str], keep: TitleFilter) -> list[SourceResult]:
    async with make_client() as client:
        http = Http(client)
        tasks: dict[str, Awaitable[SourceResult]] = {
            "greenhouse": fetch_greenhouse(http, keep, companies.GREENHOUSE),
            "lever": fetch_lever(http, keep, companies.LEVER),
            "ashby": fetch_ashby(http, keep, companies.ASHBY),
            "remoteok": fetch_remoteok(http, keep),
            "remotive": fetch_remotive(http, keep),
        }
        chosen = [t for name, t in tasks.items() if name in enabled]
        for name, t in tasks.items():  # close coroutines we won't await
            if name not in enabled:
                t.close()  # type: ignore[attr-defined]
        return list(await asyncio.gather(*chosen))


SOURCES = ["greenhouse", "lever", "ashby", "remoteok", "remotive"]
