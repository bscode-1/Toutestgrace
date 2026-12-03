/*
  Warnings:

  - Added the required column `receiver_branch_id` to the `commission_tier` table without a default value. This is not possible if the table is not empty.

*/
-- wipe old tiers; to be reconfigured per route
DELETE FROM "commission_tier";
-- AlterTable
ALTER TABLE "commission_tier" ADD COLUMN     "receiver_branch_id" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "commission_tier_branch_id_receiver_branch_id_active_to_idx" ON "commission_tier"("branch_id", "receiver_branch_id", "active_to");

-- AddForeignKey
ALTER TABLE "commission_tier" ADD CONSTRAINT "commission_tier_receiver_branch_id_fkey" FOREIGN KEY ("receiver_branch_id") REFERENCES "branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
