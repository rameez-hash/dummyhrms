export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { hashPassword } from '@/lib/auth';
import { logActivity, ActivityActions, ActivityModules } from '@/lib/activity-logger';

async function nextBmdCode(): Promise<string> {
  const allCodes = await prisma.employee.findMany({
    where: { employeeCode: { startsWith: 'ADM-' } },
    select: { employeeCode: true },
  });
  const maxNumber = allCodes.reduce((max, emp) => {
    const match = emp.employeeCode.match(/ADM-(\d+)/);
    if (!match) return max;
    const num = parseInt(match[1], 10);
    return num > max ? num : max;
  }, 0);
  return `ADM-${String(maxNumber + 1).padStart(3, '0')}`;
}

// GET /api/admins - List all admin users (only accessible by ADMIN)
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    if (user!.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const admins = await prisma.employee.findMany({
      where: {
        user: { role: 'ADMIN' },
      },
      include: {
        user: { select: { id: true, email: true, role: true, isActive: true, lastLogin: true, createdAt: true } },
        department: { select: { id: true, name: true } },
        shift: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json({ success: true, data: admins });
  } catch (error) {
    console.error('Get admins error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/admins - Create admin on this page (does not delete existing records)
export async function POST(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    if (user!.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const body = await request.json();
    const firstName = String(body.firstName || '').trim();
    const lastName = String(body.lastName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const designation = String(body.designation || '').trim();
    const employeeCodeInput = String(body.employeeCode || '').trim();

    const errors: string[] = [];
    if (!firstName) errors.push('First name is required');
    if (!lastName) errors.push('Last name is required');
    if (!email) errors.push('Email is required');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Invalid email format');
    if (!password) errors.push('Password is required');
    else if (password.length < 6) errors.push('Password must be at least 6 characters');

    if (errors.length > 0) {
      return NextResponse.json({ error: errors.join(', ') }, { status: 400 });
    }

    const employeeCode = employeeCodeInput || await nextBmdCode();

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { employeeId: employeeCode }],
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'User with this email or employee code already exists' },
        { status: 409 }
      );
    }

    const existingEmployee = await prisma.employee.findFirst({
      where: {
        OR: [{ email }, { employeeCode }],
      },
    });
    if (existingEmployee) {
      return NextResponse.json(
        { error: 'Employee with this email or code already exists' },
        { status: 409 }
      );
    }

    const hashedPassword = await hashPassword(password);
    const joiningDate = new Date();
    joiningDate.setUTCHours(0, 0, 0, 0);

    const result = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          employeeId: employeeCode,
          email,
          password: hashedPassword,
          role: 'ADMIN',
        },
      });

      const employee = await tx.employee.create({
        data: {
          userId: newUser.id,
          employeeCode,
          firstName,
          lastName,
          email,
          designation: designation || 'Administrator',
          joiningDate,
          employmentType: 'PERMANENT',
          employmentStatus: 'ACTIVE',
        },
        include: {
          user: { select: { id: true, email: true, role: true, isActive: true, lastLogin: true, createdAt: true } },
          department: { select: { id: true, name: true } },
        },
      });

      return { user: newUser, employee };
    });

    await logActivity({
      userId: user!.userId,
      action: ActivityActions.EMPLOYEE_CREATE,
      module: ActivityModules.EMPLOYEE,
      resourceId: result.employee.id,
      description: `Created new admin: ${firstName} ${lastName} (${employeeCode})`,
      request,
    });

    return NextResponse.json({ success: true, data: result.employee }, { status: 201 });
  } catch (error: unknown) {
    console.error('Create admin error:', error);
    if (error && typeof error === 'object' && 'code' in error) {
      const prismaError = error as { code: string; meta?: { target?: string[] } };
      if (prismaError.code === 'P2002') {
        return NextResponse.json(
          { error: 'A record with this email or code already exists' },
          { status: 409 }
        );
      }
    }
    return NextResponse.json({ error: 'Failed to create admin' }, { status: 500 });
  }
}
