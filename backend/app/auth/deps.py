from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.config import settings
from app.db import get_session

SESSION_USER_KEY = "uid"


async def get_or_create_user(db: AsyncSession, email: str) -> User:
    existing = await db.scalar(select(User).where(User.email == email.lower()))
    if existing is not None:
        return existing
    user = User(email=email.lower())
    db.add(user)
    await db.flush()
    return user


async def current_user(request: Request, db: AsyncSession = Depends(get_session)) -> User:
    if settings.dev_auth_bypass and not settings.is_prod:
        if not settings.allowed_email:
            raise HTTPException(500, "DEV_AUTH_BYPASS needs ALLOWED_EMAIL")
        dev_user = await get_or_create_user(db, settings.allowed_email)
        await db.commit()
        return dev_user

    uid = request.session.get(SESSION_USER_KEY)
    user = await db.get(User, uid) if uid else None
    # Re-check the allowlist on every request, so changing ALLOWED_EMAIL revokes old sessions
    if user is None or user.email != settings.allowed_email.lower():
        request.session.clear()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return user
