import { useEffect, useMemo, useState } from 'react';
import { Col, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { useConnection } from '../../../Context/ConnectionContext/connectionContext';
import { ReferenceDataList } from '../../../Enums/referenceData.enum';
import { GeneralReport } from '../../../Enums/report.enum';
import { ReportCurrency } from '../../../Enums/reportCurrency.enum';
import { mergeDonorOptions } from '../../../Utils/donorOptions';
import { displayErrorMessage } from '../../../Utils/errorMessageHandler';
import { useReferenceOptions } from '../../../Utils/useReferenceOptions';
import CurrencyFilter from './currencyFilter';
import DonorSummaryCharts from './donorSummaryCharts';
import GeneralReportCard from './generalReportCard';

const { Option } = Select;

/** Mounted only for users without a sector restriction: the API refuses the others. */
const DonorReportCard = () => {
  // The other namespaces are for the charts: loaded here, choosing a source does not reload the page
  const { t } = useTranslation(['report', 'dashboard', 'common', 'formHeader']);
  const { get } = useConnection();

  const [source, setSource] = useState<string>();
  const [currency, setCurrency] = useState<ReportCurrency>(ReportCurrency.USD);
  const [recordedSources, setRecordedSources] = useState<string[]>([]);
  const listedSources = useReferenceOptions(ReferenceDataList.INTERNATIONAL_SOURCE);

  const sourceOptions = useMemo(
    () => mergeDonorOptions(listedSources, recordedSources),
    [listedSources, recordedSources]
  );

  const loadRecordedSources = async () => {
    try {
      const response: any = await get('national/generalReports/donorSources');
      setRecordedSources(response.data);
    } catch (error: any) {
      // The active values of the list can still be chosen
      displayErrorMessage(error, t('general.donorSourcesFailed'));
    }
  };

  useEffect(() => {
    loadRecordedSources();
  }, []);

  return (
    <GeneralReportCard
      report={GeneralReport.DONOR}
      title={t('general.donorTitle')}
      description={t('general.donorDescription')}
      filter={{ internationalSource: source, currency }}
      missingFilterHint={source ? undefined : t('general.sourceRequired')}
      footer={source && <DonorSummaryCharts source={source} currency={currency} />}
    >
      <Col xs={24} md={16}>
        <div className="filter-label">
          {t('general.filterInternationalSource')}
          <span className="required-mark"> *</span>
        </div>
        <Select
          showSearch
          allowClear
          optionFilterProp="children"
          style={{ width: '100%' }}
          placeholder={t('general.selectInternationalSource')}
          value={source}
          onChange={(value) => setSource(value)}
        >
          {sourceOptions.map((option) => (
            <Option key={option.value} value={option.value}>
              {option.label}
            </Option>
          ))}
        </Select>
      </Col>
      <CurrencyFilter value={currency} onChange={setCurrency} />
    </GeneralReportCard>
  );
};

export default DonorReportCard;
