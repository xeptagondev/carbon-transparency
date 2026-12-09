import { HttpException, HttpStatus } from "@nestjs/common";
import { Role } from "../casl/role.enum";
import { Sector } from "../enums/sector.enum";
import { GeneralReport } from "../enums/generalReport.enum";
import { SectorScope } from "./generalReport.types";

type ReportUser = { role: Role | string; sector?: Sector[] | null };

/**
 * Access to the General reports follows the user's role and sectors (TRAN-279). Root, Admin and
 * users who have every sector are national-level users: every report, every sector. Other users are
 * sector-restricted: their sectors only, and no Donor report.
 */
export const isSectorRestricted = (user: ReportUser): boolean => {
	// A user without sectors is restricted to none (not unrestricted, unlike the write check in
	// HelperService): the read abilities in CASL are built from the user's sectors, so such a user
	// can read no sector records anywhere else either, and the user form requires at least one.
	if (user.role === Role.Root || user.role === Role.Admin) return false;
	const sectors = user.sector ?? [];
	return !Object.values(Sector).every((sector) => sectors.includes(sector));
};

export const canGetReport = (report: GeneralReport, user: ReportUser): boolean =>
	report !== GeneralReport.DONOR || !isSectorRestricted(user);

/** Throws 403 when the user may not get the report. */
export const assertCanGetReport = (
	report: GeneralReport,
	user: ReportUser,
	message: (key: string) => string
): void => {
	if (!canGetReport(report, user)) {
		throw new HttpException(message("generalReport.reportNotAllowed"), HttpStatus.FORBIDDEN);
	}
};

/**
 * The sectors a report may contain for this user and the chosen sector filter. null means every
 * sector, records without a sector included. A restricted user gets at most their own sectors and
 * never records without a sector.
 */
export const sectorScope = (user: ReportUser, requested?: Sector[]): SectorScope => {
	const chosen = requested && requested.length > 0 ? requested : null;
	if (!isSectorRestricted(user)) return chosen;
	const own = user.sector ?? [];
	return chosen ? chosen.filter((sector) => own.includes(sector)) : [...own];
};

export const inSectorScope = (sector: Sector | null | undefined, scope: SectorScope): boolean =>
	scope === null || (!!sector && scope.includes(sector));
