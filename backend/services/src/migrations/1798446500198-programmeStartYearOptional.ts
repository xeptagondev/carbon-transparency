import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * TRAN-277: Start Year is removed from the programme form, so a programme can be saved without one.
 *
 * Only the NOT NULL rule is dropped. The column and its values stay: annex_three_view reads the
 * column.
 *
 * Guarded so it can run before the application has created the tables (new database) and can run
 * twice.
 */
export class ProgrammeStartYearOptional1798446500198 implements MigrationInterface {
  name = "ProgrammeStartYearOptional1798446500198";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."programme"') IS NOT NULL THEN
          ALTER TABLE "programme" ALTER COLUMN "startYear" DROP NOT NULL;
        END IF;
      END $$;
    `);
  }

  /** The start year becomes mandatory again, which needs every programme to have one. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public."programme"') IS NOT NULL THEN
          IF EXISTS (SELECT 1 FROM "programme" WHERE "startYear" IS NULL) THEN
            RAISE EXCEPTION 'Cannot make programme.startYear mandatory again: some programmes have no start year. Give them a year first.';
          END IF;
          ALTER TABLE "programme" ALTER COLUMN "startYear" SET NOT NULL;
        END IF;
      END $$;
    `);
  }
}
