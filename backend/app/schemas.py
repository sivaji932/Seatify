from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class SeatOut(BaseModel):
    id: int
    label: str
    section: str
    row: int
    col: int
    status: str
    held_until: Optional[datetime] = None


class SeatsSnapshotOut(BaseModel):
    seats: List[SeatOut]
    total: int
    booked: int
    held: int
    available: int


class HoldRequest(BaseModel):
    seat_ids: List[int] = Field(..., min_length=1)


class HoldResponse(BaseModel):
    hold_id: str
    seat_ids: List[int]
    labels: List[str]
    held_until: datetime
    ttl_seconds: int


class CancelHoldResponse(BaseModel):
    released: List[int]


class ConfirmHoldResponse(BaseModel):
    booking_ids: List[int]
    seat_ids: List[int]
    labels: List[str]


class ResetInfoResponse(BaseModel):
    next_reset_at: datetime
