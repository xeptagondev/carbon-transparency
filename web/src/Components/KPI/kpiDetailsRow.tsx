import { Form, Input, Row, Col, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import './kpiStyles.scss';
import { KPI_DESCRIPTION_MAX_LENGTH, KpiType } from '../../Enums/kpi.enum';
import { KpiDetails, isValidKpiBaseline } from '../../Utils/kpiDetails';

const { Option } = Select;

interface Props {
  index: number;
  kpi?: KpiDetails;
  readOnly: boolean;
  required: boolean;
  onChange?: (property: keyof KpiDetails, value: any) => void;
}

/** Second row of a KPI: Type of KPI, Baseline value and Target description. */
export const KpiDetailsRow: React.FC<Props> = ({ index, kpi, readOnly, required, onChange }) => {
  const { t } = useTranslation(['formHeader']);

  const typeLabel = (type: KpiType) => t(`formHeader:kpiType${type}`);

  return (
    <Row gutter={30} className="kpi-grid">
      <Col span={12}>
        <Row gutter={30}>
          <Col span={12}>
            {readOnly ? (
              <Form.Item
                label={<label className="form-item-header">{t('formHeader:kpiTypeHeader')}</label>}
              >
                <Input
                  id={`kpi_type_${index}`}
                  className="form-input-box"
                  disabled={true}
                  value={kpi?.kpiType ? typeLabel(kpi.kpiType) : ''}
                />
              </Form.Item>
            ) : (
              <Form.Item
                label={<label className="form-item-header">{t('formHeader:kpiTypeHeader')}</label>}
                name={`kpi_type_${index}`}
                initialValue={kpi?.kpiType}
                rules={
                  required
                    ? [{ required: true, message: `${t('formHeader:kpiTypeRequired')}` }]
                    : []
                }
              >
                <Select
                  size="large"
                  allowClear
                  onChange={(value: KpiType | undefined) => onChange?.('kpiType', value)}
                >
                  {Object.values(KpiType).map((type) => (
                    <Option key={type} value={type}>
                      {typeLabel(type)}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            )}
          </Col>
          <Col span={12}>
            <Form.Item
              label={
                <label className="form-item-header">{t('formHeader:kpiBaselineHeader')}</label>
              }
              name={`kpi_base_${index}`}
              initialValue={kpi?.baseline}
              rules={
                readOnly
                  ? []
                  : [
                      {
                        // eslint-disable-next-line no-unused-vars
                        validator: (_rule: any, value: any) =>
                          isValidKpiBaseline(value)
                            ? Promise.resolve()
                            : Promise.reject(new Error(`${t('formHeader:kpiBaselineInvalid')}`)),
                      },
                    ]
              }
            >
              <Input
                type="number"
                min={0}
                step={0.01}
                className="form-input-box"
                disabled={readOnly}
                onChange={(e) => onChange?.('baseline', e.target.value)}
              />
            </Form.Item>
          </Col>
        </Row>
      </Col>
      <Col span={12}>
        <Row gutter={15}>
          <Col span={22}>
            <Form.Item
              label={
                <label className="form-item-header">
                  {t('formHeader:kpiTargetDescriptionHeader')}
                </label>
              }
              name={`kpi_desc_${index}`}
              initialValue={kpi?.targetDescription}
            >
              <Input
                className="form-input-box"
                maxLength={KPI_DESCRIPTION_MAX_LENGTH}
                disabled={readOnly}
                title={readOnly ? kpi?.targetDescription : undefined}
                onChange={(e) => onChange?.('targetDescription', e.target.value)}
              />
            </Form.Item>
          </Col>
        </Row>
      </Col>
    </Row>
  );
};
