import { useEffect, useState } from 'react';

interface Props {
  seatNumbers: number[];
  deadline: number; // local timestamp (ms) when the hold ends
  onConfirm: () => void;
  onExpire: () => void;
}

export default function HoldPanel({ seatNumbers, deadline, onConfirm, onExpire }: Props) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const ms = Math.max(0, deadline - now);
  useEffect(() => {
    if (ms === 0) onExpire();
  }, [ms, onExpire]);

  const sec = Math.ceil(ms / 1000);
  const time = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="hold">
      <div>Seats on hold: <b>{seatNumbers.join(', ')}</b></div>
      <div>Time left: <span className="timer">{time}</span></div>
      <p>
        <button className="action" onClick={onConfirm}>Confirm booking</button>
      </p>
    </div>
  );
}
