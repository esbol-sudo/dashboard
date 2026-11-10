"""Import every model module here so Alembic autogenerate sees the full metadata."""

from app.auth.models import User
from app.db import Base

__all__ = ["Base", "User"]
