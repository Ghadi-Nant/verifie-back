/*
  Warnings:

  - You are about to drop the column `activationKeyId` on the `devices` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "devices" DROP CONSTRAINT "devices_activationKeyId_fkey";

-- DropIndex
DROP INDEX "devices_activationKeyId_key";

-- AlterTable
ALTER TABLE "activation_keys" ADD COLUMN     "activatedById" TEXT;

-- AlterTable
ALTER TABLE "analysis_logs" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "devices" DROP COLUMN "activationKeyId",
ADD COLUMN     "userId" TEXT;

-- CreateIndex
CREATE INDEX "activation_keys_activatedById_idx" ON "activation_keys"("activatedById");

-- CreateIndex
CREATE INDEX "analysis_logs_userId_createdAt_idx" ON "analysis_logs"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "devices_userId_idx" ON "devices"("userId");

-- AddForeignKey
ALTER TABLE "activation_keys" ADD CONSTRAINT "activation_keys_activatedById_fkey" FOREIGN KEY ("activatedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analysis_logs" ADD CONSTRAINT "analysis_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
