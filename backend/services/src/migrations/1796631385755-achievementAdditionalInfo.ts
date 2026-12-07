import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * TRAN-275: "Additional information" an activity gives with the achieved value of a KPI. One
 * nullable column on the achievement table; no view reads it, so nothing else changes.
 *
 * Guarded so it can run before the application has created the table (new database) and can run
 * twice.
 */
export class AchievementAdditionalInfo1796631385755 implements MigrationInterface {
  name = "AchievementAdditionalInfo1796631385755";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."achievement"') IS NOT NULL THEN
          ALTER TABLE "achievement" ADD COLUMN IF NOT EXISTS "additionalInfo" character varying(500);
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."achievement"') IS NOT NULL THEN
          ALTER TABLE "achievement" DROP COLUMN IF EXISTS "additionalInfo";
        END IF;
      END $$;
    `);
  }
}
