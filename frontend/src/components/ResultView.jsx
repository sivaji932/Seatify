import React from 'react';
import { SHOW_INFO } from '../data/seatLayout.js';

export default function ResultView({ result, onDone }) {
  const isSuccess = result.ok;

  return (
    <main className="center-view">
      <div className="card result-card">
        <div className={`result-icon ${isSuccess ? 'result-icon-success' : 'result-icon-error'}`}>
          {isSuccess ? '✓' : '!'}
        </div>
        <h2 className="card-title">{isSuccess ? 'Booking Confirmed' : 'Booking Failed'}</h2>
        <p className="card-subtitle">
          {SHOW_INFO.theater} &middot; {SHOW_INFO.movie}
        </p>

        {isSuccess ? (
          <p className="result-message">
            Your seats <strong>{result.labels.join(', ')}</strong> are now booked.
          </p>
        ) : (
          <p className="result-message">{result.message}</p>
        )}

        <button type="button" className="btn btn-primary btn-full" onClick={onDone}>
          Go to Home Page
        </button>
      </div>
    </main>
  );
}
