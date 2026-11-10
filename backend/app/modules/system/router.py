from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.auth.deps import current_user
from app.tasks import echo

router = APIRouter(prefix="/system", tags=["system"], dependencies=[Depends(current_user)])


class EchoIn(BaseModel):
    message: str


class EchoOut(BaseModel):
    job_id: int


@router.post("/echo", response_model=EchoOut)
async def defer_echo(body: EchoIn) -> EchoOut:
    """Enqueue a test task - verifies API -> queue -> worker wiring."""
    job_id = await echo.defer_async(message=body.message)
    return EchoOut(job_id=job_id)
