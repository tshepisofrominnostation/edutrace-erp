import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();
router.use(requireAuth);

router.get('/', async (req: AuthRequest, res: Response) => {
  const { search, departmentId } = req.query as Record<string, string>;
  try {
    const teachers = await prisma.teacher.findMany({
      where: {
        schoolId: req.user!.schoolId,
        isActive: true,
        ...(departmentId ? { departmentId } : {}),
        ...(search ? {
          OR: [
            { firstName: { contains: search, mode: 'insensitive' } },
            { lastName:  { contains: search, mode: 'insensitive' } },
          ],
        } : {}),
      },
      include: {
        department: { select: { name: true } },
        _count: { select: { transactions: { where: { type: 'ISSUE', returnedAt: null } } } },
      },
      orderBy: { lastName: 'asc' },
    });
    return res.json(teachers);
  } catch {
    return res.status(500).json({ error: 'Failed to load teachers.' });
  }
});

const teacherSchema = z.object({
  employeeNumber: z.string().optional(),
  firstName:      z.string().min(1),
  lastName:       z.string().min(1),
  email:          z.string().email().optional().or(z.literal('')),
  phone:          z.string().optional(),
  departmentId:   z.string().optional(),
  subjects:       z.array(z.string()).default([]),
});

router.post('/', requireRole(['ADMINISTRATOR', 'PRINCIPAL']),
  async (req: AuthRequest, res: Response) => {
    const parsed = teacherSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });

    try {
      const teacher = await prisma.teacher.create({
        data: { ...parsed.data, schoolId: req.user!.schoolId },
      });
      return res.status(201).json(teacher);
    } catch {
      return res.status(500).json({ error: 'Failed to create teacher.' });
    }
  }
);

router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const teacher = await prisma.teacher.findFirst({
      where: { id: req.params.id, schoolId: req.user!.schoolId },
      include: {
        department: true,
        transactions: {
          orderBy: { createdAt: 'desc' },
          include: {
            bookCopy: { include: { book: { select: { title: true } } } },
            asset:    { select: { name: true, category: true } },
          },
        },
        invoices: true,
      },
    });
    if (!teacher) return res.status(404).json({ error: 'Teacher not found.' });
    return res.json(teacher);
  } catch {
    return res.status(500).json({ error: 'Failed to load teacher.' });
  }
});

export default router;
