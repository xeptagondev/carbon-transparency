import { Form, Input, Row, Col, Card, Select } from 'antd';
import { useMemo } from 'react';
import './kpiStyles.scss';
import { KpiDetailsRow } from './kpiDetailsRow';
import { KpiAdditionalInfoRow } from './kpiAdditionalInfoRow';
import { KpiNameOtherRow } from './kpiNameOtherRow';
import { otherLast } from '../../Utils/otherSpecify';
import { CreatedKpiData } from '../../Definitions/kpiDefinitions';
import { DeleteOutlined } from '@ant-design/icons';
import { useReferenceOptions } from '../../Utils/useReferenceOptions';
import { useTwoDecimalsRule } from '../../Utils/useTwoDecimalsRule';
import { ReferenceDataList } from '../../Enums/referenceData.enum';

const { Option } = Select;

interface Props {
  index: number;
  form: any;
  rules: any;
  kpi: CreatedKpiData;
  headerNames: string[];
  isFromActivity: boolean;
  // a KPI the activity owns: definition and achieved value both editable (TRAN-275)
  activityOwned?: boolean;
  updateKPI?: (index: number, property: any, value: string, inWhich: 'created' | 'new') => void;
  removeKPI?: (kpiId: number, inWhich: 'created' | 'new') => void;
}

export const EditKpi: React.FC<Props> = ({
  rules,
  index,
  headerNames,
  kpi,
  updateKPI,
  removeKPI,
  isFromActivity,
  activityOwned = false,
}) => {
  const kpiNameOptions = useReferenceOptions(isFromActivity ? '' : ReferenceDataList.KPI_NAME);
  const twoDecimals = useTwoDecimalsRule();

  const nameSelectOptions = useMemo(() => {
    const options = kpiNameOptions.map((option) => ({
      value: option.value,
      label: option.label,
    }));
    if (kpi?.name && !options.some((option) => option.value === kpi.name)) {
      options.push({ value: kpi.name, label: kpi.name });
    }
    return otherLast(options);
  }, [kpiNameOptions, kpi?.name]);

  return (
    <div className="kpi-item">
      <Row key={index} gutter={30} className="kpi-grid">
        <Col span={12}>
          <Row gutter={30}>
            <Col span={12}>
              <Form.Item
                label={<label className="form-item-header">{headerNames[0]}</label>}
                name={`kpi_name_${index}`}
                rules={isFromActivity ? [] : rules}
                initialValue={kpi?.name}
              >
                {isFromActivity ? (
                  <Input className="form-input-box" disabled={true} />
                ) : (
                  <Select
                    showSearch
                    optionFilterProp="children"
                    size="large"
                    allowClear
                    onChange={(value: string) => {
                      if (updateKPI) {
                        updateKPI(index, 'name', value, 'created');
                      }
                    }}
                  >
                    {nameSelectOptions.map((option) => (
                      <Option key={option.value} value={option.value}>
                        {option.label}
                      </Option>
                    ))}
                  </Select>
                )}
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={<label className="form-item-header">{headerNames[1]}</label>}
                name={`kpi_unit_${index}`}
                rules={isFromActivity ? [] : rules}
                initialValue={kpi?.unit}
              >
                <Input
                  className="form-input-box"
                  onChange={(e) => {
                    if (updateKPI) {
                      updateKPI(index, 'unit', e.target.value, 'created');
                    }
                  }}
                  disabled={isFromActivity}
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
                initialValue={kpi?.achieved}
                // optional: an activity may give additional information without a value (TRAN-275)
                rules={!isFromActivity && !activityOwned ? [] : [twoDecimals]}
              >
                <Input
                  type="number"
                  min={0}
                  step="any"
                  className="form-input-box"
                  onChange={(e) => {
                    if (updateKPI) {
                      updateKPI(index, 'achieved', e.target.value, 'created');
                    }
                  }}
                  disabled={!isFromActivity && !activityOwned}
                />
              </Form.Item>
            </Col>
            <Col span={11}>
              <Form.Item
                label={<label className="form-item-header">{headerNames[3]}</label>}
                name={`kpi_exp_${index}`}
                rules={isFromActivity ? [] : [...rules, twoDecimals]}
                initialValue={kpi?.expected}
              >
                <Input
                  type="number"
                  min={0}
                  step="any"
                  className="form-input-box"
                  onChange={(e) => {
                    if (updateKPI) {
                      updateKPI(index, 'expected', e.target.value, 'created');
                    }
                  }}
                  disabled={isFromActivity}
                />
              </Form.Item>
            </Col>
            {!isFromActivity && (
              <Col span={2}>
                <Card className="delete-card">
                  <DeleteOutlined
                    style={{ cursor: 'pointer', color: '#3A3541', opacity: 0.8 }}
                    onClick={() => {
                      if (removeKPI) {
                        removeKPI(index, 'created');
                      }
                    }}
                  />
                </Card>
              </Col>
            )}
          </Row>
        </Col>
      </Row>
      <KpiNameOtherRow
        index={index}
        nameOther={kpi?.nameOther}
        readOnly={isFromActivity}
        onChange={(value) => updateKPI?.(index, 'nameOther', value, 'created')}
      />
      <KpiDetailsRow
        index={index}
        kpi={kpi}
        readOnly={isFromActivity}
        required={!isFromActivity}
        onChange={(property, value) => updateKPI?.(index, property, value, 'created')}
      />
      {(isFromActivity || activityOwned) && (
        <KpiAdditionalInfoRow
          index={index}
          additionalInfo={kpi?.additionalInfo}
          readOnly={false}
          onChange={(value) => updateKPI?.(index, 'additionalInfo', value, 'created')}
        />
      )}
    </div>
  );
};
