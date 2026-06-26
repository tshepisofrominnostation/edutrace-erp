// ============================================================
// Authentication Middleware
// ============================================================
// This runs before any protected route handler.
// It reads the JWT from the Authorization header, verifies it,
// and attaches the decoded user info to req.user.
//
// If the token is missing or invalid, it returns 401 Unauthorized
// and the route handler never runs.
//
// Usage: router.get('/books', requireAuth, handler)
// Usage (role-restricted): router.post('/books', requireAuth, requireRole(['ADMINISTRATOR']), handler)
// ============================================================

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

// Extend Express's Request type to include our user payload
export interface AuthRequest extends Request {
  user?: {
    userId: string;
    schoolId: string;
    role: string;
    email: string;
  };
}

const JWT_SECRET = process.env.JWT_SECRET || 'edutrace-dev-secret-change-in-production';

// ─── requireAuth ─────────────────────────────────────────────
// Verifies the Bearer token in the Authorization header.
// Attaches the decoded payload to req.user on success.
export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthRequest['user'];
    req.user = decoded;
    next(); // pass control to the route handler
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token. Please log in again.' });
  }
}

// ─── requireRole ─────────────────────────────────────────────
// Factory function — returns a middleware that checks the user's role.
// Used after requireAuth so req.user is already set.
//
// Example: requireRole(['ADMINISTRATOR', 'PRINCIPAL'])
export function requireRole(allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}
