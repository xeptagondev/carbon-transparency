import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * TRAN-264: the text box that goes with "Others" on the two Action fields added by TRAN-260,
 * Institution responsible and Policy reference. Two nullable columns on the action table; the views
 * do not read them, so nothing else changes.
 *
 * Guarded so it can run before the application has created the table (new database) and can run
 * twice.
 */
export class ActionOtherSpecifyText1796000000000 implements MigrationInterface {
  name = "ActionOtherSpecifyText1796000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."action"') IS NOT NULL THEN
          ALTER TABLE "action" ADD COLUMN IF NOT EXISTS "institutionResponsibleOther" character varying;
          ALTER TABLE "action" ADD COLUMN IF NOT EXISTS "policyReferenceOther" character varying;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."action"') IS NOT NULL THEN
          ALTER TABLE "action" DROP COLUMN IF EXISTS "policyReferenceOther";
          ALTER TABLE "action" DROP COLUMN IF EXISTS "institutionResponsibleOther";
        END IF;
      END $$;
    `);
  }
}
