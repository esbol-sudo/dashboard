"""Microsoft Graph (Teams chats and channels) via REST (httpx), delegated permissions.

Chat.Read is usually user-consentable; channel messages (ChannelMessage.Read.All) need an
admin to consent once for the tenant. Microsoft rotates refresh tokens: the new one is
handed to `on_refresh` to be stored.
"""

import asyncio
import html
import re
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
from urllib.parse import quote

import httpx

from app.config import settings

GRAPH = "https://graph.microsoft.com/v1.0"
CHAT_SCOPES = ("offline_access", "User.Read", "Chat.Read")
CHANNEL_SCOPES = ("Team.ReadBasic.All", "Channel.ReadBasic.All", "ChannelMessage.Read.All")
MAX_PAGES = 20  # 50 messages each: a day of a busy chat fits easily


def authority() -> str:
    return f"https://login.microsoftonline.com/{settings.ms_tenant}/oauth2/v2.0"


class GraphError(Exception):
    pass


@dataclass
class GraphMessage:
    id: str
    sent_at: datetime
    author: str
    text: str


_TAG = re.compile(r"<[^>]+>")
_BR = re.compile(r"<(br|/p|/div|/li)\s*/?>", re.I)


def html_to_text(body: str) -> str:
    text = _BR.sub("\n", body or "")
    text = _TAG.sub("", text)
    return re.sub(r"\n{3,}", "\n\n", html.unescape(text)).strip()


def has_channels(scopes: str | None) -> bool:
    return all(s.lower() in (scopes or "").lower() for s in CHANNEL_SCOPES)


def _parse_msg(m: dict, prefix: str = "") -> GraphMessage | None:
    if m.get("messageType") != "message" or m.get("deletedDateTime"):
        return None
    body = m.get("body") or {}
    text = body.get("content") or ""
    if body.get("contentType") == "html":
        text = html_to_text(text)
    for a in m.get("attachments") or []:
        if a.get("name"):
            text += f"\n[attachment: {a['name']}]"
    if not text.strip():
        return None
    who = (m.get("from") or {}).get("user") or (m.get("from") or {}).get("application") or {}
    return GraphMessage(
        id=prefix + m["id"],
        sent_at=datetime.fromisoformat(m["createdDateTime"].replace("Z", "+00:00")),
        author=who.get("displayName") or "Unknown",
        text=text.strip(),
    )


class Graph:
    def __init__(
        self,
        refresh_token: str,
        client: httpx.AsyncClient,
        on_refresh: Callable[[str], Awaitable[None]] | None = None,
    ):
        self.refresh_token = refresh_token
        self.client = client
        self.on_refresh = on_refresh
        self._access: str | None = None
        self._expires = 0.0

    async def _token(self) -> str:
        if self._access and time.time() < self._expires - 60:
            return self._access
        r = await self.client.post(
            f"{authority()}/token",
            data={
                "client_id": settings.ms_client_id,
                "client_secret": settings.ms_client_secret,
                "refresh_token": self.refresh_token,
                "grant_type": "refresh_token",
            },
        )
        if r.status_code != 200:
            err = r.json().get("error_description", r.text) if r.content else r.text
            raise GraphError(f"Microsoft sign-in expired or was revoked: reconnect ({err[:200]})")
        data = r.json()
        self._access, self._expires = data["access_token"], time.time() + data["expires_in"]
        new = data.get("refresh_token")
        if new and new != self.refresh_token:
            self.refresh_token = new
            if self.on_refresh:
                await self.on_refresh(new)
        return self._access

    async def get(self, url: str, **params) -> dict:
        full = url if url.startswith("https://") else f"{GRAPH}{url}"
        for attempt in range(3):
            r = await self.client.get(
                full,
                params=params or None,
                headers={"Authorization": f"Bearer {await self._token()}"},
            )
            if r.status_code == 429 and attempt < 2:  # throttled: Graph says how long
                await asyncio.sleep(min(int(r.headers.get("Retry-After", "5")), 30))
                continue
            if r.status_code == 401 and attempt == 0:
                self._access = None
                continue
            if r.status_code >= 400:
                try:
                    msg = r.json()["error"]["message"]
                except (ValueError, KeyError, TypeError):
                    msg = r.text[:300]
                if r.status_code == 403:
                    msg += " (your organization may require admin consent for this permission)"
                raise GraphError(f"Microsoft Graph {r.status_code}: {msg[:400]}")
            return r.json()
        raise GraphError("Microsoft Graph is throttling requests, try again later")

    async def me(self) -> dict:
        return await self.get("/me", **{"$select": "displayName,mail,userPrincipalName"})

    async def chats(self) -> list[dict]:
        """Recent chats with a readable name (topic, or the other members' names)."""
        me = await self.me()
        mine = me.get("displayName")
        data = await self.get("/me/chats", **{"$expand": "members", "$top": "50"})
        out = []
        for c in data.get("value", []):
            names = [
                m.get("displayName")
                for m in c.get("members") or []
                if m.get("displayName") and m.get("displayName") != mine
            ]
            label = c.get("topic") or ", ".join(names[:4]) or "Chat"
            if not c.get("topic") and len(names) > 4:
                label += f" +{len(names) - 4}"
            out.append({"id": c["id"], "name": label, "type": c.get("chatType")})
        return out

    async def channels(self) -> list[dict]:
        teams = (await self.get("/me/joinedTeams")).get("value", [])
        out = []
        for t in teams:
            chans = (await self.get(f"/teams/{t['id']}/channels")).get("value", [])
            for c in chans:
                out.append(
                    {
                        "id": f"{t['id']}/{c['id']}",
                        "name": f"{t.get('displayName')} › {c.get('displayName')}",
                        "type": "channel",
                    }
                )
        return out

    async def chat_messages(self, chat_id: str, since: datetime) -> list[GraphMessage]:
        out: list[GraphMessage] = []
        url = f"/chats/{quote(chat_id)}/messages"
        params = {"$top": "50", "$orderby": "createdDateTime desc"}
        for _ in range(MAX_PAGES):
            data = await self.get(url, **params)
            page = data.get("value", [])
            for m in page:
                msg = _parse_msg(m)
                if msg and msg.sent_at >= since:
                    out.append(msg)
            oldest = min((m["createdDateTime"] for m in page), default=None)
            nxt = data.get("@odata.nextLink")
            if not nxt or oldest is None or oldest < since.isoformat().replace("+00:00", "Z"):
                break
            url, params = nxt, {}
        return out

    async def channel_messages(self, ref: str, since: datetime) -> list[GraphMessage]:
        team_id, channel_id = ref.split("/", 1)
        out: list[GraphMessage] = []
        url = f"/teams/{quote(team_id)}/channels/{quote(channel_id)}/messages"
        params = {"$top": "50", "$expand": "replies"}
        for _ in range(MAX_PAGES):
            data = await self.get(url, **params)
            page = data.get("value", [])
            active = False
            for m in page:
                thread = [m, *(m.get("replies") or [])]
                for t in thread:
                    msg = _parse_msg(t, prefix="" if t is m else f"{m['id']}/")
                    if msg and msg.sent_at >= since:
                        out.append(msg)
                        active = True
            nxt = data.get("@odata.nextLink")
            if not nxt or not active:  # threads come newest first: stop at a quiet page
                break
            url, params = nxt, {}
        return out
