import { Role } from '../Enums/role.enum';
import { getSectorSelectOptions, Sector } from '../Enums/sector.enum';
import { getAllowedSectorOptions, isSectorRestricted } from './sectorAccess';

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
