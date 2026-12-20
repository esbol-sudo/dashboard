import pytest

pytestmark = pytest.mark.usefixtures("bypass_auth")


async def _study(client):
    return (await client.get("/education/study")).json()


async def test_goals_and_time(client, monkeypatch):
    from app.config import settings

    assert (await client.post("/education/goals", json={"title": " "})).status_code == 422
    aws = (await client.post("/education/goals", json={"title": "AWS"})).json()
    body = {"title": "CKA", "exam_on": "2027-03-01", "target_hours": 60, "color": "orange"}
    cka = (await client.post("/education/goals", json=body)).json()
    assert [g["title"] for g in (await _study(client))["goals"]] == ["CKA", "AWS"]

    entry = {"goal_id": cka["id"], "day": "2026-12-20", "minutes": 90, "note": " pods "}
    s = (await client.post("/education/sessions", json=entry)).json()
    assert s["note"] == "pods"
    assert (
        await client.post("/education/sessions", json=entry | {"minutes": 0})
    ).status_code == 422
    url = f"/education/sessions/{s['id']}"
    r = await client.put(url, json=entry | {"goal_id": aws["id"], "minutes": 30})
    assert (r.json()["goal_id"], r.json()["minutes"]) == (aws["id"], 30)

    with monkeypatch.context() as m:
        m.setattr(settings, "allowed_email", "other@example.com")
        assert await _study(client) == {"goals": [], "sessions": [], "timer": None}
        assert (await client.delete(url)).status_code == 404
        assert (await client.post("/education/sessions", json=entry)).status_code == 404

    passed = await client.put(
        f"/education/goals/{cka['id']}", json=body | {"passed_on": "2027-03-01"}
    )
    assert passed.json()["passed_on"] == "2027-03-01"
    # a goal takes its time with it
    assert (await client.delete(f"/education/goals/{aws['id']}")).status_code == 204
    assert (await _study(client))["sessions"] == []
    await client.delete(f"/education/goals/{cka['id']}")


async def test_timer(client):
    g = (await client.post("/education/goals", json={"title": "CKA"})).json()
    body = {"goal_id": g["id"]}
    assert (await client.put("/education/timer", json=body)).status_code == 200
    assert (await client.put("/education/timer", json=body)).status_code == 409
    assert (await _study(client))["timer"]["goal_id"] == g["id"]
    entry = body | {"day": "2026-12-20", "minutes": 25}
    await client.post("/education/sessions", json=entry)
    assert (await _study(client))["timer"]
    await client.post("/education/sessions", params={"stop_timer": True}, json=entry)
    out = await _study(client)
    assert out["timer"] is None and len(out["sessions"]) == 2
    await client.put("/education/timer", json=body)
    assert (await client.delete("/education/timer")).status_code == 204
    assert (await _study(client))["timer"] is None
    await client.delete(f"/education/goals/{g['id']}")
