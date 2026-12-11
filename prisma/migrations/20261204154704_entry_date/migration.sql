-- AlterTable
ALTER TABLE "fund_source" ADD COLUMN     "entry_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "partner_distribution" ADD COLUMN     "entry_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
