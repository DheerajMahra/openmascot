-- CreateTable
CREATE TABLE "Mascot" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "doc" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mascot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Mascot_ownerId_updatedAt_idx" ON "Mascot"("ownerId", "updatedAt" DESC);
