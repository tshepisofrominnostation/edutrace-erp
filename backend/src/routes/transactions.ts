import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();
router.use(requireAuth);

router.get('/', async (req: AuthRequest, res: Response) => {
  const { type, studentId, teacherId, page = '1' } = req.query as Record<string, string>;
  const pageSize = 25;
  const skip = (parseInt(page) - 1) * pageSize;

  try {
    const transactions = await prisma.transaction.findMany({
      where: {
        schoolId: req.user!.schoolId,
        ...(type      ? { type: type as any } : {}),
        ...(studentId ? { studentId } : {}),
        ...(teacherId ? { teacherId } : {}),
      },
      include: {
        bookCopy: { include: { book: { select: { title: true, subject: true } } } },
        asset:    { select: { name: true, category: true } },
        student:  { select: { firstName: true, lastName: true, studentNumber: true } },
        teacher:  { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: pageSize,
    });

    const total = await prisma.transaction.count({ where: { schoolId: req.user!.schoolId } });

    return res.json({ transactions, total, page: parseInt(page), pageSize });
  } catch {
    return res.status(500).json({ error: 'Failed to load transactions.' });
  }
});

export default router;
