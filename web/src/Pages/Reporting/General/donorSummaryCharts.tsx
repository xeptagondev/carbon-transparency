import { useEffect, useRef, useState } from 'react';
import { Col, Row, Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import ApexChart from '../../../Components/Charts/ApexChart/apexChart';
import ChartInformation from '../../../Components/Popups/chartInformation';
import { useConnection } from '../../../Context/ConnectionContext/connectionContext';
import { NOT_LINKED } from '../../../Definitions/climateActionDashboard.definitions';
import {
  climateActionColors,
  climateFinanceColors,
  kpiProgressColors,
} from '../../../Definitions/dashboard.definitions';
import { DonorSummaryData } from '../../../Definitions/donorSummary.definitions';
import { ActivityStatus } from '../../../Enums/activity.enum';
import { ReportCurrency } from '../../../Enums/reportCurrency.enum';
import {
  activityStatusSeries,
  amountLabel,
  amountWithPercentLabel,
  countLabel,
  kpiProgressSeries,
} from '../../../Utils/donorSummaryCharts';
import { displayErrorMessage } from '../../../Utils/errorMessageHandler';
import { formatAmount, formatChartAmount } from '../../../Utils/financeFormat';
import {
  FinanceCard as ChartCard,
  notEnteredLabel,
  sectorLabel,
} from '../../Dashboard/ClimateFinanceTab/financeChartHelpers';

type Props = {
  source: string;
  currency: ReportCurrency;
};

/** The figures, with the currency their amounts are in. */
type LoadedSummary = { data: DonorSummaryData; currency: ReportCurrency };

/** Most characters on a line of a label in a chart that takes half of the width. */
const HALF_WIDTH_LINE_LENGTH = 32;

/** Height of a chart with a horizontal bar (or group of bars) for each category. */
const barChartHeight = (categories: number) => Math.max(320, categories * 40 + 80);

/** The six charts of the Donor report's summary, for one international source (TRAN-291). */
const DonorSummaryCharts = ({ source, currency }: Props) => {
  const { t } = useTranslation(['report', 'dashboard', 'common', 'formHeader']);
  const { post } = useConnection();

  const [summary, setSummary] = useState<LoadedSummary>();
  const [loading, setLoading] = useState<boolean>(true);
  const [openChartInfo, setOpenChartInfo] = useState<boolean>(false);
  const [chartContent, setChartContent] = useState<{ title: string; body: string }>();

  // Only the newest request may update the charts, so a slow answer cannot replace a newer one.
  const requestCounter = useRef<number>(0);

  const loadData = async () => {
    const requestId = ++requestCounter.current;
    setLoading(true);
    try {
      const response: any = await post('national/dashboard/donorSummary', {
        internationalSource: source,
        currency,
      });
      if (requestId === requestCounter.current) {
        setSummary({ data: response.data, currency });
      }
    } catch (error: any) {
      if (requestId === requestCounter.current) {
        // Figures of the previous source or currency must not stay under the new choice
        setSummary(undefined);
        displayErrorMessage(error, t('general.donorSummary.loadFailed'));
      }
    } finally {
      if (requestId === requestCounter.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      // The source was cleared or changed: the answer is no longer wanted
      requestCounter.current++;
    };
  }, [source, currency]);

  const showInfo = (title: string, body: string) => {
    setChartContent({ title, body });
    setOpenChartInfo(true);
  };

  const renderCharts = ({ data, currency: shownCurrency }: LoadedSummary) => {
    const { activities, finance, byMeansOfImplementation: means, kpiProgress } = data;
    const pipeline = finance.neededByPipelineStatus;
    const meansLabels = means.map((row) => notEnteredLabel(t, row.meansOfImplementation));
    const noData = t('dashboard:noChartDataAvailable');
    const activitiesLabel = t('dashboard:activities');
    const amount = (value: number) => formatAmount(value, shownCurrency);
    const card = (chart: string) => ({
      title: t(`general.donorSummary.${chart}Title`, { currency: shownCurrency }),
      description: t(`general.donorSummary.${chart}Description`),
      onInfo: showInfo,
    });

    const byStatus = activityStatusSeries(
      activities.bySector.map((row) => row.byStatus),
      (status) =>
        status === ActivityStatus.INFORMATION_NOT_AVAILABLE
          ? t('common:informationNotAvailable')
          : status
    );

    return (
      <>
        <div className="donor-summary-section">{t('general.donorSummary.sectionActivities')}</div>
        <Row gutter={20}>
          {/* 1. Activities by sector, stacked by Activity status */}
          <Col span={24}>
            <ChartCard {...card('bySector')}>
              <ApexChart
                id="donor_summary_by_sector"
                horizontal
                stacked
                wrapAxisLabels
                showDataLabels
                height={barChartHeight(activities.bySector.length)}
                categories={activities.bySector.map((row) => sectorLabel(t, row.sector))}
                series={byStatus.series}
                colors={byStatus.colors}
                labelFormatter={countLabel}
                noDataText={noData}
              />
            </ChartCard>
          </Col>

          {/* 2. Activities by type of support */}
          <Col span={24}>
            <ChartCard {...card('byType')}>
              <ApexChart
                id="donor_summary_by_type"
                horizontal
                wrapAxisLabels
                height={barChartHeight(activities.byType.length)}
                categories={activities.byType.map((row) =>
                  row.type === NOT_LINKED ? t('dashboard:activityWithoutAction') : row.type
                )}
                series={[
                  { name: activitiesLabel, data: activities.byType.map((row) => row.activities) },
                ]}
                colors={[climateActionColors.activities]}
                showLegend={false}
                labelFormatter={countLabel}
                noDataText={noData}
              />
            </ChartCard>
          </Col>
        </Row>

        <div className="donor-summary-section">{t('general.donorSummary.sectionFinance')}</div>
        <Row gutter={20}>
          {/* 3. Amount received, committed and needed */}
          <Col xs={24} xl={10}>
            <ChartCard {...card('finance')}>
              <ApexChart
                id="donor_summary_finance"
                horizontal
                wrapAxisLabels
                labelsOutside
                categories={[shownCurrency]}
                series={[
                  { name: t('dashboard:seriesReceived'), data: [finance.received] },
                  { name: t('dashboard:seriesCommitted'), data: [finance.committed] },
                  { name: t('dashboard:seriesAmountNeeded'), data: [finance.needed] },
                ]}
                colors={[
                  climateFinanceColors.received,
                  climateFinanceColors.committed,
                  climateFinanceColors.needed,
                ]}
                valueFormatter={formatChartAmount}
                labelFormatter={amountLabel}
                tooltipFormatter={amount}
                noDataText={noData}
              />
            </ChartCard>
          </Col>

          {/* 4. Amount needed by pipeline status, in value and % */}
          <Col xs={24} xl={14}>
            <ChartCard {...card('pipeline')}>
              <ApexChart
                id="donor_summary_pipeline"
                horizontal
                wrapAxisLabels
                axisLabelLineLength={HALF_WIDTH_LINE_LENGTH}
                height={barChartHeight(pipeline.length)}
                labelsOutside
                categories={pipeline.map((row) => notEnteredLabel(t, row.pipelineStatus))}
                series={[
                  {
                    name: t('dashboard:seriesAmountNeeded'),
                    data: pipeline.map((row) => row.amount),
                  },
                ]}
                colors={[climateFinanceColors.needed]}
                showLegend={false}
                valueFormatter={formatChartAmount}
                labelFormatter={(value, index) =>
                  amountWithPercentLabel(value, pipeline[index]?.percent)
                }
                tooltipFormatter={amount}
                noDataText={noData}
              />
            </ChartCard>
          </Col>
        </Row>

        <div className="donor-summary-section">{t('general.donorSummary.sectionMeans')}</div>
        <Row gutter={20}>
          {/* 5. Number of activities and amount received by means of implementation */}
          <Col span={24}>
            <ChartCard {...card('means')}>
              {/* A count and an amount have different scales: a chart for each, with the same rows */}
              <Row gutter={20}>
                <Col xs={24} xl={12}>
                  <ApexChart
                    id="donor_summary_means_activities"
                    horizontal
                    wrapAxisLabels
                    axisLabelLineLength={HALF_WIDTH_LINE_LENGTH}
                    height={barChartHeight(means.length)}
                    categories={meansLabels}
                    series={[{ name: activitiesLabel, data: means.map((row) => row.activities) }]}
                    colors={[climateActionColors.activities]}
                    showLegendForSingleSeries
                    labelFormatter={countLabel}
                    noDataText={noData}
                  />
                </Col>
                <Col xs={24} xl={12}>
                  <ApexChart
                    id="donor_summary_means_received"
                    horizontal
                    wrapAxisLabels
                    labelsOutside
                    axisLabelLineLength={HALF_WIDTH_LINE_LENGTH}
                    height={barChartHeight(means.length)}
                    categories={meansLabels}
                    series={[
                      {
                        name: `${t('dashboard:seriesReceived')} (${shownCurrency})`,
                        data: means.map((row) => row.received),
                      },
                    ]}
                    colors={[climateFinanceColors.received]}
                    showLegendForSingleSeries
                    valueFormatter={formatChartAmount}
                    labelFormatter={amountLabel}
                    tooltipFormatter={amount}
                    noDataText={noData}
                  />
                </Col>
              </Row>
            </ChartCard>
          </Col>
        </Row>

        <div className="donor-summary-section">{t('dashboard:sectionKpiProgress')}</div>
        <Row gutter={20}>
          {/* 6. KPI progress by type of KPI: the activities' own KPIs only */}
          <Col span={24}>
            <ChartCard
              {...card('kpi')}
              note={
                kpiProgress.activitiesWithoutKpis > 0
                  ? t('general.donorSummary.kpiNote', { count: kpiProgress.activitiesWithoutKpis })
                  : undefined
              }
            >
              <ApexChart
                id="donor_summary_kpi_by_type"
                horizontal
                stacked
                wrapAxisLabels
                showDataLabels
                categories={kpiProgress.byKpiType.map((row) =>
                  t(`formHeader:kpiType${row.kpiType}`)
                )}
                series={kpiProgressSeries(kpiProgress.byKpiType, {
                  targetMet: t('dashboard:kpiTargetMet'),
                  underway: t('dashboard:kpiUnderway'),
                  noProgress: t('dashboard:kpiNoProgress'),
                })}
                colors={kpiProgressColors}
                labelFormatter={countLabel}
                noDataText={noData}
              />
            </ChartCard>
          </Col>
        </Row>
      </>
    );
  };

  return (
    <div className="donor-summary-charts">
      <ChartInformation open={openChartInfo} setOpen={setOpenChartInfo} content={chartContent} />
      <Spin spinning={loading}>
        {summary ? renderCharts(summary) : <div className="donor-summary-placeholder" />}
      </Spin>
    </div>
  );
};

export default DonorSummaryCharts;
