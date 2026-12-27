import pytest

pytestmark = pytest.mark.usefixtures("bypass_auth")


async def test_savings(client, monkeypatch):
    from app.config import settings

    body = {"title": " Kaspi Депозит ", "bank": "Kaspi", "rate": 14.5, "target": 5_000_000}
    a = (
        await client.post(
            "/finance/savings", json=body | {"balance": 1_000_000, "day": "2026-11-01"}
        )
    ).json()
    assert (a["title"], a["balance"], a["rate"]) == ("Kaspi Депозит", 1_000_000, 14.5)
    assert a["currency"] == "USD"
    url = f"/finance/savings/{a['id']}"

    a = (await client.post(f"{url}/entries", json={"day": "2026-12-05", "amount": 200_000})).json()
    a = (await client.post(f"{url}/entries", json={"day": "2026-12-10", "amount": -50_000})).json()
    assert a["balance"] == 1_150_000
    too_much = {"day": "2026-12-11", "amount": -2_000_000}
    assert (await client.post(f"{url}/entries", json=too_much)).status_code == 422
    zero = {"day": "2026-12-11", "amount": 0}
    assert (await client.post(f"{url}/entries", json=zero)).status_code == 422

    # interest: the new balance, the difference is kept as an entry
    a = (
        await client.put(f"{url}/balance", json={"balance": 1_163_900.5, "day": "2026-12-28"})
    ).json()
    assert a["balance"] == 1_163_900.5
    assert (a["entries"][0]["amount"], a["entries"][0]["note"]) == (13_900.5, "balance")
    a = (await client.delete(f"{url}/entries/{a['entries'][0]['id']}")).json()
    assert a["balance"] == 1_150_000

    a = (await client.put(url, json={"title": "Kaspi", "rate": None, "currency": "KZT"})).json()
    assert (a["title"], a["rate"], a["target"], a["balance"]) == ("Kaspi", None, None, 1_150_000)
    assert a["currency"] == "KZT"

    with monkeypatch.context() as m:
        m.setattr(settings, "allowed_email", "other@example.com")
        assert (await client.get("/finance/savings")).json() == []
        assert (await client.post(f"{url}/entries", json=zero | {"amount": 1})).status_code == 404

    empty = (
        await client.post("/finance/savings", json={"title": "Pot", "day": "2026-12-28"})
    ).json()
    assert (empty["balance"], empty["entries"]) == (0, [])
    for x in (a, empty):
        assert (await client.delete(f"/finance/savings/{x['id']}")).status_code == 204
