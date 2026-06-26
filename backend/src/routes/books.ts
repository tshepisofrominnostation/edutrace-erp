// ============================================================
// Books Routes — /api/books
// ============================================================
// Manages book titles and individual copies (barcodes).
// A Book is the title; BookCopy is each physical item.
// ============================================================

import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';

const router = Router();
const prisma = new PrismaClient();

// All routes require authentication
router.use(requireAuth);

// ─── GET /api/books ───────────────────────────────────────────
// List all books with copy count stats
router.get('/', async (req: AuthRequest, res: Response) => {
  const schoolId = req.user!.schoolId;
  const { search, subject, gradeId } = req.query as Record<string, string>;

  try {
    const books = await prisma.book.findMany({
      where: {
        schoolId,
        ...(search ? { title: { contains: search, mode: 'insensitive' } } : {}),
        ...(subject ? { subject } : {}),
        ...(gradeId ? { gradeId } : {}),
      },
      include: {
        grade:      { select: { name: true } },
        department: { select: { name: true } },
        _count: { select: { copies: true } },  // total copies
      },
      orderBy: { title: 'asc' },
    });

    // Attach available/issued/lost counts per book
    const enriched = await Promise.all(
      books.map(async (book) => {
        const statusCounts = await prisma.bookCopy.groupBy({
          by: ['status'],
          where: { bookId: book.id },
          _count: { id: true },
        });
        const byStatus = Object.fromEntries(
          statusCounts.map(s => [s.status, s._count.id])
        );
        return { ...book, statusCounts: byStatus };
      })
    );

    return res.json(enriched);
  } catch {
    return res.status(500).json({ error: 'Failed to load books.' });
  }
});

// ─── POST /api/books ──────────────────────────────────────────
// Create a new book title + generate barcode labels for each copy
const bookSchema = z.object({
  title:           z.string().min(1),
  isbn:            z.string().optional(),
  author:          z.string().optional(),
  publisher:       z.string().optional(),
  edition:         z.string().optional(),
  subject:         z.string().optional(),
  language:        z.string().default('English'),
  gradeId:         z.string().optional(),
  departmentId:    z.string().optional(),
  purchasePrice:   z.number().min(0).default(0),
  replacementCost: z.number().min(0).default(0),
  numberOfCopies:  z.number().int().min(1).default(1),
});

router.post('/', requireRole(['ADMINISTRATOR', 'PRINCIPAL', 'DEPUTY_PRINCIPAL']),
  async (req: AuthRequest, res: Response) => {
    const parsed = bookSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }

    const { numberOfCopies, ...bookData } = parsed.data;
    const schoolId = req.user!.schoolId;

    try {
      // Create the book title + all copies in a single transaction
      const book = await prisma.$transaction(async (tx) => {
        const newBook = await tx.book.create({
          data: { ...bookData, schoolId, totalCopies: numberOfCopies },
        });

        // Generate a unique barcode for each physical copy
        // Format: BC-{shortId} — easy to print and scan
        const copies = Array.from({ length: numberOfCopies }, () => ({
          schoolId,
          bookId:  newBook.id,
          barcode: `BC-${uuidv4().slice(0, 8).toUpperCase()}`,
        }));

        await tx.bookCopy.createMany({ data: copies });
        return newBook;
      });

      return res.status(201).json(book);
    } catch {
      return res.status(500).json({ error: 'Failed to create book.' });
    }
  }
);

// ─── GET /api/books/:id ───────────────────────────────────────
// Get a book title with all its copies and transaction history
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const book = await prisma.book.findFirst({
      where: { id: req.params.id, schoolId: req.user!.schoolId },
      include: {
        grade:      true,
        department: true,
        copies: {
          include: {
            transactions: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: {
                student: { select: { firstName: true, lastName: true, studentNumber: true } },
                teacher: { select: { firstName: true, lastName: true } },
              },
            },
          },
          orderBy: { barcode: 'asc' },
        },
      },
    });

    if (!book) return res.status(404).json({ error: 'Book not found.' });
    return res.json(book);
  } catch {
    return res.status(500).json({ error: 'Failed to load book.' });
  }
});

export default router;
