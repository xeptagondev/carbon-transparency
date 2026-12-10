import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * TRAN-296: "Others" in the KPI name list, with a text box for the name of a KPI that is not in the
 * list. A nullable column on the kpi table (no view reads that table) and the "Others" value in
 * National configurations, which is switched back on if it is already there and disabled.
 *
 * Guarded so it can run before the application has created the tables (new database) and can run
 * twice.
 */
const LIST = "KPI_NAME";
const VALUE = "Others";

export class KpiNameOtherSpecify1796860800000 implements MigrationInterface {
  name = "KpiNameOtherSpecify1796860800000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."kpi"') IS NOT NULL THEN
          ALTER TABLE "kpi" ADD COLUMN IF NOT EXISTS "nameOther" character varying;
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."reference_data"') IS NOT NULL THEN
          INSERT INTO "reference_data" ("listKey", "code", "label", "isActive")
          VALUES ('${LIST}', '${VALUE}', '${VALUE}', true)
          ON CONFLICT ("listKey", "code") DO UPDATE SET "isActive" = true;
        END IF;
      END $$;
    `);
  }

  /** Drops the typed names with the column; KPIs already named "Others" keep that name. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."reference_data"') IS NOT NULL THEN
          DELETE FROM "reference_data" WHERE "listKey" = '${LIST}' AND "code" = '${VALUE}';
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."kpi"') IS NOT NULL THEN
          ALTER TABLE "kpi" DROP COLUMN IF EXISTS "nameOther";
        END IF;
      END $$;
    `);
  }
}
