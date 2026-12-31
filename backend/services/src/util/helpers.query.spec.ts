import { HttpException, HttpStatus } from "@nestjs/common";
import { EntityMetadata } from "typeorm";
import { HelperService } from "./helpers.service";

describe("HelperService list queries", () => {
  const i18n = { t: (key: string) => `${key}: {}` };
  const helper = new HelperService(undefined, i18n as any);

  const column = (databaseName: string, isSelect = true, type: any = String) => ({
    databaseName,
    isSelect,
    type,
  });
  const metadata = {
    columns: [
      column("id"),
      column("title"),
      column("status"),
      column("startYear", true, Number),
      column("amount", true, "decimal"),
      column("validated"),
      column("sectors"),
      column("documents"),
      column("password", false),
    ],
  } as unknown as EntityMetadata;

  const where = (query: any, extraSQL?: string) =>
    helper.generateWhereSQL(query, extraSQL, '"t"', metadata);
  const and = (...filterAnd: any[]) => where({ filterAnd });
  const entry = (key: any, value: any, operation: any = "=") => ({ key, operation, value });

  const expectBadRequest = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      return;
    }
    throw new Error("Expected the query to be rejected");
  };

  it("binds values instead of writing them into the SQL", () => {
    const attack = "x')); DROP TABLE users; --";
    const result = and(entry("status", attack), entry("validated", true), entry("startYear", 2025));

    expect(result.sql).toBe(
      '"t"."status" = :queryFilter0 and "t"."validated" = :queryFilter1 and "t"."startYear" = :queryFilter2'
    );
    expect(result.parameters).toEqual({
      queryFilter0: attack,
      queryFilter1: true,
      queryFilter2: 2025,
    });
  });

  it.each([
    ["a decimal", "startYear", 2024.5],
    ["a number too large for the column", "startYear", 99999999999],
    ["a decimal on a decimal column", "amount", 0.5],
  ])("compares %s as a number", (_name, key, value) => {
    expect(and(entry(key, value, ">"))).toEqual({
      sql: `"t"."${key}" > CAST(:queryFilter0 AS numeric)`,
      parameters: { queryFilter0: value },
    });
  });

  it("casts only numbers on numeric columns", () => {
    expect(and(entry("startYear", -2025)).sql).toBe('"t"."startYear" = :queryFilter0');
    expect(and(entry("status", 2.5)).sql).toBe('"t"."status" = :queryFilter0');
    expect(and(entry("startYear", "2025")).sql).toBe('"t"."startYear" = :queryFilter0');
  });

  it("keeps searches on text columns case-insensitive", () => {
    expect(and(entry("title", "%O'Brien%", "like")).sql).toBe(
      'LOWER("t"."title") LIKE LOWER(:queryFilter0)'
    );
  });

  it("applies the requested function to the column and the value", () => {
    expect(and({ ...entry("status", "x"), keyOperation: "upper" }).sql).toBe(
      'UPPER("t"."status") = UPPER(:queryFilter0)'
    );
  });

  it("binds lists, ANY and NULL checks", () => {
    expect(and(entry("status", ["a", "b"], "IN"))).toEqual({
      sql: '"t"."status" IN (:...queryFilter0)',
      parameters: { queryFilter0: ["a", "b"] },
    });
    expect(and(entry("sectors", "Energy", "ANY")).sql).toBe(':queryFilter0 = ANY("t"."sectors")');
    expect(and(entry("status", "NULL", "is not"))).toEqual({
      sql: '"t"."status" IS NOT NULL',
      parameters: {},
    });
  });

  it("matches nothing for an empty list", () => {
    expect(and(entry("status", [], "IN"))).toEqual({
      sql: '"t"."status" IN (NULL)',
      parameters: {},
    });
  });

  it("binds the field name inside a JSON column", () => {
    expect(and(entry("documents->>a' OR '1", "x"))).toEqual({
      sql: '"t"."documents"->>:queryFilter0 = :queryFilter1',
      parameters: { queryFilter0: "a' OR '1", queryFilter1: "x" },
    });
  });

  it("combines nested, OR and permission conditions", () => {
    const result = where(
      {
        filterAnd: [{ key: "n", value: { filterOr: [entry("status", "a"), entry("status", "b")] } }],
        filterOr: [entry("startYear", 1), entry("startYear", 2)],
      },
      '"t"."id" = 1'
    );

    expect(result.sql).toBe(
      '((("t"."status" = :queryFilter0 or "t"."status" = :queryFilter1)) and ' +
        '("t"."startYear" = :queryFilter2 or "t"."startYear" = :queryFilter3)) and ("t"."id" = 1)'
    );
  });

  it("returns only the permission condition when there are no filters", () => {
    expect(where({ filterOr: [] }, '"t"."id" = 1').sql).toBe('"t"."id" = 1');
    expect(where({}).sql).toBe("");
  });

  it.each([
    ["an unknown field", entry("nope", "x")],
    ["a quoted field name", entry('title" IS NOT NULL OR "title', "x")],
    ["a hidden column", entry("password", "%", "LIKE")],
    ["no field", entry(undefined, "x")],
    ["an unknown operator", entry("title", "x", "= 'a' OR 1=1 --")],
    ["no operator", { key: "title", value: "x" }],
    ["an unknown function", { ...entry("title", "x"), keyOperation: "pg_sleep(1), LOWER" }],
    ["IS with a value", entry("title", "TRUE", "IS")],
    ["an object value", entry("title", { a: 1 })],
    ["a missing value", entry("title", undefined)],
    ["a list for ANY", entry("sectors", ["a"], "ANY")],
    ["a bad nested filter", entry("n", { filterOr: [entry("password", "x")] })],
  ])("rejects %s", (_name, filter) => {
    expectBadRequest(() => and(filter));
  });

  const orderBy = (sort: any) => helper.generateOrderBy(sort, '"t"', "id", metadata);

  it("sorts on a known column, newest first by default", () => {
    expect(orderBy(undefined)).toEqual({ column: '"t"."id"', order: "DESC" });
    expect(orderBy({ key: "title", order: "asc" })).toEqual({ column: '"t"."title"', order: "ASC" });
  });

  it.each([
    ["an unknown sort field", { key: 'id", (SELECT 1), "id', order: "ASC" }],
    ["a hidden sort field", { key: "password", order: "ASC" }],
    ["an unknown sort direction", { key: "id", order: "ASC, (SELECT 1)" }],
  ])("rejects %s", (_name, sort) => {
    expectBadRequest(() => orderBy(sort));
  });

  it("binds the parent id of a sub-path query", () => {
    expect(
      helper.generateSubPathSQL({
        ltree: "path",
        startLevel: 1,
        traverseDepth: 1,
        match: "x' OR '1'='1",
      })
    ).toEqual({
      sql: "subpath(path, 1, 1)::text = :subPathMatch",
      parameters: { subPathMatch: "x' OR '1'='1" },
    });
  });
});
