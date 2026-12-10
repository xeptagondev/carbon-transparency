import { mergeDonorOptions } from './donorOptions';

describe('mergeDonorOptions', () => {
  it('lists the active values and the sources only found on records, sorted by name', () => {
    expect(
      mergeDonorOptions([{ value: 'India', label: 'India' }], ['Old donor', 'Austria'])
    ).toEqual([
      { value: 'Austria', label: 'Austria' },
      { value: 'India', label: 'India' },
      { value: 'Old donor', label: 'Old donor' },
    ]);
  });

  it('lists a donor once, with its current name, whatever the spelling on records', () => {
    expect(mergeDonorOptions([{ value: 'GCF', label: 'Green Fund' }], [' gcf ', 'GCF'])).toEqual([
      { value: 'GCF', label: 'Green Fund' },
    ]);
  });

  it('leaves out empty names', () => {
    expect(mergeDonorOptions([], ['', '  '])).toEqual([]);
  });
});
