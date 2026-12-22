-- Corre en cada despliegue, antes de `prisma migrate deploy` (npm run release).
--
-- Una migración fallida bloquea todos los despliegues (P3009) hasta marcarla a mano. Las de
-- esta lista se pueden repetir sin riesgo, así que si quedaron fallidas se marcan como
-- revertidas y migrate deploy las vuelve a aplicar. Si no fallaron, esto no hace nada.
DO $$
BEGIN
  IF to_regclass('"_prisma_migrations"') IS NOT NULL THEN
    UPDATE "_prisma_migrations"
    SET rolled_back_at = now()
    WHERE migration_name IN ('20261222185035_print_figurine')
      AND finished_at IS NULL
      AND rolled_back_at IS NULL;
  END IF;
END
$$;
