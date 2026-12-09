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
  /** Wrap a long tooltip title onto several lines instead of running past the card. */
  wrapTooltip?: boolean;
}

const SHORT_LABEL_LENGTH = 22;

const shorten = (label: string) =>
  label.length > SHORT_LABEL_LENGTH ? `${label.slice(0, SHORT_LABEL_LENGTH)}...` : label;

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
  wrapTooltip = false,
}) => {
  const hasData = categories.length > 0 && series.some((s) => s.data.some((value) => value > 0));

  // The tallest bar (a stacked bar is the sum of its parts) sets the end of the count axis.
  let largest = 0;
  for (let index = 0; index < categories.length; index++) {
    const barValues = series.map((entry) => entry.data[index] ?? 0);
    largest = Math.max(
      largest,
      stacked ? barValues.reduce((sum, value) => sum + value, 0) : Math.max(0, ...barValues)
    );
  }
  const { max: axisMax, ticks: axisTicks } = countAxis(largest);
  const countScale = { min: 0, max: axisMax, tickAmount: axisTicks, decimalsInFloat: 0 };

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
      height={height}
      series={series}
      options={{
        chart: {
          id,
          stacked,
          toolbar: { show: false },
          events: {
            mounted: (chartContext: any) =>
              addAxisLabelTitles(chartContext, fullLabels ?? categories),
            updated: (chartContext: any) =>
              addAxisLabelTitles(chartContext, fullLabels ?? categories),
          },
        },
        colors,
        plotOptions: {
          bar: { horizontal, distributed, borderRadius: 2, columnWidth: '55%' },
        },
        dataLabels: { enabled: !stacked },
        // On a horizontal chart the x axis is the count axis; on a column chart it holds the categories
        xaxis: {
          categories,
          ...(horizontal ? countScale : {}),
          labels: {
            rotate: horizontal ? 0 : -45,
            rotateAlways: false,
            trim: true,
            formatter: (value: any) =>
              horizontal ? `${Math.round(Number(value))}` : shorten(String(value)),
          },
        },
        yaxis: horizontal
          ? {
              labels: {
                maxWidth: 220,
                formatter: (value: any) => shorten(String(value)),
              },
            }
          : { ...countScale, labels: { formatter: (value: number) => `${Math.round(value)}` } },
        tooltip: {
          enabled: true,
          x: {
            // Only the point's index is used, so the value is not named
            formatter: (...[, opts]: [number, any]) =>
              fullLabels?.[opts?.dataPointIndex] ?? categories[opts?.dataPointIndex] ?? '',
          },
        },
        legend: { show: showLegend, position: 'bottom' },
      }}
    />
  );

  return wrapTooltip ? <div className="wrap-chart-tooltip">{chart}</div> : chart;
};

export default ApexChart;
