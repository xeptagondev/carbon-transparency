import { getContributedMeans } from './contributedMeans';

describe('getContributedMeans', () => {
  it('reads the database array text of the combined list', () => {
    expect(getContributedMeans('{Financing,"Capacity Building"}')).toEqual([
      'Financing',
      'Capacity Building',
    ]);
    expect(getContributedMeans('{"Technology Development & Transfer"}')).toEqual([
      'Technology Development & Transfer',
    ]);
  });

  it('reads a normal list and leaves out empty and "None" values', () => {
    expect(getContributedMeans(['Transparency', 'None', null])).toEqual(['Transparency']);
  });

  it('shows "No" when no activity contributes', () => {
    ['{None}', '{}', [], null, undefined].forEach((means) => {
      expect(getContributedMeans(means)).toEqual(['No']);
    });
  });
});
