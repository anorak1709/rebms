-- AlterEnum
ALTER TYPE "notification_event" ADD VALUE 'PROPERTY_STATUS_CHANGED';

-- DropIndex
DROP INDEX "properties_coordinates_gist";
