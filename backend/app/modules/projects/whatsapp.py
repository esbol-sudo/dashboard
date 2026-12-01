"""Parse a WhatsApp "Export chat" file (.txt, or the .zip WhatsApp produces).

Handles the iOS format "[12/1/25, 9:41:02 AM] Name: text" and the Android format
"12/1/25, 9:41 AM - Name: text" (also "01.12.2025, 09:41 - Name: text").
Lines without a timestamp continue the previous message. System lines (no author)
are dropped. Times are local to the phone, given as `tz`.
"""

import hashlib
import io
import re
import zipfile
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

_INVISIBLE = dict.fromkeys(map(ord, "\u200e\u200f\u202a\u202c\ufeff"), None)
_DATE = (
    r"(\d{1,2})([./-])(\d{1,2})\2(\d{2,4}),?\s+"  # date: 30.11.2025 / 11/30/25
    r"(\d{1,2}):(\d{2})(?::(\d{2}))?\s?([AaPp]\.?\s?[Mm]\.?)?"  # time: 21:05 / 9:41:02 AM
)
IOS = re.compile(rf"^\[{_DATE}\]\s(.*)$")
ANDROID = re.compile(rf"^{_DATE}\s[-–]\s(.*)$")
AUTHOR = re.compile(r"^([^:]{1,120}?):\s(.*)$", re.S)


class WhatsAppError(ValueError):
    pass


@dataclass
class Parsed:
    external_id: str
    sent_at: datetime  # UTC
    author: str
    text: str


def read_export(data: bytes) -> str:
    """Text of the chat from a .txt or .zip export."""
    if data[:2] == b"PK":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                names = [n for n in z.namelist() if n.lower().endswith(".txt")]
                if not names:
                    raise WhatsAppError("the .zip has no chat .txt inside")
                data = z.read(min(names, key=len))  # "_chat.txt" / "WhatsApp Chat with X.txt"
        except zipfile.BadZipFile as e:
            raise WhatsAppError("not a valid .zip file") from e
    return data.decode("utf-8-sig", errors="replace")


def _split(text: str) -> list[tuple[tuple[str, ...], str]]:
    """[(date groups, rest of the first line + continuation lines)]."""
    out: list[tuple[tuple[str, ...], str]] = []
    for raw in text.splitlines():
        line = raw.translate(_INVISIBLE).replace(" ", " ").replace(" ", " ")
        m = IOS.match(line) or ANDROID.match(line)
        if m:
            g = m.groups()
            out.append((g[:8], g[8]))
        elif out:
            out[-1] = (out[-1][0], out[-1][1] + "\n" + line)
    return out


def _day_first(items: list[tuple[tuple[str, ...], str]]) -> bool:
    seps = {g[1] for g, _ in items}
    if seps & {".", "-"}:
        return True
    firsts = [int(g[0]) for g, _ in items]
    seconds = [int(g[2]) for g, _ in items]
    if any(x > 12 for x in firsts):
        return True
    if any(x > 12 for x in seconds):
        return False
    return False  # ambiguous: US phones export month first


def parse(text: str, tz: str = "America/Chicago") -> list[Parsed]:
    items = _split(text)
    if not items:
        raise WhatsAppError("no WhatsApp messages found: upload the file from “Export chat”")
    day_first = _day_first(items)
    zone = ZoneInfo(tz)
    seen: Counter[str] = Counter()
    out: list[Parsed] = []
    for g, rest in items:
        a = AUTHOR.match(rest)
        if not a:
            continue  # system line: "X added Y", "Messages are end-to-end encrypted"
        author, body = a.group(1).strip(), a.group(2).strip()
        d, _, mo, y, hh, mm, ss, ampm = g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7]
        day, month = (int(d), int(mo)) if day_first else (int(mo), int(d))
        year = int(y) + 2000 if len(y) == 2 else int(y)
        hour = int(hh)
        if ampm:
            pm = ampm.lower().startswith("p")
            hour = hour % 12 + (12 if pm else 0)
        try:
            local = datetime(year, month, day, hour, int(mm), int(ss or 0), tzinfo=zone)
        except ValueError:
            continue
        sent = local.astimezone(UTC)
        key = f"{sent.isoformat()}|{author}|{body}"
        seen[key] += 1  # identical messages in the same second stay distinct
        digest = hashlib.sha1(f"{key}|{seen[key]}".encode()).hexdigest()
        out.append(Parsed(external_id=digest, sent_at=sent, author=author[:300], text=body))
    if not out:
        raise WhatsAppError("no WhatsApp messages found: upload the file from “Export chat”")
    return out
