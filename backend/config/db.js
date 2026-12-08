import mongoose from 'mongoose';

let connection;

export function connectDatabase() {
  if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI in backend/.env before starting the server.');
  // Every request shares one connection. socketTimeoutMS drops a stalled query after 10 seconds so the driver can retry it.
  connection ??= mongoose
    .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000, socketTimeoutMS: 10000 })
    .then(() => console.log('MongoDB connected.'))
    .catch(error => {
      connection = undefined;
      throw error;
    });
  return connection;
}