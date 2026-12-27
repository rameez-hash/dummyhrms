import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma';
import { generateToken } from '@/lib/auth';
import { logActivity, ActivityActions, ActivityModules } from '@/lib/activity-logger';

type LoginUser = {
  id: string;
  employeeId: string;
  email: string;
  role: 'ADMIN' | 'HR' | 'MANAGER' | 'EMPLOYEE';
  sessionVersion: number;
  employee?: {
    id: string;
    firstName: string;
    lastName: string;
    profileImage: string | null;
    designation: string | null;
  } | null;
};

export async function completeLogin(user: LoginUser, request: NextRequest) {
  await prisma.user.update({
    where: { id: user.id },
    data: {
      lastLogin: new Date(),
      loginOtpHash: null,
      loginOtpExp: null,
    },
  });

  const token = generateToken({
    userId: user.id,
    employeeId: user.employeeId,
    email: user.email,
    role: user.role,
    sessionVersion: user.sessionVersion ?? 0,
  });

  await logActivity({
    userId: user.id,
    action: ActivityActions.LOGIN,
    module: ActivityModules.AUTH,
    description: `User ${user.email} logged in`,
    request,
  });

  return {
    success: true as const,
    token,
    user: {
      id: user.id,
      employeeId: user.employeeId,
      employeeDbId: user.employee?.id || null,
      email: user.email,
      role: user.role,
      name: user.employee ? `${user.employee.firstName} ${user.employee.lastName}` : user.email,
      profileImage: user.employee?.profileImage,
      designation: user.employee?.designation || null,
    },
  };
}
