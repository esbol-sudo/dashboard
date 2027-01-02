"""Import every model module here so Alembic autogenerate sees the full metadata."""

from app.auth.models import User
from app.db import Base
from app.modules.applications.models import Application
from app.modules.calendar.models import AvailabilityPrefs, CalendarEvent, Routine
from app.modules.dashboard.models import (
    Board,
    BoardColumn,
    Habit,
    HabitCheck,
    Metric,
    MetricEntry,
    QuickTodo,
    Task,
)
from app.modules.education.models import (
    LearningLog,
    LearningResource,
    StudyGoal,
    StudySession,
    StudyTimer,
)
from app.modules.finance.models import (
    Debt,
    DebtPayment,
    FinanceSettings,
    SavingsAccount,
    SavingsEntry,
    Transaction,
    WishItem,
)
from app.modules.google.models import GoogleAccount
from app.modules.health.models import HealthFile, HealthRecord, WeightEntry, Workout
from app.modules.interviews.models import CandidateProfile, InterviewProcess, InterviewRound
from app.modules.islam.models import (
    Dhikr,
    DhikrCount,
    Hadith,
    PrayerPlace,
    PrayerYear,
    QuranReading,
    RamadanDay,
    RamadanPeriod,
    SavedAyah,
)
from app.modules.library.models import LibraryItem
from app.modules.mcp.models import ApiToken
from app.modules.notes.models import Note
from app.modules.prep.models import PrepProgress
from app.modules.push.models import AppSecret, PushPrefs, PushSent, PushSubscription, Reminder
from app.modules.scripts.models import Script

__all__ = [
    "Application",
    "ApiToken",
    "AppSecret",
    "AvailabilityPrefs",
    "Reminder",
    "Routine",
    "Base",
    "CalendarEvent",
    "CandidateProfile",
    "InterviewProcess",
    "InterviewRound",
    "LearningLog",
    "LearningResource",
    "GoogleAccount",
    "FinanceSettings",
    "Transaction",
    "WishItem",
    "HealthFile",
    "HealthRecord",
    "WeightEntry",
    "Workout",
    "Dhikr",
    "DhikrCount",
    "Hadith",
    "PrayerPlace",
    "PrayerYear",
    "QuranReading",
    "RamadanDay",
    "RamadanPeriod",
    "SavedAyah",
    "PrepProgress",
    "PushPrefs",
    "QuickTodo",
    "PushSent",
    "PushSubscription",
    "Debt",
    "DebtPayment",
    "LibraryItem",
    "Note",
    "SavingsAccount",
    "SavingsEntry",
    "Script",
    "StudyGoal",
    "StudySession",
    "StudyTimer",
    "Board",
    "BoardColumn",
    "Habit",
    "HabitCheck",
    "Metric",
    "MetricEntry",
    "Task",
    "User",
]
