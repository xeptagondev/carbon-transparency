import { Empty } from 'antd';
import { useTranslation } from 'react-i18next';

const GeneralReportList = () => {
  const { t } = useTranslation(['report']);

  return (
    <div className="content-container">
      <div className="title-bar">
        <div className="body-title">{t('generalTitle')}</div>
      </div>
      <div className="container">
        <Empty
          image={Empty.PRESENTED_IMAGE_DEFAULT}
          description={t('reportsAreComing')}
          style={{ backgroundColor: 'white', padding: '20px', borderRadius: '10px' }}
        />
      </div>
    </div>
  );
};

export default GeneralReportList;
