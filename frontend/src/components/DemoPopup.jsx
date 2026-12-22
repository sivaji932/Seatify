import React from 'react';

export default function DemoPopup({ onClose }) {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-popup-title"
    >
      <div className="demo-popup-card">
        <button
          type="button"
          className="demo-popup-close"
          onClick={onClose}
          aria-label="Close hint popup"
        >
          &times;
        </button>

        <h2 id="demo-popup-title" className="demo-popup-title">
          Quick Demo Hint
        </h2>
        <p className="demo-popup-subtitle">
          Seatify showcases real-time seat locking and conflict-safe booking.
        </p>

        <ul className="demo-popup-list">
          <li>
            This is a backend-focused demo — no login and no real payment is processed.
          </li>
          <li>
            Open <strong>two or more tabs</strong> to watch holds, cancels and bookings sync live
            and prevent double-booking.
          </li>
          <li>
            Held seats lock for <strong>2 minutes</strong> and the entire layout resets every{' '}
            <strong>6 hours</strong>.
          </li>
        </ul>

        <button type="button" className="btn btn-primary btn-full" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}
