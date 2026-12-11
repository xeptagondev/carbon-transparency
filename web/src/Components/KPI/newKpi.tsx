import { DeleteOutlined } from '@ant-design/icons';
import { Form, Input, Row, Col, Card, Select } from 'antd';
import { useMemo } from 'react';
import './kpiStyles.scss';
import { KpiDetailsRow } from './kpiDetailsRow';
import { KpiAdditionalInfoRow } from './kpiAdditionalInfoRow';
import { KpiNameOtherRow } from './kpiNameOtherRow';
import { otherLast } from '../../Utils/otherSpecify';
import { useReferenceOptions } from '../../Utils/useReferenceOptions';
import { useTwoDecimalsRule } from '../../Utils/useTwoDecimalsRule';
import { ReferenceDataList } from '../../Enums/referenceData.enum';

const { Option } = Select;

interface Props {
  form: any;
  rules: any;
  index: number;
  headerNames: string[];
  updateKPI?: (index: number, property: any, value: string, inWhich: 'created' | 'new') => void;
  removeKPI?: (kpiId: number, inWhich: 'created' | 'new') => void;
  // a new KPI of an activity: the achieved value can be entered too (TRAN-275)
  activityOwned?: boolean;
}

export const NewKpi: React.FC<Props> = ({
  rules,
  index,
  headerNames,
  updateKPI,
  removeKPI,
  activityOwned = false,
}) => {
  const kpiNameOptions = useReferenceOptions(ReferenceDataList.KPI_NAME);
  const twoDecimals = useTwoDecimalsRule();

  const nameSelectOptions = useMemo(
    () => otherLast(kpiNameOptions.map((option) => ({ value: option.value, label: option.label }))),
    [kpiNameOptions]
  );

  return (
    <div className="kpi-item">
      <Row key={index} gutter={30} className="kpi-grid">
        <Col span={12}>
          <Row gutter={30}>
            <Col span={12}>
              <Form.Item
                label={<label className="form-item-header">{headerNames[0]}</label>}
                name={`kpi_name_${index}`}
                rules={rules}
              >
                <Select
                  showSearch
                  optionFilterProp="children"
                  size="large"
                  allowClear
                  onChange={(value: string) => {
                    if (updateKPI) {
                      updateKPI(index, 'name', value, 'new');
                    }
                  }}
                >
                  {nameSelectOptions.map((option) => (
                    <Option key={option.value} value={option.value}>
                      {option.label}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={<label className="form-item-header">{headerNames[1]}</label>}
                name={`kpi_unit_${index}`}
                rules={rules}
              >
                <Input
                  className="form-input-box"
                  onChange={(e) => {
                    if (updateKPI) {
                      updateKPI(index, 'unit', e.target.value, 'new');
                    }
                  }}
                />
              </Form.Item>
            </Col>
          </Row>
        </Col>
        <Col span={12}>
          <Row gutter={15}>
            <Col span={11}>
              <Form.Item
                label={<label className="form-item-header">{headerNames[2]}</label>}
                name={`kpi_ach_${index}`}
                rules={activityOwned ? [twoDecimals] : []}
              >
                <Input
                  type="number"
                  min={0}
                  step="any"
                  className="form-input-box"
                  disabled={!activityOwned}
                  onChange={(e) => updateKPI?.(index, 'achieved', e.target.value, 'new')}
                />
              </Form.Item>
            </Col>
            <Col span={11}>
              <Form.Item
                label={<label className="form-item-header">{headerNames[3]}</label>}
                name={`kpi_exp_${index}`}
                rules={[...rules, twoDecimals]}
              >
                <Input
                  type="number"
                  min={0}
                  step="any"
                  className="form-input-box"
                  onChange={(e) => {
                    if (updateKPI) {
                      updateKPI(index, 'expected', e.target.value, 'new');
                    }
                  }}
                />
              </Form.Item>
            </Col>
            <Col span={2}>
              <Card className="delete-card">
                <DeleteOutlined
                  style={{ cursor: 'pointer', color: '#3A3541', opacity: 0.8 }}
                  onClick={() => {
                    if (removeKPI) {
                      removeKPI(index, 'new');
                    }
                  }}
                />
              </Card>
            </Col>
          </Row>
        </Col>
      </Row>
      <KpiNameOtherRow
        index={index}
        readOnly={false}
        onChange={(value) => updateKPI?.(index, 'nameOther', value, 'new')}
      />
      <KpiDetailsRow
        index={index}
        readOnly={false}
        required={true}
        onChange={(property, value) => updateKPI?.(index, property, value, 'new')}
      />
      {activityOwned && (
        <KpiAdditionalInfoRow
          index={index}
          readOnly={false}
          onChange={(value) => updateKPI?.(index, 'additionalInfo', value, 'new')}
        />
      )}
    </div>
  );
};
