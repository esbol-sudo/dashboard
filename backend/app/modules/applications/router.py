from fastapi import APIRouter

router = APIRouter(prefix="/applications", tags=["applications"])


@router.get("/ping")
async def ping() -> dict:
    return {"module": "applications", "status": "stub"}
