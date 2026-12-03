from types import SimpleNamespace

import pytest

from app.modules.interviews import ai
from app.modules.interviews import service as svc

pytestmark = pytest.mark.usefixtures("bypass_auth")


@pytest.fixture
def fake_ai(monkeypatch):
    calls: list[tuple[str, object]] = []

    async def brief(company, role, job_url, jd, notes):
        calls.append(("brief", company))
        return ai.AIResult("## What they do\nRockets.", [{"url": "https://x.com", "title": "X"}])

    async def prep(ctx):
        calls.append(("prep", ctx))
        return ai.AIResult("## Likely questions\n**Why us?**")

    monkeypatch.setattr(ai, "company_brief", brief)
    monkeypatch.setattr(ai, "stage_prep", prep)

    deferred: list[tuple[str, int]] = []

    async def defer(kind, obj_id):
        deferred.append((kind, obj_id))

    from app.modules.interviews import router

    monkeypatch.setattr(router, "_defer", defer)
    return SimpleNamespace(calls=calls, deferred=deferred)


async def _run_deferred(fake_ai):
    from app.db import SessionLocal

    async with SessionLocal() as db:
        for kind, obj_id in fake_ai.deferred:
            await svc.run(db, kind, obj_id)  # type: ignore[arg-type]
    fake_ai.deferred.clear()


async def test_process_rounds_and_ai(client, fake_ai):
    r = await client.post("/interviews", json={"company": "Acme", "role": "Senior DevOps"})
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["stage"] == "screening" and p["brief_status"] == "running"
    assert fake_ai.deferred == [("brief", p["id"])]
    await _run_deferred(fake_ai)

    p = (await client.get(f"/interviews/{p['id']}")).json()
    assert p["brief_status"] == "done" and p["brief"].startswith("## What they do")
    assert p["brief_sources"] == [{"url": "https://x.com", "title": "X"}]

    # background feeds the prep
    await client.put("/interviews/profile", json={"background": "10y AWS, EKS, Terraform"})
    assert (await client.get("/interviews/profile")).json()["background"].startswith("10y")

    r = await client.post(
        f"/interviews/{p['id']}/rounds",
        json={"stage": "screening", "title": "Recruiter call", "notes": "went well"},
    )
    screen_id = r.json()["rounds"][0]["id"]
    await client.patch(f"/interviews/rounds/{screen_id}", json={"result": "passed"})

    # a later-stage round moves the process forward, and prep runs
    r = await client.post(
        f"/interviews/{p['id']}/rounds?prep=true",
        json={"stage": "technical", "title": "System design", "duration_min": 60},
    )
    body = r.json()
    assert body["stage"] == "technical"
    tech = next(x for x in body["rounds"] if x["title"] == "System design")
    assert tech["prep_status"] == "running"
    await _run_deferred(fake_ai)

    ctx = fake_ai.calls[-1][1]
    assert ctx.background.startswith("10y") and ctx.brief.startswith("## What they do")
    assert ctx.previous == ["- Recruiter call (passed): went well"]

    p = (await client.get(f"/interviews/{p['id']}")).json()
    tech = next(x for x in p["rounds"] if x["id"] == tech["id"])
    assert tech["prep_status"] == "done" and "Why us?" in tech["prep"]

    # an earlier-stage round does not move it back
    await client.post(
        f"/interviews/{p['id']}/rounds", json={"stage": "hiring_manager", "title": "HM"}
    )
    assert (await client.get(f"/interviews/{p['id']}")).json()["stage"] == "technical"

    r = await client.patch(f"/interviews/{p['id']}", json={"outcome": "rejected", "notes": "n"})
    assert r.json()["outcome"] == "rejected"

    assert len((await client.get("/interviews")).json()) == 1
    assert (await client.delete(f"/interviews/{p['id']}")).status_code == 204
    assert (await client.get("/interviews")).json() == []


async def test_ai_errors_are_stored(client, fake_ai, monkeypatch):
    async def boom(*a, **k):
        raise ai.AIError("ANTHROPIC_API_KEY is not set in .env")

    monkeypatch.setattr(ai, "company_brief", boom)
    p = (await client.post("/interviews", json={"company": "B", "role": "SRE"})).json()
    await _run_deferred(fake_ai)
    p = (await client.get(f"/interviews/{p['id']}")).json()
    assert p["brief_status"] == "error" and "ANTHROPIC" in p["brief_error"]
    await client.delete(f"/interviews/{p['id']}")


async def test_no_research_and_404(client, fake_ai):
    p = (await client.post("/interviews?research=false", json={"company": "C", "role": "R"})).json()
    assert p["brief_status"] == "idle" and fake_ai.deferred == []
    assert (await client.get("/interviews/999999")).status_code == 404
    assert (await client.patch("/interviews/rounds/999999", json={})).status_code == 404
    await client.delete(f"/interviews/{p['id']}")


def test_sources_and_cleanup():
    seen: dict = {}
    block = SimpleNamespace(
        type="web_search_tool_result",
        content=[SimpleNamespace(url="https://a", title="A"), SimpleNamespace(url="https://a")],
    )
    ai._sources([block, SimpleNamespace(type="text")], seen)
    assert list(seen.values()) == [{"url": "https://a", "title": "A"}]
