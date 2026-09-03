-- CreateEnum
CREATE TYPE "requirement_status" AS ENUM ('NEW', 'ASSIGNED', 'IN_PROGRESS', 'CLOSED_WON', 'CLOSED_LOST', 'CANCELLED');

-- CreateEnum
CREATE TYPE "lead_assignment_source" AS ENUM ('AUTO', 'MANUAL');

-- AlterTable
ALTER TABLE "broker_profiles" ADD COLUMN     "commission_slab_id" UUID;

-- CreateTable
CREATE TABLE "broker_territories" (
    "broker_profile_id" UUID NOT NULL,
    "locality_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "broker_territories_pkey" PRIMARY KEY ("broker_profile_id","locality_id")
);

-- CreateTable
CREATE TABLE "broker_categories" (
    "broker_profile_id" UUID NOT NULL,
    "property_type" "property_type" NOT NULL,

    CONSTRAINT "broker_categories_pkey" PRIMARY KEY ("broker_profile_id","property_type")
);

-- CreateTable
CREATE TABLE "commission_slabs" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "listing_type" "listing_type" NOT NULL,
    "firm_share_percent" DECIMAL(5,2) NOT NULL,
    "broker_share_percent" DECIMAL(5,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "commission_slabs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_bands" (
    "id" UUID NOT NULL,
    "slab_id" UUID NOT NULL,
    "min_value" DECIMAL(14,2) NOT NULL,
    "max_value" DECIMAL(14,2),
    "rate_percent" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "commission_bands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requirements" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "listing_type" "listing_type" NOT NULL,
    "property_type" "property_type",
    "bhk_min" INTEGER,
    "bhk_max" INTEGER,
    "budget_min" DECIMAL(14,2),
    "budget_max" DECIMAL(14,2) NOT NULL,
    "min_area_sqft" INTEGER,
    "furnishing" "furnishing",
    "possession_status" "possession_status",
    "loan_required" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "status" "requirement_status" NOT NULL DEFAULT 'NEW',
    "assigned_broker_profile_id" UUID,
    "assigned_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requirement_localities" (
    "requirement_id" UUID NOT NULL,
    "locality_id" UUID NOT NULL,

    CONSTRAINT "requirement_localities_pkey" PRIMARY KEY ("requirement_id","locality_id")
);

-- CreateTable
CREATE TABLE "lead_assignments" (
    "id" UUID NOT NULL,
    "requirement_id" UUID NOT NULL,
    "broker_profile_id" UUID NOT NULL,
    "assigned_by" "lead_assignment_source" NOT NULL DEFAULT 'AUTO',
    "assigned_by_id" UUID,
    "reason" TEXT,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassigned_at" TIMESTAMPTZ(6),

    CONSTRAINT "lead_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "broker_territories_locality_id_idx" ON "broker_territories"("locality_id");

-- CreateIndex
CREATE UNIQUE INDEX "commission_slabs_name_key" ON "commission_slabs"("name");

-- CreateIndex
CREATE UNIQUE INDEX "commission_bands_slab_id_min_value_key" ON "commission_bands"("slab_id", "min_value");

-- CreateIndex
CREATE INDEX "requirements_status_assigned_broker_profile_id_idx" ON "requirements"("status", "assigned_broker_profile_id");

-- CreateIndex
CREATE INDEX "requirements_client_id_idx" ON "requirements"("client_id");

-- CreateIndex
CREATE INDEX "requirement_localities_locality_id_idx" ON "requirement_localities"("locality_id");

-- CreateIndex
CREATE INDEX "lead_assignments_requirement_id_assigned_at_idx" ON "lead_assignments"("requirement_id", "assigned_at");

-- CreateIndex
CREATE INDEX "lead_assignments_broker_profile_id_unassigned_at_idx" ON "lead_assignments"("broker_profile_id", "unassigned_at");

-- AddForeignKey
ALTER TABLE "broker_profiles" ADD CONSTRAINT "broker_profiles_commission_slab_id_fkey" FOREIGN KEY ("commission_slab_id") REFERENCES "commission_slabs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "broker_territories" ADD CONSTRAINT "broker_territories_broker_profile_id_fkey" FOREIGN KEY ("broker_profile_id") REFERENCES "broker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "broker_territories" ADD CONSTRAINT "broker_territories_locality_id_fkey" FOREIGN KEY ("locality_id") REFERENCES "localities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "broker_categories" ADD CONSTRAINT "broker_categories_broker_profile_id_fkey" FOREIGN KEY ("broker_profile_id") REFERENCES "broker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_bands" ADD CONSTRAINT "commission_bands_slab_id_fkey" FOREIGN KEY ("slab_id") REFERENCES "commission_slabs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_assigned_broker_profile_id_fkey" FOREIGN KEY ("assigned_broker_profile_id") REFERENCES "broker_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_localities" ADD CONSTRAINT "requirement_localities_requirement_id_fkey" FOREIGN KEY ("requirement_id") REFERENCES "requirements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_localities" ADD CONSTRAINT "requirement_localities_locality_id_fkey" FOREIGN KEY ("locality_id") REFERENCES "localities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_assignments" ADD CONSTRAINT "lead_assignments_requirement_id_fkey" FOREIGN KEY ("requirement_id") REFERENCES "requirements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_assignments" ADD CONSTRAINT "lead_assignments_broker_profile_id_fkey" FOREIGN KEY ("broker_profile_id") REFERENCES "broker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_assignments" ADD CONSTRAINT "lead_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
