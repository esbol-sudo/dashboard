"""Resume Forge: validator, renderer, Claude wrapper, pipeline (Drive mocked), API."""

import json
from datetime import UTC, datetime
from types import SimpleNamespace

import httpx
import pytest

from app.modules.resumes import google
from app.modules.resumes.render import render_html, render_text
from app.modules.resumes.schemas import MasterResume, Tailored
from app.modules.resumes.tailor import TailorError, TailorResult, _cost, tailor
from app.modules.resumes.validate import numbers, repair, report

MASTER = {
    "basics": {
        "name": "Alex Doe",
        "headline": "Senior DevOps Engineer",
        "email": "alex@example.com",
        "location": "Austin, TX",
        "work_authorization": "U.S. Permanent Resident",
    },
    "summary": "DevOps engineer with 8 years of experience. Cut cloud spend by 25%.",
    "experience": [
        {
            "id": "exp1",
            "title": "Senior DevOps Engineer",
            "company": "PayCo",
            "start": "Oct 2024",
            "end": "Present",
            "bullets": [
                {"id": "exp1.b1", "text": "Reduced AWS costs by 25%, saving $150,000 per year."},
                {
                    "id": "exp1.b2",
                    "text": "Ran multi-region EKS with 99.9% uptime on RKE2 and EC2.",
                },
                {
                    "id": "exp1.b3",
                    "text": "Cut deploy time from 2 hours to 15 minutes with Argo CD.",
                },
            ],
        },
        {
            "id": "exp2",
            "title": "DevOps Engineer",
            "company": "TelCo",
            "start": "2021",
            "end": "2024",
            "bullets": [{"id": "exp2.b1", "text": "Built GitLab CI/CD for 30+ microservices."}],
        },
    ],
    "education": [{"degree": "B.S. Telecom", "school": "Uni", "start": "2014", "end": "2018"}],
    "skills": [
        {"category": "Cloud", "items": ["AWS", "EKS"]},
        {"category": "IaC", "items": ["Terraform", "Ansible"]},
    ],
    "certifications": ["CKA"],
}


def master() -> MasterResume:
    return MasterResume.model_validate(MASTER)


def tailored(**over) -> Tailored:
    base = {
        "headline": "Senior Site Reliability Engineer",
        "summary": "SRE with 8 years of experience; cut cloud spend by 25%.",
        "experience": [
            {
                "experience_id": "exp1",
                "bullets": [
                    {
                        "text": "Ran multi-region Kubernetes (EKS) at 99.9% uptime.",
                        "source_ids": ["exp1.b2"],
                    },
                    {
                        "text": "Saved $150K/year by cutting AWS costs 25%.",
                        "source_ids": ["exp1.b1"],
                    },
                ],
            },
            {
                "experience_id": "exp2",
                "bullets": [{"text": "Built CI/CD for 30+ services.", "source_ids": ["exp2.b1"]}],
            },
        ],
        "skills": [{"category": "Cloud & IaC", "items": ["AWS", "Terraform"]}],
        "job_keywords": ["Kubernetes", "Terraform", "AWS", "Datadog"],
        "missing_keywords": ["Datadog"],
    }
    base.update(over)
    return Tailored.model_validate(base)


# ------------------------------------------------------------------ validator


def test_timed_numbers_catch_unit_swaps():
    from app.modules.resumes.validate import timed_numbers

    assert timed_numbers("8+ years and 15 minutes") == {(8.0, "year"), (15.0, "minute")}


def test_numbers_normalisation():
    assert numbers("$150K and 25%") == numbers("$150,000 and 25 %")
    assert numbers("RKE2 on EC2 and S3") == set()  # names are not metrics
    assert numbers("99.9% uptime, 30+ services") == {99.9, 30.0}


def test_repair_keeps_truthful_output():
    fixed, warnings = repair(tailored(), master())
    assert warnings == []
    assert fixed.experience[0].bullets[1].text.startswith("Saved $150K")


