-- CreateTable
CREATE TABLE "creator_profiles" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "bio" VARCHAR(500) NOT NULL,
    "ratePerMinute" DECIMAL(10,2) NOT NULL,
    "profilePicture" VARCHAR(500) NOT NULL,
    "dateOfBirth" TIMESTAMP(3) NOT NULL,
    "country" VARCHAR(50) NOT NULL,
    "isOnboarded" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "creator_profiles_userId_key" ON "creator_profiles"("userId");

-- AddForeignKey
ALTER TABLE "creator_profiles" ADD CONSTRAINT "creator_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
