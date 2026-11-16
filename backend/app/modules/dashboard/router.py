"""Dashboard API: metrics, habits, kanban boards and the "today" summary.

All endpoints are mounted under /dashboard and require the logged-in user (see main.py).
Dates are calendar days in the user's local time: the client passes `today`/dates explicitly.
"""

from datetime import UTC, date, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.dashboard import services
from app.modules.dashboard.models import (
    Board,
    BoardColumn,
    Habit,
    HabitCheck,
    Metric,
    MetricEntry,
    Task,
)
from app.modules.dashboard.schemas import (
    BoardDetail,
    BoardIn,
    BoardOut,
    ColumnIn,
    ColumnOut,
    ColumnPatch,
    EntryIn,
    EntryOut,
    HabitCheckOut,
    HabitIn,
    HabitOut,
    HabitPatch,
    MetricIn,
    MetricOut,
    MetricPatch,
    TaskIn,
    TaskMove,
    TaskOut,
    TaskPatch,
    TodayOut,
    TodayTask,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

DEFAULT_COLUMNS = [("Backlog", False), ("To do", False), ("In progress", False), ("Done", True)]


def _today(today: date | None) -> date:
    return today or date.today()


async def _owned[M: (Metric, Habit, Board)](
    db: AsyncSession, model: type[M], obj_id: int, user: User
) -> M:
    obj = await db.get(model, obj_id)
    if obj is None or obj.user_id != user.id:
        raise HTTPException(404, f"{model.__name__} not found")
    return obj


async def _owned_column(db: AsyncSession, column_id: int, user: User) -> BoardColumn:
    col = await db.scalar(
        select(BoardColumn).join(Board).where(BoardColumn.id == column_id, Board.user_id == user.id)
    )
    if col is None:
        raise HTTPException(404, "Column not found")
    return col


async def _owned_task(db: AsyncSession, task_id: int, user: User) -> Task:
    task = await db.scalar(
        select(Task)
        .join(BoardColumn)
        .join(Board)
        .where(Task.id == task_id, Board.user_id == user.id)
    )
    if task is None:
        raise HTTPException(404, "Task not found")
    return task


def _apply(obj: Any, patch: Any) -> None:
    for k, v in patch.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)


def _clean_labels(labels: list[str]) -> list[str]:
    seen: dict[str, None] = {}
    for label in labels:
        label = label.strip()[:40]
        if label:
            seen.setdefault(label, None)
    return list(seen)[:10]


# =============================== Metrics ===============================


