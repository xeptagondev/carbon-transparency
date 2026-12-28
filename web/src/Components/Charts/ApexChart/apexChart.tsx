import { Empty } from 'antd';
import Chart from 'react-apexcharts';
import { ApexSeries } from '../../../Definitions/climateActionDashboard.definitions';
import { wrapLabel } from '../../../Utils/chartLabels';
import { useChartPrint } from './chartPrintContext';

interface Props {
  id: string;
  series: ApexSeries[];
  categories: string[];
  noDataText: string;
  height?: number;
  stacked?: boolean;
  horizontal?: boolean;
  colors?: string[];
  /** Colour every bar of a single series differently. */
  distributed?: boolean;
  showLegend?: boolean;
  /** Full labels for the tooltip when the axis labels are shortened. */
  fullLabels?: string[];
  /**
   * Horizontal charts: smaller category labels, always written in full: a long label is wrapped onto
   * as many lines as it needs, and the label column and the chart are made wide and tall enough.
   */
  wrapAxisLabels?: boolean;
  /** With wrapAxisLabels: least width of the label column, in pixels (the default fits the labels). */
  axisLabelMinWidth?: number;
  /** With wrapAxisLabels: most characters on a line (narrower charts need shorter lines). */
  axisLabelLineLength?: number;
  /** Wrap a long tooltip title onto several lines instead of running past the card. */
  wrapTooltip?: boolean;
  /** Stack every bar to 100% (the axis then shows percentages). */
  stackType?: '100%';
  /** Formats the value axis; also the bar labels and tooltip unless they have their own formatter. */
  valueFormatter?: (value: number) => string;
  /** Text of a bar's label; an empty text hides it. */
  labelFormatter?: (value: number, dataPointIndex: number, seriesIndex: number) => string;
  /** Text of the tooltip line of a bar. */
  tooltipFormatter?: (value: number, dataPointIndex: number, seriesIndex: number) => string;
  /** Bar labels; on by default except on stacked charts. */
  showDataLabels?: boolean;
  /** Column charts: the label above the bar instead of inside it (for narrow or short bars). */
  labelsOutside?: boolean;
  /** Text of a legend entry (for example with the series' amount and share). */
  legendFormatter?: (seriesName: string, seriesIndex: number) => string;
  /** Show the legend even when there is a single series (ApexCharts hides it then). */
  showLegendForSingleSeries?: boolean;
  /** Stacked charts: write the total of each bar after the bar, with this formatter. */
  totalFormatter?: (value: number) => string;
  /** Series (by position) drawn as a hatched block with a dashed border, for what is still missing. */
  hatchedSeries?: number[];
  /** Horizontal charts: a bold vertical line at a value of the value axis, with its label. */
  targetLine?: { value: number; label: string; color?: string };
}

const SHORT_LABEL_LENGTH = 22;

const DEFAULT_TARGET_COLOUR = '#9B1C1C';

/** Number of intervals on the value axis of a horizontal amount chart. */
const VALUE_TICKS = 5;

/** The smallest round maximum (1, 2, 2.5, 5 or 10 times a power of ten per tick) that holds `value`. */
const niceAxisMax = (value: number, ticks: number): number => {
  const magnitude = Math.pow(10, Math.floor(Math.log10(value / ticks)));
  const step = [1, 2, 2.5, 5, 10]
    .map((factor) => factor * magnitude)
    .find((s) => s * ticks >= value);
  return (step ?? 10 * magnitude) * ticks;
};

const COMPACT_NUMBER = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const shorten = (label: string) =>
  label.length > SHORT_LABEL_LENGTH ? `${label.slice(0, SHORT_LABEL_LENGTH)}...` : label;

/** Longest line of a wrapped category label (a longer single word is cut into lines of this length). */
const WRAPPED_LINE_LENGTH = 56;
const WRAPPED_LABEL_FONT_SIZE = 10;
/** Width of a character of a wrapped label (10px text), in pixels. */
const WRAPPED_CHARACTER_WIDTH = 6;
/** The widest the label column of a chart with wrapped labels may be. */
const WRAPPED_MAX_LABEL_WIDTH = 440;

/** Distance between the lines of a wrapped label, as a multiple of its font size. */
const LINE_SPACING = 1.3;
/** Space above and below the lines of a wrapped label in its row, in pixels. */
const WRAPPED_ROW_PADDING = 14;
/** Space for the value axis and one row of the legend under the rows of a chart with wrapped labels. */
const WRAPPED_CHART_MARGIN = 90;
/** What the legend adds for each further row, and how many entries a row holds (estimated). */
const LEGEND_ROW_HEIGHT = 24;
const LEGEND_ENTRIES_PER_ROW = 5;

