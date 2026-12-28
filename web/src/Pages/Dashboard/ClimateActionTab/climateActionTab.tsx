import { useEffect, useMemo, useRef, useState } from 'react';
import { Col, Row, Select, Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import ChartInformation from '../../../Components/Popups/chartInformation';
import { useConnection } from '../../../Context/ConnectionContext/connectionContext';
import { displayErrorMessage } from '../../../Utils/errorMessageHandler';
import { ActionType } from '../../../Enums/action.enum';
import { useUserContext } from '../../../Context/UserInformationContext/userInformationContext';
import { getDashboardSectorOptions, keepAllowedSectors } from '../../../Utils/sectorAccess';
import {
  KpiProgressData,
  OverviewData,
  OverviewFilter,
} from '../../../Definitions/climateActionDashboard.definitions';
import ClimateActionCharts from './climateActionCharts';

const { Option } = Select;

const ClimateActionTab = () => {
  const { t } = useTranslation(['dashboard', 'common', 'actionList', 'columnHeader', 'formHeader']);
  const { post } = useConnection();
  const { userInfoState } = useUserContext();
  const [types, setTypes] = useState<string[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  // A sector-restricted user can only choose their own sectors (the server shows no others), and
  // while Mitigation is the only type of support chosen only the mitigation sectors can be chosen
  const sectorOptions = getDashboardSectorOptions(
    userInfoState?.userRole,
    userInfoState?.userSectors,
    types
  );
  // The sectors the user chose stay as chosen. The filter applies and shows only those that the types
  // allow, so the same types give the same charts whatever the order of the clicks.
  const appliedSectors = useMemo(
    () => keepAllowedSectors(sectors, userInfoState?.userRole, userInfoState?.userSectors, types),
    [sectors, userInfoState?.userRole, userInfoState?.userSectors, types]
  );
  const notAppliedSectors = sectors.filter((sector) => !appliedSectors.includes(sector));
  const [data, setData] = useState<OverviewData>();
  const [kpiData, setKpiData] = useState<KpiProgressData>();
  const [loading, setLoading] = useState<boolean>(true);

  const [openChartInfo, setOpenChartInfo] = useState<boolean>(false);
  const [chartContent, setChartContent] = useState<{ title: string; body: string }>();

  // Only the newest request may update the charts, so a slow answer cannot replace a newer one.
  const requestCounter = useRef<number>(0);

  const loadData = async () => {
    const requestId = ++requestCounter.current;
    setLoading(true);
    try {
      const payload: OverviewFilter = {};
      if (types.length > 0) payload.types = types;
      if (appliedSectors.length > 0) payload.sectors = appliedSectors;

      // The overview and the KPI progress follow the same filters, so they load together
      const [response, kpiResponse]: any[] = await Promise.all([
        post('national/dashboard/overview', payload),
        post('national/dashboard/kpiProgress', payload),
      ]);
      if (requestId === requestCounter.current) {
        setData(response.data);
        setKpiData(kpiResponse.data);
      }
    } catch (error: any) {
      if (requestId === requestCounter.current) {
        // The filters have changed, so figures for the old ones must not stay on screen under them
        setData(undefined);
        setKpiData(undefined);
        displayErrorMessage(error);
      }
    } finally {
      if (requestId === requestCounter.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadData();
  }, [types, appliedSectors]);

  const showInfo = (title: string, body: string) => {
    setChartContent({ title, body });
    setOpenChartInfo(true);
  };

  return (
    <div className="dashboard-page climate-action-tab">
      <ChartInformation
        open={openChartInfo}
        setOpen={setOpenChartInfo}
        content={chartContent}
      ></ChartInformation>

      <div className="dashboard-filters">
        <Row gutter={20}>
          <Col xs={24} md={12} xl={8}>
            <div className="filter-label">{t('dashboard:filterTypeOfSupport')}</div>
            <Select
              mode="multiple"
              allowClear
              showArrow
              style={{ width: '100%' }}
              placeholder={t('dashboard:filterAll')}
              value={types}
              onChange={(value) => setTypes(value)}
            >
              {Object.values(ActionType).map((type) => (
                <Option key={type} value={type}>
                  {type}
                </Option>
              ))}
            </Select>
          </Col>
          <Col xs={24} md={12} xl={8}>
            <div className="filter-label">{t('dashboard:filterSector')}</div>
            <Select
              mode="multiple"
              allowClear
              showArrow
              style={{ width: '100%' }}
              placeholder={t('dashboard:filterAll')}
              value={appliedSectors}
              onChange={(value) => setSectors(value)}
            >
              {sectorOptions.map((sector) => (
                <Option key={sector} value={sector}>
                  {sector}
                </Option>
              ))}
            </Select>
            {notAppliedSectors.length > 0 && (
              <div className="filter-note">
                {t('dashboard:sectorsNotApplied', { sectors: notAppliedSectors.join(', ') })}
              </div>
            )}
          </Col>
        </Row>
      </div>

      <Spin spinning={loading}>
        <ClimateActionCharts data={data} kpiData={kpiData} onInfo={showInfo} />
      </Spin>
    </div>
  );
};

export default ClimateActionTab;
