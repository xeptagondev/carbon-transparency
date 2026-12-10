import type { ReferenceOption } from './useReferenceOptions';

/** Spaces around a name and its case do not make a different donor (as in the backend). */
const sourceKey = (source: string) => source.trim().toLowerCase();

/**
 * The donors of the Donor report: the active International source values (National configurations)
 * and the sources found on support records, so that a donor disabled since can still be chosen.
 *
 * The value is what records store and what the API is sent; a listed donor shows its current name.
 */
export const mergeDonorOptions = (
  listed: ReferenceOption[],
  recorded: string[]
): ReferenceOption[] => {
  const byKey = new Map<string, ReferenceOption>();
  listed.forEach((option) => byKey.set(sourceKey(option.value), option));
  recorded.forEach((name) => {
    const key = sourceKey(name);
    if (key && !byKey.has(key)) byKey.set(key, { value: name, label: name });
  });
  return Array.from(byKey.values()).sort((a, b) => a.label.localeCompare(b.label));
};
