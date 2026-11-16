"""Truthfulness and ATS checks on the LLM output. Pure functions, no I/O.

Anything the model made up is repaired, not trusted:
- bullets citing unknown ids are dropped;
- bullets whose numbers are not in the cited facts fall back to the original fact text;
- skills not in the master are removed;
- the summary may only use numbers that appear somewhere in the master.
"""

import re

from app.modules.jobs.normalize import contains_phrase
from app.modules.resumes.schemas import (
    MasterResume,
    Report,
    Tailored,
    TailoredBullet,
    TailoredExperience,
    TailoredSkills,
)

# standalone numbers only: "RKE2", "EC2", "S3" are names, not metrics
_NUM = re.compile(r"(?<![\w.])(\d+(?:[.,]\d+)*)\s?(k|m|%)?(?![a-z])", re.I)


def numbers(text: str) -> set[float]:
    """Numeric values in text, normalised: "$150K" == "$150,000"; "99.9%" -> 99.9."""
    out: set[float] = set()
    for raw, suffix in _NUM.findall(text):
        cleaned = raw.replace(",", "") if re.fullmatch(r"\d{1,3}(,\d{3})+", raw) else raw
        try:
            v = float(cleaned.replace(",", "."))
        except ValueError:
            continue
        s = (suffix or "").lower()
        if s == "k":
            v *= 1_000
        elif s == "m":
            v *= 1_000_000
        out.add(round(v, 4))
    return out


_TIMED = re.compile(r"(?<![\w.])(\d+(?:\.\d+)?)\+?\s*(year|month|week|day|hour|minute)s?\b", re.I)


def timed_numbers(text: str) -> set[tuple[float, str]]:
    """(value, unit) pairs: "8 years", "15 minutes" - so "15 years" != "15 minutes"."""
    return {(float(v), u.lower()) for v, u in _TIMED.findall(text)}


def _skill_key(s: str) -> str:
    return re.sub(r"[^a-z0-9+#/.]", "", s.lower())


def repair(tailored: Tailored, master: MasterResume) -> tuple[Tailored, list[str]]:
    facts = master.facts()
    exp_ids = {e.id for e in master.experience}
    warnings: list[str] = []

    experience: list[TailoredExperience] = []
    seen_exp: set[str] = set()
    for te in tailored.experience:
        if te.experience_id not in exp_ids or te.experience_id in seen_exp:
            warnings.append(f"unknown or duplicate job {te.experience_id} removed")
            continue
        seen_exp.add(te.experience_id)
        bullets: list[TailoredBullet] = []
        for b in te.bullets:
            known = [i for i in b.source_ids if i in facts]
            if not known:
                warnings.append(f"bullet without a source removed: “{b.text[:60]}…”")
                continue
            source_text = " ".join(facts[i] for i in known)
            extra = numbers(b.text) - numbers(source_text)
            if extra:
                shown = ", ".join(f"{v:g}" for v in sorted(extra))
                warnings.append(
                    f"bullet had numbers not in its source ({shown}); original text restored"
                )
                b = TailoredBullet(text=facts[known[0]], source_ids=[known[0]])
            bullets.append(TailoredBullet(text=b.text.strip(), source_ids=known))
        experience.append(TailoredExperience(experience_id=te.experience_id, bullets=bullets))

    # every master job must appear (ATS hates gaps); keep its original bullets if missing
    for e in master.experience:
        if e.id not in seen_exp:
            warnings.append(f"job “{e.title}, {e.company}” was missing; added as is")
            experience.append(
                TailoredExperience(
                    experience_id=e.id,
                    bullets=[TailoredBullet(text=b.text, source_ids=[b.id]) for b in e.bullets[:3]],
                )
            )
    order = {e.id: i for i, e in enumerate(master.experience)}
    experience.sort(key=lambda x: order[x.experience_id])

    allowed = {_skill_key(s): s for s in master.all_skills()}
    skills: list[TailoredSkills] = []
    for g in tailored.skills:
        items = []
        for s in g.items:
            if _skill_key(s) in allowed:
                items.append(s)
            else:
                warnings.append(f"skill “{s}” is not in the master resume; removed")
        if items:
            skills.append(TailoredSkills(category=g.category, items=items))
    if not skills:
        skills = [TailoredSkills(category=g.category, items=g.items) for g in master.skills]

    summary = tailored.summary.strip()
    all_master_numbers = numbers(" ".join(facts.values()))
    all_master_timed = timed_numbers(" ".join(facts.values()))
    if numbers(summary) - all_master_numbers or timed_numbers(summary) - all_master_timed:
        warnings.append("summary had numbers not in the resume; original summary used")
        summary = master.summary

    return (
        Tailored(
            headline=tailored.headline.strip() or master.basics.headline,
            summary=summary,
            experience=experience,
            skills=skills,
            job_keywords=tailored.job_keywords,
            missing_keywords=tailored.missing_keywords,
        ),
        warnings,
    )


def report(tailored: Tailored, plain_text: str, warnings: list[str]) -> Report:
    keywords = list(dict.fromkeys(k.strip() for k in tailored.job_keywords if k.strip()))
    present = [k for k in keywords if contains_phrase(plain_text, k)]
    absent = [k for k in keywords if k not in present]
    return Report(
        coverage=round(len(present) / len(keywords), 3) if keywords else 0.0,
        present=present,
        absent=absent,
        missing_from_experience=tailored.missing_keywords,
        warnings=warnings,
        words=len(plain_text.split()),
    )
