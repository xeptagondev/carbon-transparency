import { Col, Row } from 'antd';
import { useTranslation } from 'react-i18next';
import ApexChart from '../../../Components/Charts/ApexChart/apexChart';
import ApexDonutChart from '../../../Components/Charts/ApexChart/apexDonutChart';
import { FinanceFlowsData } from '../../../Definitions/climateFinanceDashboard.definitions';
import {
  chartColorMappings,
  climateFinanceColors,
} from '../../../Definitions/dashboard.definitions';
import { formatAmount, formatChartAmount } from '../../../Utils/financeFormat';
import { FinanceCard, notEnteredLabel, OnInfo } from './financeChartHelpers';

interface Props {
  data: FinanceFlowsData;
  currency: string;
  onInfo: OnInfo;
}

/** The smallest share of the bar that gets its amount written on it. */
const INSTRUMENT_LABEL_MIN_SHARE = 0.08;

const FinanceFlowsSection: React.FC<Props> = ({ data, currency, onInfo }) => {
  const { t } = useTranslation(['dashboard', 'common']);
  const noData = t('dashboard:noChartDataAvailable');
  const amount = (value: number) => formatAmount(value, currency);
  // The donuts' legend and centre: whole amounts with the chosen currency (not the fixed 2 decimals)
  const donutAmount = (value: number) => `${formatChartAmount(value)} ${currency}`;

  // 1. International support received, committed and needed
  const flows = [
    { label: t('dashboard:seriesReceived'), value: data.international.received },
    { label: t('dashboard:seriesCommitted'), value: data.international.committed },
    { label: t('dashboard:seriesAmountNeeded'), value: data.international.needed },
  ];

  // 2. Amount needed by pipeline status (international and national together)
  const pipeline = data.neededByPipelineStatus;

  // 5. Received by instrument: instruments with nothing received are left out
  const instruments = data.receivedByInstrument.filter((row) => row.amount > 0);
  const instrumentTotal = instruments.reduce((total, row) => total + row.amount, 0);

  return (
    <Row gutter={30}>
      <Col xs={24} xl={12}>
        <FinanceCard
          title={t('dashboard:flowsOverviewTitle')}
          description={t('dashboard:flowsOverviewDescription')}
          onInfo={onInfo}
        >
          <ApexDonutChart
            id="climate_finance_flows_overview"
            labels={flows.map((flow) => flow.label)}
            values={flows.map((flow) => flow.value)}
            colors={[
              climateFinanceColors.received,
              climateFinanceColors.committed,
              climateFinanceColors.needed,
            ]}
            totalLabel={t('dashboard:total')}
            // Needed is a target, not an amount to add to received and committed: no total
            showTotal={false}
            valueFormatter={formatChartAmount}
            fullValueFormatter={donutAmount}
            noDataText={noData}
          />
        </FinanceCard>
      </Col>
      <Col xs={24} xl={12}>
        <FinanceCard
          title={t('dashboard:flowsPipelineTitle')}
          description={t('dashboard:flowsPipelineDescription')}
          onInfo={onInfo}
        >
          <ApexDonutChart
            id="climate_finance_flows_pipeline"
            labels={pipeline.map((row) => notEnteredLabel(t, row.pipelineStatus))}
            values={pipeline.map((row) => row.total)}
            colors={chartColorMappings.sectors}
            totalLabel={t('dashboard:total')}
            valueFormatter={formatChartAmount}
            fullValueFormatter={donutAmount}
            // One short line each (the tooltip shows HTML; only amounts and translated texts go in)
            tooltipDetails={(index) => [
              `${t('dashboard:international')}: ${amount(pipeline[index]?.international ?? 0)}`,
              `${t('dashboard:national')}: ${amount(pipeline[index]?.national ?? 0)}`,
            ]}
            noDataText={noData}
          />
        </FinanceCard>
      </Col>
      <Col xs={24} xl={12}>
        <FinanceCard
          title={t('dashboard:flowsChannelTitle', { currency })}
          description={t('dashboard:flowsChannelDescription')}
          onInfo={onInfo}
        >
          <ApexDonutChart
            id="climate_finance_flows_channel"
            labels={data.receivedAndCommittedByChannel.map((row) =>
              notEnteredLabel(t, row.channel)
            )}
            values={data.receivedAndCommittedByChannel.map((row) => row.amount)}
            colors={chartColorMappings.sectors}
            totalLabel={t('dashboard:total')}
            valueFormatter={formatChartAmount}
            noDataText={noData}
          />
        </FinanceCard>
      </Col>
      <Col xs={24} xl={12}>
        <FinanceCard
          title={t('dashboard:flowsSourceTitle', { currency })}
          description={t('dashboard:flowsSourceDescription')}
          onInfo={onInfo}
          note={t('dashboard:flowsSourceNote')}
        >
          <ApexChart
            id="climate_finance_flows_source"
            horizontal
            wrapAxisLabels
            axisLabelLineLength={32}
            height={Math.max(320, data.bySource.length * 70 + 80)}
            categories={data.bySource.map((row) => row.source)}
            series={[
              {
                name: t('dashboard:seriesReceived'),
                data: data.bySource.map((row) => row.received),
              },
              {
                name: t('dashboard:seriesCommitted'),
                data: data.bySource.map((row) => row.committed),
              },
            ]}
            colors={[climateFinanceColors.received, climateFinanceColors.committed]}
            noDataText={noData}
            labelsOutside
            valueFormatter={formatChartAmount}
            labelFormatter={(value) => (value > 0 ? formatChartAmount(value) : '')}
            tooltipFormatter={(value) => amount(value)}
          />
        </FinanceCard>
      </Col>
      <Col span={24}>
        <FinanceCard
          title={t('dashboard:flowsInstrumentTitle', { currency })}
          description={t('dashboard:flowsInstrumentDescription')}
          onInfo={onInfo}
        >
          <ApexChart
            id="climate_finance_flows_instrument"
            horizontal
            stacked
            showDataLabels
            height={220}
            categories={[t('dashboard:seriesReceived')]}
            series={instruments.map((row) => ({ name: row.instrument, data: [row.amount] }))}
            colors={chartColorMappings.sectors}
            noDataText={noData}
            valueFormatter={formatChartAmount}
            // A piece too narrow for its amount has no label (the tooltip and the legend have it)
            labelFormatter={(value) =>
              instrumentTotal > 0 && value / instrumentTotal >= INSTRUMENT_LABEL_MIN_SHARE
                ? formatChartAmount(value)
                : ''
            }
            tooltipFormatter={(value) => amount(value)}
          />
        </FinanceCard>
      </Col>
    </Row>
  );
};

export default FinanceFlowsSection;
