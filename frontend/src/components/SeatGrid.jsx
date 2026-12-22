import React from 'react';
import { SEAT_SECTIONS } from '../data/seatLayout.js';
import screenImg from '../assets/screen.png';

export default function SeatGrid({
  seatsByLabel,
  selectedSeatIds,
  myHeldSeatIds,
  isHolding,
  onToggleSeat,
  conflictMessage,
  onDismissConflict,
}) {
  const renderSeatButton = (label) => {
    const seat = seatsByLabel.get(label);
    if (!seat) {
      return (
        <div key={label} className="seat seat-placeholder">
          {label}
        </div>
      );
    }

    const isSelected = selectedSeatIds.has(seat.id);
    const isMyHold = myHeldSeatIds.has(seat.id);

    let stateClass = 'seat-available';
    let disabled = false;

    if (seat.status === 'BOOKED') {
      stateClass = 'seat-booked';
      disabled = true;
    } else if (seat.status === 'HELD') {
      stateClass = isMyHold ? 'seat-held seat-held-mine' : 'seat-held';
      disabled = true;
    } else if (isSelected) {
      stateClass = 'seat-selected';
    } else if (isHolding) {
      disabled = true;
    }

    const title =
      seat.status === 'BOOKED'
        ? `${label} — Booked`
        : seat.status === 'HELD'
          ? isMyHold
            ? `${label} — Held by you`
            : `${label} — Temporarily held`
          : isSelected
            ? `${label} — Selected`
            : `${label} — Available`;

    return (
      <button
        key={label}
        type="button"
        className={`seat ${stateClass}`}
        disabled={disabled}
        onClick={() => onToggleSeat(seat)}
        title={title}
        aria-label={title}
        aria-pressed={isSelected}
      >
        {label}
      </button>
    );
  };

  return (
    <main className="seat-map-main">
      {conflictMessage && (
        <div className="conflict-alert" role="alert">
          <span>{conflictMessage}</span>
          <button
            type="button"
            className="conflict-close"
            onClick={onDismissConflict}
            aria-label="Dismiss message"
          >
            &times;
          </button>
        </div>
      )}

      <div className="seat-scroll-container">
        <div className="seat-layout">
          {SEAT_SECTIONS.map((section) => (
            <section key={section.key} className="seat-section" aria-label={section.title}>
              <div className="section-header">
                <span className="section-title">{section.title}</span>
              </div>
              <div className="section-rows">
                {section.rows.map((row, idx) => (
                  <div key={`${section.key}-row-${idx}`} className="seat-row">
                    <div className="seat-block">{row.left.map(renderSeatButton)}</div>
                    <div className="seat-aisle" aria-hidden="true" />
                    <div className="seat-block">{row.right.map(renderSeatButton)}</div>
                  </div>
                ))}
              </div>
            </section>
          ))}

          <div className="screen-wrapper">
            <img src={screenImg} alt="Cinema screen" className="screen-image" />
            <p className="screen-caption">All eyes this way please</p>
          </div>
        </div>
      </div>
    </main>
  );
}
