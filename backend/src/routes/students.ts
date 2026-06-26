// ============================================================
// Students Routes — /api/students
// ============================================================

import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();
router.use(requireAuth);

// ─── GET /api/students ────────────────────────────────────────
router.get('/', async (req: AuthRequest, res: Response) => {
  const schoolId = req.user!.schoolId;
  const { search, gradeId } = req.query as Record<string, string>;

  try {
    const students = await prisma.student.findMany({
      where: {
        schoolId,
        isActive: true,
        ...(gradeId ? { gradeId } : {}),
        ...(search ? {
          OR: [
            { firstName:     { contains: search, mode: 'insensitive' } },
            { lastName:      { contains: search, mode: 'insensitive' } },
            { studentNumber: { contains: search, mode: 'insensitive' } },
          ],
        } : {}),
      },
      include: {
        grade: { select: { name: true } },
        _count: {
          select: {
            transactions: { where: { type: 'ISSUE', returnedAt: null } }, // outstanding
            invoices:     { where: { status: 'OUTSTANDING' } },
          },
        },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    return res.json(students);
  } catch {
    return res.status(500).json({ error: 'Failed to load students.' });
  }
});

// ─── POST /api/students ───────────────────────────────────────
const studentSchema = z.object({
  studentNumber: z.string().min(1),
  cemisNumber:   z.string().optional(),
  firstName:     z.string().min(1),
  lastName:      z.string().min(1),
  gradeId:       z.string().optional(),
  dateOfBirth:   z.string().optional(),
  gender:        z.string().optional(),
  address:       z.string().optional(),
  parentName:    z.string().optional(),
  parentPhone:   z.string().optional(),
  parentEmail:   z.string().email().optional().or(z.literal('')),
});

router.post('/', requireRole(['ADMINISTRATOR', 'PRINCIPAL']),
  async (req: AuthRequest, res: Response) => {
    const parsed = studentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }

    try {
      const student = await prisma.student.create({
        data: {
          ...parsed.data,
          schoolId: req.user!.schoolId,
          dateOfBirth: parsed.data.dateOfBirth ? new Date(parsed.data.dateOfBirth) : undefined,
        },
      });
      return res.status(201).json(student);
    } catch (err: any) {
      if (err.code === 'P2002') {  // Prisma unique constraint violation
        return res.status(409).json({ error: 'Student number already exists.' });
      }
      return res.status(500).json({ error: 'Failed to create student.' });
    }
  }
);

// ─── GET /api/students/:id ────────────────────────────────────
// Full student profile: issued books, outstanding invoices, history
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const student = await prisma.student.findFirst({
      where: { id: req.params.id, schoolId: req.user!.schoolId },
      include: {
        grade: true,
        transactions: {
          orderBy: { createdAt: 'desc' },
          include: {
            bookCopy: { include: { book: { select: { title: true, subject: true } } } },
            asset:    { select: { name: true, category: true } },
          },
        },
        invoices: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!student) return res.status(404).json({ error: 'Student not found.' });
    return res.json(student);
  } catch {
    return res.status(500).json({ error: 'Failed to load student profile.' });
  }
});

export default router;
