import { Empty } from 'antd';
import Chart from 'react-apexcharts';
import { ApexSeries } from '../../../Definitions/climateActionDashboard.definitions';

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
  /** Stack every bar to 100% (the axis then shows percentages). */
  stackType?: '100%';
  /** Formats the value axis; also the bar labels and tooltip unless they have their own formatter. */
  valueFormatter?: (value: number) => string;
  /** Text of a bar's label; an empty text hides it. */
  labelFormatter?: (value: number, seriesIndex: number, dataPointIndex: number) => string;
  /** Text of the tooltip line of a bar. */
  tooltipFormatter?: (value: number, seriesIndex: number, dataPointIndex: number) => string;
  /** Bar labels; on by default except on stacked charts. */
  showDataLabels?: boolean;
  /** Column charts: the label above the bar instead of inside it (for narrow or short bars). */
  labelsOutside?: boolean;
  /** Text of a legend entry (for example with the series' amount and share). */
  legendFormatter?: (seriesName: string, seriesIndex: number) => string;
}

const SHORT_LABEL_LENGTH = 22;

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
  stackType,
  valueFormatter,
  labelFormatter,
  tooltipFormatter,
  showDataLabels,
  labelsOutside = false,
  legendFormatter,
}) => {
  const hasData = categories.length > 0 && series.some((s) => s.data.some((value) => value > 0));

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
  const largest = Math.max(0, ...series.flatMap((entry) => entry.data));
  const outsideMax =
    labelsOutside && horizontal && largest > 0
      ? niceAxisMax(largest * 1.3, VALUE_TICKS)
      : undefined;
  // Few ticks on the value axis of a horizontal amount chart, so that its labels do not touch.
  const valueTicks = horizontal && valueFormatter && stackType !== '100%' ? VALUE_TICKS : undefined;
  const valueOf = (seriesIndex: number, dataPointIndex: number) =>
    series[seriesIndex]?.data[dataPointIndex] ?? 0;

  if (!hasData) {
    return (
      <div className="empty-chart" style={{ height }}>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={noDataText} />
      </div>
    );
  }

  return (
    <Chart
      type="bar"
      height={height}
      series={series}
      options={{
        chart: {
          id,
          stacked,
          stackType,
          toolbar: { show: false },
          // The bars must be at their final size when the labels are placed
          ...(labelsOutside && horizontal ? { animations: { enabled: false } } : {}),
          events: {
            mounted: (chartContext: any) => {
              addAxisLabelTitles(chartContext, fullLabels ?? categories);
              if (labelsOutside && horizontal) placeLabelsInsideLongBars(chartContext);
            },
            updated: (chartContext: any) => {
              addAxisLabelTitles(chartContext, fullLabels ?? categories);
              if (labelsOutside && horizontal) placeLabelsInsideLongBars(chartContext);
            },
          },
        },
        colors,
        plotOptions: {
          bar: {
            horizontal,
            distributed,
            borderRadius: 2,
            columnWidth: '55%',
            ...(labelsOutside ? { dataLabels: { position: 'top' } } : {}),
          },
        },
        // Room for the last value on the horizontal axis, which would be cut off at the edge. The key
        // is left out for other charts: an explicit undefined would replace ApexCharts' own default.
        ...(horizontal ? { grid: { padding: { right: 30 } } } : {}),
        dataLabels: {
          enabled: showDataLabels ?? !stacked,
          // Dark text on stacked segments: the white default is hard to read on the pale colours
          ...(stacked ? { style: { colors: ['#3b3b3b'] } } : {}),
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
                    ? labelFormatter(actual, opts.seriesIndex, opts.dataPointIndex)
                    : valueFormatter
                    ? valueFormatter(actual)
                    : String(value);
                },
              }
            : {}),
        },
        xaxis: {
          categories,
          ...(outsideMax ? { max: outsideMax, min: 0 } : {}),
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
                  : value
                : shorten(String(value)),
          },
        },
        yaxis: horizontal
          ? {
              labels: {
                maxWidth: 220,
                formatter: (value: any) => shorten(String(value)),
              },
            }
          : { labels: { formatter: (value: number) => axisValue(value) } },
        tooltip: {
          enabled: true,
          x: {
            formatter: (_value: number, opts: any) =>
              fullLabels?.[opts?.dataPointIndex] ?? categories[opts?.dataPointIndex] ?? '',
          },
          ...(tooltipFormatter || valueFormatter
            ? {
                y: {
                  formatter: (value: number, opts: any) =>
                    tooltipFormatter
                      ? tooltipFormatter(value, opts?.seriesIndex, opts?.dataPointIndex)
                      : (valueFormatter as (value: number) => string)(value),
                },
              }
            : {}),
        },
        legend: {
          show: showLegend,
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
};

export default ApexChart;
