import React, { useEffect, useState } from 'react';

function formatHoursRemaining(nextResetAt) {
  if (!nextResetAt) return '—';
  const diffMs = new Date(nextResetAt).getTime() - Date.now();
  if (diffMs <= 0) return '0';
  const hours = Math.ceil(diffMs / (1000 * 60 * 60));
  return String(hours);
}

export default function TopBanners({ nextResetAt }) {
  const [disclaimerVisible, setDisclaimerVisible] = useState(true);
  const [hoursLeft, setHoursLeft] = useState(() => formatHoursRemaining(nextResetAt));

  useEffect(() => {
    setHoursLeft(formatHoursRemaining(nextResetAt));
    const timer = setInterval(() => {
      setHoursLeft(formatHoursRemaining(nextResetAt));
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, [nextResetAt]);

  return (
    <div className="banners-stack">
      {disclaimerVisible && (
        <div className="banner banner-disclaimer" role="status">
          <span>
            This is a demo, focused on backend functionality. No real payment is processed.
          </span>
          <button
            type="button"
            className="banner-close"
            onClick={() => setDisclaimerVisible(false)}
            aria-label="Dismiss disclaimer"
          >
            &times;
          </button>
        </div>
      )}
      <div className="banner banner-reset" role="status">
        <span>
          Seat arrangement resets in {hoursLeft} {hoursLeft === '1' ? 'hour' : 'hours'}.
        </span>
      </div>
    </div>
  );
}
