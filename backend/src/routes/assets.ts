import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';

const router = Router();
const prisma = new PrismaClient();
router.use(requireAuth);

router.get('/', async (req: AuthRequest, res: Response) => {
  const { search, category, status } = req.query as Record<string, string>;
  try {
    const assets = await prisma.asset.findMany({
      where: {
        schoolId: req.user!.schoolId,
        ...(category ? { category } : {}),
        ...(status   ? { status: status as any } : {}),
        ...(search   ? {
          OR: [
            { name:         { contains: search, mode: 'insensitive' } },
            { serialNumber: { contains: search, mode: 'insensitive' } },
            { barcode:      { contains: search, mode: 'insensitive' } },
          ],
        } : {}),
      },
      orderBy: { name: 'asc' },
    });
    return res.json(assets);
  } catch {
    return res.status(500).json({ error: 'Failed to load assets.' });
  }
});

const assetSchema = z.object({
  name:            z.string().min(1),
  category:        z.string().min(1),
  serialNumber:    z.string().optional(),
  purchasePrice:   z.number().optional(),
  replacementCost: z.number().optional(),
  purchaseDate:    z.string().optional(),
  condition:       z.string().default('Good'),
  location:        z.string().optional(),
  notes:           z.string().optional(),
});

router.post('/', requireRole(['ADMINISTRATOR', 'PRINCIPAL']),
  async (req: AuthRequest, res: Response) => {
    const parsed = assetSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });

    try {
      const asset = await prisma.asset.create({
        data: {
          ...parsed.data,
          schoolId: req.user!.schoolId,
          barcode:  `AS-${uuidv4().slice(0, 8).toUpperCase()}`,
          purchaseDate: parsed.data.purchaseDate ? new Date(parsed.data.purchaseDate) : undefined,
        },
      });
      return res.status(201).json(asset);
    } catch {
      return res.status(500).json({ error: 'Failed to create asset.' });
    }
  }
);

export default router;
