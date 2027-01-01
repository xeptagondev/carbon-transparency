import { HttpStatus } from "@nestjs/common";
import { validate } from "class-validator";
import { plainToClass } from "class-transformer";
import { AchievementEntity } from "../entities/achievement.entity";
import { KpiEntity } from "../entities/kpi.entity";
import { ValidateDto } from "../dtos/validate.dto";
import { EntityType } from "../enums/shared.enum";
import {
  NEW_RECORD_HASH,
  RecordChangedException,
  RecordHashService,
  SKIP_RECORD_HASH_CHECK,
} from "./recordHash.service";

describe("RecordHashService", () => {
  let record: any;
  let kpis: any[];
  let achievements: any[];
  let locks: string[];
  let queries: number;

  const em: any = {
    createQueryBuilder: (entity: any) => {
      queries++;
      const builder: any = {
        where: () => builder,
        orderBy: () => builder,
        setLock: (mode: string) => {
          locks.push(mode);
          return builder;
        },
        getRawOne: async () => record,
        getRawMany: async () =>
          entity === KpiEntity ? kpis : entity === AchievementEntity ? achievements : [],
      };
      return builder;
    },
  };
  const helper: any = { formatReqMessagesString: (key: string) => key };
  const service = new RecordHashService(em, helper);
  const hash = () => service.hashOf(EntityType.ACTIVITY, "T1");

  beforeEach(() => {
    record = {
      r_activityId: "T1",
      r_title: "Solar",
      r_documents: [{ url: "a", createdTime: 1 }],
      r_updatedTime: new Date("2026-01-01"),
    };
    kpis = [{ k_kpiId: 1, k_expected: "10.00" }];
    achievements = [{ a_kpiId: 1, a_achieved: "5.00" }];
    locks = [];
    queries = 0;
  });

  it("does not depend on key order or on when the record was last written", async () => {
    const before = await hash();
    record = {
      r_updatedTime: new Date("2026-02-02"),
      r_documents: [{ createdTime: 1, url: "a" }],
      r_title: "Solar",
      r_activityId: "T1",
    };

    expect(await hash()).toBe(before);
  });

  it.each([
    ["a column", () => (record.r_title = "Wind")],
    ["a document", () => (record.r_documents = [{ url: "b", createdTime: 1 }])],
    ["a KPI", () => (kpis = [])],
    ["an achievement", () => (achievements[0].a_achieved = "6.00")],
  ])("changes when %s changes", async (_name, change) => {
    const before = await hash();
    change();

    expect(await hash()).not.toBe(before);
  });

  it("marks a record that does not exist yet", async () => {
    record = undefined;

    expect(await service.hashOf("emission", "2030")).toBe(NEW_RECORD_HASH);
  });

  it("accepts the hash of the record as it is, locking it inside a transaction", async () => {
    await service.assertUnchanged(EntityType.ACTIVITY, "T1", await hash(), em);

    expect(locks).toEqual(["for_no_key_update"]);
  });

  it("rejects the hash of an earlier version with a conflict", async () => {
    const before = await hash();
    record.r_title = "Wind";

    const result = service.assertUnchanged(EntityType.ACTIVITY, "T1", before);

    await expect(result).rejects.toBeInstanceOf(RecordChangedException);
    await expect(result).rejects.toMatchObject({ status: HttpStatus.PRECONDITION_FAILED });
  });

  it("rejects a new-record save when someone has created the record since", async () => {
    await expect(
      service.assertUnchanged("emission", "2030", NEW_RECORD_HASH)
    ).rejects.toBeInstanceOf(RecordChangedException);
  });

  it("skips the check for the agreed direct API text", async () => {
    await service.assertUnchanged(EntityType.ACTIVITY, "T1", SKIP_RECORD_HASH_CHECK, em);

    expect(queries).toBe(0);
  });

  it("is required on a save request", async () => {
    const dto = plainToClass(ValidateDto, { entityId: "A1", validateStatus: true });

    expect((await validate(dto)).map((error) => error.property)).toEqual(["recordHash"]);
  });
});
