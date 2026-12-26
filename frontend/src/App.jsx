import React, { useCallback, useEffect, useMemo, useState } from 'react';
import TopBanners from './components/TopBanners.jsx';
import Header from './components/Header.jsx';
import SeatGrid from './components/SeatGrid.jsx';
import BottomBar from './components/BottomBar.jsx';
import PaymentView from './components/PaymentView.jsx';
import ResultView from './components/ResultView.jsx';
import DemoPopup from './components/DemoPopup.jsx';

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const DEMO_POPUP_KEY = 'seatify_demo_hint_seen';

function getWsUrl() {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

async function fetchSeats() {
  const res = await fetch(`${API_BASE}/seats`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchResetInfo() {
  const res = await fetch(`${API_BASE}/reset-info`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function createHold(seatIds) {
  const res = await fetch(`${API_BASE}/hold`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seat_ids: seatIds }),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.detail || 'Could not hold selected seats.');
    err.status = res.status;
    err.unavailableSeats = data.unavailable_seats || [];
    throw err;
  }
  return data;
}

async function cancelHold(holdId) {
  const res = await fetch(`${API_BASE}/holds/${holdId}/cancel`, {
    method: 'POST',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Failed to cancel hold.');
  }
  return data;
}

async function confirmHold(holdId) {
  const res = await fetch(`${API_BASE}/holds/${holdId}/confirm`, {
    method: 'POST',
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.detail || 'Could not confirm booking.');
    err.status = res.status;
    throw err;
  }
  return data;
}

function connectSeatSocket({ onMessage, onReconnect }) {
  let ws = null;
  let closedByUser = false;
  let reconnectTimer = null;
  let hasConnectedOnce = false;

  const connect = () => {
    try {
      ws = new WebSocket(getWsUrl());
    } catch {
      return;
    }

    ws.onopen = () => {
      if (hasConnectedOnce && onReconnect) {
        onReconnect();
      }
      hasConnectedOnce = true;
    };

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        onMessage(payload);
      } catch {
        // Ignore malformed payloads
      }
    };

    ws.onclose = () => {
      if (!closedByUser) {
        reconnectTimer = setTimeout(connect, 3000);
      }
    };
  };

  connect();

  return () => {
    closedByUser = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws) ws.close();
  };
}

