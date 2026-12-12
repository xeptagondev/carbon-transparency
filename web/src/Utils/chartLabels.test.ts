import { wrapLabel } from './chartLabels';

describe('wrapLabel', () => {
  it('keeps a short label on one line', () => {
    expect(wrapLabel('Support needed')).toEqual(['Support needed']);
  });

  it('breaks a long label between words', () => {
    expect(wrapLabel('Support received and committed', 20)).toEqual([
      'Support received and',
      'committed',
    ]);
  });

  it('never leaves text out, however long the label: every word is kept, in order', () => {
    const label =
      'Green Climate Fund and the Adaptation Fund for Small Island Developing States and other international partners that fund climate action in the Pacific';
    const lines = wrapLabel(label, 20);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.join(' ')).toEqual(label);
    lines.forEach((line) => expect(line.length).toBeLessThanOrEqual(20));
  });

  it('cuts a word that is longer than a line', () => {
    expect(wrapLabel('Intergovernmental', 10)).toEqual(['Intergover', 'nmental']);
  });

  it('gives one empty line for an empty label', () => {
    expect(wrapLabel('')).toEqual(['']);
  });

  it('uses 56 characters a line unless told otherwise', () => {
    const label = 'a'.repeat(30) + ' ' + 'b'.repeat(30);
    expect(wrapLabel(label)).toEqual(['a'.repeat(30), 'b'.repeat(30)]);
    expect(wrapLabel('a'.repeat(20) + ' ' + 'b'.repeat(20))).toHaveLength(1);
  });
});
