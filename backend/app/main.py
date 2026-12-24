import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

from fastapi import Depends, FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import CORS_ORIGINS, HOLD_TTL_SECONDS
from .database import Base, SessionLocal, engine, get_db
from .models import Booking, Hold, Seat
from .scheduler import (
    build_seats_snapshot,
    create_scheduler,
    ensure_reset_if_due,
    get_next_reset_at,
)
from .schemas import (
    CancelHoldResponse,
    ConfirmHoldResponse,
    HoldRequest,
    HoldResponse,
    ResetInfoResponse,
    SeatsSnapshotOut,
)
from .seed import seed_seats
from .state import assert_transition, effective_status
from .ws import manager


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create tables and seed the 96 seats idempotently on startup
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_seats(db)
        ensure_reset_if_due(db)

    scheduler = create_scheduler()
    scheduler.start()
    try:
        yield
    finally:
        scheduler.shutdown(wait=False)


app = FastAPI(title="Seatify API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/seats", response_model=SeatsSnapshotOut)
def get_seats(db: Session = Depends(get_db)):
    ensure_reset_if_due(db)
    snapshot = build_seats_snapshot(db)
    return snapshot


@app.get("/reset-info", response_model=ResetInfoResponse)
def get_reset_info():
    return {"next_reset_at": get_next_reset_at()}


@app.post("/hold", response_model=HoldResponse)
async def create_hold(payload: HoldRequest, db: Session = Depends(get_db)):
    # Deduplicate and sort ascending to prevent deadlocks when locking multiple rows
    requested_ids = sorted(set(payload.seat_ids))
    now = datetime.now(timezone.utc)

    seats = (
        db.scalars(
            select(Seat)
            .where(Seat.id.in_(requested_ids))
            .order_by(Seat.id)
            .with_for_update()
        )
        .all()
    )

    if len(seats) != len(requested_ids):
        found_ids = {s.id for s in seats}
        missing = [sid for sid in requested_ids if sid not in found_ids]
        raise HTTPException(
            status_code=404,
            detail=f"Unknown seat IDs: {missing}",
        )

    # Check all-or-nothing availability (treat expired HELD seats as AVAILABLE)
    unavailable_labels = [
        seat.label
        for seat in seats
        if effective_status(seat.status, seat.held_until, now) != "AVAILABLE"
    ]
    if unavailable_labels:
        db.rollback()
        return JSONResponse(
            status_code=409,
            content={
                "detail": f"Seats {', '.join(unavailable_labels)} are no longer available.",
                "unavailable_seats": unavailable_labels,
            },
        )

    # Release any logically-expired holds on these rows before taking ownership
    expired_hold_ids = {
        seat.hold_id for seat in seats if seat.status == "HELD" and seat.hold_id
    }
    if expired_hold_ids:
        old_holds = db.scalars(
            select(Hold).where(Hold.id.in_(expired_hold_ids), Hold.status == "ACTIVE")
        ).all()
        for old_hold in old_holds:
            old_hold.status = "EXPIRED"

    hold_id = str(uuid.uuid4())
    held_until = now + timedelta(seconds=HOLD_TTL_SECONDS)

    hold = Hold(id=hold_id, status="ACTIVE", expires_at=held_until)
    db.add(hold)
    db.flush()

    for seat in seats:
        if seat.status == "HELD":
            assert_transition(seat.status, "AVAILABLE")
            seat.status = "AVAILABLE"
        assert_transition(seat.status, "HELD")
        seat.status = "HELD"
        seat.held_until = held_until
        seat.hold_id = hold_id

    db.commit()

    snapshot = build_seats_snapshot(db, event_type="seat_update")
    await manager.broadcast(snapshot)

    return {
        "hold_id": hold_id,
        "seat_ids": [seat.id for seat in seats],
        "labels": [seat.label for seat in seats],
        "held_until": held_until,
        "ttl_seconds": HOLD_TTL_SECONDS,
    }


@app.post("/holds/{hold_id}/cancel", response_model=CancelHoldResponse)
async def cancel_hold(hold_id: str, db: Session = Depends(get_db)):
    hold = db.scalars(
        select(Hold).where(Hold.id == hold_id).with_for_update()
    ).first()

    if not hold:
        raise HTTPException(status_code=404, detail="Hold not found.")

    if hold.status != "ACTIVE":
        db.rollback()
        return {"released": []}

    seats = (
        db.scalars(
            select(Seat)
            .where(Seat.hold_id == hold_id)
            .order_by(Seat.id)
            .with_for_update()
        )
        .all()
    )

    released_ids = []
    for seat in seats:
        if seat.status == "HELD":
            assert_transition(seat.status, "AVAILABLE")
            seat.status = "AVAILABLE"
            seat.held_until = None
            seat.hold_id = None
            released_ids.append(seat.id)

    hold.status = "CANCELLED"
    db.commit()

    if released_ids:
        snapshot = build_seats_snapshot(db, event_type="seat_update")
        await manager.broadcast(snapshot)

    return {"released": released_ids}


@app.post("/holds/{hold_id}/confirm", response_model=ConfirmHoldResponse)
async def confirm_hold(hold_id: str, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)

    hold = db.scalars(
        select(Hold).where(Hold.id == hold_id).with_for_update()
    ).first()

    if not hold:
        raise HTTPException(status_code=404, detail="Hold not found.")

    if hold.status == "CONFIRMED":
        raise HTTPException(status_code=409, detail="This hold has already been confirmed.")

    if hold.status != "ACTIVE" or hold.expires_at <= now:
        if hold.status == "ACTIVE":
            hold.status = "EXPIRED"
            seats = db.scalars(
                select(Seat)
                .where(Seat.hold_id == hold_id, Seat.status == "HELD")
                .order_by(Seat.id)
                .with_for_update()
            ).all()
            for seat in seats:
                assert_transition(seat.status, "AVAILABLE")
                seat.status = "AVAILABLE"
                seat.held_until = None
                seat.hold_id = None
            db.commit()
            await manager.broadcast(build_seats_snapshot(db, event_type="seat_update"))
        raise HTTPException(
            status_code=410,
            detail="Your hold has expired. Please select your seats again.",
        )

    seats = (
        db.scalars(
            select(Seat)
            .where(Seat.hold_id == hold_id)
            .order_by(Seat.id)
            .with_for_update()
        )
        .all()
    )

    if not seats:
        raise HTTPException(
            status_code=410,
            detail="No seats remain attached to this hold. Please try again.",
        )

    # Double-check every seat is still HELD under this hold and unexpired
    for seat in seats:
        if seat.status != "HELD" or (seat.held_until and seat.held_until <= now):
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail=f"Seat {seat.label} is no longer held for this session.",
            )

    bookings = []
    for seat in seats:
        assert_transition(seat.status, "BOOKED")
        seat.status = "BOOKED"
        seat.held_until = None
        booking = Booking(seat_id=seat.id, hold_id=hold_id)
        db.add(booking)
        bookings.append(booking)

    hold.status = "CONFIRMED"

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="One or more seats were already booked.",
        )

    snapshot = build_seats_snapshot(db, event_type="seat_update")
    await manager.broadcast(snapshot)

    return {
        "booking_ids": [b.id for b in bookings],
        "seat_ids": [s.id for s in seats],
        "labels": [s.label for s in seats],
    }


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive; ignore client messages
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
