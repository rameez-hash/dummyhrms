import prisma from '@/lib/prisma';
import { clearAuthCache } from '@/lib/middleware';

export const LOGIN_OTP_SKIP_EMAILS = ['employee@hrms.com'];

export function shouldSkipLoginOtp(email: string): boolean {
  return LOGIN_OTP_SKIP_EMAILS.includes(email.trim().toLowerCase());
}

export function isSmtpReady(): boolean {
  return Boolean(process.env.SMTP_PASS && process.env.SMTP_PASS.trim());
}

export async function bumpSessionVersion(userId: string): Promise<number> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { sessionVersion: { increment: 1 } },
    select: { sessionVersion: true },
  });
  clearAuthCache(userId);
  return updated.sessionVersion;
}

export async function bumpAllSessionVersions(): Promise<number> {
  const result = await prisma.user.updateMany({
    data: { sessionVersion: { increment: 1 } },
  });
  clearAuthCache();
  return result.count;
}
