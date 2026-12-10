import { Row, Col } from 'antd';
import { useTranslation } from 'react-i18next';
import './kpiStyles.scss';
import OtherSpecify from '../OtherSpecify/otherSpecify';

interface Props {
  index: number;
  nameOther?: string;
  readOnly: boolean;
  onChange?: (value: string) => void;
}

/** "Specify KPI name": shown while the KPI name of the row is "Others" (TRAN-296). */
export const KpiNameOtherRow: React.FC<Props> = ({ index, nameOther, readOnly, onChange }) => {
  const { t } = useTranslation(['formHeader']);

  return (
    <Row gutter={30} className="kpi-other-row">
      <Col span={12}>
        <OtherSpecify
          valueName={`kpi_name_${index}`}
          textName={`kpi_other_${index}`}
          isView={readOnly}
          initialValue={nameOther}
          label={`${t('formHeader:kpiNameOtherHeader')}`}
          requiredMessage={`${t('formHeader:kpiNameOtherRequired')}`}
          onChange={onChange}
        />
      </Col>
    </Row>
  );
};
