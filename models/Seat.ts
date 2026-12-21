import mongoose, { Schema } from 'mongoose';

export const TOTAL_SEATS = 30;

const seatSchema = new Schema({
  seatNumber: { type: Number, required: true, unique: true },
  status: { type: String, enum: ['available', 'held', 'booked'], default: 'available' },
  holdId: { type: Schema.Types.ObjectId, default: null, index: true }, // seats held together share one holdId
  heldBy: { type: String, default: null },                              // user who holds / booked the seat
  holdExpiresAt: { type: Date, default: null },                         // set by MongoDB: $$NOW + 2 min
});

export const Seat = mongoose.model('Seat', seatSchema);
