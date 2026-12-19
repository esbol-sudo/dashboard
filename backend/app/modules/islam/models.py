"""Islam: daily dhikr, prayer times, Quran reading and saved ayahs, the Ramadan diary, hadiths."""

from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, TimestampMixin


class Dhikr(TimestampMixin, Base):
    __tablename__ = "dhikrs"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    arabic: Mapped[str | None] = mapped_column(Text)
    target: Mapped[int] = mapped_column(Integer)  # per day


class DhikrCount(Base):
    __tablename__ = "dhikr_counts"
    __table_args__ = (UniqueConstraint("dhikr_id", "day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    dhikr_id: Mapped[int] = mapped_column(ForeignKey("dhikrs.id", ondelete="CASCADE"))
    day: Mapped[date] = mapped_column(Date)
    count: Mapped[int] = mapped_column(Integer)
    target: Mapped[int] = mapped_column(Integer)  # the goal on that day


class PrayerPlace(Base):
    __tablename__ = "prayer_places"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    title: Mapped[str] = mapped_column(String(200))
    region: Mapped[str | None] = mapped_column(String(200))
    lat: Mapped[str] = mapped_column(String(20))  # as the timetable service writes it
    lng: Mapped[str] = mapped_column(String(20))


class PrayerYear(Base):
    """A downloaded timetable, shared by everyone in that place."""

    __tablename__ = "prayer_years"

    lat: Mapped[str] = mapped_column(String(20), primary_key=True)
    lng: Mapped[str] = mapped_column(String(20), primary_key=True)
    year: Mapped[int] = mapped_column(Integer, primary_key=True)
    days: Mapped[list[dict]] = mapped_column(JSONB)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class QuranReading(TimestampMixin, Base):
    """A passage read on a day. The end of the latest one is where I stopped."""

    __tablename__ = "quran_readings"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date)
    from_surah: Mapped[int] = mapped_column(Integer)
    from_ayah: Mapped[int] = mapped_column(Integer)
    to_surah: Mapped[int] = mapped_column(Integer)
    to_ayah: Mapped[int] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(Text)


class SavedAyah(TimestampMixin, Base):
    __tablename__ = "quran_saved_ayahs"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    surah: Mapped[int] = mapped_column(Integer)
    ayah: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20))  # saved | learning | memorized
    note: Mapped[str | None] = mapped_column(Text)


class RamadanPeriod(Base):
    """A Ramadan whose dates were corrected by hand."""

    __tablename__ = "ramadan_periods"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    year: Mapped[int] = mapped_column(Integer, primary_key=True)  # Hijri
    start: Mapped[date] = mapped_column(Date)
    days: Mapped[int] = mapped_column(Integer)


class RamadanDay(TimestampMixin, Base):
    """The diary of one day, kept by date so correcting the start doesn't lose anything."""

    __tablename__ = "ramadan_days"
    __table_args__ = (UniqueConstraint("user_id", "day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date)
    fasted: Mapped[bool | None] = mapped_column(Boolean)  # None: not marked
    taraweeh: Mapped[bool] = mapped_column(Boolean)
    text: Mapped[str | None] = mapped_column(Text)


class Hadith(TimestampMixin, Base):
    __tablename__ = "hadiths"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    text: Mapped[str] = mapped_column(Text)
    source: Mapped[str | None] = mapped_column(String(200))  # collection and number
    topic: Mapped[str | None] = mapped_column(String(60))
    note: Mapped[str | None] = mapped_column(Text)
    learned: Mapped[bool] = mapped_column(Boolean)
