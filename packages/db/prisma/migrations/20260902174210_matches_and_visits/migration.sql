-- CreateEnum
CREATE TYPE "visit_status" AS ENUM ('PROPOSED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "interest_level" AS ENUM ('HOT', 'WARM', 'COLD');

-- CreateTable
CREATE TABLE "requirement_matches" (
    "id" UUID NOT NULL,
    "requirement_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "reasons" TEXT[],
    "notified_at" TIMESTAMPTZ(6),
    "dismissed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "requirement_matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_visits" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "requirement_id" UUID,
    "client_id" UUID NOT NULL,
    "broker_profile_id" UUID NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "visit_status" NOT NULL DEFAULT 'PROPOSED',
    "proposed_by_id" UUID NOT NULL,
    "confirmed_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "rescheduled_to_id" UUID,
    "completed_at" TIMESTAMPTZ(6),
    "interest_level" "interest_level",
    "feedback" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "site_visits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "requirement_matches_requirement_id_score_idx" ON "requirement_matches"("requirement_id", "score");

-- CreateIndex
CREATE UNIQUE INDEX "requirement_matches_requirement_id_property_id_key" ON "requirement_matches"("requirement_id", "property_id");

-- CreateIndex
CREATE UNIQUE INDEX "site_visits_rescheduled_to_id_key" ON "site_visits"("rescheduled_to_id");

-- CreateIndex
CREATE INDEX "site_visits_broker_profile_id_scheduled_at_idx" ON "site_visits"("broker_profile_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "site_visits_client_id_scheduled_at_idx" ON "site_visits"("client_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "site_visits_property_id_status_idx" ON "site_visits"("property_id", "status");

-- AddForeignKey
ALTER TABLE "requirement_matches" ADD CONSTRAINT "requirement_matches_requirement_id_fkey" FOREIGN KEY ("requirement_id") REFERENCES "requirements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_matches" ADD CONSTRAINT "requirement_matches_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_requirement_id_fkey" FOREIGN KEY ("requirement_id") REFERENCES "requirements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_broker_profile_id_fkey" FOREIGN KEY ("broker_profile_id") REFERENCES "broker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_proposed_by_id_fkey" FOREIGN KEY ("proposed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
