-- CreateEnum
CREATE TYPE "CallType" AS ENUM ('PRIVATE_CALL', 'LIVESTREAM');

-- CreateEnum
CREATE TYPE "CallStatus" AS ENUM ('INITIATED', 'RINGING', 'ACCEPTED', 'REJECTED', 'MISSED', 'ENDED', 'CANCELLED', 'LIVE');

-- CreateTable
CREATE TABLE "calls" (
    "id" UUID NOT NULL,
    "channelName" VARCHAR(64) NOT NULL,
    "callerId" UUID NOT NULL,
    "calleeId" UUID,
    "callType" "CallType" NOT NULL DEFAULT 'PRIVATE_CALL',
    "status" "CallStatus" NOT NULL DEFAULT 'INITIATED',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "connectedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "durationSec" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "calls_channelName_key" ON "calls"("channelName");

-- CreateIndex
CREATE INDEX "calls_callerId_startedAt_idx" ON "calls"("callerId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "calls_calleeId_startedAt_idx" ON "calls"("calleeId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "calls_status_idx" ON "calls"("status");

-- AddForeignKey
ALTER TABLE "calls" ADD CONSTRAINT "calls_callerId_fkey" FOREIGN KEY ("callerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calls" ADD CONSTRAINT "calls_calleeId_fkey" FOREIGN KEY ("calleeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
