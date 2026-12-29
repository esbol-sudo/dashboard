import pytest

pytestmark = pytest.mark.usefixtures("bypass_auth")


async def test_notes(client, monkeypatch):
    from app.config import settings

    assert (await client.post("/notes", json={"kind": "idea", "title": " "})).status_code == 422
    idea = (await client.post("/notes", json={"kind": "idea", "title": " Telegram bot "})).json()
    assert (idea["title"], idea["color"], idea["pinned"]) == ("Telegram bot", "yellow", False)
    link = {"kind": "link", "url": "https://kubernetes.io/docs", "body": "CKA docs", "pinned": True}
    link = (await client.post("/notes", json=link)).json()
    assert link["color"] == "blue"
    assert [n["id"] for n in (await client.get("/notes")).json()] == [link["id"], idea["id"]]
    assert [n["id"] for n in (await client.get("/notes", params={"q": "kubern"})).json()] == [
        link["id"]
    ]

    url = f"/notes/{idea['id']}"
    body = {"kind": "remember", "title": "Pay rent", "remind_on": "2027-01-05", "done": True}
    n = (await client.put(url, json=body | {"color": "green"})).json()
    assert (n["kind"], n["color"], n["done"], n["remind_on"]) == (
        "remember",
        "green",
        True,
        "2027-01-05",
    )

    with monkeypatch.context() as m:
        m.setattr(settings, "allowed_email", "other@example.com")
        assert (await client.get("/notes")).json() == []
        assert (await client.put(url, json=body)).status_code == 404

    for x in (idea, link):
        assert (await client.delete(f"/notes/{x['id']}")).status_code == 204


async def test_debts(client, monkeypatch):
    from app.config import settings

    d = {"title": " Брату ", "amount": 1_000_000, "due_on": "2027-06-01"}
    d = (await client.post("/finance/debts", json=d)).json()
    assert (d["title"], d["currency"], d["left"], d["paid"]) == ("Брату", "KZT", 1_000_000, 0)
    url = f"/finance/debts/{d['id']}"

    d = (await client.post(f"{url}/payments", json={"day": "2026-12-10", "amount": 400_000})).json()
    assert (d["paid"], d["left"]) == (400_000, 600_000)
    over = {"day": "2026-12-11", "amount": 700_000}
    assert (await client.post(f"{url}/payments", json=over)).status_code == 422
    d = (await client.post(f"{url}/payments", json=over | {"amount": 600_000})).json()
    assert d["left"] == 0

    other = (
        await client.post(
            "/finance/debts", json={"title": "Car", "amount": 5000, "currency": "USD"}
        )
    ).json()
    # open ones first
    assert [x["id"] for x in (await client.get("/finance/debts")).json()] == [other["id"], d["id"]]

    d = (await client.delete(f"{url}/payments/{d['payments'][0]['id']}")).json()
    assert d["left"] == 600_000
    d = (await client.put(url, json={"title": "Брату", "amount": 800_000})).json()
    assert (d["left"], d["due_on"]) == (400_000, None)

    with monkeypatch.context() as m:
        m.setattr(settings, "allowed_email", "other@example.com")
        assert (await client.get("/finance/debts")).json() == []
        assert (await client.delete(url)).status_code == 404

    for x in (d, other):
        assert (await client.delete(f"/finance/debts/{x['id']}")).status_code == 204
