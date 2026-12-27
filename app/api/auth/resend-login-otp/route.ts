export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { hashPassword, verifyLoginOtpToken } from '@/lib/auth';
import { sendEmail, getLoginOtpEmail } from '@/lib/email';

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
      include: {
        employee: { select: { firstName: true, lastName: true, email: true } },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: 'Session expired. Please sign in again.' },
        { status: 401 }
      );
    }

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await prisma.user.update({
      where: { id: user.id },
      data: {
        loginOtpHash: await hashPassword(code),
        loginOtpExp: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    const recipientEmail = user.employee?.email || user.email;
    const name = user.employee
      ? `${user.employee.firstName} ${user.employee.lastName}`
      : user.email;
    const sent = await sendEmail({
      to: recipientEmail,
      subject: 'Your BMD HRMS sign-in code',
      html: getLoginOtpEmail(name, code),
    });

    if (!sent) {
      return NextResponse.json(
        { error: 'Could not send verification code. Please try again.' },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'A new code has been sent to your email.',
    });
  } catch (error) {
    console.error('Resend login OTP error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
