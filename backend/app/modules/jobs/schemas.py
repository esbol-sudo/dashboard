from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

JobStatus = Literal["saved", "hidden", "applied"]
SourceName = Literal["greenhouse", "lever", "ashby", "remoteok", "remotive"]


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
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
    us_citizen: bool
    has_clearance: bool
    min_salary: int | None
    target_salary: int | None
    max_age_days: int
    daily_limit: int
    timezone: str
    sources: list[str]


class ProfilePatch(BaseModel):
    titles: list[str] | None = None
    title_keywords: list[str] | None = Field(default=None, min_length=1)
    exclude_title_words: list[str] | None = None
    stop_words: list[str] | None = None
    skills: list[str] | None = None
    home_city: str | None = None
    home_state: str | None = Field(default=None, max_length=2)
    remote_ok: bool | None = None
    hybrid_ok: bool | None = None
    onsite_ok: bool | None = None
    open_to_relocation: bool | None = None
    us_citizen: bool | None = None
    has_clearance: bool | None = None
    min_salary: int | None = Field(default=None, ge=0)
    target_salary: int | None = Field(default=None, ge=0)
    max_age_days: int | None = Field(default=None, ge=1, le=90)
    daily_limit: int | None = Field(default=None, ge=1, le=50)
    sources: list[SourceName] | None = None


class JobCard(BaseModel):
    id: int
    source: str
    company: str
    title: str
    url: str
    location: str | None
    workplace: str
    salary_min: int | None
    salary_max: int | None
    salary_text: str | None
    posted_at: datetime | None
    first_seen_at: datetime
    score: float | None
    passed: bool | None
    reasons: list[str]
    flags: list[str]
    reject_reason: str | None
    status: JobStatus | None
    # the same role (any board / city) is already in the application tracker at this stage
    tracked_status: str | None = None


class JobDetail(JobCard):
    description: str | None


class DigestOut(BaseModel):
    day: date
    items: list[JobCard]


class JobList(BaseModel):
    total: int
    items: list[JobCard]


class StateIn(BaseModel):
    status: JobStatus


class RunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    started_at: datetime
    finished_at: datetime | None
    status: str
    stats: dict[str, Any]
    error: str | None


class RefreshOut(BaseModel):
    queued: bool
    task_id: int | None
