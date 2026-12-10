import { Role } from '../Enums/role.enum';
import { getSectorSelectOptions } from '../Enums/sector.enum';

/**
 * The sectors a user may choose in a filter: every sector for Root and Admin, otherwise only the
 * user's own sectors, in the usual sector order. The server limits the figures to the same sectors,
 * so a sector outside this list would only give empty charts.
 */
export const userSectorOptions = (
  userRole: string | undefined,
  userSectors: string[] | undefined
): string[] => {
  const all: string[] = getSectorSelectOptions();
  if (userRole === Role.Root || userRole === Role.Admin) return all;
  const own = userSectors ?? [];
  return all.filter((sector) => own.includes(sector));
};
