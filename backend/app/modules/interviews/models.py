"""Interview tracker: one process per company/role, its rounds, and AI-written prep."""

from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, TimestampMixin

# Pipeline order. A process sits in the stage of its furthest round.
STAGES = ("screening", "hiring_manager", "technical", "behavioral", "final", "offer")
OUTCOMES = ("active", "accepted", "rejected", "withdrawn")
RESULTS = ("pending", "passed", "failed", "cancelled")
AI_STATUS = ("idle", "running", "done", "error")


class CandidateProfile(Base):
    """What the AI knows about the candidate: pasted background, strengths, stories."""

    __tablename__ = "candidate_profiles"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    background: Mapped[str] = mapped_column(Text, default="")


class InterviewProcess(TimestampMixin, Base):
    __tablename__ = "interview_processes"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    company: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(200))
    stage: Mapped[str] = mapped_column(String(20), default="screening")
    outcome: Mapped[str] = mapped_column(String(20), default="active")
    job_url: Mapped[str | None] = mapped_column(String(1000))
    location: Mapped[str | None] = mapped_column(String(200))
    compensation: Mapped[str | None] = mapped_column(String(200))
    source: Mapped[str | None] = mapped_column(String(200))  # recruiter outreach, referral...
    contacts: Mapped[str | None] = mapped_column(Text)  # recruiter / HM names, emails
    next_step: Mapped[str | None] = mapped_column(String(300))
    next_step_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    job_description: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    position: Mapped[int] = mapped_column(Integer, default=0)
    # AI company brief (markdown) + the web pages it used
    brief: Mapped[str | None] = mapped_column(Text)
    brief_sources: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB)
    brief_status: Mapped[str] = mapped_column(String(10), default="idle")
    brief_error: Mapped[str | None] = mapped_column(Text)
    brief_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class InterviewRound(TimestampMixin, Base):
    __tablename__ = "interview_rounds"

    id: Mapped[int] = mapped_column(primary_key=True)
    process_id: Mapped[int] = mapped_column(
        ForeignKey("interview_processes.id", ondelete="CASCADE"), index=True
    )
    stage: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(200))
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    duration_min: Mapped[int | None] = mapped_column(Integer)
    interviewers: Mapped[str | None] = mapped_column(Text)
    format: Mapped[str | None] = mapped_column(String(300))  # "Zoom, live coding in Python"
    notes: Mapped[str | None] = mapped_column(Text)  # my notes / debrief
    result: Mapped[str] = mapped_column(String(10), default="pending")
    prep: Mapped[str | None] = mapped_column(Text)  # AI prep (markdown)
    prep_sources: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB)
    prep_status: Mapped[str] = mapped_column(String(10), default="idle")
    prep_error: Mapped[str | None] = mapped_column(Text)
    prep_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
