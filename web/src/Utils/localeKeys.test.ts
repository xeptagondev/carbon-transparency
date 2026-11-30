import * as fs from 'fs';
import * as path from 'path';
import knownGaps from './localeKnownGaps.json';

/**
 * Every English text must also exist in the French and Sinhala files (the English words may be used
 * until a translation is supplied), otherwise the screen falls back to English by accident or, for a
 * mistyped key, shows the raw key.
 *
 * localeKnownGaps.json lists the keys that were already missing before Release 1. Do not add to it:
 * add the text to the language file. Remove a key from it once its text has been added.
 */
const ROOT = path.join(__dirname, '..', 'locales', 'i18n');
const LANGUAGES = ['fr', 'sin'];

const flatten = (value: any, prefix = ''): string[] =>
  Object.entries(value).flatMap(([key, child]) =>
    child && typeof child === 'object' && !Array.isArray(child)
      ? flatten(child, `${prefix}${key}.`)
      : [`${prefix}${key}`]
  );

const readKeys = (file: string): string[] | null =>
  fs.existsSync(file) ? flatten(JSON.parse(fs.readFileSync(file, 'utf8'))) : null;

const gaps = knownGaps as Record<string, Record<string, string[]>>;
const namespaces = fs
  .readdirSync(ROOT)
  .filter((ns) => fs.existsSync(path.join(ROOT, ns, 'en.json')));

describe.each(LANGUAGES)('%s translations', (language) => {
  it('has every English key, apart from the known gaps', () => {
    const missing: string[] = [];
    namespaces.forEach((ns) => {
      const english = readKeys(path.join(ROOT, ns, 'en.json')) as string[];
      const keys = readKeys(path.join(ROOT, ns, `${language}.json`)) ?? [];
      const allowed = gaps[language]?.[ns] ?? [];
      english
        .filter((key) => !keys.includes(key) && !allowed.includes(key))
        .forEach((key) => missing.push(`${ns}:${key}`));
    });
    expect(missing).toEqual([]);
  });

  it('keeps the known gaps list honest: a key that now has text is removed from it', () => {
    const fixed: string[] = [];
    Object.entries(gaps[language] ?? {}).forEach(([ns, keys]) => {
      const present = readKeys(path.join(ROOT, ns, `${language}.json`)) ?? [];
      keys.filter((key) => present.includes(key)).forEach((key) => fixed.push(`${ns}:${key}`));
    });
    expect(fixed).toEqual([]);
  });
});
