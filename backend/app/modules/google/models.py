from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class GoogleAccount(Base):
    """Google connection (Calendar). One refresh token per user, Fernet-encrypted."""

    __tablename__ = "google_accounts"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    email: Mapped[str | None] = mapped_column(String(320))
    refresh_token_enc: Mapped[str] = mapped_column(Text)
    scopes: Mapped[str | None] = mapped_column(Text)  # granted, space-separated
    # calendars shown in LifeOS; None = Google's own "selected" calendars
    calendar_ids: Mapped[list[str] | None] = mapped_column(JSONB)
    # Google's calendar list as of the last sync: [{id, name, color, primary, writable}]
    calendars_cache: Mapped[list[dict] | None] = mapped_column(JSONB)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    sync_error: Mapped[str | None] = mapped_column(Text)
    connected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
