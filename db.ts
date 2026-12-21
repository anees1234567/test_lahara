import mongoose from 'mongoose';

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI ?? process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB || undefined });
  console.log('db connected');
};
