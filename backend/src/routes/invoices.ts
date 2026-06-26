import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();
router.use(requireAuth);

router.get('/', async (req: AuthRequest, res: Response) => {
  const { status } = req.query as Record<string, string>;
  try {
    const invoices = await prisma.invoice.findMany({
      where: { schoolId: req.user!.schoolId, ...(status ? { status: status as any } : {}) },
      include: {
        student: { select: { firstName: true, lastName: true, studentNumber: true } },
        teacher: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(invoices);
  } catch {
    return res.status(500).json({ error: 'Failed to load invoices.' });
  }
});

const invoiceSchema = z.object({
  studentId:   z.string().optional(),
  teacherId:   z.string().optional(),
  amount:      z.number().positive(),
  description: z.string().min(1),
  dueDate:     z.string().optional(),
});

router.post('/', requireRole(['ADMINISTRATOR', 'PRINCIPAL']),
  async (req: AuthRequest, res: Response) => {
    const parsed = invoiceSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });

    try {
      const invoice = await prisma.invoice.create({
        data: {
          ...parsed.data,
          schoolId: req.user!.schoolId,
          dueDate:  parsed.data.dueDate ? new Date(parsed.data.dueDate) : undefined,
        },
      });
      return res.status(201).json(invoice);
    } catch {
      return res.status(500).json({ error: 'Failed to create invoice.' });
    }
  }
);

// Mark an invoice as paid
router.patch('/:id/pay', requireRole(['ADMINISTRATOR', 'PRINCIPAL']),
  async (req: AuthRequest, res: Response) => {
    try {
      const invoice = await prisma.invoice.update({
        where: { id: req.params.id },
        data:  { status: 'PAID', paidAt: new Date() },
      });
      return res.json(invoice);
    } catch {
      return res.status(500).json({ error: 'Failed to update invoice.' });
    }
  }
);

export default router;