export default function App() {
  const [seats, setSeats] = useState([]);
  const [bookedCount, setBookedCount] = useState(0);
  const [totalSeats, setTotalSeats] = useState(96);
  const [nextResetAt, setNextResetAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showDemoPopup, setShowDemoPopup] = useState(() => {
    try {
      return !localStorage.getItem(DEMO_POPUP_KEY);
    } catch {
      return true;
    }
  });

  // 'map' | 'preparing-payment' | 'payment' | 'result'
  const [view, setView] = useState('map');
  const [selectedSeatIds, setSelectedSeatIds] = useState(() => new Set());
  const [activeHold, setActiveHold] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [conflictMessage, setConflictMessage] = useState('');
  const [result, setResult] = useState(null);

  const dismissDemoPopup = () => {
    setShowDemoPopup(false);
    try {
      localStorage.setItem(DEMO_POPUP_KEY, '1');
    } catch {
      // Ignore storage errors (private mode, etc.)
    }
  };

  const applySeatSnapshot = useCallback((snapshot) => {
    setSeats(snapshot.seats || []);
    setBookedCount(snapshot.booked ?? 0);
    setTotalSeats(snapshot.total ?? 96);
  }, []);

  const loadSeats = useCallback(async () => {
    try {
      const snapshot = await fetchSeats();
      applySeatSnapshot(snapshot);
    } catch {
      setConflictMessage('Please wait for a few seconds, server is initializing or refresh the page...');
    } finally {
      setLoading(false);
    }
  }, [applySeatSnapshot]);

  useEffect(() => {
    loadSeats();
    fetchResetInfo()
      .then((info) => setNextResetAt(info.next_reset_at))
      .catch(() => { });
  }, [loadSeats]);

  // Connect WebSocket once initial fetch finishes
  useEffect(() => {
    if (loading) return undefined;
    const disconnect = connectSeatSocket({
      onMessage: (payload) => {
        if (payload.seats) {
          applySeatSnapshot(payload);
        } else {
          loadSeats();
        }
        if (payload.type === 'full_reset') {
          setSelectedSeatIds(new Set());
          setActiveHold(null);
          setView('map');
          fetchResetInfo()
            .then((info) => setNextResetAt(info.next_reset_at))
            .catch(() => { });
        }
      },
      onReconnect: () => {
        loadSeats();
      },
    });
    return disconnect;
  }, [loading, applySeatSnapshot, loadSeats]);

  // Live countdown for active hold
  useEffect(() => {
    if (!activeHold) {
      setSecondsLeft(0);
      return undefined;
    }

    const updateTimer = () => {
      // Use local deadline derived from server's ttl_seconds to avoid client/server clock skew
      const deadlineMs = activeHold.localExpiresAt ?? new Date(activeHold.held_until).getTime();
      const remaining = Math.ceil((deadlineMs - Date.now()) / 1000);
      if (remaining <= 0) {
        setSecondsLeft(0);
        setActiveHold(null);
        setConflictMessage('Your 2-minute hold expired and the seats have been released.');
        if (view === 'payment' || view === 'preparing-payment') {
          setView('map');
        }
        loadSeats();
        return;
      }
      setSecondsLeft(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeHold, view, loadSeats]);

  const seatsByLabel = useMemo(() => {
    const map = new Map();
    for (const s of seats) map.set(s.label, s);
    return map;
  }, [seats]);

  const selectedLabels = useMemo(() => {
    return seats.filter((s) => selectedSeatIds.has(s.id)).map((s) => s.label);
  }, [seats, selectedSeatIds]);

  const myHeldSeatIds = useMemo(() => {
    if (!activeHold) return new Set();
    return new Set(activeHold.seat_ids);
  }, [activeHold]);

  const handleToggleSeat = (seat) => {
    if (activeHold || seat.status !== 'AVAILABLE') return;
    setConflictMessage('');
    setSelectedSeatIds((prev) => {
      const next = new Set(prev);
      if (next.has(seat.id)) next.delete(seat.id);
      else next.add(seat.id);
      return next;
    });
  };

  const handleProceed = async () => {
    if (selectedSeatIds.size === 0 || busy) return;
    setBusy(true);
    setConflictMessage('');
    try {
      const holdData = await createHold(Array.from(selectedSeatIds));
      const ttlMs = (holdData.ttl_seconds ?? 120) * 1000;
      setActiveHold({
        ...holdData,
        localExpiresAt: Date.now() + ttlMs,
      });
      setSelectedSeatIds(new Set());
      await loadSeats();
    } catch (err) {
      const msg =
        err.unavailableSeats && err.unavailableSeats.length > 0
          ? `Seats ${err.unavailableSeats.join(', ')} are no longer available. The map has been refreshed.`
          : err.message || 'Could not hold selected seats.';
      setConflictMessage(msg);
      setSelectedSeatIds(new Set());
      await loadSeats();
    } finally {
      setBusy(false);
    }
  };

  const handleCancelHold = async () => {
    if (!activeHold || busy) return;
    setBusy(true);
    try {
      await cancelHold(activeHold.hold_id);
      setActiveHold(null);
      setConflictMessage('');
      await loadSeats();
    } catch (err) {
      setConflictMessage(err.message || 'Could not cancel hold.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmClick = async () => {
    if (!activeHold || busy) return;
    setView('preparing-payment');
    // Brief ~2s transition animation before showing dummy payment details page
    await new Promise((resolve) => setTimeout(resolve, 2000));
    setView((current) => (current === 'preparing-payment' ? 'payment' : current));
  };

  const handleSubmitPayment = async () => {
    if (!activeHold) return;
    try {
      const confirmed = await confirmHold(activeHold.hold_id);
      setResult({ ok: true, labels: confirmed.labels || activeHold.labels });
      setActiveHold(null);
      await loadSeats();
    } catch (err) {
      setResult({
        ok: false,
        message: err.message || 'Could not complete your booking. Please try again.',
      });
      setActiveHold(null);
      await loadSeats();
    }
    setView('result');
  };

  const handleBackToMap = () => {
    setResult(null);
    setView('map');
    loadSeats();
  };

  return (
    <div className="app-shell">
      {showDemoPopup && <DemoPopup onClose={dismissDemoPopup} />}

      {view === 'map' && <TopBanners nextResetAt={nextResetAt} />}

      <Header bookedCount={bookedCount} totalSeats={totalSeats} />

      {loading ? (
        <main className="center-view">
          <div className="spinner" />
          <p className="loading-text">Please wait...Loading seat map from server</p>
        </main>
      ) : view === 'map' ? (
        <>
          <SeatGrid
            seatsByLabel={seatsByLabel}
            selectedSeatIds={selectedSeatIds}
            myHeldSeatIds={myHeldSeatIds}
            isHolding={Boolean(activeHold)}
            onToggleSeat={handleToggleSeat}
            conflictMessage={conflictMessage}
            onDismissConflict={() => setConflictMessage('')}
          />
          <BottomBar
            selectedLabels={selectedLabels}
            activeHold={activeHold}
            secondsLeft={secondsLeft}
            busy={busy}
            onProceed={handleProceed}
            onCancelHold={handleCancelHold}
            onConfirmHold={handleConfirmClick}
          />
        </>
      ) : view === 'preparing-payment' ? (
        <main className="center-view">
          <div className="spinner" />
          <p className="loading-text">Preparing payment screen...</p>
        </main>
      ) : view === 'payment' && activeHold ? (
        <PaymentView
          hold={activeHold}
          secondsLeft={secondsLeft}
          onSubmitPayment={handleSubmitPayment}
          onBackToSeats={() => setView('map')}
        />
      ) : (
        <ResultView
          result={result || { ok: false, message: 'Something went wrong.' }}
          onDone={handleBackToMap}
        />
      )}
    </div>
  );
}
