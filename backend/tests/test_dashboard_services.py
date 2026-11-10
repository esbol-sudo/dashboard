from datetime import date, timedelta

from app.modules.dashboard.services import (
    POSITION_STEP,
    best_streak,
    current_streak,
    position_between,
)

DAILY = [1, 2, 3, 4, 5, 6, 7]
WEEKDAYS = [1, 2, 3, 4, 5]
MON = date(2026, 11, 9)  # a Monday


def days(*offsets: int, base: date = MON) -> set[date]:
    return {base + timedelta(days=o) for o in offsets}


def test_streak_counts_today_when_checked():
    assert current_streak(days(-2, -1, 0), DAILY, MON) == 3


def test_streak_alive_until_end_of_day():
    # today not checked yet -> streak continues from yesterday
    assert current_streak(days(-2, -1), DAILY, MON) == 2


def test_streak_broken_by_missed_day():
    assert current_streak(days(-3, -1), DAILY, MON) == 1


def test_streak_skips_unscheduled_days():
    # Fri(-3) + Mon(0) on a weekdays habit are consecutive scheduled days
    assert current_streak(days(-3, 0), WEEKDAYS, MON) == 2


def test_streak_zero_without_checks():
    assert current_streak(set(), DAILY, MON) == 0


def test_best_streak():
    assert best_streak(days(-10, -9, -8, -5, -4), DAILY) == 3
    assert best_streak(days(-3, 0, 1), WEEKDAYS) == 3


def test_position_between():
    assert position_between(None, None) == POSITION_STEP
    assert position_between(1024, None) == 2048
    assert position_between(None, 1024) == 0
    assert position_between(1024, 2048) == 1536
    assert position_between(1.0, 1.0 + 1e-9) is None
