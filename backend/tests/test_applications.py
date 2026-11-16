from datetime import UTC, date, datetime, timedelta

import pytest

pytestmark = pytest.mark.usefixtures("bypass_auth")


async def _job(**kw) -> int:
    from app.db import SessionLocal
    from app.modules.jobs.models import Job

    async with SessionLocal() as db:
        job = Job(
            source=kw.get("source", "greenhouse"),
            external_id=f"app-{datetime.now(UTC).timestamp()}",
            dedup_key="k",
            company=kw.get("company", "Reddit"),
            title=kw.get("title", "Senior SRE"),
            url="https://example.com/job",
            location="Remote, US",
            workplace="remote",
            description="desc",
        )
        db.add(job)
        await db.commit()
        return job.id


async def _clear(client):
    for a in (await client.get("/applications")).json():
        await client.delete(f"/applications/{a['id']}")


async def test_requires_auth(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "dev_auth_bypass", False)
    assert (await client.get("/applications")).status_code == 401


async def test_create_from_job_links_resume_and_leaves_digest(client):
    from app.db import SessionLocal
    from app.modules.jobs.models import JobState
    from app.modules.resumes.models import TailoredResume

    me = (await client.get("/auth/me")).json()
    job_id = await _job()
    async with SessionLocal() as db:
        r = TailoredResume(user_id=me["id"], job_id=job_id, status="done", doc_url="https://docs/x")
        db.add(r)
        await db.commit()
        resume_id = r.id

    res = await client.post("/applications", json={"job_id": job_id})
    assert res.status_code == 201
    app = res.json()
    assert app["company"] == "Reddit" and app["status"] == "saved" and app["source"] == "greenhouse"
    assert app["resume_id"] == resume_id and app["resume_doc_url"] == "https://docs/x"
    assert (await client.post("/applications", json={"job_id": job_id})).status_code == 409

    async with SessionLocal() as db:
        state = await db.get(JobState, (me["id"], job_id))
        assert state.status == "applied"  # no longer offered in the daily digest

    assert (await client.delete(f"/applications/{app['id']}")).status_code == 204
    async with SessionLocal() as db:
        assert await db.get(JobState, (me["id"], job_id)) is None  # back in the lists


async def test_manual_create_validation(client):
    assert (await client.post("/applications", json={"company": "X"})).status_code == 422
    r = await client.post(
        "/applications", json={"company": "Acme", "title": "Platform Engineer", "status": "applied"}
    )
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "applied" and body["applied_at"] == str(date.today())
    assert body["source"] == "manual"


async def test_move_records_history_and_orders(client):
    await _clear(client)
    a = (await client.post("/applications", json={"company": "A", "title": "SRE"})).json()
    b = (await client.post("/applications", json={"company": "B", "title": "SRE"})).json()
    c = (await client.post("/applications", json={"company": "C", "title": "SRE"})).json()

    # c to the top of "saved"
    r = await client.post(
        f"/applications/{c['id']}/move", json={"status": "saved", "before_id": a["id"]}
    )
    assert r.json()["position"] < a["position"]

    for st in ("applied", "screening", "interview"):
        r = await client.post(f"/applications/{a['id']}/move", json={"status": st})
        assert r.json()["status"] == st
    detail = (await client.get(f"/applications/{a['id']}")).json()
    assert [e["to_status"] for e in detail["events"]] == [
        "saved",
        "applied",
        "screening",
        "interview",
    ]
    assert detail["applied_at"] == str(date.today())

    bad = await client.post(
        f"/applications/{b['id']}/move", json={"status": "offer", "after_id": c["id"]}
    )
    assert bad.status_code == 400  # neighbour is in another column


async def test_patch_fields(client):
    a = (await client.post("/applications", json={"company": "P", "title": "SRE"})).json()
    r = await client.patch(
        f"/applications/{a['id']}",
        json={
            "next_action": "Follow up with recruiter",
            "next_action_at": str(date.today()),
            "contact_name": "Jane",
            "salary_expectation": 170000,
            "notes": "Referral",
        },
    )
    assert r.status_code == 200 and r.json()["contact_name"] == "Jane"
    due = (await client.get("/applications/reminders")).json()
    assert a["id"] in [x["id"] for x in due]
    assert (
        await client.patch(f"/applications/{a['id']}", json={"resume_id": 10**9})
    ).status_code == 404


async def test_auto_ghosting(client):
    from app.db import SessionLocal
    from app.modules.applications.models import Application
    from app.modules.applications.service import mark_ghosted

    await _clear(client)
    stale = (
        await client.post(
            "/applications", json={"company": "S", "title": "SRE", "status": "applied"}
        )
    ).json()
    planned = (
        await client.post(
            "/applications", json={"company": "T", "title": "SRE", "status": "applied"}
        )
    ).json()
    fresh = (
        await client.post(
            "/applications", json={"company": "F", "title": "SRE", "status": "applied"}
        )
    ).json()
    old = datetime.now(UTC) - timedelta(days=30)
    async with SessionLocal() as db:
        for i in (stale["id"], planned["id"]):
            (await db.get(Application, i)).status_changed_at = old
        (await db.get(Application, planned["id"])).next_action_at = date.today() + timedelta(days=2)
        await db.commit()
        assert await mark_ghosted(db) == 1

    statuses = {a["id"]: a["status"] for a in (await client.get("/applications")).json()}
    assert statuses[stale["id"]] == "ghosted"
    assert statuses[planned["id"]] == "applied"  # has a planned follow-up
    assert statuses[fresh["id"]] == "applied"
    events = (await client.get(f"/applications/{stale['id']}")).json()["events"]
    assert events[-1]["note"].startswith("auto")


async def test_funnel_stats(client):
    await _clear(client)

    made = 0

    async def make(path: list[str], source="manual"):
        nonlocal made
        made += 1  # distinct roles: the tracker refuses the same role twice
        a = (
            await client.post("/applications", json={"company": "Co", "title": f"SRE {made}"})
        ).json()
        for st in path:
            await client.post(f"/applications/{a['id']}/move", json={"status": st})
        return a

    await make(["applied"])
    await make(["applied", "screening"])
    await make(["applied", "screening", "interview", "rejected"])  # still counts as interview
    await make(["applied", "screening", "interview", "offer"])
    await make([])  # saved only: not in the funnel

    s = (await client.get("/applications/stats")).json()
    assert s["total"] == 5 and s["applied"] == 4 and s["responded"] == 3
    assert s["response_rate"] == 0.75 and s["offers"] == 1 and s["rejected"] == 1
    assert [f["count"] for f in s["funnel"]] == [4, 3, 2, 1]
    assert s["funnel"][1]["rate_from_prev"] == 0.75
    assert s["applied_this_week"] == 4
    assert s["weekly"][-1]["applied"] == 4 and len(s["weekly"]) == 12
    assert s["by_source"][0] == {"key": "manual", "applied": 4, "responded": 3, "rate": 0.75}
