"""Google Calendar via REST (httpx).

Refresh tokens are stored Fernet-encrypted; access tokens are refreshed on demand.
"""

import base64
import hashlib
import json
import time
from urllib.parse import quote

import httpx
from cryptography.fernet import Fernet, InvalidToken

from app.config import settings

CALENDAR_SCOPES = (
    "https://www.googleapis.com/auth/calendar.readonly",  # calendar list
    "https://www.googleapis.com/auth/calendar.events",  # read/create/delete events
)
SCOPES = "openid email"
CALENDAR_API = "https://www.googleapis.com/calendar/v3"
TOKEN_URL = "https://oauth2.googleapis.com/token"


class GoogleError(Exception):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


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
        raise GoogleError("cannot decrypt the Google token: reconnect Google") from e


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
            raise GoogleError(self._explain(r), status=r.status_code)
        return r


class Calendar(GoogleApi):
    service = "Google Calendar"

    async def calendars(self) -> list[dict]:
        r = await self._req("GET", f"{CALENDAR_API}/users/me/calendarList")
        return r.json().get("items", [])

    async def events(
        self, calendar_id: str, time_min: str, time_max: str, max_items: int = 1000
    ) -> list[dict]:
        out: list[dict] = []
        params = {
            "timeMin": time_min,
            "timeMax": time_max,
            "singleEvents": "true",
            "orderBy": "startTime",
            "maxResults": "2500",
        }
        while True:
            r = await self._req(
                "GET", f"{CALENDAR_API}/calendars/{quote(calendar_id)}/events", params=params
            )
            data = r.json()
            out += data.get("items", [])
            if not data.get("nextPageToken") or len(out) >= max_items:
                return out
            params["pageToken"] = data["nextPageToken"]

    async def create_event(self, calendar_id: str, body: dict) -> dict:
        r = await self._req(
            "POST", f"{CALENDAR_API}/calendars/{quote(calendar_id)}/events", json=body
        )
        return r.json()

    async def patch_event(self, calendar_id: str, event_id: str, body: dict) -> dict:
        r = await self._req(
            "PATCH",
            f"{CALENDAR_API}/calendars/{quote(calendar_id)}/events/{quote(event_id)}",
            json=body,
        )
        return r.json()

    async def delete_event(self, calendar_id: str, event_id: str) -> None:
        try:
            await self._req(
                "DELETE",
                f"{CALENDAR_API}/calendars/{quote(calendar_id)}/events/{quote(event_id)}",
            )
        except GoogleError as e:
            if e.status not in (404, 410):  # already gone counts as deleted
                raise
