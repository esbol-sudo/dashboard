import pytest

from app.modules.resumes.render import master_as_tailored, render_html, render_text
from app.modules.resumes.schemas import MasterResume, ResumeStyle
from tests.test_resumes import MASTER

pytestmark = pytest.mark.usefixtures("bypass_auth")


def test_every_template_renders_ats_safe():
    m = MasterResume.model_validate(MASTER)
    t = master_as_tailored(m)
    for template in ("classic", "modern", "compact", "executive"):
        html = render_html(m, t, ResumeStyle(template=template, accent="#1f4e79"))
        assert "<img" not in html and "<h2" not in html
        # only one-cell tables (the heading rules): still a single column for ATS
        rows = html.split("<tr>")[1:]
        assert rows and all(r.split("</tr>")[0].count("<td") == 1 for r in rows)
        assert "SUMMARY" in html or "Summary" in html
        assert m.basics.name.upper() in html.upper() and "EXPERIENCE" in html.upper()
    # all master bullets and skills appear in the master preview
    text = render_text(m, t)
    for e in m.experience:
        for b in e.bullets:
            assert b.text in text


def test_alignment_font_and_accent_applied():
    m = MasterResume.model_validate(MASTER)
    style = ResumeStyle(
        template="modern",
        font="Georgia",
        header_align="center",
        text_align="justify",
        accent="#0f766e",
        font_size=11,
    )
    html = render_html(m, master_as_tailored(m), style)
    assert "text-align:center" in html and "text-align:justify" in html
    assert "Georgia" in html and "#0f766e" in html and "font-size:11pt" in html
    with pytest.raises(ValueError):
        ResumeStyle(accent="red")


async def test_style_endpoints_and_preview(client):
    r = await client.post(
        "/resumes/master/preview", json={"master": MASTER, "style": {"template": "executive"}}
    )
    html = r.json()["html"]
    assert r.status_code == 200 and "letter-spacing:2pt" in html
    assert MASTER["basics"]["name"].upper() in html  # Docs ignores text-transform

    assert (await client.put("/resumes/master", json=MASTER)).status_code == 200
    assert (await client.get("/resumes/style")).json()["template"] == "classic"
    style = {"template": "compact", "font": "Calibri", "header_align": "center"}
    r = await client.put("/resumes/style", json=style)
    assert r.status_code == 200
    got = (await client.get("/resumes/style")).json()
    assert got["template"] == "compact" and got["font"] == "Calibri" and got["text_align"] == "left"
    assert (await client.put("/resumes/style", json={"font": "Comic Sans"})).status_code == 422
    await client.put("/resumes/style", json={})


async def test_restyle_needs_content(client):
    from app.db import SessionLocal
    from app.modules.resumes.models import TailoredResume

    assert (await client.put("/resumes/master", json=MASTER)).status_code == 200
    me = (await client.get("/auth/me")).json()
    async with SessionLocal() as db:
        row = TailoredResume(user_id=me["id"], status="error")
        db.add(row)
        await db.commit()
        rid = row.id
    assert (await client.post(f"/resumes/{rid}/restyle")).status_code == 409

    m = MasterResume.model_validate(MASTER)
    async with SessionLocal() as db:
        row = await db.get(TailoredResume, rid)
        row.content = master_as_tailored(m).model_dump()
        row.status = "done"
        await db.commit()
    await client.put("/resumes/style", json={"template": "modern", "accent": "#123456"})
    r = await client.post(f"/resumes/{rid}/restyle")
    assert r.status_code == 202 and r.json()["status"] == "queued"
    detail = (await client.get(f"/resumes/{rid}")).json()
    assert "#123456" in detail["html"]
    await client.delete(f"/resumes/{rid}")
    await client.put("/resumes/style", json={})


def test_professional_template_layout_and_ats_text():
    import re

    m = MasterResume.model_validate(MASTER)
    style = ResumeStyle(template="professional", text_align="justify")
    html = render_html(m, master_as_tailored(m), style)
    # two-column header: identity left, contacts right with icons
    assert html.count("<table") >= 2 and "border-left:1.5px solid" in html
    assert "data:image/png;base64," in html and 'alt=""' in html
    # reading order stays natural once tags are stripped (what an ATS sees)
    text = re.sub(r"<[^>]+>", " ", html)
    order = [m.basics.name, m.basics.headline, m.basics.email, "SUMMARY", "WORK EXPERIENCE"]
    pos = [text.find(x) for x in order]
    assert all(p >= 0 for p in pos) and pos == sorted(pos)
    e = m.experience[0]
    assert text.find(e.title) < text.find(e.company) < text.find(e.start)
    # icons can be turned off
    plain = render_html(m, master_as_tailored(m), ResumeStyle(template="professional", icons=False))
    assert "<img" not in plain


def test_contact_display_and_education():
    from app.modules.resumes.render import display_phone, display_url

    assert display_url("https://www.linkedin.com/in/kmakhayev/") == "linkedin.com/in/kmakhayev"
    assert display_phone("3314448451") == "+1 (331) 444-8451"
    assert display_phone("+1 331-444-8451") == "+1 (331) 444-8451"
    assert display_phone("+7 701 123 4567") == "+7 701 123 4567"

    data = {
        **MASTER,
        "basics": {**MASTER["basics"], "linkedin": "https://www.linkedin.com/in/x/"},
        "education": [
            {
                "degree": "B.S. Telecom",
                "school": "Uni",
                "location": "Astana",
                "start": "2014",
                "end": "2018",
            }
        ],
        "skills": [{"category": "Empty", "items": []}, *MASTER["skills"]],
    }
    m = MasterResume.model_validate(data)
    for template in ("classic", "professional"):
        html = render_html(m, master_as_tailored(m), ResumeStyle(template=template))
        assert "linkedin.com/in/x" in html and "https://www.linkedin" not in html
        assert "Uni, Astana" in html and "2014 - 2018" in html
        assert "Empty:" not in html


def test_page_margins_from_html():
    from app.modules.resumes.render import page_margins_pt

    assert page_margins_pt("<style>@page{margin:0.5in 0.6in}</style>") == (36, 43.2, 36, 43.2)
    assert page_margins_pt("<style>@page{margin:0.6in}</style>") == (43.2,) * 4
    m = MasterResume.model_validate(MASTER)
    for template in ("classic", "compact", "professional"):
        html = render_html(m, master_as_tailored(m), ResumeStyle(template=template))
        assert all(25 <= v <= 60 for v in page_margins_pt(html))
