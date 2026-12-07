import mongoose from 'mongoose';

export async function connectDatabase() {
  if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI in backend/.env before starting the server.');
  // socketTimeoutMS drops a stalled query after 10 seconds so the driver can retry it instead of leaving the screen waiting.
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000, socketTimeoutMS: 10000 });
  console.log('MongoDB connected.');
}
