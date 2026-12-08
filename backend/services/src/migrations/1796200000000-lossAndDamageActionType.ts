import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * "Loss and Damage": a sixth action type (TRAN-272).
 *
 * The value is added to the Postgres enum of the action type before "Other", matching the order of
 * ActionType; the existing values and the views that read them are untouched. The CTF views and queries list the types they include, so
 * Loss and Damage actions stay out of the CTF tables.
 *
 * Guarded so it can run before the application has created the tables (new database) and can run
 * twice.
 */
const VALUE = "Loss and Damage";

export class LossAndDamageActionType1796200000000 implements MigrationInterface {
  name = "LossAndDamageActionType1796200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'action_type_enum') THEN
          ALTER TYPE "action_type_enum" ADD VALUE IF NOT EXISTS '${VALUE}' BEFORE 'Other';
        END IF;
      END $$;
    `);
  }

  /**
   * PostgreSQL cannot remove a value from an enum, so the value stays in the enum (nothing can
   * select it once the application is reverted).
   */
  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Nothing to undo.
  }
}
