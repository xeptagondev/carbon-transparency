import './transparencyLogo.scss';
import { Col, Row } from 'antd';
import countryLogo from '../../Assets/Images/mrvlogo.svg';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const TransparencyLogo: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation(['homepage']);
  return (
    <div className="mrv-logo">
      <Row>
        <Col span={4}>
          <div className="logo-image">
            <img
              src={countryLogo}
              alt="country-logo"
              onClick={() => {
                navigate('/');
              }}
            />
          </div>
        </Col>
        <Col span={18} style={{ marginLeft: '20px' }}>
          <Row className="logo-text">
            <Col span={24}>
              <div className="bold-logo-title">{t('homepage:headingTitle')}</div>
            </Col>
            <Col span={24}>
              <div className="logo-title">{t('homepage:headingSub')}</div>
            </Col>
          </Row>
        </Col>
      </Row>
    </div>
  );
};

export default TransparencyLogo;
