export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyPassword, verifyLoginOtpToken } from '@/lib/auth';
import { completeLogin } from '@/lib/complete-login';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const otpToken = String(body.otpToken || '');
    const code = String(body.code || '').trim();

    if (!otpToken || !code) {
      return NextResponse.json(
        { error: 'Verification code is required' },
        { status: 400 }
      );
    }

    const challenge = verifyLoginOtpToken(otpToken);
    if (!challenge) {
      return NextResponse.json(
        { error: 'Code expired. Please sign in again.' },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: challenge.userId },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImage: true,
            designation: true,
          },
        },
      },
    });

    if (!user || !user.isActive || !user.loginOtpHash || !user.loginOtpExp) {
      return NextResponse.json(
        { error: 'Invalid or expired code. Please sign in again.' },
        { status: 401 }
      );
    }

    if (user.loginOtpExp.getTime() < Date.now()) {
      return NextResponse.json(
        { error: 'Code expired. Please sign in again.' },
        { status: 401 }
      );
    }

    const ok = await verifyPassword(code, user.loginOtpHash);
    if (!ok) {
      return NextResponse.json(
        { error: 'Invalid verification code' },
        { status: 401 }
      );
    }

    const result = await completeLogin(user, request);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Verify login OTP error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
