"""Pipeline + API with the network stubbed out (fetch_all returns canned jobs)."""

from datetime import UTC, datetime, timedelta

import pytest

from app.modules.jobs import pipeline
from app.modules.jobs.normalize import RawJob
from app.modules.jobs.sources import SourceResult

pytestmark = pytest.mark.usefixtures("bypass_auth")

NOW = datetime.now(UTC)


def raw(i: int, **kw) -> RawJob:
    base = dict(
        source="greenhouse",
        external_id=f"test:{i}",
        company=f"Co{i % 10}",
        title=f"Senior DevOps Engineer {i}",
        url=f"https://example.com/{i}",
        location="Remote, United States",
        workplace="remote",
        salary_min=150_000,
        salary_max=190_000,
        description="AWS, Kubernetes, Terraform",
        posted_at=NOW - timedelta(hours=i),
    )
    base.update(kw)
    return RawJob(**base)


CANNED = [raw(i) for i in range(1, 21)] + [
    raw(100, title="Azure Cloud Engineer"),
    raw(101, location="Berlin, Germany", workplace="onsite"),
    raw(
        102,
        title="Senior Site Reliability Engineer",
        location="Austin, TX",
        workplace="hybrid",
        posted_at=NOW - timedelta(minutes=5),
    ),
    # same role as #1 on another board -> deduped in the digest
    raw(1, source="lever", external_id="dup:1"),
]


@pytest.fixture
def fake_sources(monkeypatch):
    calls = {"n": 0}

    async def fake_fetch_all(enabled, keep):
        calls["n"] += 1
        return [SourceResult("greenhouse", jobs=[j for j in CANNED if keep(j.title)], boards_ok=3)]

    monkeypatch.setattr(pipeline, "fetch_all", fake_fetch_all)
    return calls


async def _run():
    from app.db import SessionLocal

    async with SessionLocal() as db:
        return await pipeline.run_pipeline(db)


async def test_pipeline_builds_digest(client, fake_sources):
    profile = (await client.get("/jobs/profile")).json()
    assert profile["min_salary"] == 130_000 and profile["home_city"] == "Austin, TX"
    assert "azure" in profile["exclude_title_words"]

    run = await _run()
    assert run.status == "ok", run.error
    assert run.stats["upserted"] == len(CANNED)

    digest = (await client.get("/jobs/digest")).json()
    items = digest["items"]
    assert len(items) == 15  # daily_limit
    titles = [i["title"] for i in items]
    assert "Azure Cloud Engineer" not in titles
    # Austin job ranks first: home-city bonus
    assert items[0]["location"] == "Austin, TX"
    assert all(i["passed"] and i["reasons"] for i in items)
    # no duplicate role across boards, at most 2 per company
    assert len({(i["company"], i["title"]) for i in items}) == len(items)
    per_company = {}
    for i in items:
        per_company[i["company"]] = per_company.get(i["company"], 0) + 1
    assert max(per_company.values()) <= 2

    latest = (await client.get("/jobs/runs/latest")).json()
    assert latest["status"] == "ok"


async def test_digest_drops_picks_that_stop_passing(client, fake_sources):
    await client.get("/jobs/profile")  # creates the profile on first use
    await _run()
    assert (await client.get("/jobs/digest")).json()["items"]
    # every canned job tops out at $190k -> all rejected after rescoring
    await client.patch("/jobs/profile", json={"min_salary": 200_000})
    await _run()
    left = (await client.get("/jobs/digest")).json()["items"]
    assert all(i["salary_max"] is None for i in left)  # only unknown-salary jobs survive
    await client.patch("/jobs/profile", json={"min_salary": 130_000})
    await _run()
    assert len((await client.get("/jobs/digest")).json()["items"]) == 15  # refilled


async def test_states_and_lists(client, fake_sources):
    await _run()
    # other test modules also create jobs: use only this module's canned ones ("CoN")
    digest = [
        i
        for i in (await client.get("/jobs/digest")).json()["items"]
        if i["company"].startswith("Co")
    ]
    a, b = digest[0]["id"], digest[1]["id"]

    assert (await client.put(f"/jobs/{a}/state", json={"status": "saved"})).status_code == 204
    assert (await client.put(f"/jobs/{b}/state", json={"status": "hidden"})).status_code == 204
    saved = (await client.get("/jobs", params={"view": "saved"})).json()
    assert [j["id"] for j in saved["items"]][:1] == [a]
    matched = (await client.get("/jobs", params={"view": "matched"})).json()
    assert a not in [j["id"] for j in matched["items"]]
    rejected = (await client.get("/jobs", params={"view": "rejected"})).json()
    assert any(j["reject_reason"] for j in rejected["items"])

    detail = (await client.get(f"/jobs/{a}")).json()
    assert detail["status"] == "saved" and "Kubernetes" in detail["description"]

    assert (await client.delete(f"/jobs/{a}/state")).status_code == 204
    assert (await client.get(f"/jobs/{a}")).json()["status"] is None
    assert (await client.put("/jobs/999999/state", json={"status": "saved"})).status_code == 404


async def test_profile_update_rescores(client, fake_sources):
    await _run()
    r = await client.patch("/jobs/profile", json={"min_salary": 200_000})
    assert r.status_code == 200 and r.json()["min_salary"] == 200_000
    matched = (await client.get("/jobs", params={"view": "matched"})).json()
    assert all(
        (j["salary_max"] or 0) >= 200_000 or j["salary_max"] is None for j in matched["items"]
    )
    await client.patch("/jobs/profile", json={"min_salary": 130_000})


async def test_refresh_queues_once(client):
    r1 = (await client.post("/jobs/refresh")).json()
    r2 = (await client.post("/jobs/refresh")).json()
    assert r1["queued"] is True
    assert r2["queued"] is False  # queueing lock: one pipeline at a time


async def test_role_dedup_across_boards_and_tracker(client, fake_sources):
    from app.modules.jobs.roles import role_key

    await client.get("/jobs/profile")
    await _run()
    matched = (await client.get("/jobs", params={"view": "matched", "limit": 200})).json()["items"]
    keys = [role_key(j["company"], j["title"]) for j in matched]
    # CANNED has raw(1) on greenhouse and the same role on lever: listed once
    assert len(keys) == len(set(keys))

    # track one role manually -> it disappears from matched and is refused a second time
    target = next(j for j in matched if j["company"].startswith("Co"))
    r = await client.post(
        "/applications",
        json={"company": target["company"].upper(), "title": f"  {target['title']} "},
    )
    assert r.status_code == 201
    again = await client.post("/applications", json={"job_id": target["id"]})
    assert again.status_code == 409 and "Already in the tracker" in again.json()["detail"]

    matched2 = (await client.get("/jobs", params={"view": "matched", "limit": 200})).json()["items"]
    assert target["id"] not in [j["id"] for j in matched2]
    card = (await client.get(f"/jobs/{target['id']}")).json()
    assert card["tracked_status"] == "saved"

    await client.delete(f"/applications/{r.json()['id']}")