/**
 * Centres wrapped labels on their bar. ApexCharts moves such a label up by half a font size per
 * line, which is more than its lines need, so it ends up above the centre; this moves it back down.
 */
const centreWrappedLabels = (chartContext: any, fullLabels: string[]) => {
  const root: HTMLElement | undefined = chartContext?.el;
  if (!root) return;
  root.querySelectorAll('.apexcharts-yaxis-label').forEach((label, index) => {
    // The hover title of a cut label must still hold its full text (the labels run in category order)
    const title = label.querySelector('title');
    if (title && fullLabels[index] !== undefined) title.textContent = fullLabels[index];
    const lines = label.querySelectorAll('tspan').length;
    if (lines < 2) return;
    const movedUp = (lines * WRAPPED_LABEL_FONT_SIZE) / 2;
    const needed = ((lines - 1) * WRAPPED_LABEL_FONT_SIZE * LINE_SPACING) / 2;
    label.setAttribute('transform', `translate(0 ${movedUp - needed})`);
  });
};

/** Most intervals on the count axis (each one gets a whole-number label). */
const MAX_COUNT_TICKS = 5;

/**
 * Whole-number ticks for a count axis: the smallest step of 1, 2 or 5 times a power of ten that
 * needs no more than MAX_COUNT_TICKS intervals. The axis ends on a multiple of the step, so every
 * grid line has a whole-number label (ApexCharts alone would also draw 0.5, 1.5…).
 */
const countAxis = (largest: number): { max: number; ticks: number } => {
  const top = Math.max(1, Math.ceil(largest));
  for (let scale = 1; ; scale *= 10) {
    for (const base of [1, 2, 5]) {
      const step = base * scale;
      const ticks = Math.ceil(top / step);
      if (ticks <= MAX_COUNT_TICKS) return { max: step * ticks, ticks };
    }
  }
};

/**
 * Gives each axis label a native hover title with its full text. The labels are shortened (by us and
 * by ApexCharts), so each one is matched to the category it starts with; labels that share a start
 * are matched in order.
 */
const addAxisLabelTitles = (chartContext: any, fullLabels: string[]) => {
  const root: HTMLElement | undefined = chartContext?.el;
  if (!root) return;
  const labels = root.querySelectorAll(
    '.apexcharts-xaxis-texts-g text, .apexcharts-yaxis-texts-g text'
  );
  const used = new Map<string, number>();
  labels.forEach((label) => {
    const shown = (label.textContent ?? '').replace(/(\.\.\.|…)$/, '').trim();
    if (!shown) return;
    const matches = fullLabels.filter((full) => full.startsWith(shown));
    if (matches.length === 0) return;
    const seen = used.get(shown) ?? 0;
    used.set(shown, seen + 1);
    const full = matches[Math.min(seen, matches.length - 1)];
    label.querySelector('title')?.remove();
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    title.textContent = full;
    label.appendChild(title);
  });
};

/** Space kept between a label inside a bar and the end of the bar. */
const INSIDE_PADDING = 8;

/**
 * Horizontal bars with their value after them (`labelsOutside`): ApexCharts puts every label in the
 * same place, so after drawing, a label whose bar is long enough for it moves inside the bar (ending
 * just before the bar's end). The others stay after their bar. Each label is matched to the bar at
 * the same height.
 */
const placeLabelsInsideLongBars = (chartContext: any) => {
  const root: HTMLElement | undefined = chartContext?.el;
  if (!root) return;
  const bars = Array.from(root.querySelectorAll('path.apexcharts-bar-area')).map((bar) =>
    bar.getBoundingClientRect()
  );
  root.querySelectorAll<SVGTextElement>('.apexcharts-data-labels text').forEach((label) => {
    label.style.transform = '';
    if (!label.textContent?.trim()) return;
    const labelBox = label.getBoundingClientRect();
    const labelCentre = labelBox.top + labelBox.height / 2;
    let nearest: DOMRect | undefined;
    let nearestDistance = Infinity;
    for (const bar of bars) {
      const distance = Math.abs(bar.top + bar.height / 2 - labelCentre);
      if (distance < nearestDistance) {
        nearest = bar;
        nearestDistance = distance;
      }
    }
    if (!nearest || nearestDistance > nearest.height) return;
    if (nearest.width >= labelBox.width + 2 * INSIDE_PADDING) {
      label.style.transform = `translateX(${nearest.right - INSIDE_PADDING - labelBox.right}px)`;
    }
  });
};

