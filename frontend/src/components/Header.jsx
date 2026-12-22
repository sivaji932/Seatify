import React from 'react';
import { SHOW_INFO } from '../data/seatLayout.js';

export default function Header({ bookedCount, totalSeats }) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <div className="header-title-group">
          <h1 className="movie-title">{SHOW_INFO.theater}</h1>
          <p className="theater-subtitle">{SHOW_INFO.movie}</p>
        </div>
        <div className="header-counter" aria-live="polite">
          <span className="counter-dot" />
          <span>
            {bookedCount}/{totalSeats} booked
          </span>
        </div>
      </div>
    </header>
  );
}
