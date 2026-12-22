-- CreateEnum
CREATE TYPE "PrintMode" AS ENUM ('LITHOPHANE', 'RELIEF', 'SILHOUETTE');

-- CreateEnum
CREATE TYPE "PrintMaterial" AS ENUM ('PLA', 'PETG', 'RESIN');

-- CreateTable
CREATE TABLE "PrintQuoteRequest" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "mode" "PrintMode" NOT NULL,
    "material" "PrintMaterial" NOT NULL,
    "color" TEXT NOT NULL,
    "widthMm" INTEGER NOT NULL,
    "heightMm" INTEGER NOT NULL,
    "depthMm" DOUBLE PRECISION NOT NULL,
    "invert" BOOLEAN NOT NULL DEFAULT false,
    "quantity" INTEGER NOT NULL,
    "message" TEXT,
    "imageUrl" TEXT NOT NULL,
    "imageKey" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "policyVersion" TEXT,
    "status" "QuoteStatus" NOT NULL DEFAULT 'NEW',
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrintQuoteRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PrintQuoteRequest_status_createdAt_idx" ON "PrintQuoteRequest"("status", "createdAt");

-- Ruta «Impresión 3D» del storefront. ON CONFLICT: no pisa lo que el panel ya haya cambiado.
INSERT INTO "StoreRoute" ("key", "path", "label", "description", "isEnabled", "isLocked", "showInHeader", "footerGroup", "sortOrder", "updatedAt") VALUES
  ('impresion-3d', '/impresion-3d', 'Impresión 3D', 'Sube una imagen, mírala en 3D y pide la cotización', true, false, true, 'SHOP', 37, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
