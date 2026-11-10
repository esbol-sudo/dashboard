"""Pure helpers that turn messy job-board data into comparable fields. No I/O."""

import hashlib
import html
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Literal

Workplace = Literal["remote", "hybrid", "onsite", "unknown"]
Geo = Literal["home_city", "home_state", "us", "global", "non_us", "unknown"]


@dataclass
class RawJob:
    """A job as a source returns it, already mapped to common fields."""

    source: str
    external_id: str
    company: str
    title: str
    url: str
    location: str | None = None
    country: str | None = None
    workplace: Workplace = "unknown"
    salary_min: int | None = None
    salary_max: int | None = None
    salary_text: str | None = None
    description: str | None = None
    posted_at: datetime | None = None
    extra: dict = field(default_factory=dict)


# ---------------------------------------------------------------- text

_TAG = re.compile(r"<[^>]+>")
_BLOCK = re.compile(r"</?(p|div|br|li|ul|ol|h[1-6]|tr)[^>]*>", re.I)
_WS = re.compile(r"[ \t ]+")
_NL = re.compile(r"\n\s*\n+")


def html_to_text(raw: str | None) -> str | None:
    """Strip HTML (also double-escaped HTML, as Greenhouse returns) to readable plain text."""
    if not raw:
        return None
    text = html.unescape(raw)
    if "&lt;" in raw and "<" in text:  # was escaped twice
        text = html.unescape(text)
    text = _BLOCK.sub("\n", text)
    text = _TAG.sub("", text)
    text = html.unescape(text)
    text = _WS.sub(" ", text)
    text = _NL.sub("\n\n", text)
    return text.strip()


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def contains_phrase(text: str, phrase: str) -> bool:
    """Whole-word, case-insensitive phrase match ("sre" must not match "measures")."""
    return re.search(rf"\b{re.escape(phrase.lower())}\b", text.lower()) is not None


def count_phrase(text: str, phrase: str) -> int:
    return len(re.findall(rf"\b{re.escape(phrase.lower())}\b", text.lower()))


def dedup_key(company: str, title: str, location: str | None) -> str:
    """Same role re-posted on several boards collapses to one key."""
    base = f"{norm(company)}|{norm(title)}|{norm(location or '')}"
    return hashlib.sha256(base.encode()).hexdigest()[:32]


# ---------------------------------------------------------------- dates


def parse_dt(value: str | int | float | None) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, int | float):  # epoch seconds or ms
        ts = value / 1000 if value > 1e11 else value
        return datetime.fromtimestamp(ts, tz=UTC)
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


# ---------------------------------------------------------------- salary

_MONEY = r"\$?\s?(\d{1,3}(?:[,.]\d{3})+|\d+(?:\.\d+)?)(?:\.\d{2})?\s?([kK])?"
_RANGE = re.compile(_MONEY + r"\s*(?:-|–|—|to)\s*" + _MONEY)
_SINGLE = re.compile(r"\$\s?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?([kK])?")
_HOURLY = re.compile(r"(per hour|/\s?h(ou)?r|hourly|an hour)", re.I)


def _amount(num: str, k: str | None) -> float:
    value = float(num.replace(",", "")) if "," in num else float(num)
    if re.fullmatch(r"\d{1,3}\.\d{3}", num):  # 150.000 (EU thousands separator)
        value = float(num.replace(".", ""))
    return value * 1000 if k else value


def parse_salary(text: str | None) -> tuple[int | None, int | None]:
    """Annual USD range from free text: "$150,000 - $190,000", "$147K – $238K", "150k-200k".

    Hourly rates are annualised (x2080). A range needs its top in 30k..1M; smaller numbers
    ("$5k signing bonus") are ignored as noise.
    """
    if not text:
        return None, None
    hourly = bool(_HOURLY.search(text))
    ranges: list[tuple[int, int]] = []
    for m in _RANGE.finditer(text):
        # require a $ or k-suffix somewhere in the match, so "2020-2024" isn't a salary
        if "$" not in m.group(0) and not (m.group(2) or m.group(4)):
            continue
        k_lo = m.group(2) or m.group(4)  # "150-200k" -> both thousands
        lo, hi = _amount(m.group(1), k_lo), _amount(m.group(3), m.group(4) or m.group(2))
        if hourly and hi < 1000:
            lo, hi = lo * 2080, hi * 2080
        if 10_000 <= lo <= hi and 30_000 <= hi <= 1_000_000:
            ranges.append((int(lo), int(hi)))
    if ranges:
        # several bands ("Level 1: ..., Level 2: ...") -> from the first floor to the top ceiling
        return ranges[0][0], max(hi for _, hi in ranges)
    for m in _SINGLE.finditer(text):
        v = _amount(m.group(1), m.group(2))
        if hourly and v < 1000:
            v *= 2080
        if 30_000 <= v <= 1_000_000:
            return int(v), int(v)
    return None, None


