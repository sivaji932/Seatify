from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Seat

# Matches frontend/src/data/seatLayout.js exactly (96 seats total):
#   - Upper Class (C):  12 seats (2 rows x 6)
#   - Middle Class (B): 36 seats (3 rows x 12)
#   - Front Class (A):  48 seats (4 rows x 12)
SECTION_SPECS = [
    ("C", 2, 6),
    ("B", 3, 12),
    ("A", 4, 12),
]


def seed_seats(db: Session) -> None:
    existing_labels = set(db.scalars(select(Seat.label)).all())
    next_id = 1
    to_create = []

    for section_key, row_count, cols_per_row in SECTION_SPECS:
        seat_num = 1
        for row_idx in range(1, row_count + 1):
            for col_idx in range(1, cols_per_row + 1):
                label = f"{section_key}{seat_num}"
                if label not in existing_labels:
                    to_create.append(
                        Seat(
                            id=next_id,
                            label=label,
                            section=section_key,
                            row=row_idx,
                            col=col_idx,
                            status="AVAILABLE",
                            held_until=None,
                            hold_id=None,
                        )
                    )
                seat_num += 1
                next_id += 1

    if to_create:
        db.add_all(to_create)
        db.commit()
