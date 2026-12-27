export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { verifyPassword, hashPassword, generateLoginOtpToken } from '@/lib/auth';
import { sendEmail, getLoginOtpEmail } from '@/lib/email';
import { completeLogin } from '@/lib/complete-login';
import { shouldSkipLoginOtp, isSmtpReady } from '@/lib/auth-session';

async function sendLoginOtp(userId: string, name: string, to: string) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const loginOtpHash = await hashPassword(code);
  const loginOtpExp = new Date(Date.now() + 10 * 60 * 1000);
  await prisma.user.update({
    where: { id: userId },
    data: { loginOtpHash, loginOtpExp },
  });
  const sent = await sendEmail({
    to,
    subject: 'Your BMD HRMS sign-in code',
    html: getLoginOtpEmail(name, code),
  });
  return sent;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const identifier = body.identifier || body.email;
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

    const skipOtp = shouldSkipLoginOtp(user.email) || !isSmtpReady();
    if (skipOtp) {
      const result = await completeLogin(user, request);
      return NextResponse.json(result);
    }

    const recipientEmail = user.employee?.email || user.email;
    const name = user.employee
      ? `${user.employee.firstName} ${user.employee.lastName}`
      : user.email;
    const sent = await sendLoginOtp(user.id, name, recipientEmail);
    if (!sent) {
      return NextResponse.json(
        { error: 'Could not send verification code. Please try again.' },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      requiresOtp: true,
      otpToken: generateLoginOtpToken(user.id),
      message: 'Enter the 6-digit code sent to your email.',
    });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
