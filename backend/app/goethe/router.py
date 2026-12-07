from dataclasses import asdict

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert

from app.core.auth import CurrentUserDep
from app.core.database import SessionDep
from app.goethe.content import BY_ID, MODULES, Item
from app.goethe.models import GoetheDone
from app.goethe.schemas import GoetheDoneIn, GoetheItemOut, GoetheModuleOut

router = APIRouter(tags=["goethe"])


def _item_out(item: Item, done: bool) -> GoetheItemOut:
    return GoetheItemOut(**asdict(item), done=done)


@router.get("/goethe")
async def list_modules(user: CurrentUserDep, session: SessionDep) -> list[GoetheModuleOut]:
    """The A1 practice links by exam module, with the learner's done ticks."""
    done = set(
        await session.scalars(select(GoetheDone.item_id).where(GoetheDone.user_id == user.id))
    )
    return [
        GoetheModuleOut(
            key=module.key,
            title=module.title,
            english=module.english,
            items=[_item_out(item, item.id in done) for item in module.items],
        )
        for module in MODULES
    ]


@router.put("/goethe/{item_id}")
async def set_done(
    item_id: str, body: GoetheDoneIn, user: CurrentUserDep, session: SessionDep
) -> GoetheItemOut:
    """Ticks or unticks one item. Safe to repeat."""
    item = BY_ID.get(item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown exercise")
    if body.completed:
        await session.execute(
            insert(GoetheDone)
            .values(user_id=user.id, item_id=item_id)
            .on_conflict_do_nothing(constraint="uq_goethe_done_item")
        )
    else:
        await session.execute(
            delete(GoetheDone).where(GoetheDone.user_id == user.id, GoetheDone.item_id == item_id)
        )
    await session.commit()
    return _item_out(item, body.completed)
