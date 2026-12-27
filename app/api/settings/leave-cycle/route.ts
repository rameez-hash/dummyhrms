export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import {
  formatCycleLabel,
  getActiveLeaveCycle,
  getLeaveCycleConfig,
  resolvePendingCycleLoad,
} from '@/lib/leave-cycle';

// GET /api/settings/leave-cycle
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'leave', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const config = await getLeaveCycleConfig(prisma);
    const activeCycle = await getActiveLeaveCycle(prisma);
    const cycleToLoad = resolvePendingCycleLoad(config, activeCycle);

    return NextResponse.json({
      success: true,
      data: {
        ...config,
        activeCycle: activeCycle
          ? {
              id: activeCycle.id,
              startDate: activeCycle.startDate,
              endDate: activeCycle.endDate,
              status: activeCycle.status,
              loadedAt: activeCycle.loadedAt,
              label: formatCycleLabel(activeCycle.startDate, activeCycle.endDate),
            }
          : null,
        cycleToLoad: {
          startDate: cycleToLoad.start,
          endDate: cycleToLoad.end,
          label: cycleToLoad.label,
        },
      },
    });
  } catch (err) {
    console.error('Get leave cycle settings error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT /api/settings/leave-cycle
export async function PUT(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'settings', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json();
    const month = parseInt(String(body.leaveCycleStartMonth ?? 7), 10);
    const day = parseInt(String(body.leaveCycleStartDay ?? 7), 10);
    const annualLeaveTypeCode =
      typeof body.annualLeaveTypeCode === 'string' && body.annualLeaveTypeCode.trim()
        ? body.annualLeaveTypeCode.trim().toUpperCase()
        : '';
    const leaveEncashmentEnabled = body.leaveEncashmentEnabled === true;

    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return NextResponse.json({ error: 'Invalid cycle start date' }, { status: 400 });
    }

    if (leaveEncashmentEnabled && !annualLeaveTypeCode) {
      return NextResponse.json(
        { error: 'Annual leave code is required when encashment is enabled' },
        { status: 400 }
      );
    }

    const settings = await prisma.appSettings.upsert({
      where: { id: 'default' },
      update: {
        leaveCycleStartMonth: month,
        leaveCycleStartDay: day,
        annualLeaveTypeCode: annualLeaveTypeCode || 'AL',
        leaveEncashmentEnabled,
      },
      create: {
        id: 'default',
        leaveCycleStartMonth: month,
        leaveCycleStartDay: day,
        annualLeaveTypeCode: annualLeaveTypeCode || 'AL',
        leaveEncashmentEnabled,
      },
    });

    return NextResponse.json({
      success: true,
      message: 'Leave cycle settings saved',
      data: {
        leaveCycleStartMonth: settings.leaveCycleStartMonth,
        leaveCycleStartDay: settings.leaveCycleStartDay,
        annualLeaveTypeCode: settings.annualLeaveTypeCode,
        leaveEncashmentEnabled: settings.leaveEncashmentEnabled,
      },
    });
  } catch (err) {
    console.error('Update leave cycle settings error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
