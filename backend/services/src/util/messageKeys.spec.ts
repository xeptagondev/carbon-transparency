import * as fs from "fs";
import * as path from "path";

/**
 * Every message the API sends is looked up by key in `src/i18n/en/*.json`. A key with no text reaches
 * the screen as raw text such as "action.updateActionSuccess". This test fails when code uses a key that
 * has no English text.
 *
 * KNOWN_GAPS are keys that were already missing before Release 1. Do not add to this list: add the text
 * to the JSON file instead. Remove a key from the list once its text has been added.
 */
const KNOWN_GAPS: string[] = [];

const SRC = path.join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "migrations" || entry.name === "i18n" ? [] : sourceFiles(full);
    }
    return entry.name.endsWith(".ts") && !entry.name.endsWith(".spec.ts") ? [full] : [];
  });
}

function lookup(texts: Record<string, any>, key: string): unknown {
  return key.split(".").reduce((value, part) => (value == null ? undefined : value[part]), texts);
}

describe("API message keys", () => {
  const texts: Record<string, any> = {};
  for (const file of fs.readdirSync(path.join(SRC, "i18n", "en"))) {
    texts[file.replace(".json", "")] = JSON.parse(
      fs.readFileSync(path.join(SRC, "i18n", "en", file), "utf8")
    );
  }

  const used = new Set<string>();
  for (const file of sourceFiles(SRC)) {
    const code = fs.readFileSync(file, "utf8");
    for (const match of code.matchAll(
      /(?:formatReqMessagesString|translate)\(\s*["'`]([A-Za-z]+\.[A-Za-z0-9_.]+)["'`]/g
    )) {
      used.add(match[1]);
    }
  }

  it("finds the message keys used in the code", () => {
    expect(used.size).toBeGreaterThan(100);
  });

  it("has English text for every key, apart from the known gaps", () => {
    const missing = [...used]
      .filter((key) => lookup(texts, key) === undefined)
      .filter((key) => !KNOWN_GAPS.includes(key))
      .sort();
    expect(missing).toEqual([]);
  });

  it("keeps the known gaps list honest: a key that now has text is removed from it", () => {
    const fixed = KNOWN_GAPS.filter((key) => lookup(texts, key) !== undefined);
    expect(fixed).toEqual([]);
  });
});
