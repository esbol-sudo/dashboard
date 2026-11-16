from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Status = Literal["saved", "applied", "screening", "interview", "offer", "rejected", "ghosted"]


class AppCreate(BaseModel):
    """From a Job Radar job (job_id) or typed in manually (company + title)."""

    job_id: int | None = None
    company: str | None = Field(default=None, max_length=200)
    title: str | None = Field(default=None, max_length=300)
    url: str | None = Field(default=None, max_length=1000)
    location: str | None = Field(default=None, max_length=500)
    status: Literal["saved", "applied"] = "saved"

    @model_validator(mode="after")
    def _need_job_or_fields(self) -> "AppCreate":
        if self.job_id is None and not (self.company and self.title):
            raise ValueError("provide job_id, or company and title")
        return self


class AppPatch(BaseModel):
    company: str | None = Field(default=None, min_length=1, max_length=200)
    title: str | None = Field(default=None, min_length=1, max_length=300)
    url: str | None = None
    location: str | None = None
    applied_at: date | None = None
    next_action: str | None = Field(default=None, max_length=300)
    next_action_at: date | None = None
    contact_name: str | None = None
    contact_email: str | None = None
    contact_url: str | None = None
    salary_expectation: int | None = Field(default=None, ge=0)
    notes: str | None = None
    resume_id: int | None = None


class AppMove(BaseModel):
    status: Status
    after_id: int | None = None  # card directly above in the target column
    before_id: int | None = None  # card directly below
    note: str | None = Field(default=None, max_length=300)


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    from_status: str | None
    to_status: str
    at: datetime
    note: str | None


class AppOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    job_id: int | None
    resume_id: int | None
    company: str
    title: str
    url: str | None
    location: str | None
    source: str
    status: Status
    position: float
    status_changed_at: datetime
    applied_at: date | None
    next_action: str | None
    next_action_at: date | None
    contact_name: str | None
    contact_email: str | None
    contact_url: str | None
    salary_expectation: int | None
    notes: str | None
    created_at: datetime
    resume_doc_url: str | None = None


class AppDetail(AppOut):
    events: list[EventOut]


class StageCount(BaseModel):
    stage: str
    count: int
    rate_from_prev: float | None  # conversion from the previous funnel stage


class WeekCount(BaseModel):
    week: date  # Monday
    applied: int
    responded: int  # reached screening or further


class GroupRate(BaseModel):
    key: str
    applied: int
    responded: int
    rate: float


class Stats(BaseModel):
    total: int
    active: int
    applied: int
    responded: int
    response_rate: float
    offers: int
    rejected: int
    ghosted: int
    applied_this_week: int
    funnel: list[StageCount]
    weekly: list[WeekCount]
    by_source: list[GroupRate]
    by_resume: list[GroupRate]
