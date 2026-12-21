import mongoose, { Types, type ClientSession } from 'mongoose';
import { Seat, TOTAL_SEATS } from '../models/Seat';

export const HOLD_MS = Number(process.env.HOLD_MS) || 2 * 60 * 1000; // 2 minutes
const MAX_SEATS = 4;
const EXPIRED_MSG = 'Hold expired. You need to confirm your booking within the hold time.';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// All expiry logic uses $$NOW, MongoDB's own clock, never the Node server's clock.
const isExpired = { $and: [{ $eq: ['$status', 'held'] }, { $lte: ['$holdExpiresAt', '$$NOW'] }] };
const isFree = { $or: [{ $eq: ['$status', 'available'] }, isExpired] };

// Create the 30 seats once (safe to run on every start).
export async function seedSeats() {
  await Seat.bulkWrite(
    Array.from({ length: TOTAL_SEATS }, (_, i) => ({
      updateOne: { filter: { seatNumber: i + 1 }, update: { $setOnInsert: { status: 'available' } }, upsert: true },
    })),
  );
}

// GET /seats: a held seat whose time has passed is shown as available.
export async function listSeats() {
  return Seat.aggregate([
    { $sort: { seatNumber: 1 } },
    { $project: { _id: 0, seatNumber: 1, status: { $cond: [isExpired, 'available', '$status'] } } },
  ]);
}

// GET /holds/:id: seats of the hold plus time left, calculated by MongoDB.
export async function getHold(userId: string, holdId: string, session?: ClientSession) {
  if (!Types.ObjectId.isValid(holdId)) throw new HttpError(404, 'Hold not found');
  const seats = await Seat.aggregate([
    { $match: { holdId: new Types.ObjectId(holdId) } },
    { $project: { seatNumber: 1, status: 1, heldBy: 1, remainingMs: { $subtract: ['$holdExpiresAt', '$$NOW'] } } },
  ]).session(session ?? null);

  if (seats.length === 0) throw new HttpError(404, 'Hold not found');
  if (seats[0].heldBy !== userId) throw new HttpError(403, 'You cannot access another person\'s hold');

  const remainingMs = Math.max(0, ...seats.map((s) => s.remainingMs ?? 0));
  const status = seats.every((s) => s.status === 'booked') ? 'confirmed' : remainingMs > 0 ? 'active' : 'expired';
  return {
    holdId,
    seatNumbers: seats.map((s) => s.seatNumber).sort((a, b) => a - b),
    status,
    remainingMs: status === 'active' ? remainingMs : 0,
  };
}

// POST /holds: all-or-nothing, max 4 seats, expiry set by MongoDB.
export async function createHold(userId: string, seatNumbers: unknown) {
  if (!Array.isArray(seatNumbers) || seatNumbers.length === 0) throw new HttpError(400, 'seatNumbers must be a non-empty array');
  if (new Set(seatNumbers).size !== seatNumbers.length) throw new HttpError(400, 'Duplicate seat numbers');
  if (seatNumbers.some((n) => !Number.isInteger(n) || n < 1 || n > TOTAL_SEATS)) {
    throw new HttpError(400, `Seat numbers must be between 1 and ${TOTAL_SEATS}`);
  }
  if (seatNumbers.length > MAX_SEATS) throw new HttpError(400, `You can hold at most ${MAX_SEATS} seats`);

  const holdId = new Types.ObjectId();
  const session = await mongoose.startSession();
  try {
    // Transaction: either every seat is held or none is. If 20 requests race for one seat,
    // they write-conflict; the retries then see the seat as taken. Only one wins.
    await session.withTransaction(async () => {
      const alreadyHeld = await Seat.countDocuments({
        heldBy: userId, status: 'held', $expr: { $gt: ['$holdExpiresAt', '$$NOW'] },
      }).session(session);
      if (alreadyHeld + seatNumbers.length > MAX_SEATS) {
        throw new HttpError(409, `You can hold at most ${MAX_SEATS} seats at a time (you already hold ${alreadyHeld})`);
      }

      const taken = await Seat.find({ seatNumber: { $in: seatNumbers }, $expr: { $not: [isFree] } }).session(session);
      if (taken.length) throw new HttpError(409, `Seats not available: ${taken.map((s) => s.seatNumber).join(', ')}`);

      const result = await Seat.updateMany(
        { seatNumber: { $in: seatNumbers }, $expr: isFree },
        [{ $set: { status: 'held', holdId, heldBy: userId, holdExpiresAt: { $add: ['$$NOW', HOLD_MS] } } }],
        { session, updatePipeline: true },
      );
      if (result.modifiedCount !== seatNumbers.length) throw new HttpError(409, 'Some selected seats are no longer available');
    });
    return await getHold(userId, holdId.toString());
  } finally {
    await session.endSession();
  }
}

// POST /holds/:id/confirm: only the owner, only before MongoDB's clock passes the expiry.
export async function confirmHold(userId: string, holdId: string) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const hold = await getHold(userId, holdId, session); // 404 / 403 checks
      if (hold.status === 'confirmed') throw new HttpError(409, 'Hold already confirmed');
      if (hold.status === 'expired') throw new HttpError(410, EXPIRED_MSG);

      const result = await Seat.updateMany(
        { holdId: new Types.ObjectId(holdId), status: 'held', $expr: { $gt: ['$holdExpiresAt', '$$NOW'] } },
        { $set: { status: 'booked', holdExpiresAt: null } },
        { session },
      );
      if (result.modifiedCount !== hold.seatNumbers.length) throw new HttpError(410, EXPIRED_MSG);
    });
    return { holdId, status: 'confirmed' };
  } finally {
    await session.endSession();
  }
}
