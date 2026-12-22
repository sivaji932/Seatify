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
| Frontend | React (Vite) + Plain CSS |
| Backend | FastAPI (Python) + Native WebSockets |
| Database | PostgreSQL + SQLAlchemy + psycopg3 |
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

## Local Setup

### Prerequisites
- Python 3.11+
- Node.js 18+
- PostgreSQL

### 1. Create the Database
```powershell
psql -U postgres -c "CREATE DATABASE seatify;"
```

### 2. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
Copy-Item .env.example .env   # update DATABASE_URL with your credentials
uvicorn app.main:app --reload --port 8000 --workers 1
```
Tables are created and all 96 seats are seeded automatically on startup.

> Keep `--workers 1` because WebSocket connections and APScheduler run in memory.

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in **two or more tabs** to see real-time sync in action.

---

## Concurrency Load Test

With the backend running, fire 50 simultaneous hold requests against the same seat:

```powershell
cd backend
.\.venv\Scripts\python.exe load_test.py --requests 50
```

Expected output: **1** request returns `200 OK`, **49** return `409 Conflict` naming the exact seat label, and the script releases the seat afterward.

---

## Deployment Notes

- **Backend (Render free tier):** Paste Render's PostgreSQL URL into `DATABASE_URL` (the app auto-normalizes `postgres://` to `postgresql+psycopg://`), set `CORS_ORIGINS` to your deployed frontend URL, and run with `--workers 1`.
- **Frontend (Vercel / Netlify):** Set `VITE_API_URL` (e.g. `https://your-api.onrender.com`) and `VITE_WS_URL` (e.g. `wss://your-api.onrender.com/ws`).
