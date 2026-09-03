-- CreateEnum
CREATE TYPE "invoice_status" AS ENUM ('ISSUED', 'PAID', 'OVERDUE', 'DISPUTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "deal_id" UUID NOT NULL,
    "broker_profile_id" UUID NOT NULL,
    "slab_id" UUID,
    "slab_name" TEXT,
    "rate_basis_points" INTEGER NOT NULL,
    "deal_value" DECIMAL(14,2) NOT NULL,
    "total_commission" DECIMAL(14,2) NOT NULL,
    "firm_share" DECIMAL(14,2) NOT NULL,
    "broker_share" DECIMAL(14,2) NOT NULL,
    "status" "invoice_status" NOT NULL DEFAULT 'ISSUED',
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "paid_at" TIMESTAMPTZ(6),
    "payment_reference" TEXT,
    "dispute_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invoices_number_key" ON "invoices"("number");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_deal_id_key" ON "invoices"("deal_id");

-- CreateIndex
CREATE INDEX "invoices_broker_profile_id_status_idx" ON "invoices"("broker_profile_id", "status");

-- CreateIndex
CREATE INDEX "invoices_issued_at_idx" ON "invoices"("issued_at");

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_broker_profile_id_fkey" FOREIGN KEY ("broker_profile_id") REFERENCES "broker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
