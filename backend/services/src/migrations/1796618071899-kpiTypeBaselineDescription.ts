import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * TRAN-274: Type of KPI, baseline value and target description on every KPI. A new enum type and
 * three nullable columns on the kpi table, so existing KPIs keep working with an empty type. No view
 * reads the kpi table, so nothing else changes.
 *
 * Guarded so it can run before the application has created the table (new database) and can run
 * twice. The enum name and values match the entity (KpiType in enums/kpi.enum.ts).
 */
export class KpiTypeBaselineDescription1796618071899 implements MigrationInterface {
  name = "KpiTypeBaselineDescription1796618071899";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."kpi"') IS NOT NULL THEN
          IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'kpi_kpitype_enum') THEN
            CREATE TYPE "public"."kpi_kpitype_enum" AS ENUM ('Output', 'Outcome', 'Impact');
          END IF;
          ALTER TABLE "kpi" ADD COLUMN IF NOT EXISTS "kpiType" "public"."kpi_kpitype_enum";
          ALTER TABLE "kpi" ADD COLUMN IF NOT EXISTS "baseline" numeric(10,2);
          ALTER TABLE "kpi" ADD COLUMN IF NOT EXISTS "targetDescription" character varying(500);
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."kpi"') IS NOT NULL THEN
          ALTER TABLE "kpi" DROP COLUMN IF EXISTS "targetDescription";
          ALTER TABLE "kpi" DROP COLUMN IF EXISTS "baseline";
          ALTER TABLE "kpi" DROP COLUMN IF EXISTS "kpiType";
        END IF;
        DROP TYPE IF EXISTS "public"."kpi_kpitype_enum";
      END $$;
    `);
  }
}
