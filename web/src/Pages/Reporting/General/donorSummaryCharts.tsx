import { useEffect, useRef, useState } from 'react';
import { Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import ChartInformation from '../../../Components/Popups/chartInformation';
import { useConnection } from '../../../Context/ConnectionContext/connectionContext';
import { DonorSummaryData } from '../../../Definitions/donorSummary.definitions';
import { ReportCurrency } from '../../../Enums/reportCurrency.enum';
import { displayErrorMessage } from '../../../Utils/errorMessageHandler';
import DonorSummaryFigures from './donorSummaryFigures';

type Props = {
  source: string;
  currency: ReportCurrency;
};

/** The figures, with the currency their amounts are in. */
type LoadedSummary = { data: DonorSummaryData; currency: ReportCurrency };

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

  return (
    <div className="donor-summary-charts">
      <ChartInformation open={openChartInfo} setOpen={setOpenChartInfo} content={chartContent} />
      <Spin spinning={loading}>
        {summary ? (
          <DonorSummaryFigures data={summary.data} currency={summary.currency} onInfo={showInfo} />
        ) : (
          <div className="donor-summary-placeholder" />
        )}
      </Spin>
    </div>
  );
};

export default DonorSummaryCharts;
