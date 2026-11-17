"""Render a resume as ATS-friendly HTML (and plain text for keyword checks).

ATS rules applied in every style: standard section headings, contact info in the body (not
a header/footer), real bullet lists, common fonts, text in natural reading order. Classic,
Modern, Compact and Executive are strictly one column with no tables or images;
Professional uses borderless layout tables and decorative icons (see its docstring).
Google Drive converts this HTML into a native Google Doc, so styling is inline CSS that
Docs understands: font, size, colour, alignment, paragraph borders and spacing.
"""

import base64
import re
from dataclasses import dataclass
from functools import cache
from html import escape
from pathlib import Path

from app.modules.resumes.schemas import (
    MasterResume,
    ResumeStyle,
    Tailored,
    TailoredBullet,
    TailoredExperience,
    TailoredSkills,
)

# Exactly one family per font: Google Docs resolves a fallback list unpredictably (it
# picked Arial for "Calibri, Carlito, Arial"). The in-app preview adds metric-compatible
# web fonts (Carlito for Calibri) on its own side.
FALLBACK = {
    "Arial": "Arial",
    "Calibri": "Calibri",
    "Helvetica": "Arial",  # Docs has no Helvetica
    "Georgia": "Georgia",
    "Garamond": "'EB Garamond'",
    "Times New Roman": "'Times New Roman'",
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


ICONS = Path(__file__).parent / "icons"


@cache
def _icon_uri(name: str) -> str:
    return (
        "data:image/png;base64," + base64.b64encode((ICONS / f"{name}.png").read_bytes()).decode()
    )


def display_url(url: str) -> str:
    """https://www.linkedin.com/in/x/ -> linkedin.com/in/x (shorter, still a valid link)."""
    u = re.sub(r"^https?://", "", url.strip(), flags=re.I)
    return re.sub(r"^www\.", "", u, flags=re.I).rstrip("/")


def display_phone(phone: str) -> str:
    """US numbers in the usual format; anything else is left as typed."""
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    if len(digits) == 10 and not phone.strip().startswith(("+7", "+44", "+49")):
        return f"+1 ({digits[:3]}) {digits[3:6]}-{digits[6:]}"
    return phone.strip()


def page_margins_pt(html: str) -> tuple[float, float, float, float]:
    """(top, right, bottom, left) in pt from the resume's own @page rule."""
    m = re.search(r"@page\s*\{\s*margin:\s*([^;}]+)", html)
    vals = [
        round(float(v[:-2]) * 72, 2)
        for v in (m.group(1).split() if m else ["0.6in"])
        if v.endswith("in")
    ]
    t = vals[0] if vals else 43.2
    r = vals[1] if len(vals) > 1 else t
    b = vals[2] if len(vals) > 2 else t
    lf = vals[3] if len(vals) > 3 else r
    return t, r, b, lf


def _contact(master: MasterResume) -> list[str]:
    b = master.basics
    return [
        x
        for x in (
            b.location,
            display_phone(b.phone) if b.phone else None,
            b.email,
            display_url(b.linkedin) if b.linkedin else None,
            display_url(b.github) if b.github else None,
        )
        if x
    ]


def _heading(title: str, text_css: str, rule: str, top: float, bottom: float) -> str:
    """Section heading with a rule under it.

    Google Docs turns a CSS border on a heading paragraph into a separate horizontal line,
    and if a list follows, that line lands inside the first bullet. A one-cell table with
    a bottom border survives the conversion intact, so the rule is drawn by the cell.
    Docs also ignores text-transform, so the caller passes the final casing.
    """
    # Docs ignores margins on tables, so the space above is an empty spacer line
    # (its height is the font size x 1.15 line height); same result in the browser.
    spacer = (
        f'<p style="margin:0;font-size:{top / 1.15:.1f}pt;line-height:1.15">&nbsp;</p>'
        if top
        else ""
    )
    return (
        f"{spacer}"
        f'<table style="width:100%;border-collapse:collapse;margin:0 0 {bottom:g}pt 0">'
        f'<tr><td style="border:none;{rule};padding:0 0 2pt 0">'
        f"<p {text_css}>{escape(title)}</p></td></tr></table>"
    )


def _years(start: str | None, end: str | None) -> str:
    return " - ".join(x for x in (start, end) if x)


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
    if st.template == "professional":
        return _render_professional(master, t, st)
    look = LOOKS[st.template]
    b = master.basics
    exp = {e.id: e for e in master.experience}
    font = FALLBACK[st.font]
    base = st.font_size
    accent = st.accent
    g = look.gap

    def css(*rules: str) -> str:
        base_rules = (f"font-family:{font}", "line-height:1.15")
        return 'style="' + ";".join(r for r in (*base_rules, *rules) if r) + '"'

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
        "letter-spacing:2pt" if look.name_upper else "",
    )
    headline = css(
        f"text-align:{st.header_align}",
        f"font-size:{base + 1.5:g}pt",
        f"margin:0 0 {2 * g:g}pt 0",
        f"color:{accent}" if look.name_accent else "",
    )
    h2_text = css(
        f"font-size:{base + look.head_pt:g}pt",
        "font-weight:bold",
        "margin:0",
        f"color:{accent}" if st.template == "modern" else "",
        f"letter-spacing:{look.head_spacing}" if look.head_spacing != "0" else "",
        "text-align:center" if st.template == "executive" else "",
    )

    def h2(title: str) -> str:
        return _heading(
            title.upper() if look.head_upper else title,
            h2_text,
            look.head_rule.format(a=accent),
            12 * g,
            4 * g,
        )

    p = css(f"font-size:{base:g}pt", f"margin:0 0 {4 * g:g}pt 0", f"text-align:{st.text_align}")
    li = css(f"font-size:{base:g}pt", f"margin:0 0 {2 * g:g}pt 0", f"text-align:{st.text_align}")
    role = css(f"font-size:{base + 0.5:g}pt", f"margin:{8 * g:g}pt 0 0 0")
    ul = f'<ul style="margin:{2 * g:g}pt 0 0 0">'

    parts = [
        "<!doctype html><html><head><meta charset='utf-8'>",
        f"<title>{escape(b.name)} - Resume</title>",
        f"<style>@page{{margin:{look.page_margin}}}</style></head><body>",
        f"<p {name}>{escape(b.name.upper() if look.name_upper else b.name)}</p>",
        f"<p {headline}>{escape(t.headline)}</p>",
        f"<p {head}>{escape(' | '.join(_contact(master)))}</p>",
    ]
    if b.work_authorization:
        parts.append(f"<p {head}>{escape(b.work_authorization)}</p>")

    parts += [h2("Summary"), f"<p {p}>{escape(t.summary)}</p>"]

    parts.append(h2("Experience"))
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
        parts.append(h2("Skills"))
        parts += [
            f"<p {p}><b>{escape(sg.category)}:</b> {escape(', '.join(sg.items))}</p>"
            for sg in t.skills
            if sg.items
        ]

    if master.certifications:
        parts.append(h2("Certifications") + ul)
        parts += [f"<li {li}>{escape(c)}</li>" for c in master.certifications]
        parts.append("</ul>")

    if master.education:
        parts.append(h2("Education"))
        for ed in master.education:
            where = ed.school + (f", {ed.location}" if ed.location else "")
            years = _years(ed.start, ed.end)
            parts.append(
                f"<p {role}><b>{escape(ed.degree)}</b></p>"
                f"<p {p}>{escape(where)}" + (f" | {escape(years)}" if years else "") + "</p>"
            )

    parts.append("</body></html>")
    return "\n".join(parts)


