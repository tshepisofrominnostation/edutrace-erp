// ============================================================
// Dashboard Route — GET /api/dashboard
// ============================================================
// Returns aggregated KPI data for the main dashboard.
// All values scoped to the authenticated user's school.
//
// We use Prisma's aggregate / count / groupBy to compute
// these stats in a single round-trip to the DB per metric.
// ============================================================

import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// ─── GET /api/dashboard ───────────────────────────────────────
router.get('/', requireAuth, async (req: AuthRequest, res: Response) => {
  const schoolId = req.user!.schoolId;

  try {
    // Run all DB queries in parallel using Promise.all
    // This is much faster than awaiting them one by one
    const [
      totalBooks,
      issuedBooks,
      lostBooks,
      availableBooks,
      totalStudents,
      totalTeachers,
      totalAssets,
      outstandingInvoices,
      recentTransactions,
      lowReturnStudents,
    ] = await Promise.all([
      // Total book copies in the school
      prisma.bookCopy.count({ where: { schoolId } }),

      // Currently issued copies
      prisma.bookCopy.count({ where: { schoolId, status: 'ISSUED' } }),

      // Lost copies
      prisma.bookCopy.count({ where: { schoolId, status: 'LOST' } }),

      // Available to issue
      prisma.bookCopy.count({ where: { schoolId, status: 'AVAILABLE' } }),

      // Active students
      prisma.student.count({ where: { schoolId, isActive: true } }),

      // Active teachers
      prisma.teacher.count({ where: { schoolId, isActive: true } }),

      // Total tracked assets
      prisma.asset.count({ where: { schoolId } }),

      // Total value of unpaid invoices
      prisma.invoice.aggregate({
        where: { schoolId, status: 'OUTSTANDING' },
        _sum: { amount: true },
        _count: true,
      }),

      // Last 10 transactions for the activity feed
      prisma.transaction.findMany({
        where: { schoolId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          bookCopy: { include: { book: { select: { title: true } } } },
          student:  { select: { firstName: true, lastName: true } },
          teacher:  { select: { firstName: true, lastName: true } },
        },
      }),

      // Students with the most outstanding books (high risk)
      prisma.transaction.groupBy({
        by: ['studentId'],
        where: { schoolId, type: 'ISSUE', returnedAt: null, studentId: { not: null } },
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 5,
      }),
    ]);

    // Calculate budget saved: (lost books * average replacement cost)
    // vs what it would cost without the system
    const lostBookValue = await prisma.bookCopy.findMany({
      where: { schoolId, status: 'LOST' },
      include: { book: { select: { replacementCost: true } } },
    });
    const totalLostValue = lostBookValue.reduce(
      (sum, copy) => sum + Number(copy.book.replacementCost),
      0
    );

    return res.json({
      kpis: {
        totalBooks,
        issuedBooks,
        lostBooks,
        availableBooks,
        returnRate: totalBooks > 0
          ? Math.round(((totalBooks - lostBooks) / totalBooks) * 100)
          : 100,
        totalStudents,
        totalTeachers,
        totalAssets,
        outstandingInvoicesCount:  outstandingInvoices._count,
        outstandingInvoicesValue:  Number(outstandingInvoices._sum.amount || 0),
        totalLostValue,
      },
      recentActivity: recentTransactions,
      highRiskStudentIds: lowReturnStudents.map(r => r.studentId),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load dashboard data.' });
  }
});

export default router;
