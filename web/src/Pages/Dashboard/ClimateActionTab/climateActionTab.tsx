import { useEffect, useRef, useState } from 'react';
import { Col, Row, Select, Spin, Statistic } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import ChartInformation from '../../../Components/Popups/chartInformation';
import ApexChart from '../../../Components/Charts/ApexChart/apexChart';
import ApexDonutChart from '../../../Components/Charts/ApexChart/apexDonutChart';
import LayoutTable from '../../../Components/common/Table/layout.table';
import { useConnection } from '../../../Context/ConnectionContext/connectionContext';
import { displayErrorMessage } from '../../../Utils/errorMessageHandler';
import { ActionStatus, ActionType } from '../../../Enums/action.enum';
import { ActivityStatus } from '../../../Enums/activity.enum';
import { useUserContext } from '../../../Context/UserInformationContext/userInformationContext';
import { getDashboardSectorOptions, keepAllowedSectors } from '../../../Utils/sectorAccess';
import { climateActionColors, kpiProgressColors } from '../../../Definitions/dashboard.definitions';
import {
  ApexSeries,
  KPI_PROGRESS_STATUSES,
  KpiProgressData,
  NOT_ENTERED,
  NOT_LINKED,
  OverviewData,
  OverviewFilter,
} from '../../../Definitions/climateActionDashboard.definitions';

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
  const [data, setData] = useState<OverviewData>();
  const [kpiData, setKpiData] = useState<KpiProgressData>();
  const [loading, setLoading] = useState<boolean>(true);

  const [openChartInfo, setOpenChartInfo] = useState<boolean>(false);
  const [chartContent, setChartContent] = useState<{ title: string; body: string }>();

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Only the newest request may update the charts, so a slow answer cannot replace a newer one.
  const requestCounter = useRef<number>(0);

  const loadData = async () => {
    const requestId = ++requestCounter.current;
    setLoading(true);
    try {
      const payload: OverviewFilter = {};
      if (types.length > 0) payload.types = types;
      if (sectors.length > 0) payload.sectors = sectors;

      // The overview and the KPI progress follow the same filters, so they load together
      const [response, kpiResponse]: any[] = await Promise.all([
        post('national/dashboard/overview', payload),
        post('national/dashboard/kpiProgress', payload),
      ]);
      if (requestId === requestCounter.current) {
        setData(response.data);
        setKpiData(kpiResponse.data);
        setCurrentPage(1);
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
  }, [types, sectors]);

  // Labels

  const sectorLabel = (sector: string | null | undefined) =>
    !sector || sector === NOT_ENTERED ? t('dashboard:sectorNotEntered') : sector;

  const typeLabel = (type: string) =>
    type === NOT_LINKED ? t('dashboard:activityWithoutAction') : type;

  const meansLabel = (means: string) => (means === NOT_ENTERED ? t('dashboard:notEntered') : means);

  const statusLabel = (status: string) =>
    status === ActionStatus.INFORMATION_NOT_AVAILABLE
      ? t('common:informationNotAvailable')
      : status;

  // Chart series

  /** A known status keeps the colour at its position; any other one takes the next spare colour. */
  const statusColor = (status: string, knownStatuses: string[], extraIndex: number): string => {
    const known = knownStatuses.indexOf(status);
    if (known >= 0) return climateActionColors.status[known];
    const spare = climateActionColors.statusOther;
    return spare[extraIndex % spare.length];
  };

  /** One series per status: the known statuses in their usual order, then any other the data holds. */
  const statusSeries = (
    rows: Record<string, number>[],
    knownStatuses: string[]
  ): { series: ApexSeries[]; colors: string[] } => {
    const extra = new Set<string>();
    rows.forEach((row) =>
      Object.keys(row).forEach((status) => {
        if (!knownStatuses.includes(status)) extra.add(status);
      })
    );
    const statuses = [...knownStatuses, ...extra];
    return {
      series: statuses.map((status) => ({
        name: statusLabel(status),
        data: rows.map((row) => row[status] ?? 0),
      })),
      colors: statuses.map((status) =>
        statusColor(status, knownStatuses, statuses.indexOf(status) - knownStatuses.length)
      ),
    };
  };

  const sectorCategories = data ? data.bySector.map((entry) => sectorLabel(entry.sector)) : [];
  const actionsByStatus = statusSeries(
    data ? data.bySector.map((entry) => entry.actions) : [],
    Object.values(ActionStatus)
  );
  const activitiesByStatus = statusSeries(
    data ? data.bySector.map((entry) => entry.activities) : [],
    Object.values(ActivityStatus)
  );

  // KPI progress: one series per progress status, in the order of the colours
  const progressLabels = {
    targetMet: t('dashboard:kpiTargetMet'),
    underway: t('dashboard:kpiUnderway'),
    noProgress: t('dashboard:kpiNoProgress'),
  };
  const progressSeries = (
    rows: { targetMet: number; underway: number; noProgress: number }[]
  ): ApexSeries[] =>
    KPI_PROGRESS_STATUSES.map((status) => ({
      name: progressLabels[status],
      data: rows.map((row) => row[status]),
    }));

  const actionsLabel = t('dashboard:actions');
  const activitiesLabel = t('dashboard:activities');

  // Table

  const tableData = (data?.actionsWithoutChildren ?? []).map((action) => ({
    key: action.actionId,
    actionId: action.actionId,
    title: action.title,
    type: action.type,
    sector: sectorLabel(action.sector),
  }));

  // All text of this table, headers included, is left-aligned
  const columns = [
    { title: t('actionList:actionId'), dataIndex: 'actionId', key: 'actionId', width: 60 },
    { title: t('actionList:titleOfAction'), dataIndex: 'title', key: 'title', width: 270 },
    { title: t('columnHeader:type'), dataIndex: 'type', key: 'type', width: 90 },
    { title: t('columnHeader:sectorAffected'), dataIndex: 'sector', key: 'sector', width: 120 },
  ].map((column) => ({ ...column, align: 'left' as const }));

  const handleTableChange = (pagination: any) => {
    setCurrentPage(pagination.current);
    setPageSize(pagination.pageSize);
  };

  // A chart card with the title and the information popup, as on the Overview tab.
  const renderCard = (title: string, description: string, body: React.ReactNode, note?: string) => (
    <div className="chart-section-card">
      <div className="chart-title">
        <Row gutter={30}>
          <Col span={22}>{title}</Col>
          <Col span={2}>
            <InfoCircleOutlined
              onClick={() => {
                setChartContent({ title, body: description });
                setOpenChartInfo(true);
              }}
            />
          </Col>
        </Row>
      </div>
      {body}
      {note && <div className="chart-note">{note}</div>}
    </div>
  );

  const noData = t('dashboard:noChartDataAvailable');

  // Activities without KPIs count as No progress (TRAN-297): say how many, under the donut and the
  // sector chart only (they are in no type of KPI); nothing when there are none.
  const withoutKpisNote = kpiData?.activitiesWithoutKpis
    ? t('dashboard:kpiDonutNote', { count: kpiData.activitiesWithoutKpis })
    : undefined;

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
              onChange={(value) => {
                setTypes(value);
                // A chosen sector that the new types no longer allow leaves the filter in the same
                // change, so the charts load once
                setSectors(
                  keepAllowedSectors(
                    sectors,
                    userInfoState?.userRole,
                    userInfoState?.userSectors,
                    value
                  )
                );
              }}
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
              value={sectors}
              onChange={(value) => setSectors(value)}
            >
              {sectorOptions.map((sector) => (
                <Option key={sector} value={sector}>
                  {sector}
                </Option>
              ))}
            </Select>
          </Col>
        </Row>
      </div>

      <Spin spinning={loading}>
        {data && (
          <Row gutter={30}>
            {/* 1. Total number of actions and activities */}
            <Col xs={24} xl={12}>
              {renderCard(
                t('dashboard:totalsChartTitle'),
                t('dashboard:totalsChartDescription'),
                <ApexChart
                  id="climate_action_totals"
                  categories={[actionsLabel, activitiesLabel]}
                  series={[
                    {
                      name: t('dashboard:total'),
                      data: [data.totals.actions, data.totals.activities],
                    },
                  ]}
                  colors={[climateActionColors.actions, climateActionColors.activities]}
                  distributed
                  showLegend={false}
                  noDataText={noData}
                />
              )}
            </Col>

            {/* 4. Number of actions with no activities */}
            <Col xs={24} xl={12}>
              {renderCard(
                t('dashboard:noActivitiesCardTitle'),
                t('dashboard:noActivitiesCardDescription'),
                <div className="stat-card">
                  <Statistic value={data.actionsWithoutActivities.count} />
                  <div className="stat-card-caption">{t('dashboard:noActivitiesCardCaption')}</div>
                </div>
              )}
            </Col>

            {/* 2. By sector, stacked by status: actions by Action status, activities by Activity status */}
            <Col span={24}>
              {renderCard(
                t('dashboard:actionsBySectorChartTitle'),
                t('dashboard:actionsBySectorChartDescription'),
                <ApexChart
                  id="climate_action_actions_by_sector"
                  horizontal
                  stacked
                  wrapAxisLabels
                  height={Math.max(320, sectorCategories.length * 40 + 80)}
                  categories={sectorCategories}
                  series={actionsByStatus.series}
                  colors={actionsByStatus.colors}
                  noDataText={noData}
                />
              )}
            </Col>
            <Col span={24}>
              {renderCard(
                t('dashboard:activitiesBySectorChartTitle'),
                t('dashboard:activitiesBySectorChartDescription'),
                <ApexChart
                  id="climate_action_activities_by_sector"
                  horizontal
                  stacked
                  wrapAxisLabels
                  height={Math.max(320, sectorCategories.length * 40 + 80)}
                  categories={sectorCategories}
                  series={activitiesByStatus.series}
                  colors={activitiesByStatus.colors}
                  noDataText={noData}
                />
              )}
            </Col>

            {/* 3. By type of support */}
            <Col span={24}>
              {renderCard(
                t('dashboard:byTypeChartTitle'),
                t('dashboard:byTypeChartDescription'),
                <ApexChart
                  id="climate_action_by_type"
                  horizontal
                  wrapAxisLabels
                  height={Math.max(320, data.byType.length * 70 + 80)}
                  categories={data.byType.map((entry) => typeLabel(entry.type))}
                  series={[
                    { name: actionsLabel, data: data.byType.map((entry) => entry.actions) },
                    { name: activitiesLabel, data: data.byType.map((entry) => entry.activities) },
                  ]}
                  colors={[climateActionColors.actions, climateActionColors.activities]}
                  noDataText={noData}
                />
              )}
            </Col>

            {/* 7. Activities by means of implementation */}
            <Col span={24}>
              {renderCard(
                t('dashboard:meansChartTitle'),
                t('dashboard:meansChartDescription'),
                <ApexChart
                  id="climate_action_means"
                  horizontal
                  wrapAxisLabels
                  height={Math.max(320, data.activitiesByMeansOfImplementation.length * 40 + 80)}
                  categories={data.activitiesByMeansOfImplementation.map((entry) =>
                    meansLabel(entry.meansOfImplementation)
                  )}
                  series={[
                    {
                      name: activitiesLabel,
                      data: data.activitiesByMeansOfImplementation.map((entry) => entry.activities),
                    },
                  ]}
                  colors={[climateActionColors.means]}
                  showLegend={false}
                  noDataText={noData}
                />
              )}
            </Col>

            {/* 5. Top 10 actions by number of activities */}
            <Col span={24}>
              {renderCard(
                t('dashboard:topActionsChartTitle'),
                t('dashboard:topActionsChartDescription'),
                <ApexChart
                  id="climate_action_top_actions"
                  horizontal
                  wrapAxisLabels
                  wrapTooltip
                  height={Math.max(320, data.topActionsByActivities.length * 60 + 60)}
                  categories={data.topActionsByActivities.map((entry) => entry.title)}
                  fullLabels={data.topActionsByActivities.map((entry) => entry.title)}
                  series={[
                    {
                      name: activitiesLabel,
                      data: data.topActionsByActivities.map((entry) => entry.activities),
                    },
                  ]}
                  colors={[climateActionColors.topActions]}
                  showLegend={false}
                  noDataText={noData}
                />
              )}
            </Col>

            {/* 6. Actions with no programmes, projects or activities */}
            <Col span={24}>
              {renderCard(
                t('dashboard:noChildrenTableTitle'),
                t('dashboard:noChildrenTableDescription'),
                <LayoutTable
                  tableData={tableData}
                  columns={columns}
                  loading={false}
                  pagination={{
                    current: currentPage,
                    pageSize,
                    showSizeChanger: true,
                    pageSizeOptions: ['10', '20', '30'],
                    position: ['bottomRight'],
                  }}
                  handleTableChange={handleTableChange}
                  emptyMessage={t('dashboard:noActionsAvailable')}
                />
              )}
            </Col>
          </Row>
        )}

        {/* KPI progress: how far the activities have got with their KPIs */}
        {kpiData && (
          <>
            <div className="dashboard-section-title">{t('dashboard:sectionKpiProgress')}</div>
            <Row gutter={30}>
              {/* 1. Donut: the slices add up to the number in the centre */}
              <Col xs={24} xl={12}>
                {renderCard(
                  t('dashboard:kpiDonutTitle'),
                  t('dashboard:kpiDonutDescription'),
                  <ApexDonutChart
                    id="climate_action_kpi_progress"
                    labels={KPI_PROGRESS_STATUSES.map((status) => progressLabels[status])}
                    values={KPI_PROGRESS_STATUSES.map((status) => kpiData.overall[status])}
                    colors={kpiProgressColors}
                    totalLabel={t('dashboard:total')}
                    valueFormatter={(value) => `${value}`}
                    valueOnSlices
                    noDataText={noData}
                  />,
                  withoutKpisNote
                )}
              </Col>

              {/* 2. By sector */}
              <Col span={24}>
                {renderCard(
                  t('dashboard:kpiBySectorTitle'),
                  t('dashboard:kpiBySectorDescription'),
                  <ApexChart
                    id="climate_action_kpi_by_sector"
                    horizontal
                    stacked
                    wrapAxisLabels
                    axisLabelMinWidth={150}
                    height={Math.max(320, kpiData.bySector.length * 50 + 80)}
                    categories={kpiData.bySector.map((entry) => sectorLabel(entry.sector))}
                    fullLabels={kpiData.bySector.map((entry) => sectorLabel(entry.sector))}
                    series={progressSeries(kpiData.bySector)}
                    colors={kpiProgressColors}
                    noDataText={noData}
                  />,
                  withoutKpisNote
                )}
              </Col>
            </Row>
          </>
        )}
      </Spin>
    </div>
  );
};

export default ClimateActionTab;
