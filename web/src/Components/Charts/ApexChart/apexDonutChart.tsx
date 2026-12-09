import { Empty } from 'antd';
import Chart from 'react-apexcharts';

interface Props {
  id: string;
  labels: string[];
  values: number[];
  noDataText: string;
  /** Text of the centre total label. */
  totalLabel: string;
  height?: number;
  colors?: string[];
  /** Formats an amount in the legend, the tooltip and the centre. */
  valueFormatter: (value: number) => string;
  /** Write the slice's value on the slice instead of its % (the % stays in the tooltip). */
  valueOnSlices?: boolean;
}

/** A donut with each slice's amount and % in the legend and the total in the centre. */
const ApexDonutChart: React.FC<Props> = ({
  id,
  labels,
  values,
  noDataText,
  totalLabel,
  height = 340,
  colors,
  valueFormatter,
  valueOnSlices = false,
}) => {
  const total = values.reduce((sum, value) => sum + value, 0);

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
        chart: { id },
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
          y: { formatter: (value: number) => `${valueFormatter(value)} (${percentOf(value)})` },
        },
        plotOptions: {
          pie: {
            donut: {
              labels: {
                show: true,
                name: { show: true },
                value: { show: true, formatter: (value: string) => valueFormatter(Number(value)) },
                total: {
                  show: true,
                  label: totalLabel,
                  formatter: () => valueFormatter(total),
                },
              },
            },
          },
        },
        legend: {
          position: 'bottom',
          formatter: (label: string, opts: any) =>
            `${label}: ${valueFormatter(values[opts.seriesIndex] ?? 0)} (${percentOf(
              values[opts.seriesIndex] ?? 0
            )})`,
        },
      }}
    />
  );
};

export default ApexDonutChart;
