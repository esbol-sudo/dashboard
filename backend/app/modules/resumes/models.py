from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, TimestampMixin


class MasterResumeRow(Base):
    __tablename__ = "master_resumes"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    data: Mapped[dict[str, Any]] = mapped_column(JSONB)
    style: Mapped[dict[str, Any] | None] = mapped_column(JSONB)  # ResumeStyle; None = default
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class GoogleAccount(Base):
    """Google connection: Drive (drive.file: only files this app created), optionally Calendar."""

    __tablename__ = "google_accounts"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    email: Mapped[str | None] = mapped_column(String(320))
    refresh_token_enc: Mapped[str] = mapped_column(Text)  # Fernet-encrypted
    folder_id: Mapped[str | None] = mapped_column(String(200))
    scopes: Mapped[str | None] = mapped_column(Text)  # granted, space-separated
    # calendars shown in LifeOS; None = Google's own "selected" calendars
    calendar_ids: Mapped[list[str] | None] = mapped_column(JSONB)
    connected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class TailoredResume(TimestampMixin, Base):
    __tablename__ = "tailored_resumes"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    job_id: Mapped[int | None] = mapped_column(
        ForeignKey("jobs.id", ondelete="SET NULL"), index=True
    )
    # queued -> tailoring -> uploading -> done | error
    status: Mapped[str] = mapped_column(String(20), default="queued")
    error: Mapped[str | None] = mapped_column(Text)
    model: Mapped[str | None] = mapped_column(String(60))
    content: Mapped[dict[str, Any] | None] = mapped_column(JSONB)  # validated Tailored
    report: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    html: Mapped[str | None] = mapped_column(Text)
    doc_id: Mapped[str | None] = mapped_column(String(200))
    doc_url: Mapped[str | None] = mapped_column(String(500))
    pdf_id: Mapped[str | None] = mapped_column(String(200))
    pdf_url: Mapped[str | None] = mapped_column(String(500))
    usage: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    cost_usd: Mapped[float | None] = mapped_column(Float)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
