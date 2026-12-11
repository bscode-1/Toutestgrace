/*
  Warnings:

  - You are about to drop the `recovery_code` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `two_factor_credential` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "recovery_code" DROP CONSTRAINT "recovery_code_credential_id_fkey";

-- DropForeignKey
ALTER TABLE "two_factor_credential" DROP CONSTRAINT "two_factor_credential_admin_id_fkey";

-- DropForeignKey
ALTER TABLE "two_factor_credential" DROP CONSTRAINT "two_factor_credential_user_id_fkey";

-- AlterTable
ALTER TABLE "app_user" ADD COLUMN     "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "super_admin" ADD COLUMN     "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false;

-- DropTable
DROP TABLE "recovery_code";

-- DropTable
DROP TABLE "two_factor_credential";

-- CreateTable
CREATE TABLE "email_code" (
    "id" TEXT NOT NULL,
    "admin_id" TEXT,
    "user_id" TEXT,
    "purpose" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_code_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_code_admin_id_purpose_idx" ON "email_code"("admin_id", "purpose");

-- CreateIndex
CREATE INDEX "email_code_user_id_purpose_idx" ON "email_code"("user_id", "purpose");

-- AddForeignKey
ALTER TABLE "email_code" ADD CONSTRAINT "email_code_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "super_admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_code" ADD CONSTRAINT "email_code_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
