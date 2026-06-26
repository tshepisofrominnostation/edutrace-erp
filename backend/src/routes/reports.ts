import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();
router.use(requireAuth);

// Inventory report — all copies grouped by status
router.get('/inventory', async (req: AuthRequest, res: Response) => {
  const schoolId = req.user!.schoolId;
  try {
    const statusBreakdown = await prisma.bookCopy.groupBy({
      by: ['status'],
      where: { schoolId },
      _count: { id: true },
    });

    const lostValue = await prisma.bookCopy.findMany({
      where: { schoolId, status: 'LOST' },
      include: { book: { select: { replacementCost: true } } },
    });

    const totalLostValue = lostValue.reduce((sum, c) => sum + Number(c.book.replacementCost), 0);

    return res.json({ statusBreakdown, totalLostValue });
  } catch {
    return res.status(500).json({ error: 'Failed to generate inventory report.' });
  }
});

// Books overdue — issued more than X days ago with no return
router.get('/overdue', async (req: AuthRequest, res: Response) => {
  const daysOverdue = parseInt(req.query.days as string || '14');
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysOverdue);

  try {
    const overdue = await prisma.transaction.findMany({
      where: {
        schoolId: req.user!.schoolId,
        type: 'ISSUE',
        returnedAt: null,
        createdAt:  { lt: cutoff },
      },
      include: {
        bookCopy: { include: { book: { select: { title: true, replacementCost: true } } } },
        student:  { select: { firstName: true, lastName: true, studentNumber: true, parentPhone: true, parentEmail: true } },
        teacher:  { select: { firstName: true, lastName: true, email: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return res.json({ overdue, count: overdue.length, cutoffDate: cutoff });
  } catch {
    return res.status(500).json({ error: 'Failed to generate overdue report.' });
  }
});

export default router;
