// ============================================================
// Scanner Route — POST /api/scanner/lookup
// ============================================================
// The core of the system. When a barcode is scanned (USB,
// Bluetooth, or phone camera), the frontend sends the barcode
// string here. We look it up, return its current status, and
// let the admin issue or receive it in one more POST.
//
// This is designed for SPEED — the response must come back
// in < 200ms so the scanning workflow feels instant.
// ============================================================

import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();

// ─── POST /api/scanner/lookup ─────────────────────────────────
// Input: { barcode: "BC-00042" }
// Output: full copy details + current holder info
router.post('/lookup', requireAuth, async (req: AuthRequest, res: Response) => {
  const { barcode } = req.body;

  if (!barcode || typeof barcode !== 'string') {
    return res.status(400).json({ error: 'Barcode is required.' });
  }

  try {
    // Check books first
    const bookCopy = await prisma.bookCopy.findUnique({
      where: { barcode },
      include: {
        book: {
          select: {
            title: true, author: true, subject: true,
            grade: { select: { name: true } },
            replacementCost: true,
          },
        },
      },
    });

    if (bookCopy) {
      // Find who currently has this book (last ISSUE with no return)
      const currentHolder = await prisma.transaction.findFirst({
        where: { bookCopyId: bookCopy.id, type: 'ISSUE', returnedAt: null },
        include: {
          student: { select: { firstName: true, lastName: true, studentNumber: true, grade: { select: { name: true } } } },
          teacher: { select: { firstName: true, lastName: true, employeeNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.json({
        type:   'BOOK',
        id:     bookCopy.id,
        barcode: bookCopy.barcode,
        status: bookCopy.status,
        condition: bookCopy.condition,
        book:   bookCopy.book,
        currentHolder: currentHolder?.student || currentHolder?.teacher || null,
        holderType: currentHolder?.student ? 'STUDENT' : currentHolder?.teacher ? 'TEACHER' : null,
        issuedAt: currentHolder?.createdAt || null,
        dueDate:  currentHolder?.dueDate || null,
      });
    }

    // Check assets
    const asset = await prisma.asset.findUnique({ where: { barcode } });

    if (asset) {
      const currentHolder = await prisma.transaction.findFirst({
        where: { assetId: asset.id, type: 'ISSUE', returnedAt: null },
        include: {
          student: { select: { firstName: true, lastName: true, studentNumber: true } },
          teacher: { select: { firstName: true, lastName: true, employeeNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.json({
        type:    'ASSET',
        id:      asset.id,
        barcode: asset.barcode,
        status:  asset.status,
        name:    asset.name,
        category: asset.category,
        serialNumber: asset.serialNumber,
        currentHolder: currentHolder?.student || currentHolder?.teacher || null,
      });
    }

    return res.status(404).json({ error: `No item found for barcode: ${barcode}` });
  } catch (err) {
    return res.status(500).json({ error: 'Scanner lookup failed.' });
  }
});

// ─── POST /api/scanner/issue ──────────────────────────────────
// Issue a book or asset to a student or teacher.
// The barcode lookup tells us what it is; this records the transfer.
const issueSchema = z.object({
  barcode:    z.string(),
  recipientId: z.string(),
  recipientType: z.enum(['STUDENT', 'TEACHER']),
  dueDate:    z.string().optional(),
  notes:      z.string().optional(),
});

router.post('/issue', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = issueSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.errors[0].message });
  }

  const { barcode, recipientId, recipientType, dueDate, notes } = parsed.data;
  const schoolId = req.user!.schoolId;
  const issuedById = req.user!.userId;

  try {
    // Look up item
    const bookCopy = await prisma.bookCopy.findUnique({ where: { barcode } });
    const asset    = !bookCopy ? await prisma.asset.findUnique({ where: { barcode } }) : null;

    if (!bookCopy && !asset) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    if (bookCopy?.status === 'ISSUED' || asset?.status === 'ISSUED') {
      return res.status(409).json({ error: 'This item is already issued to someone else.' });
    }

    // Record the transaction + update item status atomically
    // Prisma's $transaction ensures both writes succeed or both fail
    const result = await prisma.$transaction(async (tx) => {
      const txnData = {
        schoolId,
        type: 'ISSUE' as const,
        issuedById,
        dueDate: dueDate ? new Date(dueDate) : undefined,
        notes,
        ...(bookCopy ? { bookCopyId: bookCopy.id } : { assetId: asset!.id }),
        ...(recipientType === 'STUDENT' ? { studentId: recipientId } : { teacherId: recipientId }),
      };

      const transaction = await tx.transaction.create({ data: txnData });

      if (bookCopy) {
        await tx.bookCopy.update({ where: { id: bookCopy.id }, data: { status: 'ISSUED' } });
      } else {
        await tx.asset.update({ where: { id: asset!.id }, data: { status: 'ISSUED' } });
      }

      return transaction;
    });

    return res.status(201).json({ success: true, transactionId: result.id });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to issue item.' });
  }
});

// ─── POST /api/scanner/return ─────────────────────────────────
// Mark a scanned item as returned.
const returnSchema = z.object({
  barcode:   z.string(),
  condition: z.enum(['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED']).optional(),
  notes:     z.string().optional(),
});

router.post('/return', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = returnSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.errors[0].message });
  }

  const { barcode, condition, notes } = parsed.data;
  const schoolId   = req.user!.schoolId;
  const issuedById = req.user!.userId;

  try {
    const bookCopy = await prisma.bookCopy.findUnique({ where: { barcode } });
    const asset    = !bookCopy ? await prisma.asset.findUnique({ where: { barcode } }) : null;

    if (!bookCopy && !asset) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    await prisma.$transaction(async (tx) => {
      // Find the open transaction for this item
      const openTxn = await tx.transaction.findFirst({
        where: {
          ...(bookCopy ? { bookCopyId: bookCopy.id } : { assetId: asset!.id }),
          type: 'ISSUE',
          returnedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      });

      // Mark the original transaction as returned
      if (openTxn) {
        await tx.transaction.update({
          where: { id: openTxn.id },
          data: { returnedAt: new Date() },
        });
      }

      // Create a new RETURN transaction for the audit trail
      await tx.transaction.create({
        data: {
          schoolId, type: 'RETURN', issuedById, notes,
          ...(bookCopy ? { bookCopyId: bookCopy.id } : { assetId: asset!.id }),
        },
      });

      // Update item status
      if (bookCopy) {
        const newStatus = condition === 'DAMAGED' ? 'DAMAGED' : 'AVAILABLE';
        await tx.bookCopy.update({
          where: { id: bookCopy.id },
          data: { status: newStatus, ...(condition ? { condition } : {}) },
        });
      } else {
        await tx.asset.update({ where: { id: asset!.id }, data: { status: 'AVAILABLE' } });
      }
    });

    return res.json({ success: true, message: 'Item returned successfully.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to process return.' });
  }
});

export default router;
