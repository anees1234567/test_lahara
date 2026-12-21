export type SeatStatus = 'available' | 'held' | 'booked';

export interface Seat {
  seatNumber: number;
  status: SeatStatus;
}

export interface Hold {
  holdId: string;
  seatNumbers: number[];
  status: 'active' | 'confirmed' | 'expired';
  remainingMs: number;
}

// Simple identity: a random id per browser, sent as X-User-Id.
export const userId = (() => {
  let id = localStorage.getItem('userId');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('userId', id);
  }
  return id;
})();

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-User-Id': userId },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data as T;
}

export const api = {
  getSeats: () => request<Seat[]>('GET', '/seats'),
  createHold: (seatNumbers: number[]) => request<Hold>('POST', '/holds', { seatNumbers }),
  getHold: (id: string) => request<Hold>('GET', `/holds/${id}`),
  confirmHold: (id: string) => request<{ status: string }>('POST', `/holds/${id}/confirm`),
};
