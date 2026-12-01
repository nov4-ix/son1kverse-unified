-- Demucs tiered stems: persistencia independiente de generación.
-- Migración aditiva: no altera tablas ni migraciones anteriores.

-- CreateEnum
CREATE TYPE "StemJobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'PERSISTING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StemModel" AS ENUM ('HTDEMUCS', 'HTDEMUCS_6S');

-- CreateEnum
CREATE TYPE "StemName" AS ENUM ('VOCALS', 'DRUMS', 'BASS', 'OTHER', 'GUITAR', 'PIANO');

-- CreateEnum
CREATE TYPE "StemFormat" AS ENUM ('WAV', 'MP3');

-- CreateEnum
CREATE TYPE "StemQuotaKind" AS ENUM ('FREE_STEM', 'GENERAL');

-- AlterTable: cuota FREE independiente de separación de stems.
ALTER TABLE "User" ADD COLUMN     "stemSeparationsResetAt" TIMESTAMP(3),
ADD COLUMN     "stemSeparationsUsedThisMonth" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "StemJob" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceGenerationId" TEXT NOT NULL,
    "status" "StemJobStatus" NOT NULL DEFAULT 'QUEUED',
    "model" "StemModel" NOT NULL,
    "requestedStems" "StemName"[],
    "outputFormat" "StemFormat" NOT NULL DEFAULT 'WAV',
    "externalJobId" TEXT,
    "idempotencyKey" TEXT,
    "quotaKind" "StemQuotaKind" NOT NULL,
    "tierAtRequest" "SubscriptionTier" NOT NULL,
    "quotaReservedAt" TIMESTAMP(3),
    "quotaConsumedAt" TIMESTAMP(3),
    "quotaRefundedAt" TIMESTAMP(3),
    "sourceAudioKey" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "processingStartedAt" TIMESTAMP(3),
    "processingCompletedAt" TIMESTAMP(3),
    "processingTimeMs" INTEGER,
    "persistedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StemJob_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StemJob_requestedStems_not_empty" CHECK (cardinality("requestedStems") > 0),
    CONSTRAINT "StemJob_processingTimeMs_nonnegative" CHECK ("processingTimeMs" IS NULL OR "processingTimeMs" >= 0)
);

-- CreateTable
CREATE TABLE "StemAsset" (
    "id" TEXT NOT NULL,
    "stemJobId" TEXT NOT NULL,
    "stem" "StemName" NOT NULL,
    "format" "StemFormat" NOT NULL,
    "bucket" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "contentType" TEXT NOT NULL,
    "checksumSha256" TEXT,
    "etag" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StemAsset_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StemAsset_sizeBytes_nonnegative" CHECK ("sizeBytes" >= 0)
);

-- CreateIndex: soporte de la FK compuesta StemJob(sourceGenerationId, userId).
CREATE UNIQUE INDEX "Generation_id_userId_key" ON "Generation"("id", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "StemJob_externalJobId_key" ON "StemJob"("externalJobId");

-- CreateIndex
CREATE INDEX "StemJob_userId_createdAt_idx" ON "StemJob"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "StemJob_userId_status_idx" ON "StemJob"("userId", "status");

-- CreateIndex
CREATE INDEX "StemJob_sourceGenerationId_idx" ON "StemJob"("sourceGenerationId");

-- CreateIndex
CREATE INDEX "StemJob_status_idx" ON "StemJob"("status");

-- CreateIndex
CREATE UNIQUE INDEX "StemJob_userId_idempotencyKey_key" ON "StemJob"("userId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "StemAsset_bucket_key_idx" ON "StemAsset"("bucket", "key");

-- CreateIndex
CREATE UNIQUE INDEX "StemAsset_stemJobId_stem_format_key" ON "StemAsset"("stemJobId", "stem", "format");

-- AddForeignKey
ALTER TABLE "StemJob" ADD CONSTRAINT "StemJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: propiedad cross-user garantizada por la FK compuesta.
ALTER TABLE "StemJob" ADD CONSTRAINT "StemJob_sourceGenerationId_userId_fkey" FOREIGN KEY ("sourceGenerationId", "userId") REFERENCES "Generation"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StemAsset" ADD CONSTRAINT "StemAsset_stemJobId_fkey" FOREIGN KEY ("stemJobId") REFERENCES "StemJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
