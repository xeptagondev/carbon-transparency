import { MigrationInterface, QueryRunner } from "typeorm";
import {
  combinedGhgReductionViewSQL,
  combinedGhgReductionViewSQLBeforeLossAndDamage,
} from "../entities/combined.ghgReduction.view.entity";
import { annexTwoReportSQL } from "../entities/annexTwo.view.entity";

/**
 * Keeps Loss and Damage activities out of the CTF Annex II tables (TRAN-272).
 *
 * combined_ghg_reduction_view_entity sums the timelines of validated activities by IPCC subsector,
 * and annex_two_view reads those sums. The combined view now leaves out activities whose action is
 * Loss and Damage. annex_two_view depends on it, so it is dropped first and recreated after.
 *
 * Guarded: on a new database where the views do not exist yet, nothing is done (the earlier
 * migrations create them from the same SQL, filter included).
 */
export class ExcludeLossAndDamageFromCombinedReduction1796300000000 implements MigrationInterface {
  name = "ExcludeLossAndDamageFromCombinedReduction1796300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await recreateViews(queryRunner, combinedGhgReductionViewSQL);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await recreateViews(queryRunner, combinedGhgReductionViewSQLBeforeLossAndDamage);
  }
}

async function recreateViews(queryRunner: QueryRunner, combinedSQL: string): Promise<void> {
  const [existing] = await queryRunner.query(`
    SELECT
      to_regclass('public.combined_ghg_reduction_view_entity') IS NOT NULL AS "combined",
      to_regclass('public.annex_two_view') IS NOT NULL AS "annexTwo"
  `);
  if (!existing?.combined) {
    return;
  }

  await queryRunner.query("DROP VIEW IF EXISTS annex_two_view");
  await queryRunner.query("DROP MATERIALIZED VIEW IF EXISTS combined_ghg_reduction_view_entity");
  await queryRunner.query(
    "CREATE MATERIALIZED VIEW combined_ghg_reduction_view_entity AS" + "\n" + combinedSQL
  );
  // Needed by REFRESH MATERIALIZED VIEW CONCURRENTLY (HelperService).
  await queryRunner.query(
    `CREATE UNIQUE INDEX idx_combined_ghg_reduction_view_entity_id ON combined_ghg_reduction_view_entity("ipccSubSector")`
  );
  if (existing.annexTwo) {
    await queryRunner.query("CREATE VIEW annex_two_view AS" + "\n" + annexTwoReportSQL);
  }
}
