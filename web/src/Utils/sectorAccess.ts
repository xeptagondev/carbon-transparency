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
