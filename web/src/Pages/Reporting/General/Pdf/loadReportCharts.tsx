import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FinanceFlowsData,
  FinanceGapsData,
  FinanceNeedsData,
} from '../../../../Definitions/climateFinanceDashboard.definitions';
import { GeneralReportFilter } from '../../../../Definitions/generalReport.definitions';
import { GeneralReport } from '../../../../Enums/report.enum';
import { ReportCurrency } from '../../../../Enums/reportCurrency.enum';
import ClimateActionCharts from '../../../Dashboard/ClimateActionTab/climateActionCharts';
import FinanceFlowsSection from '../../../Dashboard/ClimateFinanceTab/financeFlowsSection';
import FinanceGapsSection from '../../../Dashboard/ClimateFinanceTab/financeGapsSection';
import FinanceNeedsSection from '../../../Dashboard/ClimateFinanceTab/financeNeedsSection';
import DonorSummaryFigures from '../donorSummaryFigures';

type Post = (path: string, data: GeneralReportFilter) => Promise<any>;

type FinanceProps = {
  needs: FinanceNeedsData;
  flows: FinanceFlowsData;
  gaps: FinanceGapsData;
  currency: string;
};

/** The information popups are not used in a PDF. */
const noInfo = () => undefined;

/** The three sections of the Climate finance tab. */
const FinanceCharts = ({ needs, flows, gaps, currency }: FinanceProps) => {
  const { t } = useTranslation(['dashboard']);
  return (
    <>
      <div className="dashboard-section-title">{t('dashboard:sectionNeeds')}</div>
      <FinanceNeedsSection data={needs} currency={currency} onInfo={noInfo} />
      <div className="dashboard-section-title">{t('dashboard:sectionFlows')}</div>
      <FinanceFlowsSection data={flows} currency={currency} onInfo={noInfo} />
      <div className="dashboard-section-title">{t('dashboard:sectionGaps')}</div>
      <FinanceGapsSection data={gaps} currency={currency} onInfo={noInfo} showAllRows />
    </>
  );
};

/** Loads the figures of a report with its filters; returns the dashboard's own charts of them. */
export const loadReportCharts = async (
  report: GeneralReport,
  filter: GeneralReportFilter,
  post: Post
): Promise<ReactElement> => {
  const load = async (chart: string) => (await post(`national/dashboard/${chart}`, filter)).data;
  const currency = (filter.currency as ReportCurrency | undefined) ?? ReportCurrency.USD;

  if (report === GeneralReport.CLIMATE_FINANCE) {
    const [needs, flows, gaps] = await Promise.all([
      load('financeNeeds'),
      load('financeFlows'),
      load('financeGaps'),
    ]);
    return <FinanceCharts needs={needs} flows={flows} gaps={gaps} currency={currency} />;
  }
  if (report === GeneralReport.CLIMATE_ACTION) {
    const [overview, kpiProgress] = await Promise.all([load('overview'), load('kpiProgress')]);
    return (
      <ClimateActionCharts data={overview} kpiData={kpiProgress} onInfo={noInfo} showAllRows />
    );
  }
  return (
    <DonorSummaryFigures data={await load('donorSummary')} currency={currency} onInfo={noInfo} />
  );
};
