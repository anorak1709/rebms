-- CreateEnum
CREATE TYPE "listing_type" AS ENUM ('SALE', 'RENT');

-- CreateEnum
CREATE TYPE "property_type" AS ENUM ('APARTMENT', 'VILLA', 'INDEPENDENT_HOUSE', 'PLOT', 'OFFICE', 'SHOP');

-- CreateEnum
CREATE TYPE "furnishing" AS ENUM ('UNFURNISHED', 'SEMI_FURNISHED', 'FULLY_FURNISHED');

-- CreateEnum
CREATE TYPE "possession_status" AS ENUM ('READY_TO_MOVE', 'UNDER_CONSTRUCTION');

-- CreateEnum
CREATE TYPE "property_status" AS ENUM ('DRAFT', 'PENDING_VERIFICATION', 'REJECTED', 'AVAILABLE', 'UNDER_NEGOTIATION', 'BOOKED', 'SOLD', 'RENTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "mandate_type" AS ENUM ('EXCLUSIVE', 'NON_EXCLUSIVE');

-- CreateEnum
CREATE TYPE "property_document_type" AS ENUM ('OWNERSHIP_PROOF', 'RERA_CERTIFICATE', 'TAX_RECEIPT', 'OTHER');

-- CreateTable
CREATE TABLE "localities" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,

    CONSTRAINT "localities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "properties" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "listing_type" "listing_type" NOT NULL,
    "property_type" "property_type" NOT NULL,
    "bhk" INTEGER,
    "carpet_area_sqft" INTEGER,
    "built_up_area_sqft" INTEGER,
    "furnishing" "furnishing" NOT NULL DEFAULT 'UNFURNISHED',
    "possession_status" "possession_status" NOT NULL DEFAULT 'READY_TO_MOVE',
    "expected_price" DECIMAL(14,2) NOT NULL,
    "security_deposit" DECIMAL(14,2),
    "price_negotiable" BOOLEAN NOT NULL DEFAULT true,
    "locality_id" UUID NOT NULL,
    "address_line" TEXT NOT NULL,
    "pincode" TEXT NOT NULL,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "coordinates" geography(Point, 4326),
    "rera_number" TEXT,
    "rera_state" TEXT,
    "status" "property_status" NOT NULL DEFAULT 'DRAFT',
    "mandate_type" "mandate_type" NOT NULL DEFAULT 'NON_EXCLUSIVE',
    "verified_at" TIMESTAMPTZ(6),
    "verified_by_id" UUID,
    "rejection_remarks" TEXT,
    "published_at" TIMESTAMPTZ(6),
    "withdrawn_at" TIMESTAMPTZ(6),
    "last_activity_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "properties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_images" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "caption" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_documents" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "type" "property_document_type" NOT NULL,
    "storage_key" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_status_history" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "from_status" "property_status",
    "to_status" "property_status" NOT NULL,
    "remarks" TEXT,
    "changed_by_id" UUID,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_mandates" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "broker_profile_id" UUID NOT NULL,
    "is_exclusive" BOOLEAN NOT NULL,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "property_mandates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "localities_state_city_idx" ON "localities"("state", "city");

-- CreateIndex
CREATE UNIQUE INDEX "localities_city_name_key" ON "localities"("city", "name");

-- CreateIndex
CREATE INDEX "properties_status_locality_id_idx" ON "properties"("status", "locality_id");

-- CreateIndex
CREATE INDEX "properties_owner_id_idx" ON "properties"("owner_id");

-- CreateIndex
CREATE INDEX "properties_listing_type_property_type_idx" ON "properties"("listing_type", "property_type");

-- CreateIndex
CREATE INDEX "properties_last_activity_at_idx" ON "properties"("last_activity_at");

-- CreateIndex
CREATE INDEX "property_images_property_id_sort_order_idx" ON "property_images"("property_id", "sort_order");

-- CreateIndex
CREATE INDEX "property_documents_property_id_type_idx" ON "property_documents"("property_id", "type");

-- CreateIndex
CREATE INDEX "property_status_history_property_id_occurred_at_idx" ON "property_status_history"("property_id", "occurred_at");

-- CreateIndex
CREATE INDEX "property_mandates_broker_profile_id_revoked_at_idx" ON "property_mandates"("broker_profile_id", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "property_mandates_property_id_broker_profile_id_granted_at_key" ON "property_mandates"("property_id", "broker_profile_id", "granted_at");

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_locality_id_fkey" FOREIGN KEY ("locality_id") REFERENCES "localities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_images" ADD CONSTRAINT "property_images_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_documents" ADD CONSTRAINT "property_documents_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_documents" ADD CONSTRAINT "property_documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_status_history" ADD CONSTRAINT "property_status_history_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_status_history" ADD CONSTRAINT "property_status_history_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_mandates" ADD CONSTRAINT "property_mandates_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_mandates" ADD CONSTRAINT "property_mandates_broker_profile_id_fkey" FOREIGN KEY ("broker_profile_id") REFERENCES "broker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
