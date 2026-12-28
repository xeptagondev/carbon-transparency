import { Empty } from 'antd';
import Chart from 'react-apexcharts';
import { useChartPrint } from './chartPrintContext';

interface Props {
  id: string;
  labels: string[];
  values: number[];
  noDataText: string;
  /** Text of the centre total label. */
  totalLabel: string;
  /** Show the total in the centre. Off when the slices are not parts of one total. */
  showTotal?: boolean;
  height?: number;
  colors?: string[];
  /** Formats an amount in the legend, the tooltip and the centre. */
  valueFormatter: (value: number) => string;
  /** Write the slice's value on the slice instead of its % (the % stays in the tooltip). */
  valueOnSlices?: boolean;
  /** Formats an amount in the legend, the tooltip and the centre instead of `valueFormatter` (for example with the currency). */
  fullValueFormatter?: (value: number) => string;
  /** Extra lines under a slice's tooltip (HTML: only amounts and translated texts may go in). */
  tooltipDetails?: (sliceIndex: number) => string[];
}

/** A donut with each slice's amount and % in the legend and the total in the centre. */
const ApexDonutChart: React.FC<Props> = ({
  id,
  labels,
  values,
  noDataText,
  totalLabel,
  showTotal = true,
  height = 340,
  colors,
  valueFormatter,
  valueOnSlices = false,
  fullValueFormatter,
  tooltipDetails,
}) => {
  const fullValue = fullValueFormatter ?? valueFormatter;
  const total = values.reduce((sum, value) => sum + value, 0);
  const print = useChartPrint(id, total > 0);

  if (total <= 0) {
    return (
      <div className="empty-chart" style={{ height }}>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={noDataText} />
      </div>
    );
  }

  const percentOf = (value: number) => `${((value / total) * 100).toFixed(1)}%`;

  return (
    <Chart
      type="donut"
      height={height}
      series={values}
      options={{
        chart: {
          id: print.chartId,
          // The keys are left out on screen, so that ApexCharts keeps its own defaults
          ...(print.active
            ? { animations: { enabled: false }, events: { mounted: () => print.onDrawn() } }
            : {}),
        },
        labels,
        colors,
        dataLabels: {
          enabled: true,
          // Only the slice's index is used, so the value is not named
          formatter: (...[, opts]: [number, any]) => {
            const slice = values[opts.seriesIndex] ?? 0;
            return valueOnSlices ? valueFormatter(slice) : percentOf(slice);
          },
        },
        tooltip: {
          y: {
            formatter: (value: number, opts: any) =>
              [
                `${fullValue(value)} (${percentOf(value)})`,
                ...(tooltipDetails?.(opts?.seriesIndex) ?? []),
              ].join('<br/>'),
          },
        },
        plotOptions: {
          pie: {
            donut: {
              labels: {
                show: true,
                name: { show: true },
                value: {
                  show: true,
                  // A full amount with its currency is longer than a short one: smaller, to stay in the ring
                  ...(fullValueFormatter ? { fontSize: '15px' } : {}),
                  formatter: (value: string) => fullValue(Number(value)),
                },
                total: {
                  show: showTotal,
                  label: totalLabel,
                  formatter: () => fullValue(total),
                },
              },
            },
          },
        },
        legend: {
          position: 'bottom',
          formatter: (label: string, opts: any) =>
            `${label}: ${fullValue(values[opts.seriesIndex] ?? 0)} (${percentOf(
              values[opts.seriesIndex] ?? 0
            )})`,
        },
      }}
    />
  );
};

export default ApexDonutChart;
