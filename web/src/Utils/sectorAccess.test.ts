import { ActionType } from '../Enums/action.enum';
import { Role } from '../Enums/role.enum';
import { getSectorSelectOptions, Sector } from '../Enums/sector.enum';
import {
  getAllowedSectorOptions,
  getDashboardSectorOptions,
  isMitigationOnly,
  isSectorRestricted,
  keepAllowedSectors,
} from './sectorAccess';

describe('isSectorRestricted', () => {
  it('does not restrict Root and Admin, whatever their sectors', () => {
    expect(isSectorRestricted(Role.Root, [])).toBe(false);
    expect(isSectorRestricted(Role.Admin, null)).toBe(false);
  });

  it('does not restrict a user who has every sector', () => {
    expect(isSectorRestricted(Role.GovernmentUser, Object.values(Sector))).toBe(false);
  });

  it('restricts other users, including one without sectors', () => {
    expect(isSectorRestricted(Role.GovernmentUser, [Sector.Energy])).toBe(true);
    expect(isSectorRestricted(Role.Observer, [])).toBe(true);
    expect(isSectorRestricted(undefined, undefined)).toBe(true);
  });
});

describe('getAllowedSectorOptions', () => {
  it('lists every sector for a national-level user', () => {
    expect(getAllowedSectorOptions(Role.Admin, [])).toEqual(getSectorSelectOptions());
  });

  it("lists only the restricted user's sectors, in dropdown order", () => {
    expect(getAllowedSectorOptions(Role.GovernmentUser, [Sector.Other, Sector.Energy])).toEqual([
      Sector.Energy,
      Sector.Other,
    ]);
  });
});

describe('isMitigationOnly', () => {
  it('is true only when Mitigation is the single type chosen', () => {
    expect(isMitigationOnly([ActionType.MITIGATION])).toBe(true);
    expect(isMitigationOnly([ActionType.MITIGATION, ActionType.ADAPTION])).toBe(false);
    expect(isMitigationOnly([ActionType.ADAPTION])).toBe(false);
    expect(isMitigationOnly([])).toBe(false);
    expect(isMitigationOnly(undefined)).toBe(false);
  });
});

describe('getDashboardSectorOptions', () => {
  const mitigationSectors = [
    Sector.Energy,
    Sector.Transport,
    Sector.Industry,
    Sector.Agriculture,
    Sector.Forestry,
    Sector.Waste,
  ];

  it('lists the six mitigation sectors, in dropdown order, when only Mitigation is chosen', () => {
    expect(getDashboardSectorOptions(Role.Admin, [], [ActionType.MITIGATION])).toEqual(
      mitigationSectors
    );
  });

  it('lists every sector with no type, another type, or Mitigation with another type', () => {
    const all = getSectorSelectOptions();
    expect(getDashboardSectorOptions(Role.Admin, [], [])).toEqual(all);
    expect(getDashboardSectorOptions(Role.Admin, [], [ActionType.ADAPTION])).toEqual(all);
    expect(
      getDashboardSectorOptions(Role.Admin, [], [ActionType.MITIGATION, ActionType.ADAPTION])
    ).toEqual(all);
  });

  it('leaves out Land Use and Livestock for Mitigation, and keeps the other sectors otherwise', () => {
    const mitigation = getDashboardSectorOptions(Role.Root, [], [ActionType.MITIGATION]);
    expect(mitigation).not.toContain(Sector.LandUse);
    expect(mitigation).not.toContain(Sector.Livestock);
    expect(getDashboardSectorOptions(Role.Root, [], [])).toContain(Sector.LandUse);
  });

  it('shows a restricted user only their own sectors that are in the list', () => {
    const own = [Sector.Energy, Sector.Health, Sector.Waste];
    expect(getDashboardSectorOptions(Role.GovernmentUser, own, [ActionType.MITIGATION])).toEqual([
      Sector.Energy,
      Sector.Waste,
    ]);
    expect(getDashboardSectorOptions(Role.GovernmentUser, own, [])).toEqual([
      Sector.Energy,
      Sector.Health,
      Sector.Waste,
    ]);
    // None of their sectors is in the list: nothing to choose while only Mitigation is chosen
    expect(
      getDashboardSectorOptions(Role.GovernmentUser, [Sector.Health], [ActionType.MITIGATION])
    ).toEqual([]);
  });
});

describe('keepAllowedSectors', () => {
  it('removes the chosen sectors that are no longer in the list, keeping the order', () => {
    expect(
      keepAllowedSectors(
        [Sector.Waste, Sector.Health, Sector.Energy],
        Role.Admin,
        [],
        [ActionType.MITIGATION]
      )
    ).toEqual([Sector.Waste, Sector.Energy]);
  });

  it('does not change what was chosen, so a hidden sector returns with types that allow it', () => {
    const chosen = [Sector.Health, Sector.Energy];
    // Only Mitigation: Health is not applied
    expect(keepAllowedSectors(chosen, Role.Admin, [], [ActionType.MITIGATION])).toEqual([
      Sector.Energy,
    ]);
    expect(chosen).toEqual([Sector.Health, Sector.Energy]);
    // Mitigation with Adaptation, in either order of the clicks: Health applies again
    expect(
      keepAllowedSectors(chosen, Role.Admin, [], [ActionType.MITIGATION, ActionType.ADAPTION])
    ).toBe(chosen);
    expect(
      keepAllowedSectors(chosen, Role.Admin, [], [ActionType.ADAPTION, ActionType.MITIGATION])
    ).toBe(chosen);
  });

  it('returns the same list when every chosen sector is still allowed', () => {
    const chosen = [Sector.Health, Sector.Energy];
    expect(keepAllowedSectors(chosen, Role.Admin, [], [ActionType.ADAPTION])).toBe(chosen);
    expect(keepAllowedSectors(chosen, Role.Admin, [], [])).toBe(chosen);
  });

  it('removes sectors a restricted user does not have', () => {
    expect(
      keepAllowedSectors([Sector.Energy, Sector.Waste], Role.GovernmentUser, [Sector.Energy], [])
    ).toEqual([Sector.Energy]);
  });
});
