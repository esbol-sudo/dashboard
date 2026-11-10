"""Google Drive via REST (httpx). Scope: drive.file - the app sees only files it created.

The resume HTML is uploaded with conversion to a native Google Doc; the PDF is exported
from that Doc and stored next to it, both in a "LifeOS Resumes" folder.
Refresh tokens are stored Fernet-encrypted; access tokens are refreshed on demand.
"""

import base64
import hashlib
import json
import time
from dataclasses import dataclass

import httpx
from cryptography.fernet import Fernet, InvalidToken

from app.config import settings

SCOPES = "openid email https://www.googleapis.com/auth/drive.file"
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
        raise GoogleError("токен Google не расшифровывается: переподключите Google") from e


def folder_url(folder_id: str | None) -> str | None:
    return f"https://drive.google.com/drive/folders/{folder_id}" if folder_id else None


@dataclass
class DriveFile:
    id: str
    url: str


class Drive:
    def __init__(self, refresh_token: str, client: httpx.AsyncClient):
        self.refresh_token = refresh_token
        self.client = client
        self._access: str | None = None
        self._expires = 0.0

    async def _token(self) -> str:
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
            raise GoogleError("доступ к Google отозван или истёк: переподключите Google")
        r.raise_for_status()
        data = r.json()
        self._access = data["access_token"]
        self._expires = time.time() + data.get("expires_in", 3600)
        return self._access

    async def _req(self, method: str, url: str, **kw) -> httpx.Response:
        headers = {"Authorization": f"Bearer {await self._token()}", **kw.pop("headers", {})}
        r = await self.client.request(method, url, headers=headers, **kw)
        if r.status_code >= 400:
            raise GoogleError(f"Google Drive {r.status_code}: {r.text[:300]}")
        return r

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

    async def export_pdf(self, doc_id: str) -> bytes:
        r = await self._req(
            "GET", f"{DRIVE}/{doc_id}/export", params={"mimeType": "application/pdf"}
        )
        return r.content

    async def upload_pdf(self, pdf: bytes, name: str, folder_id: str) -> DriveFile:
        meta = {"name": name, "mimeType": "application/pdf", "parents": [folder_id]}
        return await self._multipart(meta, pdf, "application/pdf")