def _render_professional(master: MasterResume, t: Tailored, st: ResumeStyle) -> str:
    """Two-column header (identity | contacts with icons), dates right-aligned.

    ATS notes: the only tables are borderless layout rows whose cells read in natural
    order (name, headline, contacts; company, dates). Every fact is real text; the icons
    are decorative images that parsers skip. Nothing lives in a page header/footer.
    """
    b = master.basics
    exp = {e.id: e for e in master.experience}
    font = FALLBACK[st.font]
    base = st.font_size
    acc = st.accent

    def css(*rules: str) -> str:
        base_rules = (f"font-family:{font}", "line-height:1.15")  # Docs' default spacing
        return 'style="' + ";".join(r for r in (*base_rules, *rules) if r) + '"'

    def icon(name: str) -> str:
        if not st.icons:
            return ""
        # no CSS: Docs keeps a plain inline image on the text baseline
        return f'<img src="{_icon_uri(name)}" width="10" height="10" alt="">&nbsp;'

    table = 'style="width:100%;border-collapse:collapse;border:none"'
    cell = "border:none;padding:0;vertical-align:top"
    p = css(
        f"font-size:{base:g}pt",
        "margin:0 0 4pt 0",
        f"text-align:{st.text_align}",
    )
    li = css(
        f"font-size:{base:g}pt",
        "margin:0 0 2pt 0",
        f"text-align:{st.text_align}",
    )
    h2_text = css(
        f"font-size:{base + 3:g}pt",
        "font-weight:bold",
        "margin:0",
        f"color:{acc}" if acc != "#000000" else "",
    )

    def h2(title: str) -> str:
        return _heading(title.upper(), h2_text, f"border-bottom:1px solid {acc}", 14, 6)

    line = css(f"font-size:{base:g}pt", "margin:0 0 3pt 0")

    def _split_row(left_text: str, right_text: str) -> list[str]:
        """Text left, dates right on one line (a borderless one-row table)."""
        right = (
            f'<td style="{cell};text-align:right;white-space:nowrap">'
            f"<p {css(f'font-size:{base:g}pt', 'margin:0 0 3pt 0', 'text-align:right')}>"
            f"{icon('calendar')}{escape(right_text)}</p></td>"
            if right_text
            else ""
        )
        return [
            f"<table {table}><tr>",
            f'<td style="{cell}"><p {line}>{escape(left_text)}</p></td>',
            right,
            "</tr></table>",
        ]

    contacts = [
        ("email", b.email),
        ("phone", display_phone(b.phone) if b.phone else None),
        ("location", b.location),
        ("linkedin", display_url(b.linkedin) if b.linkedin else None),
        ("github", display_url(b.github) if b.github else None),
    ]
    cline = css(f"font-size:{base + 1:g}pt", "margin:0 0 5pt 0", "white-space:nowrap")
    contact_html = "".join(f"<p {cline}>{icon(n)}{escape(v)}</p>" for n, v in contacts if v)
    left = [
        f"<p {css(f'font-size:{base + 15:g}pt', 'margin:0 0 6pt 0', 'line-height:1.1')}>"
        f"{escape(b.name)}</p>",
        f"<p {css(f'font-size:{base + 3.5:g}pt', 'margin:0 0 6pt 0')}>{escape(t.headline)}</p>",
    ]
    if b.work_authorization:
        left.append(f"<p {line}>{escape(b.work_authorization)}</p>")

    parts = [
        "<!doctype html><html><head><meta charset='utf-8'>",
        f"<title>{escape(b.name)} - Resume</title>",
        "<style>@page{margin:0.5in 0.6in}</style></head><body>",
        f"<table {table}><tr>",
        f'<td style="{cell};width:57%;padding-right:14pt">{"".join(left)}</td>',
        f'<td style="{cell};width:43%;padding-left:14pt;border-left:1.5px solid {acc}">'
        f"{contact_html}</td>",
        "</tr></table>",
        h2("Summary"),
        f"<p {p}>{escape(t.summary)}</p>",
        h2("Work Experience"),
    ]
    for i, te in enumerate(t.experience):
        e = exp[te.experience_id]
        where = e.company + (f", {e.location}" if e.location else "")
        dates = _years(e.start, e.end)
        parts += [
            f"<p {
                css(
                    f'font-size:{base + 0.5:g}pt',
                    'font-weight:bold',
                    'margin:' + ('0' if i == 0 else '10pt') + ' 0 2pt 0',
                )
            }>"
            f"{escape(e.title)}</p>",
            *_split_row(where, dates),
        ]
        if te.bullets:
            parts.append('<ul style="margin:2pt 0 0 0;padding-left:18pt">')
            parts += [f"<li {li}>{escape(x.text)}</li>" for x in te.bullets]
            parts.append("</ul>")

    if t.skills:
        parts.append(h2("Skills"))
        parts += [
            f"<p {p}><b>{escape(sg.category)}:</b> {escape(', '.join(sg.items))}</p>"
            for sg in t.skills
            if sg.items
        ]
    if master.certifications:
        parts.append(h2("Certifications"))
        parts.append('<ul style="margin:2pt 0 0 0;padding-left:18pt">')
        parts += [f"<li {li}>{escape(c)}</li>" for c in master.certifications]
        parts.append("</ul>")
    if master.education:
        parts.append(h2("Education"))
        for i, ed in enumerate(master.education):
            where = ed.school + (f", {ed.location}" if ed.location else "")
            parts += [
                f"<p {
                    css(
                        f'font-size:{base + 0.5:g}pt',
                        'font-weight:bold',
                        'margin:' + ('0' if i == 0 else '8pt') + ' 0 2pt 0',
                    )
                }>"
                f"{escape(ed.degree)}</p>",
                *_split_row(where, _years(ed.start, ed.end)),
            ]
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
