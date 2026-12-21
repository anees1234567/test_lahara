import { useCallback, useEffect, useState } from 'react';
import { api, userId, type Hold, type Seat } from './api';
import SeatGrid from './SeatGrid';
import HoldPanel from './HoldPanel';

const MAX_SEATS = 4;
const EXPIRED_MSG = 'Your hold expired. You need to confirm your booking within the hold time.';

interface ActiveHold {
  holdId: string;
  seatNumbers: number[];
  deadline: number;
}

type Message = { text: string; type: 'ok' | 'error' | '' };

export default function App() {
  const [seats, setSeats] = useState<Seat[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [hold, setHold] = useState<ActiveHold | null>(null);
  const [msg, setMsg] = useState<Message>({ text: '', type: '' });

  const loadSeats = useCallback(async () => {
    const data = await api.getSeats();
    setSeats(data);
    // Drop selections that someone else grabbed meanwhile.
    setSelected((prev) => new Set([...prev].filter((n) => data[n - 1]?.status === 'available')));
  }, []);

  // The countdown uses the server's remainingMs, so client clock skew doesn't matter
  // and a refresh never restarts the 2-minute timer.
  const startHold = (h: Hold) => {
    localStorage.setItem('holdId', h.holdId);
    setHold({ holdId: h.holdId, seatNumbers: h.seatNumbers, deadline: Date.now() + h.remainingMs });
  };

  const endHold = useCallback(() => {
    localStorage.removeItem('holdId');
    setHold(null);
    loadSeats().catch(() => {});
  }, [loadSeats]);

  // On first load: restore a hold saved before a refresh, then poll seats.
  useEffect(() => {
    const savedId = localStorage.getItem('holdId');
    if (savedId) {
      api.getHold(savedId)
        .then((h) => {
          if (h.status === 'active') startHold(h);
          else {
            localStorage.removeItem('holdId');
            if (h.status === 'expired') setMsg({ text: EXPIRED_MSG, type: 'error' });
          }
        })
        .catch(() => localStorage.removeItem('holdId'));
    }
    loadSeats().catch(() => {});
    const t = setInterval(() => loadSeats().catch(() => {}), 2000);
    return () => clearInterval(t);
  }, [loadSeats]);

  const toggleSeat = (seat: Seat) => {
    setMsg({ text: '', type: '' });
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(seat.seatNumber)) next.delete(seat.seatNumber);
      else if (next.size >= MAX_SEATS) setMsg({ text: `You can select up to ${MAX_SEATS} seats.`, type: 'error' });
      else next.add(seat.seatNumber);
      return next;
    });
  };

  const holdSeats = async () => {
    try {
      const h = await api.createHold([...selected]);
      setSelected(new Set());
      setMsg({ text: 'Seats held. Confirm before the timer runs out.', type: 'ok' });
      startHold(h);
    } catch (e) {
      setMsg({ text: (e as Error).message, type: 'error' });
    }
    loadSeats().catch(() => {});
  };

  const confirm = async () => {
    if (!hold) return;
    try {
      await api.confirmHold(hold.holdId);
      setMsg({ text: `Booked seats ${hold.seatNumbers.join(', ')}!`, type: 'ok' });
    } catch (e) {
      setMsg({ text: (e as Error).message, type: 'error' });
    }
    endHold();
  };

  const onExpire = useCallback(() => {
    setMsg({ text: EXPIRED_MSG, type: 'error' });
    endHold();
  }, [endHold]);

  return (
    <main>
      <h1>Event Seat Booking</h1>
      <div className="legend">
        <span className="available">Available</span>
        <span className="held">On Hold</span>
        <span className="booked">Booked</span>
        <span className="selected">Selected</span>
      </div>

      <SeatGrid seats={seats} selected={selected} disabled={!!hold} onToggle={toggleSeat} />

      <button className="action" disabled={selected.size === 0 || !!hold} onClick={holdSeats}>
        Hold selected seats
      </button>
      <div className={`msg ${msg.type}`}>{msg.text}</div>

      {hold && (
        <HoldPanel
          key={hold.holdId}
          seatNumbers={hold.seatNumbers}
          deadline={hold.deadline}
          onConfirm={confirm}
          onExpire={onExpire}
        />
      )}

      <p><small>You are <code>{userId.slice(0, 8)}</code>. Open a private window to act as a different person.</small></p>
    </main>
  );
}
