import { HelperService } from "./helpers.service";

const helper = Object.create(HelperService.prototype) as HelperService;

describe("values put into emails", () => {
  it('generates passwords without "$"', () => {
    const passwords = Array.from({ length: 500 }, () =>
      helper.generateRandomPassword()
    );
    expect(passwords.join("")).not.toContain("$");
  });

  it('inserts a value containing "$" unchanged', () => {
    expect(
      helper.getEmailTemplateMessage("P: {{p}}", { p: "a$$b$&c" }, false)
    ).toBe("P: a$$b$&c");
  });
});
