# Seatify

A cinema seat booking demo built to showcase backend concurrency control, atomic seat locking, auto-expiring holds, and real-time state sync across browsers.

> **Demo project:** No login, no cookies, and no real payments. Seats hold for **2 minutes** and the full layout resets every **6 hours** (UTC).

---

## Features

- **Conflict-safe locking:** `SELECT ... FOR UPDATE` row-level locks with deterministically sorted `seat_ids` to prevent deadlocks.
- **All-or-nothing holds:** Multi-seat requests succeed together or fail with HTTP `409` listing the exact unavailable seats.
- **Database backstop:** `UNIQUE (seat_id)` constraint on `bookings` guarantees no duplicate confirmed bookings.
- **Explicit state machine:** `AVAILABLE → HELD → BOOKED` and `HELD → AVAILABLE` (cancel or expiry).
- **Real-time sync:** Native FastAPI WebSockets broadcast holds, cancellations, bookings, expiries, and resets live to all open tabs.
- **Background jobs (no Redis):** APScheduler runs a **15-second** hold-expiry sweep and a **6-hour** full seat reset (`00:00`, `06:00`, `12:00`, `18:00` UTC).
- **Responsive UI:** Clean light layout for **Theater A · Movie 1** with **96 seats**:
  - Upper Class (`C`): 12 seats (`C1`–`C12`, 2 × 6)
  - Middle Class (`B`): 36 seats (`B1`–`B36`, 3 × 12)
  - Front Class (`A`): 48 seats (`A1`–`A48`, 4 × 12)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite) + Plain CSS (Render Static Site) |
| Backend | FastAPI (Python) + Native WebSockets (Render Web Service) |
| Database | PostgreSQL (Neon) + SQLAlchemy + psycopg3 |
| Scheduler | APScheduler (`AsyncIOScheduler`) |

---

## Project Structure

```text
Seatify/
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── .env.example
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── styles.css
│       ├── assets/screen.png
│       ├── data/seatLayout.js
│       └── components/
│           ├── DemoPopup.jsx
│           ├── TopBanners.jsx
│           ├── Header.jsx
│           ├── SeatGrid.jsx
│           ├── BottomBar.jsx
│           ├── PaymentView.jsx
│           └── ResultView.jsx
└── backend/
    ├── requirements.txt
    ├── .env.example
    ├── load_test.py
    └── app/
        ├── main.py
        ├── config.py
        ├── database.py
        ├── models.py
        ├── schemas.py
        ├── state.py
        ├── seed.py
        ├── ws.py
        └── scheduler.py
```

---

## API Endpoints

| Method / Proto | Path | Description |
|---|---|---|
| `GET` | `/health` | Health check |
| `GET` | `/seats` | All 96 seats + live counts (`booked`, `held`, `available`) |
| `GET` | `/reset-info` | Next scheduled UTC reset timestamp |
| `POST` | `/hold` | Atomically hold `{ "seat_ids": [...] }` for 2 minutes |
| `POST` | `/holds/{hold_id}/cancel` | Release a hold immediately |
| `POST` | `/holds/{hold_id}/confirm` | Confirm booking (demo payment) |
| `WS` | `/ws` | Live seat state broadcast channel |

---

## Notes

- Open **two or more browser tabs** on the live app to watch holds, cancellations, and bookings sync in real time and prevent double-booking.
- Tables and all 96 seats are created and seeded automatically on backend startup.
