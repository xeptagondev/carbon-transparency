import { Col, Grid, Row } from 'antd';
import './dashboard.scss';
import { InfoCircleOutlined } from '@ant-design/icons';
import ChartInformation from '../../Components/Popups/chartInformation';
import { useEffect, useState } from 'react';
import { ChartData } from '../../Definitions/dashboard.definitions';
import { useTranslation } from 'react-i18next';
import { useConnection } from '../../Context/ConnectionContext/connectionContext';
import PieChart from '../../Components/Charts/PieChart/pieChart';
import { dashboardHalfColumnBps } from '../../Definitions/breakpoints/breakpoints';
import { displayErrorMessage } from '../../Utils/errorMessageHandler';

const { useBreakpoint } = Grid;

const OverviewTab = () => {
  // Context Information

  const { t } = useTranslation(['dashboard']);
  const screens = useBreakpoint();
  const { get, statServerUrl } = useConnection();

  // Chart State
  const [openChartInfo, setOpenChartInfo] = useState<boolean>(false);
  const [chartContent, setChartContent] = useState<{ title: string; body: string }>();

  // Individual Chart Data

  const [actionChart, setActionChart] = useState<ChartData>();
  const [activityChart, setActivityChart] = useState<ChartData>();

  // Chart Dimensions

  const [chartWidth, setChartWidth] = useState<number>(450);

  // Setting the chart Width

  useEffect(() => {
    if (screens.xxl) {
      setChartWidth(560);
    } else if (screens.xl) {
      setChartWidth(480);
    } else if (screens.lg) {
      setChartWidth(550);
    } else {
      setChartWidth(450);
    }
  }, [screens]);

  // BE Call to fetch Data

  const getClimateActionChartData = async () => {
    try {
      const response: any = await get('stats/analytics/actionsSummery', undefined, statServerUrl);
      const actionChartData = response.data;
      setActionChart({
        chartId: 1,
        chartTitle: t('overviewActionChartTitle'),
        chartDescription: t('actionChartDescription'),
        categories: actionChartData.stats.sectors,
        values: actionChartData.stats.counts.map((count: string) => parseInt(count, 10)),
        lastUpdatedTime: actionChartData.lastUpdate,
      });
    } catch (error: any) {
      displayErrorMessage(error);
    }
  };

  const getActivityChartData = async () => {
    try {
      const response: any = await get('stats/analytics/activitySummary', undefined, statServerUrl);
      const activityChartData = response.data;
      setActivityChart({
        chartId: 2,
        chartTitle: t('overviewActivityChartTitle'),
        chartDescription: t('overviewActivityChartDescription'),
        categories: activityChartData.stats.sectors.map((sector: string) =>
          sector === null ? 'No Sector Attached' : sector
        ),
        values: activityChartData.stats.counts.map((count: string) => parseInt(count, 10)),
        lastUpdatedTime: activityChartData.lastUpdate,
      });
    } catch (error: any) {
      displayErrorMessage(error);
    }
  };

  // Init Job

  useEffect(() => {
    getClimateActionChartData();
    getActivityChartData();
  }, []);

  return (
    <div className="dashboard-page">
      <div>
        <ChartInformation
          open={openChartInfo}
          setOpen={setOpenChartInfo}
          content={chartContent}
        ></ChartInformation>
        <Row gutter={30}>
          <Col key={'chart_1'} className="gutter-row" {...dashboardHalfColumnBps}>
            <div className="chart-section-card">
              {actionChart && (
                <>
                  <div className="chart-title">
                    <Row gutter={30}>
                      <Col span={22}>{actionChart.chartTitle}</Col>
                      <Col span={2}>
                        <InfoCircleOutlined
                          onClick={() => {
                            setChartContent({
                              title: actionChart.chartTitle,
                              body: actionChart.chartDescription,
                            });
                            setOpenChartInfo(true);
                          }}
                        />
                      </Col>
                    </Row>
                  </div>
                  <PieChart chart={actionChart} t={t} chartWidth={chartWidth} />
                </>
              )}
            </div>
          </Col>
          <Col key={'chart_2'} className="gutter-row" {...dashboardHalfColumnBps}>
            <div className="chart-section-card">
              {activityChart && (
                <>
                  <div className="chart-title">
                    <Row gutter={30}>
                      <Col span={22}>{activityChart.chartTitle}</Col>
                      <Col span={2}>
                        <InfoCircleOutlined
                          onClick={() => {
                            setChartContent({
                              title: activityChart.chartTitle,
                              body: activityChart.chartDescription,
                            });
                            setOpenChartInfo(true);
                          }}
                        />
                      </Col>
                    </Row>
                  </div>
                  <PieChart chart={activityChart} t={t} chartWidth={chartWidth} />
                </>
              )}
            </div>
          </Col>
        </Row>
      </div>
    </div>
  );
};

export default OverviewTab;
