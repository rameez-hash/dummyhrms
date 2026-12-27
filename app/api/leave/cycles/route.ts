export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import { formatCycleLabel } from '@/lib/leave-cycle';

// GET /api/leave/cycles - List leave cycles with snapshot summary
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'leave', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const cycles = await prisma.leaveCycle.findMany({
      orderBy: { startDate: 'desc' },
      take: 20,
      include: {
        loadedBy: { select: { firstName: true, lastName: true } },
        _count: { select: { snapshots: true, balances: true } },
      },
    });

    return NextResponse.json({
      success: true,
      data: cycles.map((c) => ({
        id: c.id,
        startDate: c.startDate,
        endDate: c.endDate,
        status: c.status,
        loadedAt: c.loadedAt,
        closedAt: c.closedAt,
        label: formatCycleLabel(c.startDate, c.endDate),
        loadedBy: c.loadedBy
          ? `${c.loadedBy.firstName} ${c.loadedBy.lastName}`
          : null,
        snapshotCount: c._count.snapshots,
        balanceCount: c._count.balances,
      })),
    });
  } catch (err) {
    console.error('List leave cycles error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
