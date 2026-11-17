"""Google Drive and Calendar via REST (httpx).

Drive scope: drive.file - the app sees only files it created. Calendar scopes are requested
only when the user connects the calendar (incremental authorization, one refresh token).

The resume HTML is uploaded with conversion to a native Google Doc; the PDF is exported
from that Doc and stored next to it, both in a "LifeOS Resumes" folder.
Refresh tokens are stored Fernet-encrypted; access tokens are refreshed on demand.
"""

import base64
import hashlib
import json
import time
from dataclasses import dataclass
from urllib.parse import quote

import httpx
from cryptography.fernet import Fernet, InvalidToken

from app.config import settings

DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file"
CALENDAR_SCOPES = (
    "https://www.googleapis.com/auth/calendar.readonly",  # calendar list
    "https://www.googleapis.com/auth/calendar.events",  # read/create/delete events
)
SCOPES = f"openid email {DRIVE_SCOPE}"
CALENDAR_API = "https://www.googleapis.com/calendar/v3"
TOKEN_URL = "https://oauth2.googleapis.com/token"
DRIVE = "https://www.googleapis.com/drive/v3/files"
UPLOAD = "https://www.googleapis.com/upload/drive/v3/files"
FOLDER_NAME = "LifeOS Resumes"
GDOC = "application/vnd.google-apps.document"


class GoogleError(Exception):
    pass


def _fernet() -> Fernet:
    # key derived from SECRET_KEY: rotating SECRET_KEY means reconnecting Google
    key = base64.urlsafe_b64encode(hashlib.sha256(settings.secret_key.encode()).digest())
    return Fernet(key)


def encrypt(token: str) -> str:
    return _fernet().encrypt(token.encode()).decode()


def decrypt(blob: str) -> str:
    try:
        return _fernet().decrypt(blob.encode()).decode()
    except InvalidToken as e:
        raise GoogleError("cannot decrypt the Google token: reconnect Google Drive") from e


def folder_url(folder_id: str | None) -> str | None:
    return f"https://drive.google.com/drive/folders/{folder_id}" if folder_id else None


@dataclass
class DriveFile:
    id: str
    url: str


def has_calendar(scopes: str | None) -> bool:
    return all(sc in (scopes or "") for sc in CALENDAR_SCOPES)


# access tokens live ~1h; share them between requests (key: hash of the refresh token)
_TOKENS: dict[str, tuple[str, float]] = {}


class GoogleApi:
    """Shared OAuth plumbing: refreshes the access token on demand."""

    service = "Google"

    def _explain(self, r: httpx.Response) -> str:
        try:
            body = r.json()
        except ValueError:
            body = None
        err = body.get("error") if isinstance(body, dict) else None
        if isinstance(err, dict):
            msg, reasons = str(err.get("message", "")), json.dumps(err.get("details", []))
        else:
            msg, reasons = r.text[:300], ""
        if "SERVICE_DISABLED" in reasons or "has not been used in project" in msg:
            return (
                f"{self.service} API is not enabled in the Google Cloud project. "
                "Enable it in Google Cloud Console → APIs & Services → Library, "
                "wait a minute and retry."
            )
        if r.status_code in (401, 403) and "insufficient" in msg.lower():
            return f"{self.service}: permission not granted, reconnect and tick all checkboxes"
        return f"{self.service} {r.status_code}: {msg[:300]}"

    def __init__(self, refresh_token: str, client: httpx.AsyncClient):
        self.refresh_token = refresh_token
        self.client = client
        self._access: str | None = None
        self._expires = 0.0
        self._cache_key = hashlib.sha256(refresh_token.encode()).hexdigest()

    async def _token(self) -> str:
        if not self._access:  # reuse a token another request already refreshed
            self._access, self._expires = _TOKENS.get(self._cache_key, (None, 0.0))
        if self._access and time.time() < self._expires - 60:
            return self._access
        r = await self.client.post(
            TOKEN_URL,
            data={
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "refresh_token": self.refresh_token,
                "grant_type": "refresh_token",
            },
        )
        if r.status_code == 400 and "invalid_grant" in r.text:
            raise GoogleError("Google access was revoked or expired: reconnect Google")
        r.raise_for_status()
        data = r.json()
        self._access = data["access_token"]
        self._expires = time.time() + data.get("expires_in", 3600)
        _TOKENS[self._cache_key] = (self._access, self._expires)
        return self._access

    async def _req(self, method: str, url: str, **kw) -> httpx.Response:
        extra = kw.pop("headers", {})
        r = await self.client.request(
            method, url, headers={"Authorization": f"Bearer {await self._token()}", **extra}, **kw
        )
        if r.status_code == 401:  # cached token revoked or expired early: refresh once
            _TOKENS.pop(self._cache_key, None)
            self._access = None
            r = await self.client.request(
                method,
                url,
                headers={"Authorization": f"Bearer {await self._token()}", **extra},
                **kw,
            )
        if r.status_code >= 400:
            raise GoogleError(self._explain(r))
        return r


