-- AlterEnum
-- IF NOT EXISTS: se puede reintentar sin que falle si quedó a medias.
ALTER TYPE "PrintMode" ADD VALUE IF NOT EXISTS 'FIGURINE';

-- AlterTable
ALTER TABLE "PrintQuoteRequest" ALTER COLUMN "widthMm" DROP NOT NULL,
ALTER COLUMN "depthMm" DROP NOT NULL;