def test_repair_reverts_invented_numbers():
    t = tailored(
        experience=[
            {
                "experience_id": "exp1",
                "bullets": [
                    {"text": "Cut AWS costs by 40%, saving $300K.", "source_ids": ["exp1.b1"]}
                ],
            },
            {"experience_id": "exp2", "bullets": []},
        ]
    )
    fixed, warnings = repair(t, master())
    assert fixed.experience[0].bullets[0].text == MASTER["experience"][0]["bullets"][0]["text"]
    assert any("numbers not in its source" in w for w in warnings)


def test_repair_drops_unsourced_and_unknown():
    t = tailored(
        experience=[
            {
                "experience_id": "exp1",
                "bullets": [
                    {"text": "Led a team of 12.", "source_ids": ["exp9.b9"]},
                    {"text": "Ran EKS at 99.9% uptime.", "source_ids": ["exp1.b2"]},
                ],
            },
            {"experience_id": "ghost", "bullets": []},
        ],
        skills=[{"category": "Cloud", "items": ["AWS", "Azure", "GCP"]}],
        summary="Engineer with 15 years of experience.",
    )
    fixed, warnings = repair(t, master())
    assert [b.text for b in fixed.experience[0].bullets] == ["Ran EKS at 99.9% uptime."]
    assert [e.experience_id for e in fixed.experience] == ["exp1", "exp2"]  # exp2 restored
    assert fixed.skills[0].items == ["AWS"]
    assert fixed.summary == MASTER["summary"]
    assert len(warnings) >= 4


def test_report_coverage():
    fixed, w = repair(tailored(), master())
    r = report(fixed, render_text(master(), fixed), w)
    assert set(r.present) == {"Kubernetes", "Terraform", "AWS"}
    assert r.absent == ["Datadog"] and r.coverage == 0.75
    assert r.missing_from_experience == ["Datadog"]


# ------------------------------------------------------------------ renderer


def test_render_html_is_ats_friendly():
    html = render_html(master(), repair(tailored(), master())[0])
    for section in ("SUMMARY", "EXPERIENCE", "SKILLS", "CERTIFICATIONS", "EDUCATION"):
        assert f">{section}</p>" in html
    assert "<img" not in html
    assert "Senior Site Reliability Engineer" in html and "U.S. Permanent Resident" in html
    m = master()
    m.experience[0].company = "A&B <Corp>"
    assert "A&amp;B &lt;Corp&gt;" in render_html(m, repair(tailored(), m)[0])


# ------------------------------------------------------------------ Claude wrapper


class FakeMessages:
    def __init__(self, response):
        self.response = response
        self.kwargs = None

    async def create(self, **kwargs):
        self.kwargs = kwargs
        return self.response


def fake_client(stop_reason="end_turn", payload=None):
    text = json.dumps(payload or tailored().model_dump())
    response = SimpleNamespace(
        stop_reason=stop_reason,
        content=[SimpleNamespace(type="thinking"), SimpleNamespace(type="text", text=text)],
        usage=SimpleNamespace(
            input_tokens=1000,
            output_tokens=2000,
            cache_read_input_tokens=5000,
            cache_creation_input_tokens=0,
        ),
        model="claude-opus-5-5",
    )
    msgs = FakeMessages(response)
    return SimpleNamespace(beta=SimpleNamespace(messages=msgs)), msgs


async def test_tailor_request_shape_and_cost():
    client, msgs = fake_client()
    r = await tailor(master(), "SRE", "Co", "Remote", "We need Kubernetes", client=client)
    assert r.tailored.headline == "Senior Site Reliability Engineer"
    kw = msgs.kwargs
    assert kw["output_config"]["format"]["type"] == "json_schema"
    assert kw["fallbacks"] == "default" and "server-side-fallback-2026-07-01" in kw["betas"]
    assert "MASTER RESUME" in kw["system"] and "Alex Doe" in kw["system"]  # cacheable prefix
    assert "We need Kubernetes" in kw["messages"][0]["content"]
    # 1000*4 + 2000*20 + 5000*0.2 per 1M
    assert r.cost_usd == pytest.approx(0.045)
    assert _cost("claude-haiku-5-5", {"input_tokens": 1_000_000}) == 0.1


