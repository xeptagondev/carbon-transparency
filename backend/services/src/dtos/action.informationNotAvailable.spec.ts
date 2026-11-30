import { validateSync } from "class-validator";
import { ActionDto } from "./action.dto";
import { ActionUpdateDto } from "./actionUpdate.dto";
import { ActivityDto } from "./activity.dto";
import { ActivityUpdateDto } from "./activityUpdate.dto";
import { ConSDGs } from "../enums/action.enum";
import { ProjectLocation } from "../enums/projectLocation.enum";
import { INFORMATION_NOT_AVAILABLE } from "../util/informationNotAvailable";

/** Errors that the validation reports for one property. */
function errorsFor(dto: object, property: string) {
  return validateSync(dto).filter((error) => error.property === property);
}

describe.each([
  ["ActionDto", ActionDto],
  ["ActionUpdateDto", ActionUpdateDto],
])("%s: Information not available on the Action fields of TRAN-260", (_name, Dto) => {
  const build = (values: Record<string, unknown>) => Object.assign(new Dto(), values);

  describe("target year", () => {
    it("accepts null, which means Information not available", () => {
      expect(errorsFor(build({ targetYear: null }), "targetYear")).toHaveLength(0);
    });

    it("still requires a year, and keeps the 2013 to 2049 range", () => {
      expect(errorsFor(build({}), "targetYear")).not.toHaveLength(0);
      expect(errorsFor(build({ targetYear: 2012 }), "targetYear")).not.toHaveLength(0);
      expect(errorsFor(build({ targetYear: 2050 }), "targetYear")).not.toHaveLength(0);
      expect(errorsFor(build({ targetYear: 2030 }), "targetYear")).toHaveLength(0);
    });
  });

  describe("contribution to SDGs", () => {
    it("accepts Information not available on its own", () => {
      expect(errorsFor(build({ contributionToSdgs: [ConSDGs.INFORMATION_NOT_AVAILABLE] }), "contributionToSdgs")).toHaveLength(0);
    });

    it("does not accept it together with an SDG", () => {
      expect(
        errorsFor(build({ contributionToSdgs: [ConSDGs.SDG13, ConSDGs.INFORMATION_NOT_AVAILABLE] }), "contributionToSdgs")
      ).not.toHaveLength(0);
    });

    it("still accepts several real SDGs", () => {
      expect(errorsFor(build({ contributionToSdgs: [ConSDGs.SDG1, ConSDGs.SDG13] }), "contributionToSdgs")).toHaveLength(0);
    });
  });

  describe("policy reference", () => {
    it("does not accept Information not available together with another policy", () => {
      expect(
        errorsFor(build({ policyReference: ["National Environment Policy", INFORMATION_NOT_AVAILABLE] }), "policyReference")
      ).not.toHaveLength(0);
    });
  });
});

describe.each([
  ["ActivityDto", ActivityDto],
  ["ActivityUpdateDto", ActivityUpdateDto],
])("%s: project location", (_name, Dto) => {
  it("accepts Information not available, and still refuses other text", () => {
    expect(errorsFor(Object.assign(new Dto(), { projectLocation: ProjectLocation.INFORMATION_NOT_AVAILABLE }), "projectLocation")).toHaveLength(0);
    expect(errorsFor(Object.assign(new Dto(), { projectLocation: ProjectLocation.National }), "projectLocation")).toHaveLength(0);
    expect(errorsFor(Object.assign(new Dto(), { projectLocation: "Somewhere" }), "projectLocation")).not.toHaveLength(0);
  });
});
