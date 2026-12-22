import React, { useState } from 'react';
import { SHOW_INFO } from '../data/seatLayout.js';

function formatCountdown(seconds) {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function PaymentView({
  hold,
  secondsLeft,
  onSubmitPayment,
  onBackToSeats,
}) {
  const [processing, setProcessing] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (processing) return;
    setProcessing(true);
    // Simulate a 2-second payment processing step per project spec
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await onSubmitPayment();
    setProcessing(false);
  };

  return (
    <main className="center-view">
      <div className="card payment-card">
        <div className="card-header">
          <button
            type="button"
            className="link-back"
            onClick={onBackToSeats}
            disabled={processing}
          >
            &larr; Back to seats
          </button>
          <span className={`hold-timer ${secondsLeft <= 60 ? 'hold-timer-urgent' : ''}`}>
            {formatCountdown(secondsLeft)} left
          </span>
        </div>

        <h2 className="card-title">Demo Payment</h2>
        <p className="card-subtitle">
          {SHOW_INFO.theater} &middot; {SHOW_INFO.movie}
        </p>

        <div className="booking-pill-row">
          <span className="summary-label">Seats:</span>
          <strong>{hold.labels.join(', ')}</strong>
        </div>

        <p className="demo-inline-note">
          No real charge will be made. Submit below to confirm your seats.
        </p>

        <form onSubmit={handleSubmit} className="payment-form">
          <div className="form-field">
            <span>Name on card</span>
            <div className="readonly-value">Demo User</div>
          </div>

          <div className="form-field">
            <span>Card number (dummy)</span>
            <div className="readonly-value">4242 4242 4242 4242</div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <span>Expiry</span>
              <div className="readonly-value">12/29</div>
            </div>
            <div className="form-field">
              <span>CVV</span>
              <div className="readonly-value">123</div>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={processing || secondsLeft <= 0}
          >
            {secondsLeft <= 0 ? 'Hold Expired' : 'Pay (Demo)'}
          </button>
        </form>
      </div>

      {processing && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Processing payment">
          <div className="modal-box">
            <div className="spinner" />
            <p className="modal-title">Processing payment...</p>
            <p className="modal-subtitle">Confirming seats with the server</p>
          </div>
        </div>
      )}
    </main>
  );
}
