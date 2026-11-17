from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from app.modules.jobs.pipeline import DEFAULT_PROFILE
from app.modules.jobs.scoring import score_job

NOW = datetime(2026, 11, 10, 12, tzinfo=UTC)
PROFILE = SimpleNamespace(**DEFAULT_PROFILE)


@dataclass
class J:
    title: str = "Senior DevOps Engineer"
    location: str | None = "Remote, United States"
    country: str | None = None
    workplace: str = "remote"
    salary_min: int | None = 150_000
    salary_max: int | None = 190_000
    description: str | None = "We run AWS, Kubernetes and Terraform."
    posted_at: datetime | None = field(default_factory=lambda: NOW - timedelta(hours=10))


def test_ideal_job_scores_high_with_reasons():
    r = score_job(J(), PROFILE, NOW)
    assert r.passed and r.score >= 85
    assert "exact role match" in r.reasons
    assert any("salary" in x for x in r.reasons)
    assert any(x.startswith("stack: aws") for x in r.reasons)


def test_austin_beats_generic_us():
    austin = score_job(J(location="Austin, TX", workplace="hybrid"), PROFILE, NOW)
    other = score_job(J(location="Chicago, IL", workplace="hybrid"), PROFILE, NOW)
    assert austin.passed and other.passed and austin.score > other.score


@pytest.mark.parametrize(
    ("job", "reason"),
    [
        (J(title="Azure DevOps Engineer"), "azure"),
        (J(title="DevOps Engineering Manager"), "manager"),
        (J(title="Junior DevOps Engineer"), "junior"),
        (J(title="Senior Backend Engineer"), "target role"),
        (J(title="Data Platform Engineer"), "data platform"),
        (J(location="London, United Kingdom", workplace="hybrid"), "outside the US"),
        (J(salary_min=90_000, salary_max=120_000), "< $130k"),
        (J(posted_at=NOW - timedelta(days=45)), "days ago"),
        (J(title="Endpoint Platform Engineer"), "endpoint"),
        (
            J(description="Azure, Azure DevOps, Azure AKS, Azure Monitor, ARM"),
            "azure-centric stack",
        ),
    ],
)
def test_rejections(job, reason):
    r = score_job(job, PROFILE, NOW)
    assert not r.passed
    assert reason in r.reject_reason


def test_sre_is_whole_word():
    # "measures" contains "sre"-like letters but is not the role
    r = score_job(J(title="Measurement Engineer"), PROFILE, NOW)
    assert not r.passed
    assert score_job(J(title="SRE II"), PROFILE, NOW).passed


def test_azure_mention_is_penalised_not_rejected():
    plain = score_job(J(), PROFILE, NOW)
    mixed = score_job(
        J(description="AWS primarily, some Azure. Kubernetes, Terraform."), PROFILE, NOW
    )
    assert mixed.passed and mixed.score < plain.score
    assert "mentions azure" in mixed.flags


def test_unknown_salary_passes_with_flag():
    r = score_job(J(salary_min=None, salary_max=None), PROFILE, NOW)
    assert r.passed and "no salary listed" in r.flags


def test_salary_overlapping_minimum_passes():
    # range tops out above the minimum -> negotiable, keep it
    assert score_job(J(salary_min=110_000, salary_max=140_000), PROFILE, NOW).passed


def test_staff_passes_but_ranks_below_senior():
    staff = score_job(J(title="Staff Site Reliability Engineer"), PROFILE, NOW)
    senior = score_job(J(title="Senior Site Reliability Engineer"), PROFILE, NOW)
    assert staff.passed and "Staff level (stretch)" in staff.reasons
    assert staff.score < senior.score


def test_av_production_engineer_is_not_infra():
    r = score_job(J(title="Global AV Events and Production Engineer"), PROFILE, NOW)
    assert not r.passed
    assert score_job(J(title="Production Engineer"), PROFILE, NOW).passed
