import { useState } from 'react';
import { Col, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { useUserContext } from '../../../Context/UserInformationContext/userInformationContext';
import { GeneralReportFilter } from '../../../Definitions/generalReport.definitions';
import { ActionType } from '../../../Enums/action.enum';
import { GeneralReport } from '../../../Enums/report.enum';
import { ReportCurrency } from '../../../Enums/reportCurrency.enum';
import { getAllowedSectorOptions, isSectorRestricted } from '../../../Utils/sectorAccess';
import CurrencyFilter from './currencyFilter';
import DonorReportCard from './donorReportCard';
import GeneralReportCard from './generalReportCard';
import './generalReportList.scss';

const { Option } = Select;

type SupportFilter = { types: string[]; sectors: string[] };

const noSupportFilter: SupportFilter = { types: [], sectors: [] };

/** An empty choice means "All" and is not sent. */
const toRequest = ({ types, sectors }: SupportFilter): GeneralReportFilter => ({
  types: types.length > 0 ? types : undefined,
  sectors: sectors.length > 0 ? sectors : undefined,
});

type SupportFiltersProps = {
  value: SupportFilter;
  sectorOptions: string[];
  onChange: (value: SupportFilter) => void;
};

const SupportFilters = ({ value, sectorOptions, onChange }: SupportFiltersProps) => {
  const { t } = useTranslation(['report']);

  return (
    <>
      <Col xs={24} md={8}>
        <div className="filter-label">{t('general.filterTypeOfSupport')}</div>
        <Select
          mode="multiple"
          allowClear
          showArrow
          style={{ width: '100%' }}
          placeholder={t('general.filterAll')}
          value={value.types}
          onChange={(types) => onChange({ ...value, types })}
        >
          {Object.values(ActionType).map((type) => (
            <Option key={type} value={type}>
              {type}
            </Option>
          ))}
        </Select>
      </Col>
      <Col xs={24} md={8}>
        <div className="filter-label">{t('general.filterSector')}</div>
        <Select
          mode="multiple"
          allowClear
          showArrow
          style={{ width: '100%' }}
          placeholder={t('general.filterAll')}
          value={value.sectors}
          onChange={(sectors) => onChange({ ...value, sectors })}
        >
          {sectorOptions.map((sector) => (
            <Option key={sector} value={sector}>
              {sector}
            </Option>
          ))}
        </Select>
      </Col>
    </>
  );
};

const GeneralReportList = () => {
  const { t } = useTranslation(['report']);
  const { userInfoState } = useUserContext();

  const [currency, setCurrency] = useState<ReportCurrency>(ReportCurrency.USD);
  const [financeFilter, setFinanceFilter] = useState<SupportFilter>(noSupportFilter);
  const [actionFilter, setActionFilter] = useState<SupportFilter>(noSupportFilter);

  const role = userInfoState?.userRole;
  const sectors = userInfoState?.userSectors;
  const sectorOptions = getAllowedSectorOptions(role, sectors);

  return (
    <div className="content-container general-reports">
      <div className="title-bar">
        <div className="body-title">{t('generalTitle')}</div>
      </div>

      <GeneralReportCard
        report={GeneralReport.CLIMATE_FINANCE}
        title={t('general.climateFinanceTitle')}
        description={t('general.climateFinanceDescription')}
        filter={{ currency, ...toRequest(financeFilter) }}
      >
        <CurrencyFilter value={currency} onChange={setCurrency} />
        <SupportFilters
          value={financeFilter}
          sectorOptions={sectorOptions}
          onChange={setFinanceFilter}
        />
      </GeneralReportCard>

      <GeneralReportCard
        report={GeneralReport.CLIMATE_ACTION}
        title={t('general.climateActionTitle')}
        description={t('general.climateActionDescription')}
        filter={toRequest(actionFilter)}
      >
        <SupportFilters
          value={actionFilter}
          sectorOptions={sectorOptions}
          onChange={setActionFilter}
        />
      </GeneralReportCard>

      {!isSectorRestricted(role, sectors) && <DonorReportCard />}
    </div>
  );
};

export default GeneralReportList;
