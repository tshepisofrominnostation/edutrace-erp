import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();
router.use(requireAuth);

// Start a new audit session
router.post('/start', async (req: AuthRequest, res: Response) => {
  const { name } = req.body;
  try {
    const audit = await prisma.audit.create({
      data: { schoolId: req.user!.schoolId, name: name || `Audit ${new Date().toLocaleDateString()}`, conductedBy: req.user!.userId },
    });
    return res.status(201).json(audit);
  } catch {
    return res.status(500).json({ error: 'Failed to start audit.' });
  }
});

// Scan a book during an audit — mark it as accounted for
router.post('/:auditId/scan', async (req: AuthRequest, res: Response) => {
  const { barcode } = req.body;
  const schoolId = req.user!.schoolId;

  try {
    const copy = await prisma.bookCopy.findUnique({ where: { barcode } });
    if (!copy) return res.status(404).json({ error: `Barcode ${barcode} not found.` });

    // Record as AUDIT transaction
    await prisma.transaction.create({
      data: { schoolId, type: 'AUDIT', bookCopyId: copy.id, notes: `Audit: ${req.params.auditId}` },
    });

    // Increment scanned count
    await prisma.audit.update({
      where: { id: req.params.auditId },
      data: { totalScanned: { increment: 1 } },
    });

    return res.json({ status: copy.status, condition: copy.condition, bookId: copy.bookId });
  } catch {
    return res.status(500).json({ error: 'Failed to record scan.' });
  }
});

// Complete the audit — compare scanned vs DB records to find missing books
router.post('/:auditId/complete', async (req: AuthRequest, res: Response) => {
  const schoolId = req.user!.schoolId;
  const { auditId } = req.params;

  try {
    // Find books that were scanned in this audit
    const scannedTxns = await prisma.transaction.findMany({
      where: { schoolId, type: 'AUDIT', notes: { contains: auditId } },
      select: { bookCopyId: true },
    });
    const scannedIds = scannedTxns.map(t => t.bookCopyId).filter(Boolean) as string[];

    // Books that should be on shelf (AVAILABLE) but weren't scanned = missing
    const missing = await prisma.bookCopy.findMany({
      where: { schoolId, status: 'AVAILABLE', id: { notIn: scannedIds } },
      include: { book: { select: { title: true } } },
    });

    await prisma.audit.update({
      where: { id: auditId },
      data: { status: 'COMPLETED', completedAt: new Date(), totalMissing: missing.length },
    });

    return res.json({ missing, totalMissing: missing.length });
  } catch {
    return res.status(500).json({ error: 'Failed to complete audit.' });
  }
});

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const audits = await prisma.audit.findMany({
      where: { schoolId: req.user!.schoolId },
      orderBy: { startedAt: 'desc' },
    });
    return res.json(audits);
  } catch {
    return res.status(500).json({ error: 'Failed to load audits.' });
  }
});

export default router;
