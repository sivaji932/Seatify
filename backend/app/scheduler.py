from datetime import datetime, timedelta, timezone
from typing import Any, Dict

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .config import RESET_INTERVAL_HOURS, RESET_MINUTE_UTC, SWEEP_INTERVAL_SECONDS
from .database import SessionLocal
from .models import AppMeta, Booking, Hold, Seat
from .state import assert_transition, effective_status
from .ws import manager


def build_seats_snapshot(db: Session, event_type: str = "seat_update") -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    seats = db.scalars(select(Seat).order_by(Seat.id)).all()

    booked = 0
    held = 0
    available = 0
    seat_items = []

    for seat in seats:
        status = effective_status(seat.status, seat.held_until, now)
        held_until = seat.held_until if status == "HELD" else None

        if status == "BOOKED":
            booked += 1
        elif status == "HELD":
            held += 1
        else:
            available += 1

        seat_items.append(
            {
                "id": seat.id,
                "label": seat.label,
                "section": seat.section,
                "row": seat.row,
                "col": seat.col,
                "status": status,
                "held_until": held_until.isoformat() if held_until else None,
            }
        )

    return {
        "type": event_type,
        "seats": seat_items,
        "total": len(seat_items),
        "booked": booked,
        "held": held,
        "available": available,
    }


def get_next_reset_at() -> datetime:
    now = datetime.now(timezone.utc)
    next_slot_hour = ((now.hour // RESET_INTERVAL_HOURS) + 1) * RESET_INTERVAL_HOURS
    base = now.replace(hour=0, minute=RESET_MINUTE_UTC, second=0, microsecond=0)
    candidate = base + timedelta(hours=next_slot_hour)

    # Handle case where current hour matches a reset slot but minute hasn't passed yet
    current_slot = base + timedelta(hours=(now.hour // RESET_INTERVAL_HOURS) * RESET_INTERVAL_HOURS)
    if current_slot > now:
        return current_slot
    return candidate


async def sweep_expired_holds() -> None:
    """Find HELD seats past held_until, release them, and broadcast live."""
    now = datetime.now(timezone.utc)
    released_count = 0
    snapshot = None

    with SessionLocal() as db:
        expired_seats = (
            db.scalars(
                select(Seat)
                .where(Seat.status == "HELD", Seat.held_until <= now)
                .order_by(Seat.id)
                .with_for_update(skip_locked=True)
            )
            .all()
        )

        if expired_seats:
            hold_ids = {s.hold_id for s in expired_seats if s.hold_id}
            for seat in expired_seats:
                assert_transition(seat.status, "AVAILABLE")
                seat.status = "AVAILABLE"
                seat.held_until = None
                seat.hold_id = None
                released_count += 1

            if hold_ids:
                holds = db.scalars(
                    select(Hold).where(Hold.id.in_(hold_ids), Hold.status == "ACTIVE")
                ).all()
                for hold in holds:
                    hold.status = "EXPIRED"

            db.commit()
            snapshot = build_seats_snapshot(db, event_type="seat_update")

    if released_count > 0 and snapshot is not None:
        await manager.broadcast(snapshot)


def get_last_reset_slot(now: datetime | None = None) -> datetime:
    """Return the most recent scheduled UTC reset boundary <= now."""
    current = now or datetime.now(timezone.utc)
    base = current.replace(hour=0, minute=RESET_MINUTE_UTC, second=0, microsecond=0)
    slot_hour = (current.hour // RESET_INTERVAL_HOURS) * RESET_INTERVAL_HOURS
    slot = base + timedelta(hours=slot_hour)
    if slot > current:
        slot -= timedelta(hours=RESET_INTERVAL_HOURS)
    return slot


def perform_full_reset(db: Session, now: datetime | None = None) -> None:
    """Clear bookings/holds, reset all seats to AVAILABLE, and record last_reset_at."""
    timestamp = now or datetime.now(timezone.utc)
    db.execute(delete(Booking))
    seats = db.scalars(select(Seat).order_by(Seat.id).with_for_update()).all()
    for seat in seats:
        seat.status = "AVAILABLE"
        seat.held_until = None
        seat.hold_id = None
    db.execute(delete(Hold))

    meta = db.scalars(select(AppMeta).where(AppMeta.id == 1).with_for_update()).first()
    if meta is None:
        db.add(AppMeta(id=1, last_reset_at=timestamp))
    else:
        meta.last_reset_at = timestamp
    db.commit()


def ensure_reset_if_due(db: Session) -> bool:
    """
    Lazy reset guard for sleeping hosts (e.g. Render free tier).
    If a scheduled UTC reset boundary passed since last_reset_at, reset now.
    """
    now = datetime.now(timezone.utc)
    last_slot = get_last_reset_slot(now)

    meta = db.scalars(select(AppMeta).where(AppMeta.id == 1).with_for_update()).first()
    if meta is None:
        db.add(AppMeta(id=1, last_reset_at=now))
        db.commit()
        return False

    if meta.last_reset_at < last_slot:
        perform_full_reset(db, now)
        return True

    return False


async def daily_full_reset() -> None:
    """Reset all seats to AVAILABLE and clear all bookings and holds."""
    with SessionLocal() as db:
        perform_full_reset(db)
        snapshot = build_seats_snapshot(db, event_type="full_reset")

    await manager.broadcast(snapshot)


def create_scheduler() -> AsyncIOScheduler:
    scheduler = AsyncIOScheduler(timezone=timezone.utc)
    scheduler.add_job(
        sweep_expired_holds,
        trigger="interval",
        seconds=SWEEP_INTERVAL_SECONDS,
        id="sweep_expired_holds",
        replace_existing=True,
        max_instances=1,
    )
    scheduler.add_job(
        daily_full_reset,
        trigger=CronTrigger(
            hour=f"*/{RESET_INTERVAL_HOURS}",
            minute=RESET_MINUTE_UTC,
            timezone=timezone.utc,
        ),
        id="daily_full_reset",
        replace_existing=True,
        max_instances=1,
    )
    return scheduler
