import pytest

pytestmark = pytest.mark.usefixtures("bypass_auth")


async def test_library(client, monkeypatch):
    from app.config import settings

    assert (await client.post("/library", json={"title": "  "})).status_code == 422
    assert (await client.post("/library", json={"title": "X", "rating": 6})).status_code == 422
    book = {
        "kind": "book",
        "title": " Atomic Habits ",
        "creator": "James Clear",
        "rating": 5,
        "review": "Short and practical.",
        "takeaways": "- 1% better every day",
        "finished_on": "2026-12-20",
    }
    book = (await client.post("/library", json=book)).json()
    assert (book["title"], book["status"], book["rating"]) == ("Atomic Habits", "done", 5)
    film = {"kind": "film", "title": "Interstellar", "finished_on": "2026-12-30", "creator": " "}
    film = (await client.post("/library", json=film)).json()
    assert film["creator"] is None
    video = {
        "kind": "video",
        "title": "K8s in 100s",
        "url": "https://youtu.be/abc",
        "status": "want",
    }
    video = (await client.post("/library", json=video)).json()

    ids = [x["id"] for x in (await client.get("/library")).json()]
    assert ids == [film["id"], book["id"], video["id"]]
    books = (await client.get("/library", params={"kind": "book"})).json()
    assert [x["id"] for x in books] == [book["id"]]
    found = (await client.get("/library", params={"q": "1% better"})).json()
    assert [x["id"] for x in found] == [book["id"]]

    url = f"/library/{video['id']}"
    done = {"kind": "video", "title": "K8s in 100s", "status": "done", "rating": 4}
    v = (await client.put(url, json=done)).json()
    assert (v["status"], v["rating"], v["url"]) == ("done", 4, None)

    with monkeypatch.context() as m:
        m.setattr(settings, "allowed_email", "other@example.com")
        assert (await client.get("/library")).json() == []
        assert (await client.put(url, json=done)).status_code == 404

    for x in (book, film, video):
        assert (await client.delete(f"/library/{x['id']}")).status_code == 204
