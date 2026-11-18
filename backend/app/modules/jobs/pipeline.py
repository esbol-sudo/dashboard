"""Daily Job Radar pipeline: fetch -> upsert/dedupe -> score -> build the digest.

Runs in the worker (periodic task) or on demand via POST /api/jobs/refresh.
"""

import logging
from collections import Counter
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.modules.jobs.models import Digest, FetchRun, Job, JobScore, SearchProfile
from app.modules.jobs.normalize import RawJob, dedup_key, norm
from app.modules.jobs.roles import role_key, seen_roles
from app.modules.jobs.scoring import score_job, title_matches
from app.modules.jobs.sources import SourceResult, fetch_all

log = logging.getLogger("app.jobs.pipeline")

# Defaults for a new profile (the user's answers, 2026-11-10). Editable in the UI.
DEFAULT_PROFILE = dict(
    titles=[
        "DevOps Engineer",
        "Senior DevOps Engineer",
        "Cloud Engineer",
        "Site Reliability Engineer",
        "SRE",
        "Platform Engineer",
    ],
    title_keywords=[
        "devops",
        "site reliability",
        "sre",
        "platform engineer",
        "platform engineering",
        "cloud engineer",
        "cloud infrastructure",
        "infrastructure engineer",
        "production engineer",
    ],
    exclude_title_words=[
        "azure",
        "manager",
        "director",
        "head of",
        "vp",
        "sales",
        "recruiter",
        "support engineer",
        "data platform",
        "ml platform",
        "machine learning",
        # IT / endpoint "platform" roles, not infrastructure
        "endpoint",
        "client platform",
        "corporate",
        "windows",
        "documentation",
        # AV / media "production engineer" roles, not infrastructure
        "av",
        "audio",
        "broadcast",
        "events",
    ],
    stop_words=["azure"],
    skills=[
        "aws",
        "gcp",
        "kubernetes",
        "terraform",
        "docker",
        "helm",
        "argo cd",
        "argocd",
        "linux",
        "python",
        "go",
        "golang",
        "ci/cd",
        "github actions",
        "gitlab ci",
        "prometheus",
        "grafana",
        "ansible",
        "istio",
        "observability",
    ],
    countries=["US"],
    home_city="Austin, TX",
    home_state="TX",
    remote_ok=True,
    hybrid_ok=True,
    onsite_ok=True,
    open_to_relocation=True,
    us_citizen=False,  # U.S. Permanent Resident
    has_clearance=False,
    min_salary=130_000,
    target_salary=160_000,
    max_age_days=30,
    daily_limit=15,
    timezone="America/Chicago",
)

STILL_OPEN = timedelta(days=3)  # job seen within this window counts as still listed
MAX_PER_COMPANY = 2


async def get_or_create_profile(db: AsyncSession, user: User) -> SearchProfile:
    profile = await db.scalar(select(SearchProfile).where(SearchProfile.user_id == user.id))
    if profile is None:
        profile = SearchProfile(user_id=user.id, **DEFAULT_PROFILE)
        db.add(profile)
        await db.flush()
    return profile


def local_today(profile: SearchProfile, now: datetime | None = None) -> date:
    return (now or datetime.now(UTC)).astimezone(ZoneInfo(profile.timezone)).date()


async def upsert_jobs(db: AsyncSession, raw: list[RawJob], now: datetime) -> list[int]:
    """Insert new postings, refresh existing ones. Returns ids of all jobs seen in this run."""
    if not raw:
        return []
    seen: dict[tuple[str, str], RawJob] = {(r.source, r.external_id): r for r in raw}
    rows = [
        dict(
            source=r.source,
            external_id=r.external_id,
            dedup_key=dedup_key(r.company, r.title, r.location),
            company=r.company[:200],
            title=r.title[:300],
            url=r.url[:1000],
            location=(r.location or None) and r.location[:500],
            country=r.country,
            workplace=r.workplace,
            salary_min=r.salary_min,
            salary_max=r.salary_max,
            salary_text=(r.salary_text or None) and r.salary_text[:200],
            description=r.description,
            posted_at=r.posted_at,
            first_seen_at=now,
            last_seen_at=now,
        )
        for r in seen.values()
    ]
    ids: list[int] = []
    for i in range(0, len(rows), 500):
        ins = insert(Job).values(rows[i : i + 500])
        ex = ins.excluded
        stmt = ins.on_conflict_do_update(
            index_elements=["source", "external_id"],
            set_={
                "title": ex.title,
                "url": ex.url,
                "location": ex.location,
                "country": ex.country,
                "workplace": ex.workplace,
                "salary_min": ex.salary_min,
                "salary_max": ex.salary_max,
                "salary_text": ex.salary_text,
                "description": ex.description,
                "posted_at": func.coalesce(Job.posted_at, ex.posted_at),
                "dedup_key": ex.dedup_key,
                "last_seen_at": ex.last_seen_at,
            },
        ).returning(Job.id)
        ids.extend((await db.scalars(stmt)).all())
    return ids


