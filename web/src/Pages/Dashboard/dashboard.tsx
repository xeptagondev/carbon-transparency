import { useState } from 'react';
import { Tabs } from 'antd';
import { useTranslation } from 'react-i18next';
import './dashboard.scss';
import OverviewTab from './overviewTab';
import ClimateActionTab from './ClimateActionTab/climateActionTab';
import ClimateFinanceTab from './ClimateFinanceTab/climateFinanceTab';

const Dashboard = () => {
  const { t } = useTranslation(['dashboard']);
  const [activeKey, setActiveKey] = useState<string>('overview');

  const items = [
    {
      key: 'overview',
      label: t('tabOverview'),
      // Not kept mounted while hidden: its donut charts are drawn at the wrong size when a hidden
      // pane is shown again, so it is drawn fresh each time, as on the first visit.
      children: activeKey === 'overview' ? <OverviewTab /> : null,
    },
    {
      key: 'climateAction',
      label: t('tabClimateAction'),
      children: <ClimateActionTab />,
    },
    {
      key: 'climateFinance',
      label: t('tabClimateFinance'),
      children: <ClimateFinanceTab />,
    },
  ];

  return (
    <div className="dashboard-tabs">
      <Tabs activeKey={activeKey} onChange={setActiveKey} items={items} />
    </div>
  );
};

export default Dashboard;
