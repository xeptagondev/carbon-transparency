import { Col, Row } from 'antd';
import { useTranslation } from 'react-i18next';
import ApexChart from '../../../Components/Charts/ApexChart/apexChart';
import ApexDonutChart from '../../../Components/Charts/ApexChart/apexDonutChart';
import { FinanceFlowsData } from '../../../Definitions/climateFinanceDashboard.definitions';
import {
  chartColorMappings,
  climateFinanceColors,
} from '../../../Definitions/dashboard.definitions';
import {
  formatAmount,
  formatChartAmount,
  formatPercent,
  percentOfTotal,
} from '../../../Utils/financeFormat';
import { FinanceCard, notEnteredLabel, OnInfo, shareFormatters } from './financeChartHelpers';

interface Props {
  data: FinanceFlowsData;
  currency: string;
  onInfo: OnInfo;
}

const FinanceFlowsSection: React.FC<Props> = ({ data, currency, onInfo }) => {
  const { t } = useTranslation(['dashboard', 'common']);
  const noData = t('dashboard:noChartDataAvailable');
  const amount = (value: number) => formatAmount(value, currency);

  // 1. Received, committed and needed: one 100% bar
  const flowSeries = [
    { name: t('dashboard:seriesReceived'), data: [data.international.received] },
    { name: t('dashboard:seriesCommitted'), data: [data.international.committed] },
    { name: t('dashboard:seriesAmountNeeded'), data: [data.international.needed] },
  ];
  // The bar shows each share; the amount and share of each flow are in the legend and the tooltip
  const flowShares = shareFormatters(flowSeries, currency);
  const flowTotal = flowSeries.reduce((total, entry) => total + entry.data[0], 0);
  const flowLegend = (name: string, index: number) =>
    `${name}: ${amount(flowSeries[index]?.data[0] ?? 0)} (${formatPercent(
      percentOfTotal(flowSeries[index]?.data[0] ?? 0, flowTotal)
    )})`;

  // 2. Amount needed by pipeline status (international and national together)
  const pipeline = data.neededByPipelineStatus;

  // 5. Received by instrument: instruments with nothing received are left out
  const instruments = data.receivedByInstrument.filter((row) => row.amount > 0);

  return (
    <Row gutter={30}>
      <Col xs={24} xl={12}>
        <FinanceCard
          title={t('dashboard:flowsOverviewTitle', { currency })}
          description={t('dashboard:flowsOverviewDescription')}
          onInfo={onInfo}
        >
          <ApexChart
            id="climate_finance_flows_overview"
            horizontal
            stacked
            stackType="100%"
            height={220}
            categories={[t('dashboard:internationalSupport')]}
            series={flowSeries}
            colors={[
              climateFinanceColors.received,
              climateFinanceColors.committed,
              climateFinanceColors.needed,
            ]}
            noDataText={noData}
            showDataLabels
            legendFormatter={flowLegend}
            {...flowShares}
          />
        </FinanceCard>
      </Col>
      <Col xs={24} xl={12}>
        <FinanceCard
          title={t('dashboard:flowsPipelineTitle', { currency })}
          description={t('dashboard:flowsPipelineDescription')}
          onInfo={onInfo}
        >
          <ApexChart
            id="climate_finance_flows_pipeline"
            categories={pipeline.map((row) => notEnteredLabel(t, row.pipelineStatus))}
            fullLabels={pipeline.map((row) => notEnteredLabel(t, row.pipelineStatus))}
            series={[
              { name: t('dashboard:seriesAmountNeeded'), data: pipeline.map((row) => row.total) },
            ]}
            colors={[climateFinanceColors.needed]}
            showLegend={false}
            labelsOutside
            noDataText={noData}
            valueFormatter={formatChartAmount}
            labelFormatter={(value, _series, index) =>
              value > 0
                ? `${formatChartAmount(value)} (${formatPercent(pipeline[index]?.percent)})`
                : ''
            }
            // One short line each (the tooltip shows HTML; only amounts and translated texts go in)
            tooltipFormatter={(value, _series, index) =>
              [
                `${amount(value)} (${formatPercent(pipeline[index]?.percent)})`,
                `${t('dashboard:international')}: ${amount(pipeline[index]?.international ?? 0)}`,
                `${t('dashboard:national')}: ${amount(pipeline[index]?.national ?? 0)}`,
              ].join('<br/>')
            }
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
            height={Math.max(320, data.bySource.length * 60 + 80)}
            categories={data.bySource.map((row) => row.source)}
            fullLabels={data.bySource.map((row) => row.source)}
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
            tooltipFormatter={(value) => amount(value)}
          />
        </FinanceCard>
      </Col>
    </Row>
  );
};

export default FinanceFlowsSection;
