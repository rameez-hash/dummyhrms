-- AlterTable
ALTER TABLE "attendance" ADD COLUMN "check_in_latitude" DOUBLE PRECISION,
ADD COLUMN "check_in_longitude" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "app_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "geofencing_enabled" BOOLEAN NOT NULL DEFAULT false,
    "office_latitude" DOUBLE PRECISION,
    "office_longitude" DOUBLE PRECISION,
    "office_radius_meters" INTEGER NOT NULL DEFAULT 200,
    "office_address" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("id")
);
