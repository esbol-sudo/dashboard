"""Library: books read, films and series watched, useful videos and links."""

from datetime import date

from sqlalchemy import Date, ForeignKey, SmallInteger, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, TimestampMixin


class LibraryItem(TimestampMixin, Base):
    __tablename__ = "library_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # book | film | series | video | link
    status: Mapped[str] = mapped_column(String(10))  # want | doing | done
    title: Mapped[str] = mapped_column(String(300))
    creator: Mapped[str | None] = mapped_column(String(200))  # author, director, channel
    url: Mapped[str | None] = mapped_column(String(2000))
    rating: Mapped[int | None] = mapped_column(SmallInteger)  # 1..5
    review: Mapped[str | None] = mapped_column(Text)
    takeaways: Mapped[str | None] = mapped_column(Text)  # what was useful
    finished_on: Mapped[date | None] = mapped_column(Date)
