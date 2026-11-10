"""Clearance / citizenship detection, on phrasing taken from real postings."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from app.modules.jobs.eligibility import check
from app.modules.jobs.pipeline import DEFAULT_PROFILE
from app.modules.jobs.scoring import score_job

T = "Site Reliability Engineer"


@pytest.mark.parametrize(
    ("text", "clearance"),
    [
        ("Active TS/SCI clearance or the ability to obtain and maintain one.", "obtain"),
        ("Ability and willingness to obtain a Top Secret clearance.", "obtain"),
        ("Able to obtain and maintain a U.S. Secret clearance.", "obtain"),
        ("Active Top Secret, Top Secret SCI, or DOE Level Q clearance.", "active"),
        ("Requires an active US Secret security clearance.", "active"),
        (
            "Candidates have active Top Secret / Sensitive Compartmented Information (TS/SCI) "
            "security clearance.",
            "active",
        ),
        (
            "Secret security clearance (non-negotiable must currently hold and be able to "
            "maintain- preferred TS/SCI clearance)",
            "active",
        ),
        ("Clearance eligibility may be required depending on program.", None),
        ("An active clearance may provide the opportunity to work on sensitive missions.", None),
        ("Ability to obtain and maintain an Australian Government security clearance.", None),
        ("No security clearance is required for this role.", None),
        (
            "At least an active TS/SCI clearance and the ability & willingness to up level "
            "to CI Poly.",
            "active",
        ),
        (
            "Active clearance or an ability to obtain an active clearance in the country the job "
            "is advertised.",
            "obtain",
        ),
        ("We run Kubernetes on AWS.", None),
    ],
)
def test_clearance(text, clearance):
    assert check(T, text).clearance == clearance


def test_clearance_in_title():
    assert check("Site Reliability Engineer (Top Secret Clearance)", "").clearance == "active"


@pytest.mark.parametrize(
    ("text", "required"),
    [
        ("Due to customer requirements, you must be a United States citizen.", True),
        ("Applicants must be a U.S. citizen.", True),
        ("U.S. citizenship is required.", True),
        ("There is no citizenship requirement for this position.", False),
        (
            "We consider applicants regardless of race, color, national origin, citizenship, "
            "age or disability.",
            False,
        ),
        ("Eligible: U.S. citizen, national, lawful permanent resident, refugee, or asylee.", False),
        (
            "This role supports US FedRAMP projects and requires the employee to be a US person "
            "(US citizen or green card holder) to meet FedRAMP compliance and security clearance "
            "standards.",
            False,
        ),
    ],
)
def test_citizenship(text, required):
    assert check(T, text).citizenship_required is required


def test_fedramp_us_person_is_flag_not_clearance():
    e = check(
        T, "Requires the employee to be a US person (US citizen or green card holder) for FedRAMP."
    )
    assert e.us_person and e.clearance is None and not e.citizenship_required


# ------------------------------------------------------------------ scoring integration

NOW = datetime(2026, 11, 10, 12, tzinfo=UTC)
PR = SimpleNamespace(**DEFAULT_PROFILE)  # permanent resident, no clearance
CITIZEN = SimpleNamespace(**{**DEFAULT_PROFILE, "us_citizen": True})


def job(desc: str, title: str = "Senior Site Reliability Engineer"):
    return SimpleNamespace(
        title=title,
        location="Remote, United States",
        country=None,
        workplace="remote",
        salary_min=150_000,
        salary_max=190_000,
        description=desc,
        posted_at=NOW - timedelta(hours=5),
    )


def test_permanent_resident_rejected_for_any_clearance():
    r = score_job(job("Ability to obtain a Top Secret clearance."), PR, NOW)
    assert not r.passed and "гражданство" in r.reject_reason
    r = score_job(job("Must be a U.S. citizen."), PR, NOW)
    assert not r.passed and r.reject_reason == "требуется гражданство США"


def test_citizen_can_apply_where_clearance_is_obtainable_only():
    assert score_job(job("Ability to obtain a Top Secret clearance."), CITIZEN, NOW).passed
    r = score_job(job("Requires an active TS/SCI clearance."), CITIZEN, NOW)
    assert not r.passed and "действующий" in r.reject_reason


def test_soft_and_itar_only_flag():
    soft = score_job(job("Clearance eligibility may be required depending on program."), PR, NOW)
    assert soft.passed and "может понадобиться clearance" in soft.flags
    itar = score_job(job("This role is subject to ITAR: you must be a U.S. person."), PR, NOW)
    assert itar.passed and any("ITAR" in f for f in itar.flags)
