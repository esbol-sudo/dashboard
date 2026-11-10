import pytest

from app.modules.jobs.normalize import (
    classify_geo,
    classify_workplace,
    dedup_key,
    html_to_text,
    parse_dt,
    parse_salary,
)


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("The base salary range is $150,000 - $190,000 per year.", (150_000, 190_000)),
        ("$147K – $238K • Offers Equity", (147_000, 238_000)),
        ("Pay: 150k-200k USD", (150_000, 200_000)),
        ("Compensation: $165,000 to $210,000", (165_000, 210_000)),
        ("$60 - $80 per hour", (124_800, 166_400)),
        ("Base pay $175,000", (175_000, 175_000)),
        ("We were founded 2015-2020 and have 300 employees", (None, None)),
        ("OTE $25k - $35k", (25_000, 35_000)),  # low, but a real range: scoring rejects it
        ("$5k signing bonus", (None, None)),
        (
            "Pay Range:\nLevel 1: $125,000.00 - $160,000.00\nLevel 2: $145,000.00 - $195,000.00",
            (125_000, 195_000),
        ),
        (None, (None, None)),
    ],
)
def test_parse_salary(text, expected):
    assert parse_salary(text) == expected


HOME = dict(home_city="Austin, TX", home_state="TX")


@pytest.mark.parametrize(
    ("location", "country", "geo"),
    [
        ("Austin, TX", None, "home_city"),
        ("Remote - Austin, Texas", None, "home_city"),
        ("Dallas, TX", None, "home_state"),
        ("Starbase, TX", None, "home_state"),
        ("Remote, United States", None, "us"),
        ("San Francisco, CA; New York, NY", None, "us"),
        ("San Francisco, CA; London, UK", None, "us"),  # any US part counts
        ("Remote - US", None, "us"),
        ("Seattle", None, "us"),
        ("London, United Kingdom", None, "non_us"),
        ("Remote - EMEA", None, "non_us"),
        ("Bengaluru", None, "non_us"),
        ("Toronto, ON", None, "non_us"),
        ("Singapore, Singapore", "SG", "non_us"),
        ("Remote", None, "global"),
        ("Worldwide", None, "global"),
        ("", None, "unknown"),
        ("Hawthorne, CA", "US", "us"),
    ],
)
def test_classify_geo(location, country, geo):
    assert classify_geo(location, country, **HOME)[0] == geo


def test_classify_workplace():
    assert classify_workplace("Remote, United States") == "remote"
    assert classify_workplace("Austin, TX (Hybrid)") == "hybrid"
    assert classify_workplace("Austin, TX") == "unknown"
    assert classify_workplace("On-site - Hawthorne") == "onsite"


def test_html_to_text_handles_double_escaping():
    raw = "&lt;p&gt;Hello &amp;amp; welcome&lt;/p&gt;&lt;ul&gt;&lt;li&gt;AWS&lt;/li&gt;&lt;/ul&gt;"
    assert html_to_text(raw) == "Hello & welcome\n\nAWS"
    assert html_to_text(None) is None


def test_dedup_key_ignores_case_and_punctuation():
    assert dedup_key("GitLab", "Senior SRE", "Remote, US") == dedup_key(
        "gitlab", "senior sre", "remote us"
    )


def test_parse_dt_formats():
    assert parse_dt("2026-11-06T15:25:07-05:00").isoformat() == "2026-11-06T15:25:07-05:00"
    assert parse_dt(1786469891368).year == 2026  # epoch ms (Lever)
    assert parse_dt("2026-11-08T21:47:58").tzinfo is not None  # naive -> UTC
    assert parse_dt("garbage") is None
