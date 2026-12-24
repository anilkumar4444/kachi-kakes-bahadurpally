import { useEffect, useState } from 'react';

function getTimeLeft(targetIso) {
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds };
}

export default function CountdownTimer({ target = '2026-12-31T23:59:59+05:30' }) {
  const [time, setTime] = useState(() => getTimeLeft(target));

  useEffect(() => {
    const id = setInterval(() => setTime(getTimeLeft(target)), 1000);
    return () => clearInterval(id);
  }, [target]);

  const pad = (n) => String(n).padStart(2, '0');

  return (
    <div className="countdown-grid" aria-label="Countdown to December 31, 2026">
      <div className="countdown-cell">
        <div className="countdown-val">{pad(time.days)}</div>
        <div className="countdown-label">Days</div>
      </div>
      <div className="countdown-cell">
        <div className="countdown-val">{pad(time.hours)}</div>
        <div className="countdown-label">Hours</div>
      </div>
      <div className="countdown-cell">
        <div className="countdown-val">{pad(time.minutes)}</div>
        <div className="countdown-label">Mins</div>
      </div>
      <div className="countdown-cell">
        <div className="countdown-val">{pad(time.seconds)}</div>
        <div className="countdown-label">Secs</div>
      </div>
    </div>
  );
}
