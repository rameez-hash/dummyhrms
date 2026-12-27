export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import { formatCycleLabel, loadNewLeaveCycle } from '@/lib/leave-cycle';

// POST /api/leave/cycles/load - Close previous cycle (if any) and load balances for a new cycle
export async function POST(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'leave', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const cycleStartYear = body.cycleStartYear ? parseInt(String(body.cycleStartYear), 10) : undefined;
    const result = await loadNewLeaveCycle(prisma, user!.employeeDbId || null, {
      startDate: body.startDate,
      endDate: body.endDate,
      cycleStartYear: Number.isFinite(cycleStartYear) ? cycleStartYear : undefined,
    });

    return NextResponse.json({
      success: true,
      message: `Leave cycle loaded for ${formatCycleLabel(result.cycle.startDate, result.cycle.endDate)} (${result.created} created, ${result.updated} updated, ${result.employees} employees)`,
      data: {
        cycle: {
          id: result.cycle.id,
          startDate: result.cycle.startDate,
          endDate: result.cycle.endDate,
          label: formatCycleLabel(result.cycle.startDate, result.cycle.endDate),
        },
        created: result.created,
        updated: result.updated,
        employees: result.employees,
      },
    });
  } catch (err) {
    console.error('Load leave cycle error:', err);
    const message =
      err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002'
        ? 'Some leave balances already exist for this year. Delete the wrong cycle first or contact support.'
        : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
