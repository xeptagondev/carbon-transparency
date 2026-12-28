import { createContext, useContext, useEffect } from 'react';

/** Follows the charts drawn for a PDF summary, to know when all of them can be copied (TRAN-290). */
export class ChartDrawing {
  /** Settles when every chart is drawn; fails when that takes too long or is cancelled. */
  readonly done: Promise<void>;

  private readonly expected = new Set<string>();

  private readonly drawn = new Set<string>();

  private allMounted = false;

  private finish: () => void = () => undefined;

  private fail: (error: Error) => void = () => undefined;

  constructor(timeout: number) {
    this.done = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('The charts were not drawn in time')),
        timeout
      );
      this.finish = () => {
        clearTimeout(timer);
        resolve();
      };
      this.fail = (error) => {
        clearTimeout(timer);
        reject(error);
      };
    });
  }

  expectChart(id: string) {
    this.expected.add(id);
  }

  chartDrawn(id: string) {
    this.drawn.add(id);
    this.check();
  }

  /** Every chart that will be drawn has been announced with `expectChart`. */
  chartsMounted() {
    this.allMounted = true;
    this.check();
  }

  cancel() {
    this.fail(new Error('Cancelled'));
  }

  private check() {
    if (this.allMounted && Array.from(this.expected).every((id) => this.drawn.has(id))) {
      this.finish();
    }
  }
}

/** Set around charts that are drawn for a PDF; on screen there is none. */
export const ChartPrintContext = createContext<ChartDrawing | undefined>(undefined);

/** Print mode of a chart: its own id (the same chart can also be on screen) and a sign when drawn. */
export const useChartPrint = (id: string, hasData: boolean) => {
  const drawing = useContext(ChartPrintContext);
  const chartId = drawing ? `print_${id}` : id;

  useEffect(() => {
    if (hasData) drawing?.expectChart(chartId);
  }, []);

  return {
    active: !!drawing,
    chartId,
    onDrawn: () => drawing?.chartDrawn(chartId),
  };
};
