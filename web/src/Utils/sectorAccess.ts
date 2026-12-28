import { ActionType } from '../Enums/action.enum';
import { Role } from '../Enums/role.enum';
import { getSectorSelectOptions, Sector } from '../Enums/sector.enum';

/**
 * The web copy of the General reports' access rule (backend generalReportAccess.util.ts), used to
 * leave out what the user cannot get. The API applies the rule itself.
 *
 * Root, Admin and users who have every sector are national-level users. Everyone else is restricted
 * to their own sectors and has no Donor report.
 */
export const isSectorRestricted = (role?: string, sectors?: string[] | null): boolean => {
  if (role === Role.Root || role === Role.Admin) return false;
  const own = sectors ?? [];
  return !Object.values(Sector).every((sector) => own.includes(sector));
};

/** The sectors the user may choose, in dropdown order. */
export const getAllowedSectorOptions = (role?: string, sectors?: string[] | null): Sector[] => {
  const options = getSectorSelectOptions();
  if (!isSectorRestricted(role, sectors)) return options;
  return options.filter((sector) => (sectors ?? []).includes(sector));
};

/** The only sectors of the dashboard's Sector filter while Mitigation is the only Type of Support chosen. */
export const MITIGATION_SECTORS: Sector[] = [
  Sector.Energy,
  Sector.Transport,
  Sector.Industry,
  Sector.Agriculture,
  Sector.Forestry,
  Sector.Waste,
];

/** Mitigation is the only Type of Support chosen (with another type, or none, all sectors are listed). */
export const isMitigationOnly = (types?: string[] | null): boolean =>
  types?.length === 1 && types[0] === ActionType.MITIGATION;

/**
 * The sectors of the dashboard's Sector filter, in dropdown order: the sectors the user may choose,
 * limited to the mitigation sectors while Mitigation is the only type of support chosen.
 */
export const getDashboardSectorOptions = (
  role?: string,
  sectors?: string[] | null,
  types?: string[] | null
): Sector[] => {
  const options = getAllowedSectorOptions(role, sectors);
  return isMitigationOnly(types)
    ? options.filter((sector) => MITIGATION_SECTORS.includes(sector))
    : options;
};

/** The chosen sectors that are still in the filter's list for these types (the order is kept). */
export const keepAllowedSectors = (
  chosen: string[],
  role?: string,
  sectors?: string[] | null,
  types?: string[] | null
): string[] => {
  const allowed: string[] = getDashboardSectorOptions(role, sectors, types);
  const kept = chosen.filter((sector) => allowed.includes(sector));
  return kept.length === chosen.length ? chosen : kept;
};
