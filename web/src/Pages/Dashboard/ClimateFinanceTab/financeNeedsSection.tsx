import { Col, Row } from 'antd';
import { useTranslation } from 'react-i18next';
import ApexChart from '../../../Components/Charts/ApexChart/apexChart';
import {
  FinanceNeedsData,
  FinanceNeedsFigures,
} from '../../../Definitions/climateFinanceDashboard.definitions';
import { climateFinanceColors } from '../../../Definitions/dashboard.definitions';
import { formatAmount, formatChartAmount } from '../../../Utils/financeFormat';
import { FinanceCard, OnInfo, sectorLabel } from './financeChartHelpers';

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
  const colors = [
    climateFinanceColors.investmentNeeds,
    climateFinanceColors.supportNeeded,
    climateFinanceColors.receivedAndCommitted,
  ];

  /** The three figures as three series, one value for each category. */
  const clustered = (rows: FinanceNeedsFigures[]) => [
    { name: names.investmentNeeds, data: rows.map((row) => row.investmentNeeds) },
    { name: names.supportNeeded, data: rows.map((row) => row.supportNeeded) },
    { name: names.receivedAndCommitted, data: rows.map((row) => row.receivedAndCommitted) },
  ];

  const note =
    data.actionsWithoutSupportNeeded > 0 ? (
      <>
        {t('dashboard:needsNote', {
          number: data.actionsWithoutSupportNeeded,
          label: t('common:informationNotAvailable'),
        })}
      </>
    ) : undefined;

  const common = {
    noDataText: noData,
    valueFormatter: formatChartAmount,
    tooltipFormatter: (value: number) => formatAmount(value, currency),
  };

  return (
    <Row gutter={30}>
      <Col span={24}>
        <FinanceCard
          title={t('dashboard:needsTotalsTitle', { currency })}
          description={t('dashboard:needsTotalsDescription')}
          onInfo={onInfo}
          note={note}
        >
          <ApexChart
            id="climate_finance_needs_totals"
            categories={[names.investmentNeeds, names.supportNeeded, names.receivedAndCommitted]}
            series={[
              {
                name: currency,
                data: [
                  data.total.investmentNeeds,
                  data.total.supportNeeded,
                  data.total.receivedAndCommitted,
                ],
              },
            ]}
            colors={colors}
            distributed
            showLegend={false}
            labelsOutside
            {...common}
          />
        </FinanceCard>
      </Col>
      <Col xs={24} xl={12}>
        <FinanceCard
          title={t('dashboard:needsBySectorTitle', { currency })}
          description={t('dashboard:needsBySectorDescription')}
          onInfo={onInfo}
          note={note}
        >
          <ApexChart
            id="climate_finance_needs_by_sector"
            categories={data.bySector.map((row) => sectorLabel(t, row.sector))}
            fullLabels={data.bySector.map((row) => sectorLabel(t, row.sector))}
            series={clustered(data.bySector)}
            colors={colors}
            showDataLabels={false}
            {...common}
          />
        </FinanceCard>
      </Col>
      <Col xs={24} xl={12}>
        <FinanceCard
          title={t('dashboard:needsByTypeTitle', { currency })}
          description={t('dashboard:needsByTypeDescription')}
          onInfo={onInfo}
          note={note}
        >
          <ApexChart
            id="climate_finance_needs_by_type"
            categories={data.byType.map((row) => row.type)}
            series={clustered(data.byType)}
            colors={colors}
            showDataLabels={false}
            {...common}
          />
        </FinanceCard>
      </Col>
    </Row>
  );
};

export default FinanceNeedsSection;
