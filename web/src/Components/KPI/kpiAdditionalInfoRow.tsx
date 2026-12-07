import { Form, Input, Row, Col } from 'antd';
import { useTranslation } from 'react-i18next';
import './kpiStyles.scss';
import { ACHIEVEMENT_INFO_MAX_LENGTH } from '../../Enums/kpi.enum';

const { TextArea } = Input;

interface Props {
  index: number;
  additionalInfo?: string;
  readOnly: boolean;
  onChange?: (value: string) => void;
}

/** Third row of a KPI on the activity form: Additional information given with the achieved value. */
export const KpiAdditionalInfoRow: React.FC<Props> = ({
  index,
  additionalInfo,
  readOnly,
  onChange,
}) => {
  const { t } = useTranslation(['formHeader']);

  return (
    <Row gutter={30} className="kpi-info-row">
      <Col span={24}>
        <Form.Item
          label={
            <label className="form-item-header">{t('formHeader:kpiAdditionalInfoHeader')}</label>
          }
          name={`kpi_info_${index}`}
          initialValue={additionalInfo}
        >
          <TextArea
            autoSize={{ minRows: 1, maxRows: 4 }}
            maxLength={ACHIEVEMENT_INFO_MAX_LENGTH}
            disabled={readOnly}
            onChange={(e) => onChange?.(e.target.value)}
          />
        </Form.Item>
      </Col>
    </Row>
  );
};
