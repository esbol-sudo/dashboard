"""Worker entrypoint: executes deferred tasks and fires periodic ones.

Run: python -m app.worker
"""

import asyncio
import logging

import app.models  # noqa: F401  - register every table so cross-module FKs resolve
from app.tasks import QUEUES, task_app

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")


async def main() -> None:
    async with task_app.open_async():
        await task_app.run_worker_async(queues=QUEUES, name="lifeos-worker")


if __name__ == "__main__":
    asyncio.run(main())
