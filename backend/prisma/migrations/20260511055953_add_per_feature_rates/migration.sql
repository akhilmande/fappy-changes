-- AlterTable
ALTER TABLE "calls" ADD COLUMN     "rateSnapshotPerMinute" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "creator_profiles" ADD COLUMN     "chatRatePerMinute" DECIMAL(10,2) NOT NULL DEFAULT 0.25,
ADD COLUMN     "streamRatePerMinute" DECIMAL(10,2) NOT NULL DEFAULT 1.00;
