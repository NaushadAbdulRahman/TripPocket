import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import tripRoutes from './routes/tripRoutes.js';
import expenseRoutes from './routes/expenseRoutes.js';
import summaryRoutes from './routes/summaryRoutes.js';
import { connectDatabase } from './config/db.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());
// Vercel loads this app without running server.js, so each request makes sure the database is connected.
app.use(async (_req, _res, next) => {
  await connectDatabase();
  next();
});

// A ping waits for a dropped connection to come back, so an idle server is not reported as disconnected.
app.get('/api/health', async (_req, res) => {
  const connected = await mongoose.connection.db.admin().ping().then(() => true, () => false);
  res.json({ data: { status: 'ok', database: connected ? 'connected' : 'disconnected' } });
});
app.use('/api', tripRoutes);
app.use('/api', expenseRoutes);
app.use('/api', summaryRoutes);
app.use((_req, res) => res.status(404).json({ error: { message: 'Route not found.' } }));
app.use((error, _req, res, _next) => {
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  res.status(status).json({ error: { message: status === 500 ? 'Something went wrong.' : error.message } });
});

export default app;
