-- CreateTable
CREATE TABLE "two_factor_credential" (
    "id" TEXT NOT NULL,
    "admin_id" TEXT,
    "user_id" TEXT,
    "secret_enc" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "last_used_step" INTEGER NOT NULL DEFAULT 0,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "enabled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "two_factor_credential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recovery_code" (
    "id" TEXT NOT NULL,
    "credential_id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recovery_code_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "two_factor_credential_admin_id_key" ON "two_factor_credential"("admin_id");

-- CreateIndex
CREATE UNIQUE INDEX "two_factor_credential_user_id_key" ON "two_factor_credential"("user_id");

-- CreateIndex
CREATE INDEX "recovery_code_credential_id_idx" ON "recovery_code"("credential_id");

-- AddForeignKey
ALTER TABLE "two_factor_credential" ADD CONSTRAINT "two_factor_credential_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "super_admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "two_factor_credential" ADD CONSTRAINT "two_factor_credential_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_code" ADD CONSTRAINT "recovery_code_credential_id_fkey" FOREIGN KEY ("credential_id") REFERENCES "two_factor_credential"("id") ON DELETE CASCADE ON UPDATE CASCADE;
