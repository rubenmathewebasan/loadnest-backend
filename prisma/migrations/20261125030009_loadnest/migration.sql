/*
  Warnings:

  - The values [processing,ready_for_pickup] on the enum `OrderStatus` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `pickupSlotId` on the `Order` table. All the data in the column will be lost.
  - You are about to drop the column `studentDiscountCents` on the `Order` table. All the data in the column will be lost.
  - You are about to drop the column `author` on the `Product` table. All the data in the column will be lost.
  - You are about to drop the column `edition` on the `Product` table. All the data in the column will be lost.
  - You are about to drop the column `isbn` on the `Product` table. All the data in the column will be lost.
  - You are about to drop the column `isStudentVerified` on the `User` table. All the data in the column will be lost.
  - You are about to drop the `Course` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `CourseBook` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `PickupSlot` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `StudentVerification` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "VoucherStatus" AS ENUM ('available', 'reserved', 'sold');

-- AlterEnum
BEGIN;
CREATE TYPE "OrderStatus_new" AS ENUM ('pending_payment', 'paid', 'completed', 'cancelled', 'expired');
ALTER TABLE "public"."Order" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Order" ALTER COLUMN "status" TYPE "OrderStatus_new" USING ("status"::text::"OrderStatus_new");
ALTER TABLE "OrderStatusHistory" ALTER COLUMN "fromStatus" TYPE "OrderStatus_new" USING ("fromStatus"::text::"OrderStatus_new");
ALTER TABLE "OrderStatusHistory" ALTER COLUMN "toStatus" TYPE "OrderStatus_new" USING ("toStatus"::text::"OrderStatus_new");
ALTER TYPE "OrderStatus" RENAME TO "OrderStatus_old";
ALTER TYPE "OrderStatus_new" RENAME TO "OrderStatus";
DROP TYPE "public"."OrderStatus_old";
ALTER TABLE "Order" ALTER COLUMN "status" SET DEFAULT 'pending_payment';
COMMIT;

-- DropForeignKey
ALTER TABLE "CourseBook" DROP CONSTRAINT "CourseBook_courseId_fkey";

-- DropForeignKey
ALTER TABLE "CourseBook" DROP CONSTRAINT "CourseBook_productId_fkey";

-- DropForeignKey
ALTER TABLE "Order" DROP CONSTRAINT "Order_pickupSlotId_fkey";

-- DropForeignKey
ALTER TABLE "StudentVerification" DROP CONSTRAINT "StudentVerification_userId_fkey";

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "dailyLimit" INTEGER NOT NULL DEFAULT 3;

-- AlterTable
ALTER TABLE "Order" DROP COLUMN "pickupSlotId",
DROP COLUMN "studentDiscountCents",
ADD COLUMN     "deliveryMethod" TEXT NOT NULL DEFAULT 'digital';

-- AlterTable
ALTER TABLE "Product" DROP COLUMN "author",
DROP COLUMN "edition",
DROP COLUMN "isbn",
ADD COLUMN     "brand" TEXT;

-- AlterTable
ALTER TABLE "User" DROP COLUMN "isStudentVerified";

-- DropTable
DROP TABLE "Course";

-- DropTable
DROP TABLE "CourseBook";

-- DropTable
DROP TABLE "PickupSlot";

-- DropTable
DROP TABLE "StudentVerification";

-- DropEnum
DROP TYPE "VerificationStatus";

-- CreateTable
CREATE TABLE "VoucherCode" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "codeEnc" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "status" "VoucherStatus" NOT NULL DEFAULT 'available',
    "orderId" TEXT,
    "reservedAt" TIMESTAMP(3),
    "soldAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoucherCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VoucherCode_productId_status_idx" ON "VoucherCode"("productId", "status");

-- CreateIndex
CREATE INDEX "VoucherCode_orderId_idx" ON "VoucherCode"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "VoucherCode_productId_codeHash_key" ON "VoucherCode"("productId", "codeHash");

-- AddForeignKey
ALTER TABLE "VoucherCode" ADD CONSTRAINT "VoucherCode_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoucherCode" ADD CONSTRAINT "VoucherCode_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
