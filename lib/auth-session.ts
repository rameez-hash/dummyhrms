import prisma from '@/lib/prisma';
import { clearAuthCache } from '@/lib/middleware';

export const LOGIN_OTP_SKIP_EMAILS: string[] = [];
export const DUMMY_LOGIN_OTP = '123456';

/** Accept the correctly spelled company domain as an alias for the demo login emails. */
export function normalizeLoginIdentifier(value: string): string {
  return value.trim().replace(/@bmddigital\.com$/i, '@bmddgital.com');
}

export function shouldSkipLoginOtp(email: string): boolean {
  return LOGIN_OTP_SKIP_EMAILS.includes(email.trim().toLowerCase());
}

export function isSmtpReady(): boolean {
  return false;
}

export function isDummyLoginOtp(code: string): boolean {
  return code.trim() === DUMMY_LOGIN_OTP;
}

export async function bumpSessionVersion(userId: string): Promise<number> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { sessionVersion: true },
  });
  clearAuthCache(userId);
  return user?.sessionVersion ?? 0;
}

export async function bumpAllSessionVersions(): Promise<number> {
  const result = await prisma.user.count();
  clearAuthCache();
  return result;
}
