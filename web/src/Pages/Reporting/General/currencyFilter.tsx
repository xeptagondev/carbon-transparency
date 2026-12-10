import { Col, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { ReportCurrency } from '../../../Enums/reportCurrency.enum';

const { Option } = Select;

type Props = {
  value: ReportCurrency;
  onChange: (value: ReportCurrency) => void;
};

const CurrencyFilter = ({ value, onChange }: Props) => {
  const { t } = useTranslation(['report']);

  return (
    <Col xs={24} md={8}>
      <div className="filter-label">{t('general.filterCurrency')}</div>
      <Select style={{ width: '100%' }} value={value} onChange={onChange}>
        {Object.values(ReportCurrency).map((currency) => (
          <Option key={currency} value={currency}>
            {currency}
          </Option>
        ))}
      </Select>
    </Col>
  );
};

export default CurrencyFilter;