/** A column or bar chart for the Climate action tab; shows `noDataText` when there is nothing to draw. */
const ApexChart: React.FC<Props> = ({
  id,
  series,
  categories,
  noDataText,
  height = 320,
  stacked = false,
  horizontal = false,
  colors,
  distributed = false,
  showLegend = true,
  fullLabels,
  wrapAxisLabels = false,
  axisLabelMinWidth = 80,
  axisLabelLineLength = WRAPPED_LINE_LENGTH,
  wrapTooltip = false,
  stackType,
  valueFormatter,
  labelFormatter,
  tooltipFormatter,
  showDataLabels,
  labelsOutside = false,
  legendFormatter,
  showLegendForSingleSeries = false,
  totalFormatter,
  hatchedSeries = [],
  targetLine,
}) => {
  const hasData = categories.length > 0 && series.some((s) => s.data.some((value) => value > 0));
  const print = useChartPrint(id, hasData);

  // A chart of plain counts (no amounts, not 100%) gets a whole-number count axis. The tallest bar
  // (a stacked bar is the sum of its parts) sets the end of that axis.
  const isCountChart = !valueFormatter && stackType !== '100%';
  let tallestBar = 0;
  for (let index = 0; index < categories.length; index++) {
    const barValues = series.map((entry) => entry.data[index] ?? 0);
    tallestBar = Math.max(
      tallestBar,
      stacked ? barValues.reduce((sum, value) => sum + value, 0) : Math.max(0, ...barValues)
    );
  }
  const { max: axisMax, ticks: axisTicks } = countAxis(tallestBar);
  const countScale = isCountChart
    ? { min: 0, max: axisMax, tickAmount: axisTicks, decimalsInFloat: 0 }
    : {};

  // The value axis: percentages on a 100% chart, short amounts (500K, 1.2M) when the chart has a
  // value formatter, otherwise whole numbers.
  const axisValue = (value: number) =>
    stackType === '100%'
      ? `${Math.round(value)}%`
      : valueFormatter
      ? COMPACT_NUMBER.format(value)
      : `${Math.round(value)}`;

  // Bars with the value after them: room for the longest label past the longest bar, with the
  // axis ending on a round number so that its five ticks are round too.
  const longestBar = Math.max(0, ...series.flatMap((entry) => entry.data));
  const outsideMax =
    labelsOutside && horizontal && longestBar > 0
      ? niceAxisMax(longestBar * 1.3, VALUE_TICKS)
      : undefined;
  // Few ticks on the value axis of a horizontal amount chart, so that its labels do not touch.
  const valueTicks = horizontal && valueFormatter && stackType !== '100%' ? VALUE_TICKS : undefined;
  // Wrapped labels: every line is shown. The label column is as wide as the longest line (ApexCharts
  // would size it from the unwrapped text and cut the start of a wider line), and each row is as
  // tall as the longest label needs, so that the lines of one label never run into the next one.
  const wrappedAxis = wrapAxisLabels && horizontal;
  const wrappedLines = wrappedAxis
    ? categories.map((name) => wrapLabel(name, axisLabelLineLength))
    : [];
  const longestLine = Math.max(0, ...wrappedLines.flatMap((lines) => lines.map((l) => l.length)));
  const labelColumnWidth = wrappedAxis
    ? Math.min(
        WRAPPED_MAX_LABEL_WIDTH,
        Math.max(axisLabelMinWidth, longestLine * WRAPPED_CHARACTER_WIDTH + 10)
      )
    : undefined;
  const mostLines = Math.max(1, ...wrappedLines.map((lines) => lines.length));
  // A legend with an entry for each series (sectors, types) wraps onto more rows when there are many
  const legendExtraHeight =
    showLegend && series.length > 1
      ? (Math.ceil(series.length / LEGEND_ENTRIES_PER_ROW) - 1) * LEGEND_ROW_HEIGHT
      : 0;
  const chartHeight = wrappedAxis
    ? Math.max(
        height,
        categories.length *
          (mostLines * WRAPPED_LABEL_FONT_SIZE * LINE_SPACING + WRAPPED_ROW_PADDING) +
          WRAPPED_CHART_MARGIN +
          legendExtraHeight
      )
    : height;

  // Room after the longest stacked bar for its total, which would be cut off at the edge
  const totalMax =
    totalFormatter && stacked && horizontal && tallestBar > 0
      ? niceAxisMax(tallestBar * 1.25, VALUE_TICKS)
      : undefined;
  // A target line: the axis reaches past the line and the longest bar
  const targetMax =
    targetLine && horizontal && Math.max(tallestBar, targetLine.value) > 0
      ? niceAxisMax(Math.max(tallestBar, targetLine.value) * 1.1, VALUE_TICKS)
      : undefined;
  const targetColour = targetLine?.color ?? DEFAULT_TARGET_COLOUR;
  const isHatched = (seriesIndex: number) => hatchedSeries.includes(seriesIndex);
  const seriesIndexes = Array.from(series.keys());
  const valueOf = (seriesIndex: number, dataPointIndex: number) =>
    series[seriesIndex]?.data[dataPointIndex] ?? 0;

  if (!hasData) {
    return (
      <div className="empty-chart" style={{ height }}>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={noDataText} />
      </div>
    );
  }

  const chart = (
    <Chart
      type="bar"
      height={chartHeight}
      series={series}
      options={{
        chart: {
          id: print.chartId,
          stacked,
          stackType,
          toolbar: { show: false },
          // The bars must be at their final size when the labels are placed
          ...((labelsOutside && horizontal) || print.active
            ? { animations: { enabled: false } }
            : {}),
          events: {
            mounted: (chartContext: any) => {
              addAxisLabelTitles(chartContext, fullLabels ?? categories);
              if (labelsOutside && horizontal) placeLabelsInsideLongBars(chartContext);
              if (wrapAxisLabels && horizontal) {
                centreWrappedLabels(chartContext, fullLabels ?? categories);
              }
              print.onDrawn();
            },
            updated: (chartContext: any) => {
              addAxisLabelTitles(chartContext, fullLabels ?? categories);
              if (labelsOutside && horizontal) placeLabelsInsideLongBars(chartContext);
              if (wrapAxisLabels && horizontal) {
                centreWrappedLabels(chartContext, fullLabels ?? categories);
              }
            },
          },
        },
        colors,
        // A hatched series: slanted lines in its colour and a dashed border of the same colour
        ...(hatchedSeries.length > 0
          ? {
              fill: {
                type: seriesIndexes.map((index) => (isHatched(index) ? 'pattern' : 'solid')),
                pattern: { style: 'slantedLines', width: 6, height: 6, strokeWidth: 2 },
              },
              stroke: {
                show: true,
                width: seriesIndexes.map((index) => (isHatched(index) ? 1.5 : 0)),
                dashArray: seriesIndexes.map((index) => (isHatched(index) ? 4 : 0)),
                colors,
              },
            }
          : {}),
        // The target line, over the value axis of a horizontal chart
        ...(targetLine
          ? {
              annotations: {
                xaxis: [
                  {
                    x: targetLine.value,
                    borderColor: targetColour,
                    strokeDashArray: 0,
                    borderWidth: 3,
                    label: {
                      text: targetLine.label,
                      orientation: 'horizontal',
                      textAnchor: 'middle',
                      borderColor: targetColour,
                      style: {
                        color: '#ffffff',
                        background: targetColour,
                        fontSize: '11px',
                        fontWeight: 600,
                      },
                    },
                  },
                ],
              },
            }
          : {}),
        plotOptions: {
          bar: {
            horizontal,
            distributed,
            borderRadius: 2,
            columnWidth: '55%',
            // One object: the outside position and the total after a stacked bar both live here
            ...(labelsOutside || (totalFormatter && stacked)
              ? {
                  dataLabels: {
                    ...(labelsOutside ? { position: 'top' } : {}),
                    ...(totalFormatter && stacked
                      ? {
                          total: {
                            enabled: true,
                            offsetX: 6,
                            style: { fontWeight: 600, color: '#3b3b3b' },
                            formatter: (value?: number | string) =>
                              totalFormatter(Number(value ?? 0)),
                          },
                        }
                      : {}),
                  },
                }
              : {}),
          },
        },
        // Room for the last value on the horizontal axis, which would be cut off at the edge. The key
        // is left out for other charts: an explicit undefined would replace ApexCharts' own default.
        ...(horizontal ? { grid: { padding: { right: 30 } } } : {}),
        dataLabels: {
          enabled: showDataLabels ?? !stacked,
          // Dark text on stacked segments: the white default is hard to read on the pale colours
          ...(stacked ? { style: { colors: ['#3b3b3b'] } } : {}),
          // On a pale pill (ApexCharts fills it with the style colour and draws the text in the
          // foreColor), so that a label stays readable over a hatched block. Only that series has a
          // white pill: the pill of the other series is transparent.
          ...(hatchedSeries.length > 0
            ? {
                style: {
                  colors: seriesIndexes.map((index) =>
                    isHatched(index) ? '#ffffff' : 'transparent'
                  ),
                },
                background: {
                  enabled: true,
                  foreColor: '#3b3b3b',
                  opacity: 0.85,
                  borderWidth: 0,
                  borderRadius: 3,
                  padding: 3,
                },
              }
            : {}),
          // Outside the bar: above a column, after a horizontal bar
          ...(labelsOutside
            ? horizontal
              ? { textAnchor: 'start' as const, offsetX: 6, style: { colors: ['#615d67'] } }
              : { offsetY: -22, style: { colors: ['#615d67'] } }
            : {}),
          ...(labelFormatter || valueFormatter
            ? {
                formatter: (value: number, opts: any) => {
                  const actual = valueOf(opts?.seriesIndex, opts?.dataPointIndex);
                  return labelFormatter
                    ? labelFormatter(actual, opts.dataPointIndex, opts.seriesIndex)
                    : valueFormatter
                    ? valueFormatter(actual)
                    : String(value);
                },
              }
            : {}),
        },
        // On a horizontal chart the x axis is the count axis; on a column chart it holds the categories
        xaxis: {
          categories,
          ...(horizontal ? countScale : {}),
          // The ranges below are for amount charts: countScale is empty there
          // The widest of the ranges that apply, so that none of them is cut short (the target line
          // must stay on the axis next to the labels and totals after the bars)
          ...(outsideMax || totalMax || targetMax
            ? { max: Math.max(outsideMax ?? 0, totalMax ?? 0, targetMax ?? 0), min: 0 }
            : {}),
          ...(valueTicks ? { tickAmount: valueTicks } : {}),
          labels: {
            rotate: horizontal ? 0 : -45,
            rotateAlways: false,
            // Not on the value axis of a horizontal chart: its numbers must not be cut ("100,...")
            trim: !horizontal,
            formatter: (value: any) =>
              horizontal
                ? stackType === '100%' || valueFormatter
                  ? axisValue(Number(value))
                  : `${Math.round(Number(value))}`
                : shorten(String(value)),
          },
        },
        yaxis: horizontal
          ? {
              labels: {
                // Room for a full wrapped line
                maxWidth: wrapAxisLabels ? WRAPPED_MAX_LABEL_WIDTH : 220,
                formatter: (value: any) => {
                  if (!wrapAxisLabels) return shorten(String(value));
                  const lines = wrapLabel(String(value), axisLabelLineLength);
                  return (lines.length > 1 ? lines : String(value)) as any;
                },
                ...(labelColumnWidth
                  ? {
                      minWidth: labelColumnWidth,
                      style: { fontSize: `${WRAPPED_LABEL_FONT_SIZE}px` },
                    }
                  : {}),
              },
            }
          : { ...countScale, labels: { formatter: (value: number) => axisValue(value) } },
        tooltip: {
          enabled: true,
          x: {
            // Only the point's index is used, so the value is not named
            formatter: (...[, opts]: [number, any]) =>
              fullLabels?.[opts?.dataPointIndex] ?? categories[opts?.dataPointIndex] ?? '',
          },
          ...(tooltipFormatter || valueFormatter
            ? {
                y: {
                  formatter: (value: number, opts: any) =>
                    tooltipFormatter
                      ? tooltipFormatter(value, opts?.dataPointIndex, opts?.seriesIndex)
                      : (valueFormatter as (value: number) => string)(value),
                },
              }
            : {}),
        },
        legend: {
          show: showLegend,
          showForSingleSeries: showLegendForSingleSeries,
          position: 'bottom',
          ...(legendFormatter
            ? {
                formatter: (name: string, opts: any) =>
                  legendFormatter(name, opts?.seriesIndex ?? 0),
              }
            : {}),
        },
      }}
    />
  );

  return wrapTooltip ? <div className="wrap-chart-tooltip">{chart}</div> : chart;
};

export default ApexChart;
