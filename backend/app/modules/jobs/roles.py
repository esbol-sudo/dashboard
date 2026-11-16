"""Role-level identity of a job: the same position at the same company is one role,
whichever board it came from and however many cities it's listed in.

Used to never show or track the same role twice: once it was in a digest, saved,
hidden or added to the application tracker, other postings of it are skipped.
"""

from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.jobs.normalize import norm


def role_key(company: str, title: str) -> str:
    return f"{norm(company)}|{norm(title)}"


@dataclass
class SeenRoles:
    tracked: dict[str, str]  # role -> application stage
    acted: dict[str, str]  # role -> saved | hidden | applied (job state)
    shown: set[str]  # roles that appeared in an earlier digest

    def blocked(self, key: str) -> bool:
        return key in self.tracked or key in self.acted or key in self.shown


async def seen_roles(db: AsyncSession, user_id: int, digests_before=None) -> SeenRoles:
    """Roles the user has already dealt with. digests_before: only count digests
    from days before this date (None = don't consider digests at all)."""
    from app.modules.applications.models import Application
    from app.modules.jobs.models import Digest, Job, JobState

    tracked: dict[str, str] = {}
    for company, title, status in await db.execute(
        select(Application.company, Application.title, Application.status).where(
            Application.user_id == user_id
        )
    ):
        tracked[role_key(company, title)] = status

    acted: dict[str, str] = {}
    for company, title, status in await db.execute(
        select(Job.company, Job.title, JobState.status)
        .join(JobState, JobState.job_id == Job.id)
        .where(JobState.user_id == user_id)
    ):
        acted.setdefault(role_key(company, title), status)

    shown: set[str] = set()
    if digests_before is not None:
        ids = select(func.unnest(Digest.job_ids)).where(
            Digest.user_id == user_id, Digest.day < digests_before
        )
        for company, title in await db.execute(
            select(Job.company, Job.title).where(Job.id.in_(ids))
        ):
            shown.add(role_key(company, title))
    return SeenRoles(tracked=tracked, acted=acted, shown=shown)
