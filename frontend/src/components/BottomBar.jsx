import React from 'react';

function formatCountdown(seconds) {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function BottomBar({
  selectedLabels,
  activeHold,
  secondsLeft,
  busy,
  onProceed,
  onCancelHold,
  onConfirmHold,
}) {
  return (
    <footer className="bottom-bar">
      <div className="legend-row" aria-label="Seat legend">
        <span className="legend-item">
          <span className="swatch swatch-available" />
          Available
        </span>
        <span className="legend-item">
          <span className="swatch swatch-held" />
          Held
        </span>
        <span className="legend-item">
          <span className="swatch swatch-selected" />
          Selected
        </span>
        <span className="legend-item">
          <span className="swatch swatch-booked" />
          Booked
        </span>
      </div>

      <div className="action-row">
        {!activeHold ? (
          <div className="action-inner">
            <div className="selection-summary">
              {selectedLabels.length > 0 ? (
                <>
                  <span className="summary-label">Selected:</span>{' '}
                  <strong className="summary-seats">{selectedLabels.join(', ')}</strong>
                </>
              ) : (
                <span className="summary-muted">Select one or more seats to continue</span>
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={selectedLabels.length === 0 || busy}
              onClick={onProceed}
            >
              {busy ? 'Holding seats...' : 'Proceed'}
            </button>
          </div>
        ) : (
          <div className="action-inner action-inner-hold">
            <div className="hold-summary">
              <div className="hold-seats-line">
                <span className="summary-label">Held:</span>{' '}
                <strong className="summary-seats">{activeHold.labels.join(', ')}</strong>
              </div>
              <div className={`hold-timer ${secondsLeft <= 60 ? 'hold-timer-urgent' : ''}`}>
                Expires in {formatCountdown(secondsLeft)}
              </div>
            </div>
            <div className="hold-buttons">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={onCancelHold}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || secondsLeft <= 0}
                onClick={onConfirmHold}
              >
                Confirm
              </button>
            </div>
          </div>
        )}
      </div>
    </footer>
  );
}
