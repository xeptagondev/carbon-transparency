import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * TRAN-273: the "NDC investment needs" section of the Action. Seven nullable columns on the action
 * table: the exchange rate (VUV per USD), the estimated investment needs in USD and VUV, the
 * conditionality (%), the support needed in USD and VUV, and the international source (free text).
 * Existing actions keep empty values; the form asks for them when the action is next edited.
 *
 * The views do not read these columns, so nothing else changes (action_view_entity still sums the
 * activities' support for "Finance needed").
 *
 * Guarded so it can run before the application has created the table (new database) and can run
 * twice.
 */
export class ActionNdcInvestmentNeeds1796700000000 implements MigrationInterface {
  name = "ActionNdcInvestmentNeeds1796700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."action"') IS NOT NULL THEN
          ALTER TABLE "action" ADD COLUMN IF NOT EXISTS "exchangeRate" numeric(15,2);
          ALTER TABLE "action" ADD COLUMN IF NOT EXISTS "estimatedInvestmentNeedsUsd" numeric(15,2);
          ALTER TABLE "action" ADD COLUMN IF NOT EXISTS "estimatedInvestmentNeedsVuv" numeric(15,2);
          ALTER TABLE "action" ADD COLUMN IF NOT EXISTS "conditionality" numeric(5,2);
          ALTER TABLE "action" ADD COLUMN IF NOT EXISTS "supportNeededUsd" numeric(15,2);
          ALTER TABLE "action" ADD COLUMN IF NOT EXISTS "supportNeededVuv" numeric(15,2);
          ALTER TABLE "action" ADD COLUMN IF NOT EXISTS "internationalSource" character varying;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."action"') IS NOT NULL THEN
          ALTER TABLE "action" DROP COLUMN IF EXISTS "internationalSource";
          ALTER TABLE "action" DROP COLUMN IF EXISTS "supportNeededVuv";
          ALTER TABLE "action" DROP COLUMN IF EXISTS "supportNeededUsd";
          ALTER TABLE "action" DROP COLUMN IF EXISTS "conditionality";
          ALTER TABLE "action" DROP COLUMN IF EXISTS "estimatedInvestmentNeedsVuv";
          ALTER TABLE "action" DROP COLUMN IF EXISTS "estimatedInvestmentNeedsUsd";
          ALTER TABLE "action" DROP COLUMN IF EXISTS "exchangeRate";
        END IF;
      END $$;
    `);
  }
}
