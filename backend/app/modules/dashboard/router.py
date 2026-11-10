from fastapi import APIRouter

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/ping")
async def ping() -> dict:
    return {"module": "dashboard", "status": "stub"}
