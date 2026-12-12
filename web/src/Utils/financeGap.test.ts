import { bulletChartFigures } from './financeGap';

describe('bulletChartFigures', () => {
  it('shows the funding within the need, the gap of the server and the target', () => {
    const figures = bulletChartFigures({
      supportNeeded: 384,
      withinNeed: { received: 100, committed: 90, needed: 58.5 },
      gap: 135.5,
      overfunded: 0,
    });
    expect(figures).toEqual({
      received: 100,
      committed: 90,
      pipeline: 58.5,
      target: 384,
      gap: 135.5,
      gapPercent: 35.3,
      aboveNeed: 0,
    });
  });

  it('keeps the gap of the actions that are short when another action has more than its need', () => {
    // A needs 100 and has 150, B needs 100 and has 0: the bar is 100, the gap 100, the target 200
    const figures = bulletChartFigures({
      supportNeeded: 200,
      withinNeed: { received: 100, committed: 0, needed: 0 },
      gap: 100,
      overfunded: 50,
    });
    expect(figures.received + figures.committed + figures.pipeline + figures.gap).toBe(
      figures.target
    );
    expect(figures.gapPercent).toBe(50);
    expect(figures.aboveNeed).toBe(50);
  });

  it('has no gap when every action has its need', () => {
    const figures = bulletChartFigures({
      supportNeeded: 100,
      withinNeed: { received: 60, committed: 40, needed: 0 },
      gap: 0,
      overfunded: 25,
    });
    expect(figures.gap).toBe(0);
    expect(figures.gapPercent).toBe(0);
  });

  it('has no percentage when no support is needed', () => {
    const figures = bulletChartFigures({
      supportNeeded: 0,
      withinNeed: { received: 0, committed: 0, needed: 0 },
      gap: 0,
      overfunded: 10,
    });
    expect(figures.gapPercent).toBeNull();
  });
});
