from fastapi import APIRouter

router = APIRouter(prefix="/jobs", tags=["jobs"])


@router.get("/ping")
async def ping() -> dict:
    return {"module": "jobs", "status": "stub"}
