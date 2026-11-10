from fastapi import APIRouter

router = APIRouter(prefix="/resumes", tags=["resumes"])


@router.get("/ping")
async def ping() -> dict:
    return {"module": "resumes", "status": "stub"}
