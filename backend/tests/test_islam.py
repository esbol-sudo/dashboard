import asyncio

import pytest

from app.modules.islam.data import AYAHS, RAMADAN

pytestmark = pytest.mark.usefixtures("bypass_auth")


async def test_dhikr_counts(client):
    assert (
        await client.post("/islam/dhikrs", json={"title": "SubhanAllah", "target": 33})
    ).status_code == 204
    q = {"today": "2027-02-10"}
    d = (await client.get("/islam/dhikrs", params=q)).json()[-1]
    url = f"/islam/dhikrs/{d['id']}/count"
    await client.post(url, json={"day": "2027-02-03", "delta": 5})  # 8th day back: not this week
    await client.post(url, json={"day": "2027-02-04", "delta": 10})
    # quick taps in parallel all count
    await asyncio.gather(
        *(client.post(url, json={"day": "2027-02-10", "delta": 1}) for _ in range(5))
    )
    d = (await client.get("/islam/dhikrs", params=q)).json()[-1]
    assert (d["today"], d["week"], d["total"]) == (5, 15, 20)
    r = await client.post(url, json={"day": "2027-02-10", "delta": -50})
    assert r.json()["count"] == 0
    assert (await client.delete(f"/islam/dhikrs/{d['id']}")).status_code == 204


async def test_quran_reading(client):
    assert len(AYAHS) == 114
    assert sum(AYAHS) == 6236
    body = {"day": "2027-02-10", "from_surah": 1, "from_ayah": 1, "to_surah": 2, "to_ayah": 5}
    r = await client.post("/islam/quran/readings", json=body)
    assert r.json()["ayahs"] == 12
    for bad in ({"to_ayah": 287}, {"from_ayah": 0}, {"to_surah": 1, "to_ayah": 1, "from_ayah": 2}):
        assert (await client.post("/islam/quran/readings", json=body | bad)).status_code == 422
    later = body | {"day": "2027-02-11", "from_surah": 2, "from_ayah": 6, "to_ayah": 20}
    await client.post("/islam/quran/readings", json=later)
    latest = (await client.get("/islam/quran/readings")).json()[0]
    assert (latest["to_surah"], latest["to_ayah"], latest["ayahs"]) == (2, 20, 15)


async def test_saved_ayahs(client):
    a = (
        await client.post("/islam/quran/ayahs", json={"surah": 2, "ayah": 255, "note": " x "})
    ).json()
    assert a["status"] == "saved"
    assert a["note"] == "x"
    url = f"/islam/quran/ayahs/{a['id']}"
    body = {"surah": 2, "ayah": 255, "status": "memorized"}
    assert (await client.put(url, json=body)).json()["status"] == "memorized"
    assert (await client.put(url, json=body | {"surah": 1})).status_code == 422
    assert (await client.delete(url)).status_code == 204


async def test_ramadan(client):
    start, days = RAMADAN[1448]
    assert (str(start), days) == ("2027-02-08", 29)
    url = "/islam/ramadan/periods/1448"
    r = await client.put(url, json={"start": "2027-02-09", "days": 30})
    assert r.status_code == 204
    assert (await client.put(url, json={"start": "2027-03-09", "days": 30})).status_code == 422

    day = "/islam/ramadan/days/2027-02-09"
    await client.put(day, json={"fasted": True, "text": "First day"})
    await client.put(day, json={"fasted": False, "taraweeh": True, "text": "First day"})
    out = (await client.get("/islam/ramadan")).json()
    p = next(x for x in out["periods"] if x["year"] == 1448)
    assert p == {"year": 1448, "start": "2027-02-09", "days": 30, "adjusted": True}
    assert out["diary"] == [
        {"day": "2027-02-09", "fasted": False, "taraweeh": True, "text": "First day"}
    ]


async def test_hadiths(client, monkeypatch):
    from app.config import settings

    assert (await client.post("/islam/hadiths", json={"text": "  "})).status_code == 422
    h = (await client.post("/islam/hadiths", json={"text": "Text", "source": "Bukhari 1"})).json()
    url = f"/islam/hadiths/{h['id']}"
    r = await client.put(url, json={"text": "Text", "learned": True})
    assert r.json()["learned"] is True
    assert r.json()["source"] is None
    monkeypatch.setattr(settings, "allowed_email", "other@example.com")
    assert (await client.get("/islam/hadiths")).json() == []
    assert (await client.delete(url)).status_code == 404
