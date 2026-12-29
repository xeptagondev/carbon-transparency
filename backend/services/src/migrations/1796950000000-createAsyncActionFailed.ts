import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * A new table for async actions (emails) that could not be carried out, so that a failing one no
 * longer holds up the queue and can still be seen. Nothing existing is changed.
 *
 * Guarded so it can run after the application's schema sync has already created the table.
 */
export class CreateAsyncActionFailed1796950000000
  implements MigrationInterface
{
  name = "CreateAsyncActionFailed1796950000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regtype('public."async_action_failed_entity_status_enum"') IS NULL THEN
          CREATE TYPE "public"."async_action_failed_entity_status_enum" AS ENUM('Retrying', 'Failed', 'Sent');
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "async_action_failed_entity" (
        "actionId" integer NOT NULL,
        "status" "public"."async_action_failed_entity_status_enum" NOT NULL,
        "attempts" integer NOT NULL,
        "error" character varying NOT NULL,
        "firstFailedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "lastFailedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "nextAttemptAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_64df57f38897ac799aca4ac67a2" PRIMARY KEY ("actionId")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "async_action_failed_entity"`
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."async_action_failed_entity_status_enum"`
    );
  }
}
