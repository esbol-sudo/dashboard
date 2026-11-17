"""Import every model module here so Alembic autogenerate sees the full metadata."""

from app.auth.models import User
from app.db import Base
from app.modules.applications.models import Application, ApplicationEvent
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
from app.modules.prep.models import PrepProgress
from app.modules.push.models import AppSecret, PushPrefs, PushSent, PushSubscription
from app.modules.resumes.models import GoogleAccount, MasterResumeRow, TailoredResume
from app.modules.scripts.models import Script

__all__ = [
    "AppSecret",
    "Application",
    "ApplicationEvent",
    "Base",
    "Digest",
    "FetchRun",
    "GoogleAccount",
    "MasterResumeRow",
    "PrepProgress",
    "PushPrefs",
    "PushSent",
    "PushSubscription",
    "Script",
    "TailoredResume",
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
