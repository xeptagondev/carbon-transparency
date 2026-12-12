import { Col, Row } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import { ApexSeries, NOT_ENTERED } from '../../../Definitions/climateActionDashboard.definitions';
import { GapFigures } from '../../../Definitions/climateFinanceDashboard.definitions';
import {
  chartColorMappings,
  climateFinanceColors,
} from '../../../Definitions/dashboard.definitions';
import { ActionType } from '../../../Enums/action.enum';
import { Sector } from '../../../Enums/sector.enum';
import {
  formatAmount,
  formatChartAmount,
  formatPercent,
  percentOfTotal,
} from '../../../Utils/financeFormat';

/** Opens the information popup of a chart. */
export type OnInfo = (title: string, description: string) => void;

interface CardProps {
  title: string;
  description: string;
  onInfo: OnInfo;
  /** A note under the chart (what is left out, what is counted twice…). */
  note?: React.ReactNode;
  /** An extra class on the card (to style one kind of card). */
  className?: string;
  children: React.ReactNode;
}

/** A chart card with the title and the information popup, as on the other dashboard tabs. */
export const FinanceCard: React.FC<CardProps> = ({
  title,
  description,
  onInfo,
  note,
  className,
  children,
}) => (
  <div className={className ? `chart-section-card ${className}` : 'chart-section-card'}>
    <div className="chart-title">
      <Row gutter={30}>
        <Col span={22}>{title}</Col>
        <Col span={2}>
          <InfoCircleOutlined onClick={() => onInfo(title, description)} />
        </Col>
      </Row>
    </div>
    {children}
    {note && <div className="chart-note">{note}</div>}
  </div>
);

export const sectorLabel = (t: any, sector: string | null | undefined) =>
  !sector || sector === NOT_ENTERED ? t('dashboard:sectorNotEntered') : sector;

export const notEnteredLabel = (t: any, value: string) =>
  value === NOT_ENTERED ? t('dashboard:notEntered') : value;

const NO_SECTOR_COLOUR = '#B0B7C3';

/** A sector keeps its colour on every chart and filter: the colour of its place in the sector list. */
export const sectorColour = (sector: string | null | undefined): string => {
  const index = Object.values(Sector).indexOf(sector as Sector);
  return index < 0
    ? NO_SECTOR_COLOUR
    : chartColorMappings.sectors[index % chartColorMappings.sectors.length];
};

/** A type of support keeps its colour: the colour of its place in the type list. */
export const typeColour = (type: string): string => {
  const index = Object.values(ActionType).indexOf(type as ActionType);
  return index < 0
    ? NO_SECTOR_COLOUR
    : chartColorMappings.sectors[index % chartColorMappings.sectors.length];
};

const sumAt = (series: ApexSeries[], dataPointIndex: number) =>
  series.reduce((total, entry) => total + (entry.data[dataPointIndex] ?? 0), 0);

/**
 * Labels and tooltip of a 100% stacked bar: each segment's share of its bar, with the amount in the
 * tooltip (and in the label too when `labelWithAmount`).
 */
export const shareFormatters = (
  series: ApexSeries[],
  currency: string,
  labelWithAmount = false
) => {
  const shareOf = (value: number, dataPointIndex: number) =>
    percentOfTotal(value, sumAt(series, dataPointIndex));
  // A label is left out of a segment too narrow for it (the tooltip still shows it).
  const minShare = labelWithAmount ? 15 : 5;
  return {
    labelFormatter: (value: number, dataPointIndex: number) => {
      const share = shareOf(value, dataPointIndex);
      if (!(value > 0) || share === null || share < minShare) return '';
      return labelWithAmount
        ? `${formatChartAmount(value)} (${formatPercent(share)})`
        : formatPercent(share);
    },
    tooltipFormatter: (value: number, dataPointIndex: number) =>
      `${formatAmount(value, currency)} (${formatPercent(shareOf(value, dataPointIndex))})`,
  };
};

/**
 * The segments of a gap bar: received, committed, pipeline and gap. Per action they add up to the
 * support needed plus any amount above the need (that amount stays inside received, committed and
 * pipeline), and the bar is that whole sum, so it adds up to 100% without a segment of its own.
 */
export const gapSeries = (
  rows: GapFigures[],
  names: {
    received: string;
    committed: string;
    needed: string;
    gap: string;
  }
): { series: ApexSeries[]; colors: string[] } => {
  const series: ApexSeries[] = [
    { name: names.received, data: rows.map((row) => row.received) },
    { name: names.committed, data: rows.map((row) => row.committed) },
    { name: names.needed, data: rows.map((row) => row.needed) },
    { name: names.gap, data: rows.map((row) => row.gap) },
  ];
  const colors = [
    climateFinanceColors.received,
    climateFinanceColors.committed,
    climateFinanceColors.needed,
    climateFinanceColors.gap,
  ];
  return { series, colors };
};
