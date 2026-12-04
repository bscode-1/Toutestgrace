-- AlterTable
ALTER TABLE "partner_distribution" ADD COLUMN     "charge_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "charge_type" TEXT NOT NULL DEFAULT 'NONE',
ADD COLUMN     "charge_value" DECIMAL(18,2);
