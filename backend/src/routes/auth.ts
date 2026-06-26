// ============================================================
// Auth Routes — POST /api/auth/login, POST /api/auth/logout
// ============================================================
// Handles login and token management.
//
// HOW JWT AUTH WORKS (for interviews):
// 1. User sends email + password
// 2. We look up the user, verify password with bcrypt
// 3. We sign a JWT with the user's id, role, schoolId
// 4. We send the JWT back to the client
// 5. Client stores it and sends it on every request as:
//    Authorization: Bearer <token>
// 6. Our requireAuth middleware verifies the token on each request
//
// We never store sessions on the server — the token IS the session.
// This makes the API stateless and easy to scale horizontally.
// ============================================================

import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router  = Router();
const prisma  = new PrismaClient();
const SECRET  = process.env.JWT_SECRET || 'edutrace-dev-secret-change-in-production';
const EXPIRES = '8h'; // Token valid for one working day

// ─── Input validation schema ──────────────────────────────────
// Zod validates the request body shape before we touch the DB.
// If the shape is wrong, we return 400 immediately — no DB call.
const loginSchema = z.object({
  email:    z.string().email('Invalid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

// ─── POST /api/auth/login ─────────────────────────────────────
router.post('/login', async (req: Request, res: Response) => {
  try {
    // 1. Validate input
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }

    const { email, password } = parsed.data;

    // 2. Look up user — we include the school name for the response
    const user = await prisma.user.findUnique({
      where: { email },
      include: { school: { select: { id: true, name: true } } },
    });

    // Always return the same error for wrong email OR wrong password.
    // This prevents "user enumeration" attacks — attacker can't tell
    // whether an email exists or not.
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // 3. Verify password (bcrypt compares hashed password securely)
    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // 4. Sign JWT — payload contains everything the frontend needs
    const token = jwt.sign(
      { userId: user.id, schoolId: user.schoolId, role: user.role, email: user.email },
      SECRET,
      { expiresIn: EXPIRES }
    );

    // 5. Update last login timestamp
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // 6. Return token + user profile (never return passwordHash)
    return res.json({
      token,
      user: {
        id:        user.id,
        email:     user.email,
        firstName: user.firstName,
        lastName:  user.lastName,
        role:      user.role,
        school:    user.school,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────
// Returns the current user's profile from the token.
// Frontend calls this on app load to restore the session.
router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true, email: true, firstName: true, lastName: true,
        role: true, phone: true, lastLoginAt: true,
        school: { select: { id: true, name: true, province: true } },
      },
    });
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json(user);
  } catch {
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
});

export default router;
