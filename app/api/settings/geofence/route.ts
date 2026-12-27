export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import {
  DEFAULT_OFFICE_ADDRESS,
  DEFAULT_OFFICE_LAT,
  DEFAULT_OFFICE_LNG,
  DEFAULT_OFFICE_RADIUS,
  getGeofenceSettings,
} from '@/lib/geofence-settings';

// GET /api/settings/geofence
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const settings = await getGeofenceSettings();
    const canManage = (await checkPermission(user!.userId, user!.role, 'settings', 'manage')).allowed;

    if (canManage) {
      return NextResponse.json({
        success: true,
        data: {
          geofencingEnabled: settings.geofencingEnabled,
          officeLatitude: settings.officeLatitude,
          officeLongitude: settings.officeLongitude,
          officeRadiusMeters: settings.officeRadiusMeters,
          officeAddress: settings.officeAddress,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        geofencingEnabled: settings.geofencingEnabled,
        officeAddress: settings.officeAddress,
      },
    });
  } catch (err) {
    console.error('Get geofence settings error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT /api/settings/geofence
export async function PUT(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'settings', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json();
    const geofencingEnabled = !!body.geofencingEnabled;
    const officeLatitude =
      body.officeLatitude === null || body.officeLatitude === ''
        ? null
        : Number.parseFloat(String(body.officeLatitude));
    const officeLongitude =
      body.officeLongitude === null || body.officeLongitude === ''
        ? null
        : Number.parseFloat(String(body.officeLongitude));
    const officeRadiusMeters = Math.max(
      50,
      Math.min(2000, Number.parseInt(String(body.officeRadiusMeters ?? DEFAULT_OFFICE_RADIUS), 10) || DEFAULT_OFFICE_RADIUS)
    );
    const officeAddress =
      typeof body.officeAddress === 'string' && body.officeAddress.trim()
        ? body.officeAddress.trim()
        : DEFAULT_OFFICE_ADDRESS;

    if (geofencingEnabled) {
      if (!Number.isFinite(officeLatitude) || !Number.isFinite(officeLongitude)) {
        return NextResponse.json(
          { error: 'Office latitude and longitude are required when geofencing is enabled.' },
          { status: 400 }
        );
      }
    }

    const settings = await prisma.appSettings.upsert({
      where: { id: 'default' },
      update: {
        geofencingEnabled,
        officeLatitude: Number.isFinite(officeLatitude) ? officeLatitude : DEFAULT_OFFICE_LAT,
        officeLongitude: Number.isFinite(officeLongitude) ? officeLongitude : DEFAULT_OFFICE_LNG,
        officeRadiusMeters,
        officeAddress,
      },
      create: {
        id: 'default',
        geofencingEnabled,
        officeLatitude: Number.isFinite(officeLatitude) ? officeLatitude : DEFAULT_OFFICE_LAT,
        officeLongitude: Number.isFinite(officeLongitude) ? officeLongitude : DEFAULT_OFFICE_LNG,
        officeRadiusMeters,
        officeAddress,
      },
    });

    return NextResponse.json({
      success: true,
      message: geofencingEnabled ? 'Geofencing enabled' : 'Geofencing disabled',
      data: {
        geofencingEnabled: settings.geofencingEnabled,
        officeLatitude: settings.officeLatitude,
        officeLongitude: settings.officeLongitude,
        officeRadiusMeters: settings.officeRadiusMeters,
        officeAddress: settings.officeAddress,
      },
    });
  } catch (err) {
    console.error('Update geofence settings error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
