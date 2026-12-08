import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * TRAN-275: "Additional information" an activity gives with the achieved value of a KPI: one
 * nullable column on the achievement table, and the achieved value may now be empty (information
 * given without a value). No view reads the table, so nothing else changes.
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
          ALTER TABLE "achievement" ALTER COLUMN "achieved" DROP NOT NULL;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."achievement"') IS NOT NULL THEN
          UPDATE "achievement" SET "achieved" = 0 WHERE "achieved" IS NULL;
          ALTER TABLE "achievement" ALTER COLUMN "achieved" SET NOT NULL;
          ALTER TABLE "achievement" DROP COLUMN IF EXISTS "additionalInfo";
        END IF;
      END $$;
    `);
  }
}