class Drive(GoogleApi):
    service = "Google Drive"

    async def ensure_folder(self, folder_id: str | None) -> str:
        if folder_id:
            try:
                r = await self._req("GET", f"{DRIVE}/{folder_id}", params={"fields": "id,trashed"})
                if not r.json().get("trashed"):
                    return folder_id
            except GoogleError:
                pass  # deleted by the user: create a new one
        r = await self._req(
            "POST",
            DRIVE,
            params={"fields": "id"},
            json={"name": FOLDER_NAME, "mimeType": "application/vnd.google-apps.folder"},
        )
        return r.json()["id"]

    async def _multipart(self, meta: dict, body: bytes, mime: str) -> DriveFile:
        boundary = "lifeos-boundary-7f3a"
        payload = (
            (
                f"--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"
                f"{json.dumps(meta)}\r\n--{boundary}\r\nContent-Type: {mime}\r\n\r\n"
            ).encode()
            + body
            + f"\r\n--{boundary}--".encode()
        )
        r = await self._req(
            "POST",
            UPLOAD,
            params={"uploadType": "multipart", "fields": "id,webViewLink"},
            content=payload,
            headers={"Content-Type": f"multipart/related; boundary={boundary}"},
        )
        d = r.json()
        return DriveFile(d["id"], d["webViewLink"])

    async def upload_html_as_doc(self, html: str, name: str, folder_id: str) -> DriveFile:
        meta = {"name": name, "mimeType": GDOC, "parents": [folder_id]}
        return await self._multipart(meta, html.encode(), "text/html")

    async def fit_page(self, doc_id: str, top: float, right: float, bottom: float, left: float):
        """Apply page margins (pt) and stretch every table to the new text width.

        Drive's HTML import ignores @page and sizes tables for its default 1-inch margins,
        so after narrowing the margins the layout tables (header, heading rules, date rows)
        would stop short of the text. Works with drive.file on files this app created;
        needs the Google Docs API enabled in the Cloud project.
        """
        docs = f"https://docs.googleapis.com/v1/documents/{doc_id}"
        doc = (await self._req("GET", docs)).json()
        page_w = doc.get("documentStyle", {}).get("pageSize", {}).get("width", {})
        text_w = page_w.get("magnitude", 612) - left - right

        def pt(v: float) -> dict:
            return {"magnitude": round(v, 2), "unit": "PT"}

        requests: list[dict] = [
            {
                "updateDocumentStyle": {
                    "documentStyle": {
                        "marginTop": pt(top),
                        "marginRight": pt(right),
                        "marginBottom": pt(bottom),
                        "marginLeft": pt(left),
                    },
                    "fields": "marginTop,marginRight,marginBottom,marginLeft",
                }
            }
        ]
        for el in doc.get("body", {}).get("content", []):
            table = el.get("table")
            if not table:
                continue
            cols = table.get("tableStyle", {}).get("tableColumnProperties", [])
            widths = [c.get("width", {}).get("magnitude", 0) for c in cols]
            total = sum(widths) or 1
            n = table.get("columns", len(widths)) or 1
            for i in range(n):
                share = widths[i] / total if i < len(widths) and sum(widths) else 1 / n
                requests.append(
                    {
                        "updateTableColumnProperties": {
                            "tableStartLocation": {"index": el["startIndex"]},
                            "columnIndices": [i],
                            "tableColumnProperties": {
                                "widthType": "FIXED_WIDTH",
                                "width": pt(text_w * share),
                            },
                            "fields": "widthType,width",
                        }
                    }
                )
        await self._req("POST", f"{docs}:batchUpdate", json={"requests": requests})

    async def export_pdf(self, doc_id: str) -> bytes:
        r = await self._req(
            "GET", f"{DRIVE}/{doc_id}/export", params={"mimeType": "application/pdf"}
        )
        return r.content

    async def upload_pdf(self, pdf: bytes, name: str, folder_id: str) -> DriveFile:
        meta = {"name": name, "mimeType": "application/pdf", "parents": [folder_id]}
        return await self._multipart(meta, pdf, "application/pdf")


class Calendar(GoogleApi):
    service = "Google Calendar"

    async def calendars(self) -> list[dict]:
        r = await self._req("GET", f"{CALENDAR_API}/users/me/calendarList")
        return r.json().get("items", [])

    async def events(self, calendar_id: str, time_min: str, time_max: str) -> list[dict]:
        out: list[dict] = []
        params = {
            "timeMin": time_min,
            "timeMax": time_max,
            "singleEvents": "true",
            "orderBy": "startTime",
            "maxResults": "250",
        }
        while True:
            r = await self._req(
                "GET", f"{CALENDAR_API}/calendars/{quote(calendar_id)}/events", params=params
            )
            data = r.json()
            out += data.get("items", [])
            if not data.get("nextPageToken") or len(out) >= 1000:
                return out
            params["pageToken"] = data["nextPageToken"]

    async def create_event(self, calendar_id: str, body: dict) -> dict:
        r = await self._req(
            "POST", f"{CALENDAR_API}/calendars/{quote(calendar_id)}/events", json=body
        )
        return r.json()

    async def delete_event(self, calendar_id: str, event_id: str) -> None:
        await self._req(
            "DELETE",
            f"{CALENDAR_API}/calendars/{quote(calendar_id)}/events/{quote(event_id)}",
        )
