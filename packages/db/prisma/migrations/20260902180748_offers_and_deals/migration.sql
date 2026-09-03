-- CreateEnum
CREATE TYPE "offer_status" AS ENUM ('PENDING', 'COUNTERED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "offer_party" AS ENUM ('CLIENT', 'OWNER');

-- CreateEnum
CREATE TYPE "deal_status" AS ENUM ('TOKEN_RECEIVED', 'AGREEMENT_GENERATED', 'ACKNOWLEDGED', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "offers" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "requirement_id" UUID,
    "client_id" UUID NOT NULL,
    "broker_profile_id" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "party" "offer_party" NOT NULL,
    "status" "offer_status" NOT NULL DEFAULT 'PENDING',
    "message" TEXT,
    "parent_offer_id" UUID,
    "placed_by_id" UUID NOT NULL,
    "responded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agreement_templates" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "listing_type" "listing_type" NOT NULL,
    "body" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "agreement_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deals" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "offer_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "broker_profile_id" UUID NOT NULL,
    "token_amount" DECIMAL(14,2) NOT NULL,
    "token_paid_at" TIMESTAMPTZ(6) NOT NULL,
    "agreed_amount" DECIMAL(14,2) NOT NULL,
    "status" "deal_status" NOT NULL DEFAULT 'TOKEN_RECEIVED',
    "template_id" UUID,
    "agreement_html" TEXT,
    "agreement_generated_at" TIMESTAMPTZ(6),
    "client_acknowledged_at" TIMESTAMPTZ(6),
    "owner_acknowledged_at" TIMESTAMPTZ(6),
    "closed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "deals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "offers_parent_offer_id_key" ON "offers"("parent_offer_id");

-- CreateIndex
CREATE INDEX "offers_property_id_created_at_idx" ON "offers"("property_id", "created_at");

-- CreateIndex
CREATE INDEX "offers_client_id_status_idx" ON "offers"("client_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "agreement_templates_name_key" ON "agreement_templates"("name");

-- CreateIndex
CREATE UNIQUE INDEX "deals_offer_id_key" ON "deals"("offer_id");

-- CreateIndex
CREATE INDEX "deals_broker_profile_id_status_idx" ON "deals"("broker_profile_id", "status");

-- AddForeignKey
ALTER TABLE "offers" ADD CONSTRAINT "offers_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offers" ADD CONSTRAINT "offers_requirement_id_fkey" FOREIGN KEY ("requirement_id") REFERENCES "requirements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offers" ADD CONSTRAINT "offers_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offers" ADD CONSTRAINT "offers_broker_profile_id_fkey" FOREIGN KEY ("broker_profile_id") REFERENCES "broker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offers" ADD CONSTRAINT "offers_parent_offer_id_fkey" FOREIGN KEY ("parent_offer_id") REFERENCES "offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offers" ADD CONSTRAINT "offers_placed_by_id_fkey" FOREIGN KEY ("placed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_broker_profile_id_fkey" FOREIGN KEY ("broker_profile_id") REFERENCES "broker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "agreement_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
