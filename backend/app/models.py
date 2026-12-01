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
from app.modules.google.models import GoogleAccount
from app.modules.prep.models import PrepProgress
from app.modules.projects.models import (
    MicrosoftAccount,
    Project,
    ProjectDigest,
    ProjectMessage,
    ProjectSource,
)
from app.modules.push.models import AppSecret, PushPrefs, PushSent, PushSubscription
from app.modules.scripts.models import Script

__all__ = [
    "AppSecret",
    "Base",
    "GoogleAccount",
    "MicrosoftAccount",
    "PrepProgress",
    "Project",
    "ProjectDigest",
    "ProjectMessage",
    "ProjectSource",
    "PushPrefs",
    "PushSent",
    "PushSubscription",
    "Script",
    "Board",
    "BoardColumn",
    "Habit",
    "HabitCheck",
    "Metric",
    "MetricEntry",
    "Task",
    "User",
]
