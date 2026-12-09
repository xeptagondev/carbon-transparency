import { HttpException, HttpStatus } from "@nestjs/common";
import { Role } from "../casl/role.enum";
import { Sector } from "../enums/sector.enum";
import { GeneralReport } from "../enums/generalReport.enum";
import {
	assertCanGetReport,
	canGetReport,
	inSectorScope,
	isSectorRestricted,
	sectorScope,
} from "./generalReportAccess.util";

const ALL = Object.values(Sector);
const energyUser = { role: Role.GovernmentUser, sector: [Sector.Energy, Sector.Transport] };
const nationalUser = { role: Role.GovernmentUser, sector: [...ALL] };

describe("General report access (TRAN-279)", () => {
	it("Root, Admin and users with every sector are not restricted", () => {
		expect(isSectorRestricted({ role: Role.Root, sector: null })).toBe(false);
		expect(isSectorRestricted({ role: Role.Admin, sector: null })).toBe(false);
		expect(isSectorRestricted(nationalUser)).toBe(false);
		expect(isSectorRestricted({ role: Role.Observer, sector: [...ALL] })).toBe(false);
	});

	it("users with only some sectors are restricted", () => {
		expect(isSectorRestricted(energyUser)).toBe(true);
		expect(isSectorRestricted({ role: Role.Observer, sector: [Sector.Energy] })).toBe(true);
		expect(isSectorRestricted({ role: Role.GovernmentUser, sector: null })).toBe(true);
	});

	it("only unrestricted users get the Donor report; everyone gets the other two", () => {
		expect(canGetReport(GeneralReport.DONOR, nationalUser)).toBe(true);
		expect(canGetReport(GeneralReport.DONOR, energyUser)).toBe(false);
		expect(canGetReport(GeneralReport.CLIMATE_FINANCE, energyUser)).toBe(true);
		expect(canGetReport(GeneralReport.CLIMATE_ACTION, energyUser)).toBe(true);
	});

	it("refuses the Donor report to a restricted user with 403 and the message key", () => {
		const message = jest.fn((key: string) => `text of ${key}`);
		try {
			assertCanGetReport(GeneralReport.DONOR, energyUser, message);
			fail("expected a refusal");
		} catch (error) {
			expect(error).toBeInstanceOf(HttpException);
			expect((error as HttpException).getStatus()).toBe(HttpStatus.FORBIDDEN);
			expect((error as HttpException).message).toBe("text of generalReport.reportNotAllowed");
		}
		expect(() => assertCanGetReport(GeneralReport.CLIMATE_FINANCE, energyUser, message)).not.toThrow();
	});

	it("sector scope: unrestricted users get every sector or their chosen ones", () => {
		expect(sectorScope(nationalUser)).toBeNull();
		expect(sectorScope(nationalUser, [])).toBeNull();
		expect(sectorScope(nationalUser, [Sector.Health])).toEqual([Sector.Health]);
	});

	it("sector scope: restricted users get at most their own sectors", () => {
		expect(sectorScope(energyUser)).toEqual([Sector.Energy, Sector.Transport]);
		expect(sectorScope(energyUser, [Sector.Energy, Sector.Health])).toEqual([Sector.Energy]);
		expect(sectorScope(energyUser, [Sector.Health])).toEqual([]);
	});

	it("records without a sector are only in an unfiltered scope", () => {
		expect(inSectorScope(null, null)).toBe(true);
		expect(inSectorScope(null, [Sector.Energy])).toBe(false);
		expect(inSectorScope(Sector.Energy, [Sector.Energy])).toBe(true);
		expect(inSectorScope(Sector.Health, [Sector.Energy])).toBe(false);
	});
});
