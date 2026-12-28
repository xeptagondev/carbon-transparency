import { useState } from 'react';
import { Menu, Layout, MenuProps, Row } from 'antd';
import sliderLogo from '../../Assets/Images/mrvlogo.svg';
import { useNavigate } from 'react-router-dom';
import './layout.sider.scss';
import * as Icon from 'react-bootstrap-icons';
import {
  AppstoreOutlined,
  CloudDownloadOutlined,
  DashboardOutlined,
  SettingOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { ClipboardMinus, Coin, GraphUpArrow, Headset, Layers } from 'react-bootstrap-icons';
import { LayoutSiderProps } from '../../Definitions/props/layout.sider.definitions';
import { useTranslation } from 'react-i18next';
import { useUserContext } from '../../Context/UserInformationContext/userInformationContext';
import { Role } from '../../Enums/role.enum';

const { Sider } = Layout;

type MenuItem = Required<MenuProps>['items'][number];

function getItem(
  label: React.ReactNode,
  key: React.Key,
  icon?: React.ReactNode,
  children?: MenuItem[]
): MenuItem {
  return {
    key,
    icon,
    children,
    label,
  } as MenuItem;
}

const LayoutSider = (props: LayoutSiderProps) => {
  const { selectedKey } = props;
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const { userInfoState } = useUserContext();
  const { t } = useTranslation(['nav', 'homepage']);

  const canManageNationalConfigurations =
    userInfoState?.userRole === Role.Root || userInfoState?.userRole === Role.Admin;

  const items: MenuItem[] = [
    getItem(t('nav:dashboard'), 'dashboard', <DashboardOutlined />),
    getItem(t('nav:actions'), 'actions', <Icon.Clipboard2Data />),
    getItem(t('nav:programmes'), 'programmes', <AppstoreOutlined />),
    getItem(t('nav:projects'), 'projects', <Layers />),
    getItem(t('nav:activities'), 'activities', <GraphUpArrow />),
    getItem(t('nav:support'), 'support', <Coin />),
    getItem(t('nav:ghgInventory'), '', <CloudDownloadOutlined />, [
      getItem(t('nav:emissions'), 'emissions'),
      getItem(t('nav:projections'), 'projections'),
      getItem(t('nav:combinedExpected'), 'combinedExpected'),
      getItem(t('nav:combinedAchieved'), 'combinedAchieved'),
      getItem(t('nav:configurations'), 'configurations'),
    ]),
    getItem(t('nav:reporting'), 'reporting', <ClipboardMinus />, [
      getItem(t('nav:ctf'), 'reportings'),
      getItem(t('nav:general'), 'reportings/general'),
    ]),
    ...(canManageNationalConfigurations
      ? [getItem(t('nav:nationalConfigurations'), 'nationalConfigurations', <SettingOutlined />)]
      : []),
    getItem(t('nav:faq'), 'faqs', <Headset />),
  ];

  if (userInfoState?.userRole === Role.Root || userInfoState?.userRole === Role.Admin) {
    items.push(getItem(t('nav:users'), 'userManagement/viewAll', <UserOutlined />));
  }

  const onClick: MenuProps['onClick'] = (e) => {
    navigate('/' + e.key);
  };

  return (
    <Sider
      width={240}
      className="layout-sider-container"
      breakpoint={collapsed ? undefined : 'lg'}
      collapsedWidth={80}
      collapsed={collapsed}
    >
      <div className="layout-sider-div-container">
        <div
          className="layout-sider-heading-container"
          onClick={() => navigate('/dashboard', { replace: true })}
        >
          <div className="logo">
            <img src={sliderLogo} alt="slider-logo" />
          </div>
          <div
            className={`sider-logo-system-name-wrapper ${collapsed ? 'collapsed' : ''}`}
            aria-hidden={collapsed}
          >
            <div className="sider-logo-system-name">
              <Row>
                <div className="title">{t('homepage:headingTitle')}</div>
              </Row>
              <Row>
                <div className="title-sub">{t('homepage:headingSub')}</div>
              </Row>
            </div>
          </div>
        </div>
        <div className="sider-menu-container">
          <Menu
            theme="light"
            selectedKeys={[selectedKey ? selectedKey : 'dashboard']}
            defaultOpenKeys={
              ['reportings', 'reportings/general'].includes(selectedKey ?? '') ? ['reporting'] : []
            }
            mode="inline"
            onClick={onClick}
            items={items}
          />
        </div>
      </div>
      <div
        className="toggle-nav-btn"
        onClick={() => {
          setCollapsed((prevState) => !prevState);
        }}
      >
        {collapsed ? <Icon.ArrowRight /> : <Icon.ArrowLeft />}
      </div>
    </Sider>
  );
};

export default LayoutSider;
