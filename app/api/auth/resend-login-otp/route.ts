export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { hashPassword, verifyLoginOtpToken } from '@/lib/auth';
import { DUMMY_LOGIN_OTP } from '@/lib/auth-session';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const otpToken = String(body.otpToken || '');
    const challenge = verifyLoginOtpToken(otpToken);
    if (!challenge) {
      return NextResponse.json(
        { error: 'Session expired. Please sign in again.' },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: challenge.userId },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: 'Session expired. Please sign in again.' },
        { status: 401 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        loginOtpHash: await hashPassword(DUMMY_LOGIN_OTP),
        loginOtpExp: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    return NextResponse.json({
      success: true,
      message: 'Use the same dummy verification code.',
    });
  } catch (error) {
    console.error('Resend login OTP error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
