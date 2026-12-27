export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { authenticate } from '@/lib/middleware';
import { bumpSessionVersion } from '@/lib/auth-session';
import { logActivity, ActivityActions, ActivityModules } from '@/lib/activity-logger';

export async function POST(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error || !user) {
      return NextResponse.json({ success: true });
    }

    await bumpSessionVersion(user.userId);
    await logActivity({
      userId: user.userId,
      action: ActivityActions.LOGOUT,
      module: ActivityModules.AUTH,
      description: `User ${user.email} logged out`,
      request,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Logout error:', err);
    return NextResponse.json({ success: true });
  }
}
