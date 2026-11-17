"""Render a resume as ATS-friendly HTML (and plain text for keyword checks).

ATS rules applied in every style: one column, no tables/images/icons, standard section
headings, contact info in the body (not a header/footer), real bullet lists, common fonts.
Google Drive converts this HTML into a native Google Doc, so styling is inline CSS that
Docs understands: font, size, colour, alignment, paragraph borders and spacing.
"""

from dataclasses import dataclass
from html import escape

from app.modules.resumes.schemas import (
    MasterResume,
    ResumeStyle,
    Tailored,
    TailoredBullet,
    TailoredExperience,
    TailoredSkills,
)

FALLBACK = {
    "Arial": "Arial, Helvetica, sans-serif",
    "Calibri": "Calibri, Carlito, Arial, sans-serif",
    "Helvetica": "Helvetica, Arial, sans-serif",
    "Georgia": "Georgia, 'Times New Roman', serif",
    "Garamond": "Garamond, 'EB Garamond', Georgia, serif",
    "Times New Roman": "'Times New Roman', Times, serif",
}


@dataclass(frozen=True)
class _Look:
    name_pt: float  # relative to the base size
    name_upper: bool
    name_accent: bool
    head_pt: float
    head_upper: bool
    head_rule: str  # CSS border for section headings
    head_spacing: str
    gap: float  # paragraph spacing multiplier
    page_margin: str


LOOKS = {
    "classic": _Look(
        7.5, False, False, 1.5, True, "border-bottom:1px solid {a}", "0", 1.0, "0.6in"
    ),
    "modern": _Look(
        9.5, False, True, 2.0, False, "border-bottom:2px solid {a}", "0.5pt", 1.1, "0.6in"
    ),
    "compact": _Look(
        5.5, False, False, 1.0, True, "border-bottom:1px solid {a}", "0", 0.6, "0.45in"
    ),
    "executive": _Look(
        7.5,
        True,
        False,
        1.0,
        True,
        "border-top:1px solid {a};border-bottom:1px solid {a}",
        "1.5pt",
        1.2,
        "0.7in",
    ),
}


def _contact(master: MasterResume) -> list[str]:
    b = master.basics
    return [x for x in (b.location, b.phone, b.email, b.linkedin, b.github) if x]


def master_as_tailored(master: MasterResume) -> Tailored:
    """The master itself in the tailored shape: every bullet, every skill group."""
    return Tailored(
        headline=master.basics.headline,
        summary=master.summary,
        experience=[
            TailoredExperience(
                experience_id=e.id,
                bullets=[TailoredBullet(text=b.text, source_ids=[b.id]) for b in e.bullets],
            )
            for e in master.experience
        ],
        skills=[TailoredSkills(category=g.category, items=g.items) for g in master.skills],
        job_keywords=[],
        missing_keywords=[],
    )


def render_html(master: MasterResume, t: Tailored, style: ResumeStyle | None = None) -> str:
    st = style or ResumeStyle()
    look = LOOKS[st.template]
    b = master.basics
    exp = {e.id: e for e in master.experience}
    font = FALLBACK[st.font]
    base = st.font_size
    accent = st.accent
    g = look.gap

    def css(*rules: str) -> str:
        return 'style="' + ";".join(r for r in (f"font-family:{font}", *rules) if r) + '"'

    head = css(
        f"text-align:{st.header_align}",
        f"margin:0 0 {2 * g:g}pt 0",
        f"font-size:{base:g}pt",
    )
    name = css(
        f"text-align:{st.header_align}",
        f"font-size:{base + look.name_pt:g}pt",
        "font-weight:bold",
        "margin:0",
        f"color:{accent}" if look.name_accent else "",
        "text-transform:uppercase;letter-spacing:2pt" if look.name_upper else "",
    )
    headline = css(
        f"text-align:{st.header_align}",
        f"font-size:{base + 1.5:g}pt",
        f"margin:0 0 {2 * g:g}pt 0",
        f"color:{accent}" if look.name_accent else "",
    )
    h2 = css(
        f"font-size:{base + look.head_pt:g}pt",
        "font-weight:bold",
        f"margin:{12 * g:g}pt 0 {4 * g:g}pt 0",
        "padding:1pt 0",
        look.head_rule.format(a=accent),
        f"color:{accent}" if st.template == "modern" else "",
        "text-transform:uppercase" if look.head_upper else "",
        f"letter-spacing:{look.head_spacing}" if look.head_spacing != "0" else "",
        "text-align:center" if st.template == "executive" else "",
    )
    p = css(f"font-size:{base:g}pt", f"margin:0 0 {4 * g:g}pt 0", f"text-align:{st.text_align}")
    li = css(f"font-size:{base:g}pt", f"margin:0 0 {2 * g:g}pt 0", f"text-align:{st.text_align}")
    role = css(f"font-size:{base + 0.5:g}pt", f"margin:{8 * g:g}pt 0 0 0")
    ul = f'<ul style="margin:{2 * g:g}pt 0 0 0">'

    parts = [
        "<!doctype html><html><head><meta charset='utf-8'>",
        f"<title>{escape(b.name)} - Resume</title>",
        f"<style>@page{{margin:{look.page_margin}}}</style></head><body>",
        f"<p {name}>{escape(b.name)}</p>",
        f"<p {headline}>{escape(t.headline)}</p>",
        f"<p {head}>{escape(' | '.join(_contact(master)))}</p>",
    ]
    if b.work_authorization:
        parts.append(f"<p {head}>{escape(b.work_authorization)}</p>")

    parts += [f"<h2 {h2}>Summary</h2>", f"<p {p}>{escape(t.summary)}</p>"]

    parts.append(f"<h2 {h2}>Experience</h2>")
    for te in t.experience:
        e = exp[te.experience_id]
        where = f"{e.company}" + (f", {e.location}" if e.location else "")
        parts.append(
            f"<p {role}><b>{escape(e.title)}</b> | {escape(where)} | "
            f"{escape(e.start)} – {escape(e.end)}</p>"
        )
        if te.bullets:
            parts.append(ul)
            parts += [f"<li {li}>{escape(x.text)}</li>" for x in te.bullets]
            parts.append("</ul>")

    if t.skills:
        parts.append(f"<h2 {h2}>Skills</h2>")
        parts += [
            f"<p {p}><b>{escape(sg.category)}:</b> {escape(', '.join(sg.items))}</p>"
            for sg in t.skills
        ]

    if master.certifications:
        parts.append(f"<h2 {h2}>Certifications</h2>{ul}")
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