# ---------------------------------------------------------------- location

US_STATES = {
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA",
    "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ",
    "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT",
    "VA", "WA", "WV", "WI", "WY", "DC",
}  # fmt: skip
US_STATE_NAMES = {
    "texas": "TX", "california": "CA", "new york": "NY", "washington": "WA",
    "colorado": "CO", "massachusetts": "MA", "illinois": "IL", "georgia": "GA",
    "florida": "FL", "virginia": "VA", "oregon": "OR", "north carolina": "NC",
    "arizona": "AZ", "utah": "UT", "pennsylvania": "PA", "new jersey": "NJ",
}  # fmt: skip
US_CITIES = {
    "austin": "TX", "dallas": "TX", "houston": "TX", "san antonio": "TX",
    "new york": "NY", "nyc": "NY", "san francisco": "CA", "los angeles": "CA",
    "san jose": "CA", "palo alto": "CA", "mountain view": "CA", "sunnyvale": "CA",
    "san mateo": "CA", "san diego": "CA", "hawthorne": "CA", "costa mesa": "CA",
    "seattle": "WA", "bellevue": "WA", "redmond": "WA", "boston": "MA", "cambridge": "MA",
    "chicago": "IL", "denver": "CO", "boulder": "CO", "atlanta": "GA", "miami": "FL",
    "washington dc": "DC", "arlington": "VA", "reston": "VA", "portland": "OR",
    "phoenix": "AZ", "salt lake city": "UT", "pittsburgh": "PA", "philadelphia": "PA",
    "raleigh": "NC", "nashville": "TN", "minneapolis": "MN", "detroit": "MI",
    "starbase": "TX", "mchenry": "TX", "bastrop": "TX", "redmond wa": "WA",
}  # fmt: skip
US_WORDS = re.compile(
    r"\b(united states|usa|u\.s\.a?\.?|us|us-remote|remote us|north america|americas)\b", re.I
)
GLOBAL_WORDS = re.compile(r"\b(worldwide|anywhere|global|remote)\b", re.I)
NON_US = re.compile(
    r"\b(canada|toronto|vancouver|montreal|united kingdom|uk|england|london|ireland|dublin|"
    r"germany|berlin|munich|france|paris|spain|madrid|barcelona|portugal|lisbon|netherlands|"
    r"amsterdam|poland|warsaw|krakow|romania|india|bangalore|bengaluru|hyderabad|pune|"
    r"singapore|japan|tokyo|australia|sydney|melbourne|israel|tel aviv|brazil|sao paulo|"
    r"mexico|argentina|colombia|latam|emea|apac|europe|asia|korea|seoul|taiwan|china|"
    r"philippines|switzerland|zurich|sweden|stockholm|denmark|norway|finland|estonia|"
    r"ukraine|serbia|south africa|nigeria|kenya|uae|dubai|new zealand)\b",
    re.I,
)
_STATE_CODE = re.compile(r",\s*([A-Z]{2})\b")


def classify_workplace(*texts: str | None) -> Workplace:
    blob = " ".join(t for t in texts if t).lower()
    if "hybrid" in blob:
        return "hybrid"
    if re.search(r"\bremote\b", blob):
        return "remote"
    if re.search(r"\b(on-?site|in office|in-office)\b", blob):
        return "onsite"
    return "unknown"


def classify_geo(
    location: str | None,
    country: str | None = None,
    home_city: str | None = None,
    home_state: str | None = None,
) -> tuple[Geo, set[str]]:
    """Where the role can be done from, relative to the user. Returns (geo, us_states_seen).

    Multi-location strings ("San Francisco, CA; London") count as US if any part is US.
    """
    loc = (location or "").strip()
    low = loc.lower()
    states: set[str] = set()

    for code in _STATE_CODE.findall(loc):
        if code in US_STATES:
            states.add(code)
    for name, code in US_STATE_NAMES.items():
        if re.search(rf"\b{name}\b", low):
            states.add(code)
    for city, code in US_CITIES.items():
        if re.search(rf"\b{city}\b", low):
            states.add(code)

    c = (country or "").strip().lower()
    country_us = c in {"us", "usa", "united states", "united states of america"}
    is_us = bool(states) or country_us or bool(US_WORDS.search(loc))

    if home_city and home_city.split(",")[0].strip().lower() in low:
        return "home_city", states
    if home_state and home_state in states:
        return "home_state", states
    if is_us:
        return "us", states
    if c and not country_us:
        return "non_us", states
    if NON_US.search(loc):
        return "non_us", states
    if GLOBAL_WORDS.search(loc):
        return "global", states
    return "unknown", states