@pytest.mark.parametrize(("stop", "msg"), [("refusal", "declined"), ("max_tokens", "cut off")])
async def test_tailor_bad_stop_reasons(stop, msg):
    client, _ = fake_client(stop_reason=stop)
    with pytest.raises(TailorError, match=msg):
        await tailor(master(), "SRE", "Co", None, "desc", client=client)


# ------------------------------------------------------------------ pipeline + API

pytestmark_api = pytest.mark.usefixtures("bypass_auth")


async def _job(db) -> int:
    from app.modules.jobs.models import Job

    job = Job(
        source="test",
        external_id=f"resume-{datetime.now(UTC).timestamp()}",
        dedup_key="x",
        company="Reddit",
        title="Senior SRE",
        url="https://example.com/j",
        location="Remote, US",
        workplace="remote",
        description="Kubernetes, Terraform, AWS, Datadog",
    )
    db.add(job)
    await db.commit()
    return job.id


def drive_transport(calls: list[str]) -> httpx.MockTransport:
    def handler(req: httpx.Request) -> httpx.Response:
        calls.append(f"{req.method} {req.url.path}")
        if req.url.host == "oauth2.googleapis.com":
            return httpx.Response(200, json={"access_token": "at", "expires_in": 3600})
        if req.url.host == "docs.googleapis.com" and req.method == "GET":
            col = {"widthType": "FIXED_WIDTH", "width": {"magnitude": 234, "unit": "PT"}}
            table = {"columns": 2, "tableStyle": {"tableColumnProperties": [col, col]}}
            return httpx.Response(
                200, json={"body": {"content": [{"startIndex": 5, "table": table}]}}
            )
        if req.url.host == "docs.googleapis.com":
            calls.append(req.content.decode())
            return httpx.Response(200, json={"replies": [{}]})
        if req.url.path == "/drive/v3/files" and req.method == "POST":
            return httpx.Response(200, json={"id": "folder1"})
        if req.url.path.endswith("/export"):
            return httpx.Response(200, content=b"%PDF-1.4 fake")
        if req.url.path == "/upload/drive/v3/files":
            body = req.content.decode(errors="ignore")
            fid = "pdf1" if "application/pdf" in body.split("\r\n\r\n")[1] else "doc1"
            return httpx.Response(200, json={"id": fid, "webViewLink": f"https://docs/{fid}"})
        return httpx.Response(404)

    return httpx.MockTransport(handler)


@pytest.mark.usefixtures("bypass_auth")
async def test_generate_pipeline_with_drive(client):
    from app.db import SessionLocal
    from app.modules.resumes.models import GoogleAccount, TailoredResume
    from app.modules.resumes.service import generate

    assert (await client.put("/resumes/master", json=MASTER)).status_code == 200
    me = (await client.get("/auth/me")).json()

    async with SessionLocal() as db:
        job_id = await _job(db)
        acc = await db.get(GoogleAccount, me["id"])
        if acc is None:
            db.add(
                GoogleAccount(
                    user_id=me["id"], email="a@b.c", refresh_token_enc=google.encrypt("rt")
                )
            )
        row = TailoredResume(user_id=me["id"], job_id=job_id, status="queued")
        db.add(row)
        await db.commit()

        async def fake_tailor(*args, **kw):
            return TailorResult(tailored(), {"input_tokens": 1}, 0.05, "claude-opus-5-5")

        calls: list[str] = []
        async with httpx.AsyncClient(transport=drive_transport(calls)) as http:
            done = await generate(db, row.id, tailor_fn=fake_tailor, http=http)

        assert done.status == "done", done.error
        assert done.doc_url == "https://docs/doc1" and done.pdf_url == "https://docs/pdf1"
        assert done.report["coverage"] == 0.75 and done.cost_usd == 0.05
        assert "POST /upload/drive/v3/files" in calls and any("/export" in c for c in calls)
        # page margins are set through the Docs API before the PDF export
        margins = calls.index("POST /v1/documents/doc1:batchUpdate")
        assert margins < next(i for i, c in enumerate(calls) if "/export" in c)
        body = json.loads(calls[margins + 1])
        widths = [
            r["updateTableColumnProperties"]["tableColumnProperties"]["width"]["magnitude"]
            for r in body["requests"]
            if "updateTableColumnProperties" in r
        ]
        assert widths == [262.8, 262.8]  # (612 - 2 * 0.6in) split like the original
        await db.delete(await db.get(GoogleAccount, me["id"]))
        await db.commit()

    detail = (await client.get(f"/resumes/{done.id}")).json()
    assert detail["job_company"] == "Reddit" and "SUMMARY" in detail["html"]


