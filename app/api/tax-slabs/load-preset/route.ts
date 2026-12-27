export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import { logActivity, ActivityActions, ActivityModules } from '@/lib/activity-logger';
import { US_FEDERAL_TAX_SLAB_PRESET } from '@/lib/tax-slabs';

// POST /api/tax-slabs/load-preset
// body: { year, effectiveFromMonth, effectiveFromYear, deactivatePrevious?: boolean }
export async function POST(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'settings', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json();
    const year = Number(body.year) || new Date().getFullYear();
    const effectiveFromMonth = Number(body.effectiveFromMonth) || new Date().getMonth() + 1;
    const effectiveFromYear = Number(body.effectiveFromYear) || new Date().getFullYear();
    const deactivatePrevious = body.deactivatePrevious !== false;

    if (effectiveFromMonth < 1 || effectiveFromMonth > 12) {
      return NextResponse.json({ error: 'Invalid effective month' }, { status: 400 });
    }

    if (deactivatePrevious) {
      await prisma.taxSlab.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });
    }

    let created = 0;
    for (const slab of US_FEDERAL_TAX_SLAB_PRESET) {
      await prisma.taxSlab.create({
        data: {
          name: slab.name,
          minIncome: slab.minIncome,
          maxIncome: slab.maxIncome,
          fixedTax: slab.fixedTax,
          taxRate: slab.taxRate,
          year,
          effectiveFromMonth,
          effectiveFromYear,
        },
      });
      created++;
    }

    await logActivity({
      userId: user!.userId,
      action: ActivityActions.TAX_SLAB_CREATE,
      module: ActivityModules.TAX_SLAB,
      description: `Loaded US federal tax preset (${created} brackets) effective ${effectiveFromMonth}/${effectiveFromYear}`,
      request,
    });

    return NextResponse.json({
      success: true,
      created,
      message: `Loaded ${created} US federal tax brackets effective from ${effectiveFromMonth}/${effectiveFromYear}. Payroll from that month onward will use these rates.`,
    });
  } catch (err) {
    console.error('Load tax preset error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
