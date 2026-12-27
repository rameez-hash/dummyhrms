export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { generateToken } from '@/lib/auth';
import { bumpAllSessionVersions } from '@/lib/auth-session';
import { logActivity, ActivityActions, ActivityModules } from '@/lib/activity-logger';

export async function POST(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    if (user!.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const count = await bumpAllSessionVersions();
    const me = await prisma.user.findUnique({
      where: { id: user!.userId },
      select: { id: true, employeeId: true, email: true, role: true, sessionVersion: true },
    });

    if (!me) {
      return NextResponse.json({ error: 'User not found' }, { status: 401 });
    }

    const token = generateToken({
      userId: me.id,
      employeeId: me.employeeId,
      email: me.email,
      role: me.role,
      sessionVersion: me.sessionVersion ?? 0,
    });

    await logActivity({
      userId: user!.userId,
      action: ActivityActions.LOGOUT,
      module: ActivityModules.AUTH,
      description: `Admin ${user!.email} signed out all users (${count} accounts)`,
      request,
    });

    return NextResponse.json({
      success: true,
      count,
      token,
      message: 'All users have been signed out.',
    });
  } catch (err) {
    console.error('Logout all error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