async def score_jobs(
    db: AsyncSession, profile: SearchProfile, job_ids: list[int] | None, now: datetime
) -> tuple[int, int]:
    """(Re)score jobs for a profile. job_ids=None rescans every still-open job."""
    q = select(Job)
    q = (
        q.where(Job.id.in_(job_ids))
        if job_ids is not None
        else q.where(Job.last_seen_at >= now - STILL_OPEN)
    )
    jobs = list(await db.scalars(q))
    passed = 0
    rows = []
    for j in jobs:
        r = score_job(j, profile, now)
        passed += r.passed
        rows.append(
            dict(
                job_id=j.id,
                profile_id=profile.id,
                passed=r.passed,
                score=r.score,
                reasons=r.reasons,
                flags=r.flags,
                reject_reason=r.reject_reason,
                scored_at=now,
            )
        )
    for i in range(0, len(rows), 500):
        stmt = insert(JobScore).values(rows[i : i + 500])
        ex = stmt.excluded
        await db.execute(
            stmt.on_conflict_do_update(
                index_elements=["job_id", "profile_id"],
                set_={
                    "passed": ex.passed,
                    "score": ex.score,
                    "reasons": ex.reasons,
                    "flags": ex.flags,
                    "reject_reason": ex.reject_reason,
                    "scored_at": ex.scored_at,
                },
            )
        )
    return len(jobs), passed


async def build_digest(db: AsyncSession, profile: SearchProfile, now: datetime) -> Digest:
    """Pick today's top N: passed, still listed, not acted on, not shown on earlier days.

    Re-running on the same day keeps already-picked jobs and tops the list up.
    """
    today = local_today(profile, now)
    digest = await db.scalar(
        select(Digest).where(Digest.user_id == profile.user_id, Digest.day == today)
    )
    # roles already shown on earlier days, saved/hidden/applied, or in the tracker
    seen = await seen_roles(db, profile.user_id, digests_before=today)

    keep = list(digest.job_ids) if digest else []
    if keep:  # drop picks that no longer pass (profile or rules changed since)
        still = set(
            await db.scalars(
                select(JobScore.job_id).where(
                    JobScore.profile_id == profile.id,
                    JobScore.job_id.in_(keep),
                    JobScore.passed.is_(True),
                )
            )
        )
        keep = [i for i in keep if i in still]
        # enforce the per-company cap on earlier picks too (it may have been lowered)
        employer = {
            i: c for i, c in await db.execute(select(Job.id, Job.company).where(Job.id.in_(keep)))
        }
        capped: Counter[str] = Counter()
        trimmed = []
        for i in keep:
            co = norm(employer.get(i, ""))
            if capped[co] < MAX_PER_COMPANY:
                capped[co] += 1
                trimmed.append(i)
        keep = trimmed
    room = profile.daily_limit - len(keep)
    if room > 0:
        q = (
            select(Job.id, Job.company, Job.title)
            .join(JobScore, JobScore.job_id == Job.id)
            .where(
                JobScore.profile_id == profile.id,
                JobScore.passed.is_(True),
                Job.last_seen_at >= now - STILL_OPEN,
                Job.id.not_in(keep or [-1]),
            )
            .order_by(JobScore.score.desc(), Job.posted_at.desc().nulls_last())
        )
        kept = (
            await db.execute(select(Job.company, Job.title).where(Job.id.in_(keep or [-1])))
        ).all()
        # one posting per role (same role on several boards / in several cities), never a
        # role seen before, and at most MAX_PER_COMPANY per day per employer
        roles = {role_key(c, t) for c, t in kept}
        per_company = Counter(norm(c) for c, _ in kept)
        for job_id, company, title in (await db.execute(q)).all():
            role, co = role_key(company, title), norm(company)
            if role in roles or seen.blocked(role) or per_company[co] >= MAX_PER_COMPANY:
                continue
            roles.add(role)
            per_company[co] += 1
            keep.append(job_id)
            if len(keep) >= profile.daily_limit:
                break

    if digest is None:
        digest = Digest(user_id=profile.user_id, day=today, job_ids=keep)
        db.add(digest)
    else:
        digest.job_ids = keep
    await db.flush()
    return digest


def _stats(results: list[SourceResult]) -> dict:
    return {
        r.name: {
            "boards_ok": r.boards_ok,
            "boards_failed": r.boards_failed,
            "scanned": r.scanned,
            "matched_title": len(r.jobs),
        }
        for r in results
    }


async def run_pipeline(db: AsyncSession) -> FetchRun:
    """Full daily run for every profile. Commits as it goes so the UI sees progress."""
    run = FetchRun(status="running", stats={})
    db.add(run)
    await db.commit()

    try:
        profiles = list(await db.scalars(select(SearchProfile)))
        if not profiles:
            run.status, run.error = "ok", "no search profiles yet: open Jobs of the day once"
            run.finished_at = datetime.now(UTC)
            await db.commit()
            return run

        keywords = sorted({k for p in profiles for k in p.title_keywords})
        enabled = sorted({s for p in profiles for s in p.sources})
        results = await fetch_all(enabled, lambda t: title_matches(t, keywords))

        now = datetime.now(UTC)
        raw = [j for r in results for j in r.jobs]
        job_ids = await upsert_jobs(db, raw, now)
        stats: dict = {"sources": _stats(results), "upserted": len(job_ids), "profiles": {}}
        for p in profiles:
            scored, passed = await score_jobs(db, p, None, now)
            digest = await build_digest(db, p, now)
            stats["profiles"][str(p.id)] = {
                "scored": scored,
                "passed": passed,
                "digest": len(digest.job_ids),
            }

        failed = any(r.boards_failed for r in results)
        run.status = "partial" if failed else "ok"
        run.stats = stats
    except Exception as e:
        log.exception("job pipeline failed")
        await db.rollback()
        run.status, run.error = "error", f"{type(e).__name__}: {e}"[:2000]
    run.finished_at = datetime.now(UTC)
    await db.commit()
    log.info("job pipeline %s: %s", run.status, run.stats)
    return run
