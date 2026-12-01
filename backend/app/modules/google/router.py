"""Google connection (OAuth) used by the Calendar."""

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.config import settings
from app.db import get_session
from app.modules.google import client as google
from app.modules.google.models import GoogleAccount

router = APIRouter(prefix="/google", tags=["google"])

oauth = OAuth()
oauth.register(
    name="google",
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_id=settings.google_client_id,
    client_secret=settings.google_client_secret,
    client_kwargs={"scope": google.SCOPES},
)


class GoogleStatus(BaseModel):
    configured: bool  # OAuth client set up on the server
    connected: bool
    email: str | None
    calendar: bool = False  # calendar scopes granted


@router.get("/status", response_model=GoogleStatus)
async def google_status(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> GoogleStatus:
    acc = await db.get(GoogleAccount, user.id)
    return GoogleStatus(
        configured=bool(settings.google_client_id and settings.google_client_secret),
        connected=acc is not None,
        email=acc.email if acc else None,
        calendar=google.has_calendar(acc.scopes) if acc else False,
    )


@router.get("/connect")
async def google_connect(request: Request, _: User = Depends(current_user)):
    if not settings.google_client_id:
        raise HTTPException(500, "GOOGLE_CLIENT_ID is not set in .env")
    redirect_uri = f"{settings.public_url.rstrip('/')}/api/google/callback"
    # offline + consent: Google returns a refresh token every time we connect
    return await oauth.google.authorize_redirect(
        request,
        redirect_uri,
        scope=" ".join([google.SCOPES, *google.CALENDAR_SCOPES]),
        access_type="offline",
        prompt="consent",
        include_granted_scopes="true",
    )


@router.get("/callback")
async def google_callback(
    request: Request, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
):
    try:
        token = await oauth.google.authorize_access_token(request)
    except OAuthError as e:
        raise HTTPException(400, f"OAuth error: {e.error}") from e
    refresh = token.get("refresh_token")
    if not refresh:
        raise HTTPException(
            400, "Google returned no refresh token: revoke access and connect again"
        )
    granted = token.get("scope", "")
    if not google.has_calendar(granted):
        raise HTTPException(
            400,
            "Calendar access was not granted: tick the Calendar checkboxes on the Google screen",
        )
    email = (token.get("userinfo") or {}).get("email")
    acc = await db.get(GoogleAccount, user.id)
    if acc is None:
        db.add(
            GoogleAccount(
                user_id=user.id,
                email=email,
                refresh_token_enc=google.encrypt(refresh),
                scopes=granted,
            )
        )
    else:
        acc.email, acc.refresh_token_enc, acc.scopes = email, google.encrypt(refresh), granted
    await db.commit()
    return RedirectResponse("/calendar?google=connected")


@router.post("/disconnect", status_code=204)
async def google_disconnect(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    acc = await db.get(GoogleAccount, user.id)
    if acc:
        await db.delete(acc)
        await db.commit()
    return Response(status_code=204)
