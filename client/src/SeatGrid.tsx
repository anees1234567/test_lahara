import type { Seat } from './api';

const LABEL = { available: 'Available', held: 'On Hold', booked: 'Booked' } as const;

interface Props {
  seats: Seat[];
  selected: Set<number>;
  disabled: boolean;
  onToggle: (seat: Seat) => void;
}

export default function SeatGrid({ seats, selected, disabled, onToggle }: Props) {
  return (
    <div className="grid">
      {seats.map((s) => {
        const classes = ['seat', s.status];
        if (selected.has(s.seatNumber)) classes.push('selected');
        return (
          <button
            key={s.seatNumber}
            className={classes.join(' ')}
            title={LABEL[s.status]}
            disabled={disabled || s.status !== 'available'}
            onClick={() => onToggle(s)}
          >
            {s.seatNumber}
          </button>
        );
      })}
    </div>
  );
}
