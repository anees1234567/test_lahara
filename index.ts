import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import path from 'node:path';
import 'dotenv/config';
import { connectDB } from './db';
import { HttpError, listSeats, createHold, getHold, confirmHold, seedSeats } from './services/booking';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(import.meta.dirname, 'client', 'dist')));

// Simple identity: the browser sends a stable random id in the X-User-Id header.
function getUserId(req: Request): string {
  const id = req.header('x-user-id');
  if (!id || !/^[\w-]{4,64}$/.test(id)) throw new HttpError(401, 'Missing or invalid X-User-Id header');
  return id;
}

app.get('/seats', async (_req, res) => {
  res.json(await listSeats());
});

app.post('/holds', async (req, res) => {
  res.status(201).json(await createHold(getUserId(req), req.body?.seatNumbers));
});

app.get('/holds/:id', async (req, res) => {
  res.json(await getHold(getUserId(req), req.params.id));
});

app.post('/holds/:id/confirm', async (req, res) => {
  res.json(await confirmHold(getUserId(req), req.params.id));
});

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Internal Server Error' });
});

async function start() {
  await connectDB();
  await seedSeats();
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