@pytest.mark.usefixtures("bypass_auth")
async def test_drive_failure_keeps_resume_and_retry_skips_llm(client):
    from app.db import SessionLocal
    from app.modules.resumes.models import GoogleAccount, TailoredResume
    from app.modules.resumes.service import generate

    await client.put("/resumes/master", json=MASTER)
    me = (await client.get("/auth/me")).json()
    llm_calls = 0

    async def fake_tailor(*args, **kw):
        nonlocal llm_calls
        llm_calls += 1
        return TailorResult(tailored(), {}, 0.05, "claude-opus-5-5")

    async with SessionLocal() as db:
        job_id = await _job(db)
        db.add(
            GoogleAccount(user_id=me["id"], email="a@b.c", refresh_token_enc=google.encrypt("rt"))
        )
        row = TailoredResume(user_id=me["id"], job_id=job_id)
        db.add(row)
        await db.commit()

        revoked = httpx.MockTransport(
            lambda r: httpx.Response(400, text='{"error":"invalid_grant"}')
        )
        async with httpx.AsyncClient(transport=revoked) as http:
            r1 = await generate(db, row.id, tailor_fn=fake_tailor, http=http)
        assert r1.status == "done" and "reconnect" in r1.error and r1.html

        async with httpx.AsyncClient(transport=drive_transport([])) as http:
            r2 = await generate(db, row.id, tailor_fn=fake_tailor, http=http)
        assert r2.doc_url and llm_calls == 1  # LLM not re-billed on retry
        await db.delete(await db.get(GoogleAccount, me["id"]))
        await db.commit()


@pytest.mark.usefixtures("bypass_auth")
async def test_master_validation_and_generate_api(client):
    bad = json.loads(json.dumps(MASTER))
    bad["experience"][1]["bullets"][0]["id"] = "exp1.b1"
    assert (await client.put("/resumes/master", json=bad)).status_code == 422

    assert (await client.put("/resumes/master", json=MASTER)).status_code == 200
    got = (await client.get("/resumes/master")).json()
    assert got["basics"]["name"] == "Alex Doe"

    from app.db import SessionLocal

    async with SessionLocal() as db:
        job_id = await _job(db)
    r = await client.post("/resumes/generate", json={"job_id": job_id})
    assert r.status_code == 202 and r.json()["status"] == "queued"
    assert (await client.post("/resumes/generate", json={"job_id": 10**9})).status_code == 404
    listed = (await client.get("/resumes", params={"job_id": job_id})).json()
    assert listed[0]["job_title"] == "Senior SRE"
    rid = listed[0]["id"]
    assert (await client.post(f"/resumes/{rid}/retry")).status_code == 409  # still queued
    async with SessionLocal() as db:
        from app.modules.resumes.models import TailoredResume

        (await db.get(TailoredResume, rid)).status = "error"
        await db.commit()
    r = await client.post(f"/resumes/{rid}/retry")
    assert r.status_code == 202 and r.json()["status"] == "queued"

    cfg = (await client.get("/resumes/config")).json()
    assert cfg["model"] and cfg["llm_configured"] is False
    status = (await client.get("/google/status")).json()
    assert status == {
        "configured": False,
        "connected": False,
        "email": None,
        "folder_url": None,
        "calendar": False,
    }


def test_token_encryption_roundtrip():
    blob = google.encrypt("secret-refresh-token")
    assert "secret" not in blob and google.decrypt(blob) == "secret-refresh-token"
