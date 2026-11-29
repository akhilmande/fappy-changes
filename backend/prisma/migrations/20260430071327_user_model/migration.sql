-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CREATOR', 'VIEWER');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "role" "Role" NOT NULL DEFAULT 'VIEWER';
