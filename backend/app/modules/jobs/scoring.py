"""Rule-based job scoring against a search profile. Pure function, fully explainable.

Score is 0..100. Every point comes with a human-readable reason (shown in the UI),
and every rejection names the rule that fired. LLM scoring (later) refines the top N.
"""

import re
from dataclasses import dataclass, field
from datetime import datetime
from typing import Protocol

from app.modules.jobs import eligibility
from app.modules.jobs.normalize import classify_geo, contains_phrase, count_phrase

SENIOR = re.compile(r"\b(senior|sr\.?|lead|iii|iv)\b", re.I)
# Staff/Principal: a stretch above Senior, shown but ranked below Senior roles
STAFF = re.compile(r"\b(staff|principal)\b", re.I)
JUNIOR = re.compile(r"\b(junior|jr\.?|intern|internship|entry[- ]level|associate|new grad)\b", re.I)
STOP_WORD_DOMINANT = 4  # mentions in the description that make a stop-word "the stack"


class ProfileLike(Protocol):
    titles: list[str]
    title_keywords: list[str]
    exclude_title_words: list[str]
    stop_words: list[str]
    skills: list[str]
    home_city: str | None
    home_state: str | None
    remote_ok: bool
    hybrid_ok: bool
    onsite_ok: bool
    open_to_relocation: bool
    min_salary: int | None
    target_salary: int | None
    max_age_days: int
    us_citizen: bool
    has_clearance: bool


class JobLike(Protocol):
    title: str
    location: str | None
    country: str | None
    workplace: str
    salary_min: int | None
    salary_max: int | None
    description: str | None
    posted_at: datetime | None


@dataclass
class ScoreResult:
    passed: bool
    score: float
    reasons: list[str] = field(default_factory=list)
    flags: list[str] = field(default_factory=list)
    reject_reason: str | None = None


def _reject(reason: str) -> ScoreResult:
    return ScoreResult(passed=False, score=0, reject_reason=reason)


def title_matches(title: str, keywords: list[str]) -> bool:
    return any(contains_phrase(title, k) for k in keywords)


def fmt_k(v: int) -> str:
    return f"${round(v / 1000)}k"


def score_job(job: JobLike, p: ProfileLike, now: datetime) -> ScoreResult:
    title = job.title
    desc = job.description or ""
    reasons: list[str] = []
    flags: list[str] = []
    score = 0.0

    # ---- title: hard filters
    for w in p.exclude_title_words:
        if contains_phrase(title, w):
            return _reject(f"title contains “{w}”")
    if JUNIOR.search(title):
        return _reject("junior / intern level")
    if not title_matches(title, p.title_keywords):
        return _reject("title is not a target role")

    # ---- title: points
    if any(contains_phrase(title, t) for t in p.titles):
        score += 35
        reasons.append("exact role match")
    else:
        score += 25
        reasons.append("target role family")
    if STAFF.search(title):
        score += 2
        reasons.append("Staff level (stretch)")
    elif SENIOR.search(title):
        score += 10
        reasons.append("Senior+ level")
    else:
        score += 5

    # ---- stop words in the description (e.g. Azure)
    for w in p.stop_words:
        n = count_phrase(desc, w)
        if n >= STOP_WORD_DOMINANT:
            return _reject(f"{w}-centric stack ({n} mentions)")
        if n:
            score -= 8
            flags.append(f"mentions {w}")

    # ---- work eligibility: security clearance / citizenship
    el = eligibility.check(title, desc)
    if el.citizenship_required and not p.us_citizen:
        return _reject("US citizenship required")
    if el.clearance and not p.has_clearance:
        if el.clearance == "active":
            return _reject("active security clearance required")
        if not p.us_citizen:
            return _reject("security clearance required (needs citizenship)")
    if el.clearance_soft and not p.has_clearance:
        score -= 5
        flags.append("clearance may be required")
    if el.us_person and not p.us_citizen:
        flags.append("ITAR/FedRAMP: U.S. person required (green card OK)")

    # ---- workplace
    wp = job.workplace
    if (wp == "remote" and not p.remote_ok) or (wp == "hybrid" and not p.hybrid_ok):
        return _reject(f"{wp} work not accepted")
    if wp == "onsite" and not p.onsite_ok:
        return _reject("on-site only")

    # ---- geography
    geo, _ = classify_geo(job.location, job.country, p.home_city, p.home_state)
    if geo == "non_us":
        return _reject("location outside the US")
    if geo == "home_city":
        score += 20
        reasons.append(f"{p.home_city}")
    elif geo == "home_state":
        score += 14
        reasons.append(f"in {p.home_state}")
    elif geo == "us":
        if wp == "remote":
            score += 14
            reasons.append("US remote")
        elif p.open_to_relocation:
            score += 8
            reasons.append("US, relocation" if wp == "onsite" else "US")
        else:
            return _reject("relocation required")
    elif geo == "global":
        score += 6
        reasons.append("remote, worldwide")
    else:
        score += 2
        flags.append("no location")

    # ---- salary (annual USD)
    lo, hi = job.salary_min, job.salary_max
    if hi is None and lo is None:
        score += 4
        flags.append("no salary listed")
    else:
        top = hi or lo or 0
        if p.min_salary and top < p.min_salary:
            return _reject(f"salary up to {fmt_k(top)} < {fmt_k(p.min_salary)}")
        rng = f"{fmt_k(lo)}–{fmt_k(hi)}" if lo and hi and lo != hi else fmt_k(top)
        if p.target_salary and top >= p.target_salary:
            score += 20
            reasons.append(f"salary {rng} (≥ target)")
        else:
            score += 12
            reasons.append(f"salary {rng}")

    # ---- freshness
    if job.posted_at:
        age = (now - job.posted_at).days
        if age > p.max_age_days:
            return _reject(f"posted {age} days ago")
        if age <= 1:
            score += 10
            reasons.append("fresh (≤ 1 day)")
        elif age <= 3:
            score += 7
            reasons.append(f"{age} days ago")
        elif age <= 7:
            score += 4
        else:
            score += 1
    else:
        score += 2

    # ---- skills in the description
    hits = [s for s in p.skills if contains_phrase(desc, s)]
    if hits:
        score += min(10, 1.5 * len(hits))
        reasons.append("stack: " + ", ".join(hits[:6]))

    return ScoreResult(
        passed=True, score=round(max(0.0, min(100.0, score)), 1), reasons=reasons, flags=flags
    )
