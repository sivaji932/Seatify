from datetime import datetime
from typing import Dict, List, Optional, Set

VALID_STATES: Set[str] = {"AVAILABLE", "HELD", "BOOKED"}

# Explicit seat state machine:
#   AVAILABLE -> HELD
#   HELD      -> BOOKED | AVAILABLE
#   BOOKED    -> (no normal transitions; only daily full reset)
ALLOWED_TRANSITIONS: Dict[str, Set[str]] = {
    "AVAILABLE": {"HELD"},
    "HELD": {"BOOKED", "AVAILABLE"},
    "BOOKED": set(),
}


class InvalidStateTransition(ValueError):
    pass


def assert_transition(current_status: str, target_status: str) -> None:
    if current_status not in VALID_STATES or target_status not in VALID_STATES:
        raise InvalidStateTransition(f"Unknown seat status: {current_status!r} -> {target_status!r}")
    if target_status not in ALLOWED_TRANSITIONS[current_status]:
        raise InvalidStateTransition(
            f"Invalid seat state transition: {current_status} -> {target_status}"
        )


def effective_status(status: str, held_until: Optional[datetime], now: datetime) -> str:
    """Treat a HELD seat whose held_until has passed as AVAILABLE."""
    if status == "HELD" and held_until is not None and held_until <= now:
        return "AVAILABLE"
    return status
