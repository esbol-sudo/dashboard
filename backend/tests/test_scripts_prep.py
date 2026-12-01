import pytest

from app.modules.prep.bank import load_bank, parse
from app.modules.scripts.defaults import DEFAULT_SCRIPTS

pytestmark = pytest.mark.usefixtures("bypass_auth")


def test_bank_parses_every_category():
    bank = load_bank()
    assert len(bank) == 12
    ids = [q.id for c in bank for q in c.questions]
    assert len(ids) == len(set(ids))
    assert all(len(i) <= 200 for i in ids)
    for c in bank:
        assert len(c.questions) >= 5, c.id
        assert all(q.answer for q in c.questions), c.id


def test_parse_format():
    cat = parse("03-demo", "# Demo\n\nintro\n\n## What is X?\n\nAnswer **one**.\n\n## Why Y?\nB\n")
    assert cat.id == "demo" and cat.title == "Demo"
    assert [q.id for q in cat.questions] == ["demo/what-is-x", "demo/why-y"]
    assert cat.questions[0].answer == "Answer **one**."


def test_default_scripts_have_no_personal_data():
    text = " ".join(t + b for _, t, b in DEFAULT_SCRIPTS).lower()
    for marker in ("@gmail", "austin", "permanent resident", "+1 "):
        assert marker not in text


async def test_scripts_seed_and_crud(client):
    rows = (await client.get("/scripts")).json()
    assert len(rows) == len(DEFAULT_SCRIPTS)
    assert {r["category"] for r in rows} == {
        "recruiter",
        "application",
        "screening",
        "hiring_manager",
        "technical",
        "behavioral",
        "final",
        "offer",
    }
    # seeding happens once
    assert len((await client.get("/scripts")).json()) == len(DEFAULT_SCRIPTS)

    r = await client.post(
        "/scripts", json={"category": "recruiter", "title": "Mine", "body": "Hi {{company}}"}
    )
    assert r.status_code == 201
    sid = r.json()["id"]
    assert r.json()["position"] == len(DEFAULT_SCRIPTS)
    r = await client.patch(f"/scripts/{sid}", json={"title": "Mine 2"})
    assert r.json()["title"] == "Mine 2" and r.json()["body"] == "Hi {{company}}"
    assert (
        await client.post("/scripts", json={"category": "x", "title": "a", "body": "b"})
    ).status_code == 422

    assert (await client.delete(f"/scripts/{sid}")).status_code == 204
    assert (await client.patch(f"/scripts/{sid}", json={"title": "x"})).status_code == 404


async def test_prep_progress(client):
    bank = (await client.get("/prep")).json()
    assert len(bank) == 12
    qid = bank[0]["questions"][0]["id"]
    assert bank[0]["questions"][0]["status"] is None

    assert (
        await client.put("/prep/progress", json={"question_id": qid, "status": "review"})
    ).status_code == 204
    assert (
        await client.put("/prep/progress", json={"question_id": qid, "status": "known"})
    ).status_code == 204
    bank = (await client.get("/prep")).json()
    assert bank[0]["questions"][0]["status"] == "known"

    await client.put("/prep/progress", json={"question_id": qid, "status": None})
    assert (await client.get("/prep")).json()[0]["questions"][0]["status"] is None
    r = await client.put("/prep/progress", json={"question_id": "nope/x", "status": "known"})
    assert r.status_code == 404