@router.get("/metrics", response_model=list[MetricOut])
async def list_metrics(
    include_archived: bool = False,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> list[Metric]:
    q = select(Metric).where(Metric.user_id == user.id).order_by(Metric.position, Metric.id)
    if not include_archived:
        q = q.where(Metric.archived.is_(False))
    return list(await db.scalars(q))


@router.post("/metrics", response_model=MetricOut, status_code=201)
async def create_metric(
    body: MetricIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Metric:
    pos = await db.scalar(
        select(func.coalesce(func.max(Metric.position), -1) + 1).where(Metric.user_id == user.id)
    )
    metric = Metric(user_id=user.id, position=pos, **body.model_dump())
    db.add(metric)
    await db.commit()
    return metric


@router.patch("/metrics/{metric_id}", response_model=MetricOut)
async def update_metric(
    metric_id: int,
    body: MetricPatch,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Metric:
    metric = await _owned(db, Metric, metric_id, user)
    _apply(metric, body)
    await db.commit()
    return metric


@router.delete("/metrics/{metric_id}", status_code=204)
async def delete_metric(
    metric_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _owned(db, Metric, metric_id, user))
    await db.commit()
    return Response(status_code=204)


@router.get("/metrics/entries", response_model=list[EntryOut])
async def list_entries(
    start: date,
    end: date,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> list[MetricEntry]:
    q = (
        select(MetricEntry)
        .join(Metric)
        .where(Metric.user_id == user.id, MetricEntry.date.between(start, end))
        .order_by(MetricEntry.date)
    )
    return list(await db.scalars(q))


@router.put("/metrics/{metric_id}/entries/{day}", response_model=EntryOut)
async def upsert_entry(
    metric_id: int,
    day: date,
    body: EntryIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> MetricEntry:
    await _owned(db, Metric, metric_id, user)
    stmt = (
        insert(MetricEntry)
        .values(metric_id=metric_id, date=day, value=body.value, note=body.note)
        .on_conflict_do_update(
            index_elements=["metric_id", "date"],
            set_={"value": body.value, "note": body.note},
        )
        .returning(MetricEntry)
    )
    entry = (await db.scalars(stmt)).one()
    await db.commit()
    return entry


@router.delete("/metrics/{metric_id}/entries/{day}", status_code=204)
async def delete_entry(
    metric_id: int,
    day: date,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Response:
    await _owned(db, Metric, metric_id, user)
    await db.execute(
        delete(MetricEntry).where(MetricEntry.metric_id == metric_id, MetricEntry.date == day)
    )
    await db.commit()
    return Response(status_code=204)


# =============================== Habits ===============================


def _habit_out(habit: Habit, checks: set[date], today: date) -> HabitOut:
    return HabitOut(
        id=habit.id,
        name=habit.name,
        color=habit.color,
        days_of_week=habit.days_of_week,
        position=habit.position,
        archived=habit.archived,
        created_at=habit.created_at,
        due_today=services.is_due(today, habit.days_of_week),
        done_today=today in checks,
        current_streak=services.current_streak(checks, habit.days_of_week, today),
        best_streak=services.best_streak(checks, habit.days_of_week),
        total_checks=len(checks),
    )


async def _checks_by_habit(db: AsyncSession, habit_ids: list[int]) -> dict[int, set[date]]:
    result: dict[int, set[date]] = {h: set() for h in habit_ids}
    if habit_ids:
        rows = await db.execute(
            select(HabitCheck.habit_id, HabitCheck.date).where(HabitCheck.habit_id.in_(habit_ids))
        )
        for hid, d in rows:
            result[hid].add(d)
    return result


@router.get("/habits", response_model=list[HabitOut])
async def list_habits(
    today: date | None = None,
    include_archived: bool = False,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> list[HabitOut]:
    q = select(Habit).where(Habit.user_id == user.id).order_by(Habit.position, Habit.id)
    if not include_archived:
        q = q.where(Habit.archived.is_(False))
    habits = list(await db.scalars(q))
    checks = await _checks_by_habit(db, [h.id for h in habits])
    day = _today(today)
    return [_habit_out(h, checks[h.id], day) for h in habits]


@router.post("/habits", response_model=HabitOut, status_code=201)
async def create_habit(
    body: HabitIn,
    today: date | None = None,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> HabitOut:
    pos = await db.scalar(
        select(func.coalesce(func.max(Habit.position), -1) + 1).where(Habit.user_id == user.id)
    )
    habit = Habit(user_id=user.id, position=pos, **body.model_dump())
    db.add(habit)
    await db.commit()
    return _habit_out(habit, set(), _today(today))


@router.patch("/habits/{habit_id}", response_model=HabitOut)
async def update_habit(
    habit_id: int,
    body: HabitPatch,
    today: date | None = None,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> HabitOut:
    habit = await _owned(db, Habit, habit_id, user)
    _apply(habit, body)
    await db.commit()
    checks = await _checks_by_habit(db, [habit.id])
    return _habit_out(habit, checks[habit.id], _today(today))


@router.delete("/habits/{habit_id}", status_code=204)
async def delete_habit(
    habit_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _owned(db, Habit, habit_id, user))
    await db.commit()
    return Response(status_code=204)


@router.get("/habits/checks", response_model=list[HabitCheckOut])
async def list_checks(
    start: date,
    end: date,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> list[HabitCheck]:
    q = (
        select(HabitCheck)
        .join(Habit)
        .where(Habit.user_id == user.id, HabitCheck.date.between(start, end))
        .order_by(HabitCheck.date)
    )
    return list(await db.scalars(q))


@router.put("/habits/{habit_id}/checks/{day}", status_code=204)
async def check_habit(
    habit_id: int,
    day: date,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Response:
    await _owned(db, Habit, habit_id, user)
    await db.execute(
        insert(HabitCheck).values(habit_id=habit_id, date=day).on_conflict_do_nothing()
    )
    await db.commit()
    return Response(status_code=204)


@router.delete("/habits/{habit_id}/checks/{day}", status_code=204)
async def uncheck_habit(
    habit_id: int,
    day: date,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Response:
    await _owned(db, Habit, habit_id, user)
    await db.execute(
        delete(HabitCheck).where(HabitCheck.habit_id == habit_id, HabitCheck.date == day)
    )
    await db.commit()
    return Response(status_code=204)


# =============================== Kanban ===============================


async def _create_board(db: AsyncSession, user: User, name: str) -> Board:
    pos = await db.scalar(
        select(func.coalesce(func.max(Board.position), -1) + 1).where(Board.user_id == user.id)
    )
    board = Board(user_id=user.id, name=name, position=pos)
    board.columns = [
        BoardColumn(name=n, is_done=done, position=(i + 1) * services.POSITION_STEP)
        for i, (n, done) in enumerate(DEFAULT_COLUMNS)
    ]
    db.add(board)
    await db.flush()
    return board


@router.get("/boards", response_model=list[BoardOut])
async def list_boards(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[Board]:
    q = select(Board).where(Board.user_id == user.id).order_by(Board.position, Board.id)
    boards = list(await db.scalars(q))
    if not boards:  # first visit: give the user a ready-to-use board
        boards = [await _create_board(db, user, "Tasks")]
        await db.commit()
    return boards


@router.post("/boards", response_model=BoardOut, status_code=201)
async def create_board(
    body: BoardIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Board:
    board = await _create_board(db, user, body.name)
    await db.commit()
    return board


@router.patch("/boards/{board_id}", response_model=BoardOut)
async def rename_board(
    board_id: int,
    body: BoardIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Board:
    board = await _owned(db, Board, board_id, user)
    board.name = body.name
    await db.commit()
    return board


@router.delete("/boards/{board_id}", status_code=204)
async def delete_board(
    board_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _owned(db, Board, board_id, user))
    await db.commit()
    return Response(status_code=204)


@router.get("/boards/{board_id}", response_model=BoardDetail)
async def get_board(
    board_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Board:
    board = await db.scalar(
        select(Board)
        .where(Board.id == board_id, Board.user_id == user.id)
        .options(selectinload(Board.columns).selectinload(BoardColumn.tasks))
    )
    if board is None:
        raise HTTPException(404, "Board not found")
    return board


@router.post("/boards/{board_id}/columns", response_model=ColumnOut, status_code=201)
async def create_column(
    board_id: int,
    body: ColumnIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> BoardColumn:
    await _owned(db, Board, board_id, user)
    last = await db.scalar(
        select(func.max(BoardColumn.position)).where(BoardColumn.board_id == board_id)
    )
    col = BoardColumn(
        board_id=board_id, position=services.position_between(last, None), **body.model_dump()
    )
    col.tasks = []  # new column: avoid a lazy load when serialising
    db.add(col)
    await db.commit()
    return col


@router.patch("/columns/{column_id}", response_model=ColumnOut)
async def update_column(
    column_id: int,
    body: ColumnPatch,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> BoardColumn:
    col = await _owned_column(db, column_id, user)
    _apply(col, body)
    await db.commit()
    await db.refresh(col, ["tasks"])
    return col


@router.delete("/columns/{column_id}", status_code=204)
async def delete_column(
    column_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    col = await _owned_column(db, column_id, user)
    if await db.scalar(select(func.count()).where(Task.column_id == column_id)):
        raise HTTPException(409, "Column is not empty: move or delete its tasks first")
    await db.delete(col)
    await db.commit()
    return Response(status_code=204)


@router.post("/tasks", response_model=TaskOut, status_code=201)
async def create_task(
    body: TaskIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Task:
    col = await _owned_column(db, body.column_id, user)
    last = await db.scalar(select(func.max(Task.position)).where(Task.column_id == col.id))
    data = body.model_dump()
    data["labels"] = _clean_labels(data["labels"])
    task = Task(**data, position=services.position_between(last, None))
    if col.is_done:
        task.completed_at = datetime.now(UTC)
    db.add(task)
    await db.commit()
    await db.refresh(task)
    return task


@router.patch("/tasks/{task_id}", response_model=TaskOut)
async def update_task(
    task_id: int,
    body: TaskPatch,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Task:
    task = await _owned_task(db, task_id, user)
    _apply(task, body)
    if body.labels is not None:
        task.labels = _clean_labels(body.labels)
    await db.commit()
    await db.refresh(task)
    return task


async def _neighbour_position(
    db: AsyncSession, task_id: int | None, column_id: int, moving_id: int
) -> float | None:
    if task_id is None:
        return None
    if task_id == moving_id:
        raise HTTPException(400, "A task cannot be its own neighbour")
    pos = await db.scalar(
        select(Task.position).where(Task.id == task_id, Task.column_id == column_id)
    )
    if pos is None:
        raise HTTPException(400, f"Neighbour task {task_id} is not in the target column")
    return pos


@router.post("/tasks/{task_id}/move", response_model=TaskOut)
async def move_task(
    task_id: int,
    body: TaskMove,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Task:
    task = await _owned_task(db, task_id, user)
    col = await _owned_column(db, body.column_id, user)

    above = await _neighbour_position(db, body.after_task_id, col.id, task.id)
    below = await _neighbour_position(db, body.before_task_id, col.id, task.id)
    if above is None and below is None and (body.after_task_id or body.before_task_id) is None:
        # dropped into a column without specifying neighbours -> append at the end
        above = await db.scalar(
            select(func.max(Task.position)).where(Task.column_id == col.id, Task.id != task.id)
        )

    pos = services.position_between(above, below)
    if pos is None:
        # gap exhausted: renumber the column, then retry with the fresh positions
        siblings = list(
            await db.scalars(
                select(Task)
                .where(Task.column_id == col.id, Task.id != task.id)
                .order_by(Task.position)
            )
        )
        for i, t in enumerate(siblings):
            t.position = (i + 1) * services.POSITION_STEP
        await db.flush()
        above = await _neighbour_position(db, body.after_task_id, col.id, task.id)
        below = await _neighbour_position(db, body.before_task_id, col.id, task.id)
        pos = services.position_between(above, below)
        assert pos is not None

    task.column_id = col.id
    task.position = pos
    if col.is_done and task.completed_at is None:
        task.completed_at = datetime.now(UTC)
    elif not col.is_done:
        task.completed_at = None
    await db.commit()
    await db.refresh(task)
    return task


@router.delete("/tasks/{task_id}", status_code=204)
async def delete_task(
    task_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _owned_task(db, task_id, user))
    await db.commit()
    return Response(status_code=204)


# =============================== Today ===============================


@router.get("/today", response_model=TodayOut)
async def today_summary(
    today: date | None = Query(default=None, description="Client's local date"),
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> TodayOut:
    day = _today(today)

    rows = await db.execute(
        select(Task, BoardColumn.board_id, BoardColumn.name)
        .join(BoardColumn)
        .join(Board)
        .where(
            Board.user_id == user.id,
            BoardColumn.is_done.is_(False),
            Task.due_date.is_not(None),
            Task.due_date <= day,
        )
        .order_by(Task.due_date, Task.priority.desc(), Task.position)
    )
    tasks = [
        TodayTask(
            **TaskOut.model_validate(t).model_dump(),
            board_id=board_id,
            column_name=col_name,
            overdue=t.due_date is not None and t.due_date < day,
        )
        for t, board_id, col_name in rows
    ]

    habits = list(
        await db.scalars(select(Habit).where(Habit.user_id == user.id, Habit.archived.is_(False)))
    )
    due = [h for h in habits if services.is_due(day, h.days_of_week)]
    done = await db.scalar(
        select(func.count()).where(
            HabitCheck.habit_id.in_([h.id for h in due] or [-1]), HabitCheck.date == day
        )
    )

    metrics_total = await db.scalar(
        select(func.count()).where(Metric.user_id == user.id, Metric.archived.is_(False))
    )
    metrics_logged = await db.scalar(
        select(func.count())
        .select_from(MetricEntry)
        .join(Metric)
        .where(Metric.user_id == user.id, Metric.archived.is_(False), MetricEntry.date == day)
    )

    return TodayOut(
        date=day,
        tasks=tasks,
        habits_due=len(due),
        habits_done=done or 0,
        metrics_total=metrics_total or 0,
        metrics_logged=metrics_logged or 0,
    )
