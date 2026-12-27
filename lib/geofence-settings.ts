import prisma from '@/lib/prisma';

export const DEFAULT_OFFICE_ADDRESS =
  '350 Fifth Avenue, New York, NY 10118';

export const DEFAULT_OFFICE_LAT = 40.7128;
export const DEFAULT_OFFICE_LNG = -74.006;
export const DEFAULT_OFFICE_RADIUS = 200;

export async function getGeofenceSettings() {
  let settings = await prisma.appSettings.findUnique({ where: { id: 'default' } });

  if (!settings) {
    settings = await prisma.appSettings.create({
      data: {
        id: 'default',
        geofencingEnabled: false,
        officeLatitude: DEFAULT_OFFICE_LAT,
        officeLongitude: DEFAULT_OFFICE_LNG,
        officeRadiusMeters: DEFAULT_OFFICE_RADIUS,
        officeAddress: DEFAULT_OFFICE_ADDRESS,
      },
    });
  }

  return settings;
}
