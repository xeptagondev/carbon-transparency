import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * TRAN-265: "Information not available" for the Action fields that TRAN-260 added.
 *
 *  - Institution responsible and Policy reference are admin-managed lists, so the value is added to
 *    both lists in National configurations (as it already is for "Anchored in a national strategy").
 *  - Target year keeps it as an empty year (the column already accepts null), Contribution to SDGs
 *    and the Activity project location keep it as a value of their lists in the code, so none of
 *    these three needs a change in the database.
 *
 * Guarded so it can run before the application has created the table (new database) and can run
 * twice.
 */
const VALUE = "Information not available";
const LISTS = ["INSTITUTION_RESPONSIBLE", "POLICY_REFERENCE"];

export class ActionInformationNotAvailableLists1796100000000 implements MigrationInterface {
  name = "ActionInformationNotAvailableLists1796100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const listKey of LISTS) {
      await queryRunner.query(`
        DO $$
        BEGIN
          IF to_regclass('public."reference_data"') IS NOT NULL THEN
            INSERT INTO "reference_data" ("listKey", "code", "label", "isActive")
            VALUES ('${listKey}', '${VALUE}', '${VALUE}', true)
            ON CONFLICT ("listKey", "code") DO NOTHING;
          END IF;
        END $$;
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const listKey of LISTS) {
      await queryRunner.query(`
        DO $$
        BEGIN
          IF to_regclass('public."reference_data"') IS NOT NULL THEN
            DELETE FROM "reference_data" WHERE "listKey" = '${listKey}' AND "code" = '${VALUE}';
          END IF;
        END $$;
      `);
    }
  }
}
