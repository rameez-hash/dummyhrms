export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import { formatCycleLabel, deleteLeaveCycle } from '@/lib/leave-cycle';

// DELETE /api/leave/cycles/[id] - Remove a wrongly loaded cycle and its balances
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'leave', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const { id } = await params;
    const force = request.nextUrl.searchParams.get('force') === 'true';
    const result = await deleteLeaveCycle(prisma, id, { force });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      success: true,
      message: result.message,
      data: result.data,
    });
  } catch (err) {
    console.error('Delete leave cycle error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
