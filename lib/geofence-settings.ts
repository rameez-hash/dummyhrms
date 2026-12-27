import prisma from '@/lib/prisma';

export const DEFAULT_OFFICE_ADDRESS =
  'NASTP Karachi, Main Shahrah-e-Faisal, Faisal Cantonment, Karachi, Pakistan';

export const DEFAULT_OFFICE_LAT = 24.8863;
export const DEFAULT_OFFICE_LNG = 67.1606;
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
