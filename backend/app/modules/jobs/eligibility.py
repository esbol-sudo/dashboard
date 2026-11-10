"""Work-eligibility signals in a job posting: security clearance and US citizenship.

Evaluated sentence by sentence so that boilerplate doesn't trigger it:
- EEO lines ("regardless of ... citizenship") are not requirements;
- negations ("there is no citizenship requirement") cancel the sentence;
- soft wording ("may be required", "preferred", "a plus") only flags;
- "U.S. person" (ITAR / FedRAMP) includes green-card holders, so it only flags.
"""

import re
from dataclasses import dataclass

_SENTENCES = re.compile(r"[.\n;•]+")
# "U.S." / "U.S.A." must survive the sentence split on dots
_US_ABBR = re.compile(r"\bu\.\s?s\.(\s?a\.)?", re.I)
_GREEN_CARD = re.compile(r"\b(green card|permanent resident|lawful permanent)\b", re.I)

_NEGATION = re.compile(
    r"\b(no|not|without)\b[^.]{0,30}\b(clearance|citizenship)\b|"
    r"\b(clearance|citizenship)\b[^.]{0,20}\bnot (required|needed|necessary)\b",
    re.I,
)
_SOFT = re.compile(
    r"\b(may|might|preferred|a plus|nice to have|bonus|desired|desirable|depending on|"
    r"opportunity)\b",
    re.I,
)
# hard words win over soft ones: "must currently hold ... (preferred TS/SCI)" is required
# ...but "may be required" stays soft
_HARD = re.compile(
    r"\b(must|non-negotiable|mandatory|need to)\b|"
    r"(?<!may be )(?<!might be )(?<!could be )\b(required|requires)\b",
    re.I,
)
_FOREIGN = re.compile(r"\b(australian|uk|british|canadian|canada|singapore|nato)\b", re.I)

_CLEARANCE = re.compile(
    r"\b(secret|top[- ]secret|ts\s*/\s*sci|sci|doe\s+(level\s+)?q|q clearance|polygraph|poly)\b"
    r"[^.]{0,60}\bclearance\b|\bsecurity clearance\b|\bclearance\b[^.]{0,30}\b(required|"
    r"must|active)\b|\bactive clearance\b",
    re.I,
)
_OBTAIN = re.compile(r"\b(obtain|eligib\w*|ability to|able to|willing\w*)\b", re.I)
_ACTIVE = re.compile(r"\b(active|current|currently hold|must hold|possess|existing)\b", re.I)
# "active ... OR the ability to obtain one": obtaining is an accepted alternative
_OR_OBTAIN = re.compile(r"\bor\b[^.]{0,40}\b(ability|able|eligib\w*|willing\w*)\b", re.I)

_CITIZEN = re.compile(
    r"\b(must|required to|need to|will)\s+be\s+(an?\s+)?(u\.?\s?s\.?|united states)\s+citizens?\b|"
    r"\b(u\.?\s?s\.?|united states)\s+citizenship\s+(is\s+)?(required|mandatory)\b|"
    r"\b(u\.?\s?s\.?|united states)\s+citizens?\s+only\b|"
    r"\brequires?\s+(u\.?\s?s\.?|united states)\s+citizenship\b|"
    r"\bbe\s+an?\s+(us|united states)\s+citizen\b",
    re.I,
)
_US_PERSON = re.compile(r"\b(u\.?\s?s\.?\s+person|itar|export control|fedramp)\b", re.I)


@dataclass
class Eligibility:
    citizenship_required: bool = False
    clearance: str | None = None  # "active" (must already hold) | "obtain" (must be able to get)
    clearance_soft: bool = False  # mentioned as optional / possible
    us_person: bool = False  # ITAR / FedRAMP "U.S. person": green card qualifies


def check(title: str, description: str | None) -> Eligibility:
    e = Eligibility()
    kinds: set[str] = set()
    if re.search(r"\bclearance\b", title, re.I):
        kinds.add("active")  # "Site Reliability Engineer (Top Secret Clearance)"
    for raw in _SENTENCES.split(_US_ABBR.sub("US ", description or "")):
        s = raw.strip()
        if not s or _NEGATION.search(s):
            continue
        if _US_PERSON.search(s):
            e.us_person = True
        if _GREEN_CARD.search(s):
            continue  # explicitly open to permanent residents (e.g. FedRAMP "US person")
        soft = bool(_SOFT.search(s)) and not _HARD.search(s)
        if _CITIZEN.search(s):
            if soft:
                e.clearance_soft = True
            else:
                e.citizenship_required = True
        if _CLEARANCE.search(s) and not _FOREIGN.search(s):
            if soft:
                e.clearance_soft = True
            # "active TS/SCI ... or the ability to obtain one" -> obtaining is enough,
            # but "active TS/SCI and the ability to up-level to CI Poly" needs it active
            elif _OBTAIN.search(s) and (not _ACTIVE.search(s) or _OR_OBTAIN.search(s)):
                kinds.add("obtain")
            else:
                kinds.add("active")
    # one hard "must already hold" anywhere beats an "able to obtain" elsewhere
    e.clearance = "active" if "active" in kinds else "obtain" if kinds else None
    return e
