import { Layout } from 'antd';
import { Suspense } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loading } from '../Loading/loading';
import sliderLogo from '../../Assets/Images/mrvlogo.svg';
import './infoLayout.scss';

const { Content } = Layout;

const InfoLayout = () => {
  const navigate = useNavigate();
  const { t } = useTranslation(['homepage']);

  return (
    <div className="info-layout-container">
      <div className="header-container" onClick={() => navigate('/')}>
        <div className="logo">
          <img src={sliderLogo} alt="slider-logo" />
        </div>
        <div>
          <div style={{ display: 'flex' }}>
            <div className="title">{t('homepage:headingTitle')}</div>
            <div className="title-sub">{t('homepage:headingSub')}</div>
          </div>
        </div>
      </div>
      <Content>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </Content>
    </div>
  );
};

export default InfoLayout;
