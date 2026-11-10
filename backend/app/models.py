"""Import every model module here so Alembic autogenerate sees the full metadata."""

from app.auth.models import User
from app.db import Base
from app.modules.dashboard.models import (
    Board,
    BoardColumn,
    Habit,
    HabitCheck,
    Metric,
    MetricEntry,
    Task,
)
from app.modules.jobs.models import Digest, FetchRun, Job, JobScore, JobState, SearchProfile

__all__ = [
    "Base",
    "Digest",
    "FetchRun",
    "Job",
    "JobScore",
    "JobState",
    "SearchProfile",
    "Board",
    "BoardColumn",
    "Habit",
    "HabitCheck",
    "Metric",
    "MetricEntry",
    "Task",
    "User",
]
