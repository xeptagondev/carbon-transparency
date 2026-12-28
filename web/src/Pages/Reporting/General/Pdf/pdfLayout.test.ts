import { CONTENT_WIDTH, fitPictures, needsNewPage, PAGE } from './pdfLayout';

describe('needsNewPage', () => {
  it('keeps a block that fits on the page', () => {
    expect(needsNewPage({ y: 100, charts: 1 }, { height: PAGE.bottom - 100, charts: 1 })).toBe(
      false
    );
  });

  it('moves a block that would be cut', () => {
    expect(needsNewPage({ y: 100, charts: 0 }, { height: PAGE.bottom - 99, charts: 1 })).toBe(true);
  });

  it('allows two charts on a page, not three', () => {
    expect(needsNewPage({ y: 50, charts: 1 }, { height: 20, charts: 1 })).toBe(false);
    expect(needsNewPage({ y: 50, charts: 2 }, { height: 20, charts: 1 })).toBe(true);
    expect(needsNewPage({ y: 50, charts: 2 }, { height: 20, charts: 0 })).toBe(false);
  });

  it('never leaves an empty page', () => {
    expect(needsNewPage({ y: PAGE.top, charts: 0 }, { height: 1000, charts: 3 })).toBe(false);
  });
});

describe('fitPictures', () => {
  it('uses the full width of the page', () => {
    expect(fitPictures([{ width: 800, height: 400 }], 800, 200)).toEqual([
      { width: CONTENT_WIDTH, height: CONTENT_WIDTH / 2 },
    ]);
  });

  it('makes pictures that are too high smaller, in proportion', () => {
    const sizes = fitPictures(
      [
        { width: 800, height: 1600 },
        { width: 800, height: 800 },
      ],
      800,
      270
    );
    expect(sizes[0].height + sizes[1].height).toBeCloseTo(270);
    expect(sizes[0].height / sizes[0].width).toBeCloseTo(2);
    expect(sizes[1].height / sizes[1].width).toBeCloseTo(1);
  });
});
