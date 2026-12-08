import { GHGS, IpccSubSector } from "../enums/shared.enum";
import { ActionType } from "../enums/action.enum";
import { Index, ViewColumn, ViewEntity } from "typeorm";

/**
 * Loss and Damage activities stay out of the CTF tables (TRAN-272), including Annex II, which reads
 * this view. An activity moved under a Loss and Damage action keeps its timeline and IPCC subsector,
 * so it is excluded here by its action's type. The type is compared as text, so the view can be
 * created in the same transaction that added the enum value.
 */
const excludeLossAndDamage = `WHERE action."type"::text IS DISTINCT FROM '${ActionType.LOSS_AND_DAMAGE}'`;

const buildCombinedGhgReductionViewSQL = (actionFilter: string) => `
SELECT
	"ipccSubSector",
	("extendedMitigationTimeline" ->> 'unit') AS unit,
	("extendedMitigationTimeline" -> 'actual' -> 'actualEmissionReduct') AS "actualEmissionReduct",
	("extendedMitigationTimeline" -> 'actual' -> 'activityActualEmissions') AS "activityActualEmissions",
	("extendedMitigationTimeline" -> 'actual' -> 'baselineActualEmissions') AS "baselineActualEmissions",
	("extendedMitigationTimeline" -> 'expected' -> 'baselineEmissions') AS "baselineEmissions",
	("extendedMitigationTimeline" -> 'expected' -> 'activityEmissionsWithM') AS "activityEmissionsWithM",
	("extendedMitigationTimeline" -> 'expected' -> 'actualEmissionReduct') AS "actualEmissionReduction",
	("extendedMitigationTimeline" -> 'expected' -> 'activityEmissionsWithAM') AS "activityEmissionsWithAM",
	("extendedMitigationTimeline" -> 'expected' -> 'expectedEmissionReductWithM') AS "expectedEmissionReductWithM",
	("extendedMitigationTimeline" -> 'expected' -> 'expectedEmissionReductWithAM') AS "expectedEmissionReductWithAM",
	("extendedMitigationTimeline" ->> 'startYear') AS "startYear"
FROM  
	(
    SELECT
      atv."ipccSubSector",
      reset_startyear_fn(sum_jsonb_agg_fn(atv."extendedMitigationTimeline"), 2000) AS "extendedMitigationTimeline"
    FROM 
    (
      SELECT 
        "ipccSubSector",
        subltree(path, 0, 1)::character varying AS action,
        extend_emission_arrays_fn("mitigationTimeline", 2000) AS "extendedMitigationTimeline"
      FROM
        activity 
      WHERE
        "parentId" IS NOT NULL
        AND "ipccSubSector" IS NOT NULL
        AND "validated" IS TRUE
        AND activity."mitigationTimeline" IS NOT NULL
    ) atv
    LEFT JOIN action
    ON atv.action = action."actionId"
    ${actionFilter}
    GROUP BY
      "ipccSubSector"
  )
;`;

export const combinedGhgReductionViewSQL = buildCombinedGhgReductionViewSQL(excludeLossAndDamage);

/** The view as it was before TRAN-272; used only to revert that migration. */
export const combinedGhgReductionViewSQLBeforeLossAndDamage = buildCombinedGhgReductionViewSQL("");

@ViewEntity({
  name: "combined_ghg_reduction_view_entity",
  materialized: true,
  expression: combinedGhgReductionViewSQL,
  synchronize: false,
})
@Index("idx_combined_ghg_reduction_view_entity_id")
export class CombinedGhgReductionViewEntity {
  @ViewColumn()
  ipccSubSector: IpccSubSector;

  @ViewColumn()
  unit: GHGS;

  @ViewColumn()
  actualEmissionReduct?: Array<number>;

  @ViewColumn()
  activityActualEmissions?: Array<number>;

  @ViewColumn()
  baselineActualEmissions?: Array<number>;

  @ViewColumn()
  baselineEmissions?: Array<number>;

  @ViewColumn()
  activityEmissionsWithM?: Array<number>;

  @ViewColumn()
  actualEmissionReduction?: Array<number>;

  @ViewColumn()
  activityEmissionsWithAM?: Array<number>;

  @ViewColumn()
  expectedEmissionReductWithM?: Array<number>;

  @ViewColumn()
  expectedEmissionReductWithAM?: Array<number>;

  @ViewColumn()
  startYear: string;
}
