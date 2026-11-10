"""Render a tailored resume as ATS-friendly HTML (and plain text for keyword checks).

ATS rules applied: one column, no tables/images/icons, standard section headings,
contact info in the body (not a header/footer), real bullet lists, common font.
Google Drive converts this HTML into a native Google Doc.
"""

from html import escape

from app.modules.resumes.schemas import MasterResume, Tailored

FONT = "Arial, Helvetica, sans-serif"


def _contact(master: MasterResume) -> list[str]:
    b = master.basics
    return [x for x in (b.location, b.phone, b.email, b.linkedin, b.github) if x]


def render_html(master: MasterResume, t: Tailored) -> str:
    b = master.basics
    exp = {e.id: e for e in master.experience}
    h2 = (
        f'style="font-family:{FONT};font-size:12pt;font-weight:bold;margin:12pt 0 4pt 0;'
        'border-bottom:1px solid #000;text-transform:uppercase"'
    )
    p = f'style="font-family:{FONT};font-size:10.5pt;margin:0 0 4pt 0"'
    li = f'style="font-family:{FONT};font-size:10.5pt;margin:0 0 2pt 0"'

    parts = [
        "<!doctype html><html><head><meta charset='utf-8'>",
        f"<title>{escape(b.name)} - Resume</title>",
        "<style>@page{margin:0.6in}</style></head><body>",
        f'<p style="font-family:{FONT};font-size:18pt;font-weight:bold;margin:0">'
        f"{escape(b.name)}</p>",
        f'<p style="font-family:{FONT};font-size:12pt;margin:0 0 2pt 0">{escape(t.headline)}</p>',
        f"<p {p}>{escape(' | '.join(_contact(master)))}</p>",
    ]
    if b.work_authorization:
        parts.append(f"<p {p}>{escape(b.work_authorization)}</p>")

    parts += [f"<h2 {h2}>Summary</h2>", f"<p {p}>{escape(t.summary)}</p>"]

    parts.append(f"<h2 {h2}>Experience</h2>")
    for te in t.experience:
        e = exp[te.experience_id]
        where = f"{e.company}" + (f", {e.location}" if e.location else "")
        parts.append(
            f'<p style="font-family:{FONT};font-size:11pt;margin:8pt 0 0 0">'
            f"<b>{escape(e.title)}</b> | {escape(where)} | {escape(e.start)} – {escape(e.end)}</p>"
        )
        if te.bullets:
            parts.append('<ul style="margin:2pt 0 0 0">')
            parts += [f"<li {li}>{escape(x.text)}</li>" for x in te.bullets]
            parts.append("</ul>")

    if t.skills:
        parts.append(f"<h2 {h2}>Skills</h2>")
        parts += [
            f"<p {p}><b>{escape(g.category)}:</b> {escape(', '.join(g.items))}</p>"
            for g in t.skills
        ]

    if master.certifications:
        parts.append(f"<h2 {h2}>Certifications</h2><ul style='margin:2pt 0 0 0'>")
        parts += [f"<li {li}>{escape(c)}</li>" for c in master.certifications]
        parts.append("</ul>")

    if master.education:
        parts.append(f"<h2 {h2}>Education</h2>")
        for ed in master.education:
            years = " – ".join(x for x in (ed.start, ed.end) if x)
            parts.append(
                f"<p {p}><b>{escape(ed.degree)}</b> | {escape(ed.school)}"
                + (f" | {escape(years)}" if years else "")
                + "</p>"
            )

    parts.append("</body></html>")
    return "\n".join(parts)


def render_text(master: MasterResume, t: Tailored) -> str:
    """Plain-text twin of the HTML, used for keyword coverage and word count."""
    exp = {e.id: e for e in master.experience}
    lines = [master.basics.name, t.headline, *_contact(master), "SUMMARY", t.summary, "EXPERIENCE"]
    for te in t.experience:
        e = exp[te.experience_id]
        lines.append(f"{e.title} | {e.company} | {e.start} - {e.end}")
        lines += [f"- {b.text}" for b in te.bullets]
    lines.append("SKILLS")
    lines += [f"{g.category}: {', '.join(g.items)}" for g in t.skills]
    lines += ["CERTIFICATIONS", *master.certifications, "EDUCATION"]
    lines += [f"{ed.degree} | {ed.school}" for ed in master.education]
    return "\n".join(lines)
