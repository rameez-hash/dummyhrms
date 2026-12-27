export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyPassword, hashPassword, generateLoginOtpToken } from '@/lib/auth';
import { completeLogin } from '@/lib/complete-login';
import { shouldSkipLoginOtp, DUMMY_LOGIN_OTP, normalizeLoginIdentifier } from '@/lib/auth-session';

async function sendLoginOtp(userId: string) {
  const loginOtpHash = await hashPassword(DUMMY_LOGIN_OTP);
  const loginOtpExp = new Date(Date.now() + 10 * 60 * 1000);
  await prisma.user.update({
    where: { id: userId },
    data: { loginOtpHash, loginOtpExp },
  });
  return true;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rawIdentifier = normalizeLoginIdentifier(String(body.identifier || body.email || ''));
    const identifier = rawIdentifier.includes('@') ? rawIdentifier.toLowerCase() : rawIdentifier;
    const { password } = body;

    if (!identifier || !password) {
      return NextResponse.json(
        { error: 'Email/Employee ID and password are required' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier },
          { employeeId: identifier },
        ],
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImage: true,
            designation: true,
            email: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: 'Your account has been deactivated. Please contact HR.' },
        { status: 403 }
      );
    }

    const isValidPassword = await verifyPassword(password, user.password);
    if (!isValidPassword) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    const skipOtp = shouldSkipLoginOtp(user.email);
    if (skipOtp) {
      const result = await completeLogin(user, request);
      return NextResponse.json(result);
    }

    await sendLoginOtp(user.id);

    return NextResponse.json({
      success: true,
      requiresOtp: true,
      otpToken: generateLoginOtpToken(user.id),
      message: 'Enter the 6-digit verification code.',
    });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
