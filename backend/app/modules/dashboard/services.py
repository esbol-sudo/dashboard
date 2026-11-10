"""Pure helpers for the dashboard module (no DB access): streaks and card ordering."""

from collections.abc import Collection
from datetime import date, timedelta

POSITION_STEP = 1024.0
MIN_GAP = 1e-6


def is_due(day: date, days_of_week: Collection[int]) -> bool:
    return day.isoweekday() in days_of_week


def _prev_due(day: date, days_of_week: Collection[int]) -> date:
    day -= timedelta(days=1)
    while not is_due(day, days_of_week):
        day -= timedelta(days=1)
    return day


def current_streak(checks: set[date], days_of_week: Collection[int], today: date) -> int:
    """Consecutive *scheduled* days that were checked, ending today.

    If today is due but not checked yet, the streak is still alive and is counted
    from the previous scheduled day (you have until midnight). Checks on
    non-scheduled days don't break or extend the streak.
    """
    if not days_of_week:
        return 0
    day = today
    if not is_due(day, days_of_week) or day not in checks:
        day = _prev_due(day, days_of_week)
    streak = 0
    while day in checks:
        streak += 1
        day = _prev_due(day, days_of_week)
    return streak


def best_streak(checks: set[date], days_of_week: Collection[int]) -> int:
    if not checks or not days_of_week:
        return 0
    best = run = 0
    prev: date | None = None
    for d in sorted(c for c in checks if is_due(c, days_of_week)):
        run = run + 1 if prev is not None and _prev_due(d, days_of_week) == prev else 1
        best = max(best, run)
        prev = d
    return best


def position_between(above: float | None, below: float | None) -> float | None:
    """Fractional index between two neighbours; None means the column must be renumbered."""
    if above is None and below is None:
        return POSITION_STEP
    if above is None:
        assert below is not None
        return below - POSITION_STEP
    if below is None:
        return above + POSITION_STEP
    if below - above < MIN_GAP:
        return None
    return (above + below) / 2
