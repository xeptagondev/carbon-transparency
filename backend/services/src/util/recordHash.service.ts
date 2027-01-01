import { createHash } from "crypto";
import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { InjectEntityManager } from "@nestjs/typeorm";
import { EntityManager, EntityTarget, ObjectLiteral } from "typeorm";
import { AchievementEntity } from "../entities/achievement.entity";
import { ActionEntity } from "../entities/action.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { EmissionEntity } from "../entities/emission.entity";
import { KpiEntity } from "../entities/kpi.entity";
import { ProgrammeEntity } from "../entities/programme.entity";
import { ProjectEntity } from "../entities/project.entity";
import { ProjectionEntity } from "../entities/projection.entity";
import { SupportEntity } from "../entities/support.entity";
import { EntityType } from "../enums/shared.enum";
import { HelperService } from "./helpers.service";

/** Sent by direct API callers in place of a record hash, to save without the overwrite check. */
export const SKIP_RECORD_HASH_CHECK = "SKIP-RECORD-HASH-CHECK";
/** The hash of a record that does not exist yet: a GHG inventory year or projection type. */
export const NEW_RECORD_HASH = "NEW-RECORD";

export type HashedRecord =
  | EntityType.ACTION
  | EntityType.PROGRAMME
  | EntityType.PROJECT
  | EntityType.ACTIVITY
  | EntityType.SUPPORT
  | "emission"
  | "projection";

interface RecordSource {
  entity: EntityTarget<ObjectLiteral>;
  key: string;
  hasKpis?: boolean;
  hasAchievements?: boolean;
}

const SOURCES: Record<HashedRecord, RecordSource> = {
  [EntityType.ACTION]: { entity: ActionEntity, key: "actionId", hasKpis: true },
  [EntityType.PROGRAMME]: { entity: ProgrammeEntity, key: "programmeId", hasKpis: true },
  [EntityType.PROJECT]: { entity: ProjectEntity, key: "projectId", hasKpis: true },
  [EntityType.ACTIVITY]: {
    entity: ActivityEntity,
    key: "activityId",
    hasKpis: true,
    hasAchievements: true,
  },
  [EntityType.SUPPORT]: { entity: SupportEntity, key: "supportId" },
  emission: { entity: EmissionEntity, key: "year" },
  projection: { entity: ProjectionEntity, key: "projectionType" },
};

// Raw columns are named <alias>_<column>. Timestamps are left out, so a save that changes
// nothing keeps the hash.
const TIMESTAMP_COLUMN = /^[rka]_(createdTime|updatedTime)$/;

// 412 rather than 409, which the web already reads as "NDC reference in use".
export class RecordChangedException extends HttpException {
  constructor(message: string) {
    super(message, HttpStatus.PRECONDITION_FAILED);
  }
}

/**
 * A record's hash covers what a save of it can overwrite: its own columns, its KPIs and, for an
 * activity, its achievements. A client gets it with the record and sends it back when saving.
 */
@Injectable()
export class RecordHashService {
  constructor(
    @InjectEntityManager() private entityManager: EntityManager,
    private helperService: HelperService
  ) {}

  async hashOf(
    type: HashedRecord,
    id: string,
    em: EntityManager = this.entityManager
  ): Promise<string> {
    const { entity, key, hasKpis, hasAchievements } = SOURCES[type];

    const record = await em
      .createQueryBuilder(entity, "r")
      .where(`r.${key} = :id`, { id })
      .getRawOne();
    if (!record) {
      return NEW_RECORD_HASH;
    }

    const content: any = { record };
    if (hasKpis) {
      content.kpis = await em
        .createQueryBuilder(KpiEntity, "k")
        .where("k.creatorType = :type AND k.creatorId = :id", { type, id })
        .orderBy("k.kpiId")
        .getRawMany();
    }
    if (hasAchievements) {
      content.achievements = await em
        .createQueryBuilder(AchievementEntity, "a")
        .where("a.activityId = :id", { id })
        .orderBy("a.kpiId")
        .getRawMany();
    }

    return createHash("sha256").update(JSON.stringify(this.normalise(content))).digest("hex");
  }

  /**
   * Rejects a save that is based on an outdated copy of a record. Inside a transaction, pass its
   * manager: the row then stays locked until the commit, so two saves cannot both pass.
   */
  async assertUnchanged(
    type: HashedRecord,
    id: string,
    recordHash: string,
    em?: EntityManager
  ): Promise<void> {
    if (recordHash === SKIP_RECORD_HASH_CHECK) {
      return;
    }

    if (em) {
      const { entity, key } = SOURCES[type];
      // "no key update" lets other rows that refer to this one still be inserted.
      await em
        .createQueryBuilder(entity, "r")
        .where(`r.${key} = :id`, { id })
        .setLock("for_no_key_update")
        .getRawOne();
    }

    if ((await this.hashOf(type, id, em)) !== recordHash) {
      throw this.recordChanged();
    }
  }

  recordChanged(): RecordChangedException {
    return new RecordChangedException(
      this.helperService.formatReqMessagesString("common.recordChanged", [])
    );
  }

  private normalise(value: any): any {
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (Array.isArray(value)) {
      return value.map((item) => this.normalise(item));
    }
    if (value === null || typeof value !== "object") {
      return value;
    }
    return Object.keys(value)
      .filter((key) => !TIMESTAMP_COLUMN.test(key))
      .sort()
      .reduce((result, key) => ({ ...result, [key]: this.normalise(value[key]) }), {});
  }
}
