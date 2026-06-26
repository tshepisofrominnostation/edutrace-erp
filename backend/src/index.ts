// ============================================================
// EduTrace ERP — Express.js API Server
// ============================================================
// Entry point for the backend. Sets up middleware, routes,
// and starts listening for HTTP requests.
//
// HOW IT WORKS (for interviews):
// Express is a Node.js web framework. Each router file
// handles a group of related endpoints (e.g. /api/books,
// /api/students). Middleware runs on every request — we use
// it for authentication, logging, security headers, and
// rate limiting.
// ============================================================

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

// Route handlers — each file manages one resource
import authRouter        from './routes/auth';
import dashboardRouter   from './routes/dashboard';
import booksRouter       from './routes/books';
import studentsRouter    from './routes/students';
import teachersRouter    from './routes/teachers';
import assetsRouter      from './routes/assets';
import transactionsRouter from './routes/transactions';
import auditsRouter      from './routes/audits';
import invoicesRouter    from './routes/invoices';
import reportsRouter     from './routes/reports';
import scannerRouter     from './routes/scanner';

dotenv.config();

const app  = express();
const PORT = process.env.PORT || 4000;

// ─── SECURITY MIDDLEWARE ─────────────────────────────────────
// helmet() sets security-related HTTP headers automatically.
// It prevents common attacks like clickjacking and MIME sniffing.
app.use(helmet());

// CORS (Cross-Origin Resource Sharing) tells the browser which
// domains are allowed to talk to this API. In production, set
// ALLOWED_ORIGIN to your exact frontend domain.
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || '*',
  credentials: true,
}));

// Rate limiting: max 100 requests per 15 minutes per IP.
// This prevents brute-force attacks on login endpoints.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests — please try again later.' },
});
app.use('/api/', limiter);

// ─── REQUEST MIDDLEWARE ──────────────────────────────────────
app.use(express.json({ limit: '10mb' }));   // Parse JSON request bodies
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));  // Log every request: method, path, status, time

// ─── HEALTH CHECK ────────────────────────────────────────────
// Simple endpoint so load balancers / uptime monitors can verify
// the server is running without hitting auth-protected routes.
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'EduTrace ERP API', timestamp: new Date() });
});

// ─── API ROUTES ──────────────────────────────────────────────
// All routes are prefixed with /api for clarity.
// Each router handles authentication internally via the
// requireAuth middleware in src/middleware/auth.ts
app.use('/api/auth',         authRouter);
app.use('/api/dashboard',    dashboardRouter);
app.use('/api/books',        booksRouter);
app.use('/api/students',     studentsRouter);
app.use('/api/teachers',     teachersRouter);
app.use('/api/assets',       assetsRouter);
app.use('/api/transactions', transactionsRouter);
app.use('/api/audits',       auditsRouter);
app.use('/api/invoices',     invoicesRouter);
app.use('/api/reports',      reportsRouter);
app.use('/api/scanner',      scannerRouter);

// ─── 404 HANDLER ─────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

// ─── GLOBAL ERROR HANDLER ────────────────────────────────────
// Express calls this 4-argument function when next(error) is called
// from any route. We centralise error handling here so we don't
// repeat try/catch in every route.
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[ERROR]', err.message);
  res.status(500).json({ error: 'Internal server error.', detail: err.message });
});

// ─── START SERVER ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🎓 EduTrace ERP API running on http://localhost:${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`   Health check: http://localhost:${PORT}/health\n`);
});

export default app;
