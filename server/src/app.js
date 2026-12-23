import express from 'express';
import cors from 'cors';
import { toNodeHandler } from 'better-auth/node';
import { connectDB } from './config/db.js';
import { auth, CLIENT_URL } from './lib/auth.js';
import adminRoutes from './routes/adminRoutes.js';
import turfRoutes from './routes/turfRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import userRoutes from './routes/userRoutes.js';

const app = express();

app.use(cors({ origin: CLIENT_URL, credentials: true }));
app.use(express.json());

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api', async (req, res, next) => {
  await connectDB();
  next();
});

app.all('/api/auth/*splat', toNodeHandler(auth));
app.use('/api/admin', adminRoutes);
app.use('/api/turfs', turfRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/users', userRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Not found' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const status = err.status || err.statusCode || 500;
  if (status >= 500) {
    console.error(err);
  }

  const message =
    status >= 500
      ? 'Internal server error'
      : err.type === 'entity.parse.failed'
        ? 'Invalid JSON body'
        : err.message;

  return res.status(status).json({ message });
});

export default app;
