import { Tabs } from 'antd';
import { useTranslation } from 'react-i18next';
import './dashboard.scss';
import OverviewTab from './overviewTab';
import ClimateActionTab from './ClimateActionTab/climateActionTab';

const Dashboard = () => {
  const { t } = useTranslation(['dashboard']);

  const items = [
    {
      key: 'overview',
      label: t('tabOverview'),
      children: <OverviewTab />,
    },
    {
      key: 'climateAction',
      label: t('tabClimateAction'),
      children: <ClimateActionTab />,
    },
  ];

  return (
    <div className="dashboard-tabs">
      <Tabs defaultActiveKey="overview" items={items} />
    </div>
  );
};

export default Dashboard;
