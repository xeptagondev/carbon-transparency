import { Col, Row } from 'antd';
import { useTranslation } from 'react-i18next';
import ApexChart from '../../../Components/Charts/ApexChart/apexChart';
import {
  FinanceNeedsData,
  FinanceNeedsFigures,
} from '../../../Definitions/climateFinanceDashboard.definitions';
import { formatChartAmount } from '../../../Utils/financeFormat';
import {
  FinanceCard,
  OnInfo,
  sectorColour,
  sectorLabel,
  shareFormatters,
  typeColour,
} from './financeChartHelpers';

interface Props {
  data: FinanceNeedsData;
  currency: string;
  onInfo: OnInfo;
}

const FinanceNeedsSection: React.FC<Props> = ({ data, currency, onInfo }) => {
  const { t } = useTranslation(['dashboard', 'common']);
  const noData = t('dashboard:noChartDataAvailable');

  const names = {
    investmentNeeds: t('dashboard:seriesInvestmentNeeds'),
    supportNeeded: t('dashboard:seriesSupportNeeded'),
    receivedAndCommitted: t('dashboard:seriesReceivedAndCommitted'),
  };
  const bars = [names.investmentNeeds, names.supportNeeded, names.receivedAndCommitted];

  /**
   * Three bars (the three amounts), each split by sector or type: one series for each sector or
   * type, with one value in each bar. Nothing is stacked across the three amounts, as support
   * needed is part of the investment needs. A sector or type with nothing to show is left out.
   */
  const stackedBars = (rows: { name: string; figures: FinanceNeedsFigures; colour: string }[]) => {
    const used = rows.filter(
      ({ figures }) =>
        figures.investmentNeeds > 0 || figures.supportNeeded > 0 || figures.receivedAndCommitted > 0
    );
    return {
      series: used.map(({ name, figures }) => ({
        name,
        data: [figures.investmentNeeds, figures.supportNeeded, figures.receivedAndCommitted],
      })),
      colors: used.map(({ colour }) => colour),
    };
  };
  const bySector = stackedBars(
    data.bySector.map((row) => ({
      name: sectorLabel(t, row.sector),
      figures: row,
      colour: sectorColour(row.sector),
    }))
  );
  const byType = stackedBars(
    data.byType.map((row) => ({ name: row.type, figures: row, colour: typeColour(row.type) }))
  );

  const note =
    data.actionsWithoutSupportNeeded > 0 ? (
      <>
        {t('dashboard:needsNote', {
          number: data.actionsWithoutSupportNeeded,
          label: t('common:informationNotAvailable'),
        })}
      </>
    ) : undefined;

  // The bar's total after it; each piece's amount and share of its bar in the tooltip
  const stackedChart = (id: string, chart: ReturnType<typeof stackedBars>) => (
    <ApexChart
      id={id}
      horizontal
      stacked
      wrapAxisLabels
      showLegendForSingleSeries
      height={320}
      categories={bars}
      series={chart.series}
      colors={chart.colors}
      showDataLabels={false}
      noDataText={noData}
      valueFormatter={formatChartAmount}
      totalFormatter={formatChartAmount}
      tooltipFormatter={shareFormatters(chart.series, currency).tooltipFormatter}
    />
  );

  return (
    <Row gutter={30}>
      <Col span={24}>
        <FinanceCard
          title={t('dashboard:needsTotalsTitle', { currency })}
          description={t('dashboard:needsTotalsDescription')}
          onInfo={onInfo}
          note={note}
        >
          {stackedChart('climate_finance_needs_by_sector', bySector)}
        </FinanceCard>
      </Col>
      <Col span={24}>
        <FinanceCard
          title={t('dashboard:needsByTypeTitle', { currency })}
          description={t('dashboard:needsByTypeDescription')}
          onInfo={onInfo}
          note={note}
        >
          {stackedChart('climate_finance_needs_by_type', byType)}
        </FinanceCard>
      </Col>
    </Row>
  );
};

export default FinanceNeedsSection;
