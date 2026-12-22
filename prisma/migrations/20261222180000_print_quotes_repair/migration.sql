-- Reparación de 20261222172354_print_quotes.
--
-- En producción esa migración quedó registrada como aplicada sin que existieran sus objetos
-- (tipos, tabla, índice), y por eso falló 20261222185035_print_figurine. Esta migración los
-- crea solo si faltan: donde print_quotes sí se aplicó completa no cambia nada.
-- Va con fecha anterior a print_figurine para correr antes que ella.

DO $$
BEGIN
  IF to_regtype('"PrintMode"') IS NULL THEN
    CREATE TYPE "PrintMode" AS ENUM ('LITHOPHANE', 'RELIEF', 'SILHOUETTE');
  END IF;
  IF to_regtype('"PrintMaterial"') IS NULL THEN
    CREATE TYPE "PrintMaterial" AS ENUM ('PLA', 'PETG', 'RESIN');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "PrintQuoteRequest" (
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

CREATE INDEX IF NOT EXISTS "PrintQuoteRequest_status_createdAt_idx" ON "PrintQuoteRequest"("status", "createdAt");

INSERT INTO "StoreRoute" ("key", "path", "label", "description", "isEnabled", "isLocked", "showInHeader", "footerGroup", "sortOrder", "updatedAt") VALUES
  ('impresion-3d', '/impresion-3d', 'Impresión 3D', 'Sube una imagen y pide la cotización de tu pieza', true, false, true, 'SHOP', 37, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
