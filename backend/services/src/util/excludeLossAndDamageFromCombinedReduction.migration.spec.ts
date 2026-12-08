import { ExcludeLossAndDamageFromCombinedReduction1796300000000 } from "../migrations/1796300000000-excludeLossAndDamageFromCombinedReduction";
import {
  combinedGhgReductionViewSQL,
  combinedGhgReductionViewSQLBeforeLossAndDamage,
} from "../entities/combined.ghgReduction.view.entity";

/** A query runner that answers the existence check and records every other statement. */
function fakeRunner(existing: { combined: boolean; annexTwo: boolean }) {
  const statements: string[] = [];
  const query = jest.fn(async (sql: string) => {
    if (sql.includes("to_regclass")) {
      return [existing];
    }
    statements.push(sql.replace(/\s+/g, " ").trim());
    return [];
  });
  return { runner: { query } as any, statements };
}

const migration = new ExcludeLossAndDamageFromCombinedReduction1796300000000();
const FILTER = `WHERE action."type"::text IS DISTINCT FROM 'Loss and Damage'`;

describe("combined GHG reduction view", () => {
  it("leaves out activities under a Loss and Damage action, comparing the type as text", () => {
    expect(combinedGhgReductionViewSQL).toContain(FILTER);
    expect(combinedGhgReductionViewSQLBeforeLossAndDamage).not.toContain("Loss and Damage");
  });
});

describe("ExcludeLossAndDamageFromCombinedReduction migration", () => {
  it("drops annex_two_view first, recreates the combined view with its index, then annex_two_view", async () => {
    const { runner, statements } = fakeRunner({ combined: true, annexTwo: true });
    await migration.up(runner);

    expect(statements[0]).toBe("DROP VIEW IF EXISTS annex_two_view");
    expect(statements[1]).toBe("DROP MATERIALIZED VIEW IF EXISTS combined_ghg_reduction_view_entity");
    expect(statements[2]).toMatch(/^CREATE MATERIALIZED VIEW combined_ghg_reduction_view_entity AS/);
    expect(statements[2]).toContain(FILTER);
    expect(statements[3]).toContain("CREATE UNIQUE INDEX idx_combined_ghg_reduction_view_entity_id");
    expect(statements[4]).toMatch(/^CREATE VIEW annex_two_view AS/);
    expect(statements).toHaveLength(5);
  });

  it("does not create annex_two_view when it did not exist", async () => {
    const { runner, statements } = fakeRunner({ combined: true, annexTwo: false });
    await migration.up(runner);
    expect(statements.some((s) => s.startsWith("CREATE VIEW annex_two_view"))).toBe(false);
  });

  it("does nothing on a new database where the combined view does not exist yet", async () => {
    const { runner, statements } = fakeRunner({ combined: false, annexTwo: false });
    await migration.up(runner);
    expect(statements).toEqual([]);
  });

  it("restores the view without the filter on revert", async () => {
    const { runner, statements } = fakeRunner({ combined: true, annexTwo: true });
    await migration.down(runner);
    const create = statements.find((s) => s.startsWith("CREATE MATERIALIZED VIEW"))!;
    expect(create).not.toContain("Loss and Damage");
  });
});
