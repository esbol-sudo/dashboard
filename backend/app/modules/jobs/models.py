from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, TimestampMixin


class SearchProfile(TimestampMixin, Base):
    """What the user is looking for. One profile per user for now."""

    __tablename__ = "search_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True
    )
    # Target titles, e.g. "Senior DevOps Engineer". Exact family match scores highest.
    titles: Mapped[list[str]] = mapped_column(ARRAY(String(100)), default=list)
    # Phrases one of which must appear in the title ("devops", "site reliability", ...)
    title_keywords: Mapped[list[str]] = mapped_column(ARRAY(String(60)), default=list)
    # Title contains any of these -> rejected ("manager", "intern", "azure", ...)
    exclude_title_words: Mapped[list[str]] = mapped_column(ARRAY(String(60)), default=list)
    # Description stop-words: mentioned -> penalty; dominant -> rejected ("azure")
    stop_words: Mapped[list[str]] = mapped_column(ARRAY(String(60)), default=list)
    # Skills that add points when mentioned in the description
    skills: Mapped[list[str]] = mapped_column(ARRAY(String(60)), default=list)
    countries: Mapped[list[str]] = mapped_column(ARRAY(String(8)), default=lambda: ["US"])
    home_city: Mapped[str | None] = mapped_column(String(100))  # "Austin, TX"
    home_state: Mapped[str | None] = mapped_column(String(2))  # "TX"
    remote_ok: Mapped[bool] = mapped_column(Boolean, default=True)
    hybrid_ok: Mapped[bool] = mapped_column(Boolean, default=True)
    onsite_ok: Mapped[bool] = mapped_column(Boolean, default=True)
    open_to_relocation: Mapped[bool] = mapped_column(Boolean, default=True)
    # work eligibility: a non-citizen can't get a security clearance
    us_citizen: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    has_clearance: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    min_salary: Mapped[int | None] = mapped_column(Integer)  # USD / year
    target_salary: Mapped[int | None] = mapped_column(Integer)
    max_age_days: Mapped[int] = mapped_column(Integer, default=14)
    daily_limit: Mapped[int] = mapped_column(Integer, default=15)
    timezone: Mapped[str] = mapped_column(String(64), default="America/Chicago")
    sources: Mapped[list[str]] = mapped_column(
        ARRAY(String(30)),
        default=lambda: ["greenhouse", "lever", "ashby", "remoteok", "remotive"],
    )


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (UniqueConstraint("source", "external_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[str] = mapped_column(String(30))
    external_id: Mapped[str] = mapped_column(String(200))
    dedup_key: Mapped[str] = mapped_column(String(64), index=True)
    company: Mapped[str] = mapped_column(String(200))
    title: Mapped[str] = mapped_column(String(300))
    url: Mapped[str] = mapped_column(String(1000))
    location: Mapped[str | None] = mapped_column(String(500))
    country: Mapped[str | None] = mapped_column(String(60))
    workplace: Mapped[str] = mapped_column(String(10), default="unknown")  # remote|hybrid|onsite
    salary_min: Mapped[int | None] = mapped_column(Integer)
    salary_max: Mapped[int | None] = mapped_column(Integer)
    salary_text: Mapped[str | None] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    posted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    first_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )


class JobScore(Base):
    __tablename__ = "job_scores"

    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), primary_key=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("search_profiles.id", ondelete="CASCADE"), primary_key=True
    )
    passed: Mapped[bool] = mapped_column(Boolean, index=True)
    score: Mapped[float] = mapped_column(Float)
    reasons: Mapped[list[str]] = mapped_column(JSONB, default=list)
    flags: Mapped[list[str]] = mapped_column(JSONB, default=list)
    reject_reason: Mapped[str | None] = mapped_column(String(200))
    scored_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class JobState(Base):
    """User's decision about a job: saved / hidden / applied."""

    __tablename__ = "job_states"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), primary_key=True)
    status: Mapped[str] = mapped_column(String(20))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Digest(Base):
    """The daily pick: ordered job ids shown on "Jobs of the day"."""

    __tablename__ = "job_digests"
    __table_args__ = (UniqueConstraint("user_id", "day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date)
    job_ids: Mapped[list[int]] = mapped_column(ARRAY(Integer), default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class FetchRun(Base):
    __tablename__ = "job_fetch_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20), default="running")  # running|ok|partial|error
    stats: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    error: Mapped[str | None] = mapped_column(Text)
