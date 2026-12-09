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
}

const SHORT_LABEL_LENGTH = 22;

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
}) => {
  const hasData = categories.length > 0 && series.some((s) => s.data.some((value) => value > 0));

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
        xaxis: {
          categories,
          labels: {
            rotate: horizontal ? 0 : -45,
            rotateAlways: false,
            trim: true,
            formatter: (value: any) => (horizontal ? value : shorten(String(value))),
          },
        },
        yaxis: horizontal
          ? {
              labels: {
                maxWidth: 220,
                formatter: (value: any) => shorten(String(value)),
              },
            }
          : { labels: { formatter: (value: number) => `${Math.round(value)}` } },
        tooltip: {
          enabled: true,
          x: {
            formatter: (_value: number, opts: any) =>
              fullLabels?.[opts?.dataPointIndex] ?? categories[opts?.dataPointIndex] ?? '',
          },
        },
        legend: { show: showLegend, position: 'bottom' },
      }}
    />
  );
};

export default ApexChart;
