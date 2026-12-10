import { Role } from '../Enums/role.enum';
import { getSectorSelectOptions } from '../Enums/sector.enum';
import { userSectorOptions } from './userSectorOptions';

describe('Sector filter options for the user', () => {
  const all: string[] = getSectorSelectOptions();

  it('gives Root and Admin every sector', () => {
    expect(userSectorOptions(Role.Root, [])).toEqual(all);
    expect(userSectorOptions(Role.Admin, [all[1]])).toEqual(all);
  });

  it('gives other users only their own sectors, in the usual order', () => {
    expect(userSectorOptions(Role.GovernmentUser, [all[2], all[0]])).toEqual([all[0], all[2]]);
  });

  it('ignores values that are not sectors and gives none without sectors', () => {
    expect(userSectorOptions(Role.Observer, ['', 'Unknown'])).toEqual([]);
    expect(userSectorOptions(Role.Observer, undefined)).toEqual([]);
  });
});
