import { HttpException, HttpStatus } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { EntityManager } from "typeorm";
import { ActionService } from "../action/action.service";
import { ConfigurationSettingsEntity } from "../entities/configuration.settings.entity";
import { ActivityEntity } from "../entities/activity.entity";
import { User } from "../entities/user.entity";
import { GHGS } from "../enums/shared.enum";
import { KpiService } from "../kpi/kpi.service";
import { ProgrammeService } from "../programme/programme.service";
import { ProjectService } from "../project/project.service";
import { CounterService } from "../util/counter.service";
import { FileUploadService } from "../util/fileUpload.service";
import { HelperService } from "../util/helpers.service";
import { LinkUnlinkService } from "../util/linkUnlink.service";
import { PayloadValidator } from "../validation/payload.validator";
import { ActivityService } from "./activity.service";
import { RecordHashService } from "../util/recordHash.service";

/** Saving the mitigation timeline of an activity that has no stored timeline yet. */
describe("ActivityService.updateMitigationTimeline", () => {
  let service: ActivityService;
  let findActivity: jest.Mock;
  let validateTimeline: jest.Mock;
  let transaction: jest.Mock;
  let setValues: jest.Mock;

  const timelineBody = {
    expected: { baselineEmissions: [1] },
    actual: { baselineActualEmissions: [1] },
  };
  const dto: any = {
    activityId: "T001",
    mitigationTimeline: timelineBody,
    expectedGHGReduction: 5,
    achievedGHGReduction: 3,
  };
  const user = new User();
  user.id = 7;

  const baseActivity = (extra: Partial<ActivityEntity> = {}): any => ({
    activityId: "T001",
    sector: "Energy",
    validated: false,
    support: [],
    startYear: 2025,
    endYear: 2030,
    ghgsAffected: GHGS.CO,
    mitigationTimeline: null,
    ...extra,
  });

  beforeEach(async () => {
    findActivity = jest.fn();
    validateTimeline = jest.fn();
    setValues = jest.fn().mockReturnValue({ where: () => ({ execute: jest.fn() }) });
    const em = {
      createQueryBuilder: () => ({ update: () => ({ set: setValues }) }),
      save: jest.fn(),
    };
    transaction = jest.fn(async (callback: any) => callback(em));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActivityService,
        { provide: EntityManager, useValue: { transaction, save: jest.fn(), query: jest.fn() } },
        { provide: CounterService, useValue: {} },
        { provide: getRepositoryToken(ActivityEntity), useValue: {} },
        { provide: RecordHashService, useValue: { assertUnchanged: jest.fn(), hashOf: jest.fn() } },
        {
          provide: HelperService,
          useValue: {
            formatReqMessagesString: jest.fn((key: string) => key),
            doesUserHaveSectorPermission: jest.fn().mockReturnValue(true),
            refreshMaterializedViews: jest.fn(),
          },
        },
        { provide: FileUploadService, useValue: {} },
        { provide: ProgrammeService, useValue: {} },
        { provide: ProjectService, useValue: {} },
        { provide: ActionService, useValue: {} },
        { provide: LinkUnlinkService, useValue: { findActivityByIdWithSupports: findActivity } },
        { provide: PayloadValidator, useValue: { validateMitigationTimelinePayload: validateTimeline } },
        { provide: KpiService, useValue: {} },
        { provide: getRepositoryToken(ConfigurationSettingsEntity), useValue: { findOneBy: jest.fn().mockResolvedValue(null) } },
      ],
    }).compile();

    service = module.get<ActivityService>(ActivityService);
  });

  it("creates the timeline from the activity when it has none, instead of failing", async () => {
    findActivity.mockResolvedValue(baseActivity());

    const result = await service.updateMitigationTimeline(dto, user);

    expect(result.statusCode).toBe(HttpStatus.OK);
    // validated against the start year of the activity
    expect(validateTimeline).toHaveBeenCalledWith(dto, 1, 2025);
    const saved = setValues.mock.calls[0][0];
    expect(saved.mitigationTimeline).toEqual({
      startYear: 2025,
      unit: GHGS.CO,
      expected: timelineBody.expected,
      actual: timelineBody.actual,
    });
    expect(saved.expectedGHGReduction).toBe(5);
    expect(saved.achievedGHGReduction).toBe(3);
  });

  it("also treats an empty timeline object as no timeline, and takes the unit of the GHG affected", async () => {
    findActivity.mockResolvedValue(baseActivity({ ghgsAffected: GHGS.CH, mitigationTimeline: {} as any }));

    await service.updateMitigationTimeline(dto, user);

    expect(setValues.mock.calls[0][0].mitigationTimeline.unit).toBe(GHGS.CH);
    expect(setValues.mock.calls[0][0].mitigationTimeline.startYear).toBe(2025);
  });

  it("refuses with a clear message when the activity has no timeline and no years", async () => {
    findActivity.mockResolvedValue(baseActivity({ startYear: null as any, endYear: null as any }));

    await expect(service.updateMitigationTimeline(dto, user)).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
      message: "activity.mitigationTimelineNeedsYears",
    });
    expect(validateTimeline).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("keeps the start year and unit of a stored timeline", async () => {
    findActivity.mockResolvedValue(
      baseActivity({
        startYear: 2025,
        mitigationTimeline: { startYear: 2024, unit: GHGS.NO, expected: {}, actual: {} } as any,
      })
    );

    await service.updateMitigationTimeline(dto, user);

    expect(validateTimeline).toHaveBeenCalledWith(dto, 1, 2024);
    expect(setValues.mock.calls[0][0].mitigationTimeline).toMatchObject({ startYear: 2024, unit: GHGS.NO });
  });

  it("still reports an unknown activity", async () => {
    findActivity.mockResolvedValue(null);

    await expect(service.updateMitigationTimeline(dto, user)).rejects.toBeInstanceOf(HttpException);
  });
});
