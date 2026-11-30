import { validateSync } from "class-validator";
import { ActionDto } from "./action.dto";
import { ActionUpdateDto } from "./actionUpdate.dto";
import { applyOtherText } from "../util/otherSpecify";

/** Errors that the validation reports for one property. */
function errorsFor(dto: object, property: string) {
  return validateSync(dto).filter((error) => error.property === property);
}

describe.each([
  ["ActionDto", ActionDto],
  ["ActionUpdateDto", ActionUpdateDto],
])("%s: the text box of Others on Institution responsible and Policy reference", (_name, Dto) => {
  const build = (values: Record<string, unknown>) => Object.assign(new Dto(), values);

  it("requires the text when Others is the institution responsible", () => {
    expect(errorsFor(build({ institutionResponsible: "Others" }), "institutionResponsibleOther")).not.toHaveLength(0);
    expect(
      errorsFor(build({ institutionResponsible: "Others", institutionResponsibleOther: "   " }), "institutionResponsibleOther")
    ).not.toHaveLength(0);
    expect(
      errorsFor(build({ institutionResponsible: "Others", institutionResponsibleOther: "Vila Port Authority" }), "institutionResponsibleOther")
    ).toHaveLength(0);
  });

  it("requires the text when Others is one of the policy references", () => {
    expect(
      errorsFor(build({ policyReference: ["National Energy Roadmap", "Others"] }), "policyReferenceOther")
    ).not.toHaveLength(0);
    expect(
      errorsFor(build({ policyReference: ["National Energy Roadmap", "Others"], policyReferenceOther: "Draft policy" }), "policyReferenceOther")
    ).toHaveLength(0);
  });

  it("does not ask for the text when Others is not chosen", () => {
    const dto = build({ institutionResponsible: "Ministry of Climate Change", policyReference: ["National Energy Roadmap"] });
    expect(errorsFor(dto, "institutionResponsibleOther")).toHaveLength(0);
    expect(errorsFor(dto, "policyReferenceOther")).toHaveLength(0);
  });

  it("limits the text to 250 characters", () => {
    expect(
      errorsFor(build({ institutionResponsible: "Others", institutionResponsibleOther: "x".repeat(251) }), "institutionResponsibleOther")
    ).not.toHaveLength(0);
    expect(
      errorsFor(build({ institutionResponsible: "Others", institutionResponsibleOther: "x".repeat(250) }), "institutionResponsibleOther")
    ).toHaveLength(0);
  });
});

describe("the text of Others on an action", () => {
  it("is saved trimmed, and cleared when the value changes to a normal one", () => {
    const action: any = { institutionResponsible: "Others", institutionResponsibleOther: "  Vila Port Authority ", policyReference: ["Others", "X"], policyReferenceOther: " Draft " };
    applyOtherText(action, "institutionResponsible", "institutionResponsibleOther");
    applyOtherText(action, "policyReference", "policyReferenceOther");
    expect(action.institutionResponsibleOther).toBe("Vila Port Authority");
    expect(action.policyReferenceOther).toBe("Draft");

    action.institutionResponsible = "Ministry of Climate Change";
    action.policyReference = ["X"];
    applyOtherText(action, "institutionResponsible", "institutionResponsibleOther");
    applyOtherText(action, "policyReference", "policyReferenceOther");
    expect(action.institutionResponsibleOther).toBeNull();
    expect(action.policyReferenceOther).toBeNull();
  });
});
