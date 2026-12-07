import { ImplMeans } from '../Enums/activity.enum';

// The combined list of a project arrives as database array text, e.g. {Financing,"Capacity Building"}.
const toList = (means: string | (string | null)[]): (string | null)[] => {
  if (Array.isArray(means)) {
    return means;
  }
  return means
    .replace(/^\{|\}$/g, '')
    .split(',')
    .map((value) => value.replace(/^"|"$/g, ''));
};

/**
 * The means of implementation that the activities of a record contribute to, without the "None"
 * choice. A record whose activities contribute to none shows "No".
 */
export const getContributedMeans = (
  means: string | (string | null)[] | null | undefined
): string[] => {
  const contributed = toList(means ?? []).filter(
    (value): value is string => !!value && value !== ImplMeans.NONE
  );
  return contributed.length > 0 ? contributed : ['No'];
};
