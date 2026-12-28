import { useState } from 'react';
import { Col, Row, Statistic } from 'antd';
import { useTranslation } from 'react-i18next';
import ApexChart from '../../../Components/Charts/ApexChart/apexChart';
import LayoutTable from '../../../Components/common/Table/layout.table';
import { FinanceGapsData } from '../../../Definitions/climateFinanceDashboard.definitions';
import { climateFinanceColors } from '../../../Definitions/dashboard.definitions';
import { formatChartAmount, formatPercent } from '../../../Utils/financeFormat';
import { bulletChartFigures } from '../../../Utils/financeGap';
import { FinanceCard, OnInfo, sectorLabel } from './financeChartHelpers';

interface Props {
  data: FinanceGapsData;
  currency: string;
  onInfo: OnInfo;
  /** The table without pages, with every row (for the PDF summary). */
  showAllRows?: boolean;
}

const FinanceGapsSection: React.FC<Props> = ({ data, currency, onInfo, showAllRows = false }) => {
  const { t } = useTranslation(['dashboard', 'common', 'actionList', 'columnHeader']);
  const noData = t('dashboard:noChartDataAvailable');

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // The bar counts the funding of each action only up to its own need, so its amounts can be lower
  // than the received, committed and needed totals elsewhere: the names say so
  const withinNeed = (name: string) => t('dashboard:gapsWithinNeed', { name });
  const names = {
    received: withinNeed(t('dashboard:seriesReceived')),
    committed: withinNeed(t('dashboard:seriesCommitted')),
    needed: withinNeed(t('dashboard:seriesAmountNeeded')),
    gap: t('dashboard:seriesGap'),
  };

  const note = (
    <>
      <div>{t('dashboard:gapsNote')}</div>
      {data.actionsWithoutSupportNeeded > 0 && (
        <div>
          {t('dashboard:needsNote', {
            number: data.actionsWithoutSupportNeeded,
            label: t('common:informationNotAvailable'),
          })}
        </div>
      )}
    </>
  );

  // 1. The bullet chart: a bar of received, committed and pipeline against a line at the support
  // needed. The gap is the space between the end of the bar and the line.
  const bullet = bulletChartFigures(data.total);
  const gapSeriesIndex = 3;
  const bulletSeries = [
    { name: names.received, data: [bullet.received] },
    { name: names.committed, data: [bullet.committed] },
    { name: names.needed, data: [bullet.pipeline] },
    { name: names.gap, data: [bullet.gap] },
  ];
  // Whole amounts with the currency (the cents of formatAmount are noise on these totals)
  const amountText = (value: number) => `${formatChartAmount(value)} ${currency}`;
  const gapText = (value: number) => `${amountText(value)} (${formatPercent(bullet.gapPercent)})`;
  // On the bar: the gap with its share, the other segments as short amounts (the currency is in
  // the title). The tooltip and the legend have the amounts with the currency.
  const segmentLabel = (value: number, seriesIndex: number) =>
    seriesIndex === gapSeriesIndex
      ? `${names.gap}: ${formatChartAmount(value)} (${formatPercent(bullet.gapPercent)})`
      : formatChartAmount(value);
  const segmentTooltip = (value: number, seriesIndex: number) =>
    seriesIndex === gapSeriesIndex ? gapText(value) : amountText(value);
  // The hover also says what the bar leaves out: funding above the need of some actions
  const hoverText = (value: number, seriesIndex: number) =>
    bullet.aboveNeed > 0
      ? `${segmentTooltip(value, seriesIndex)}<br/>${t('dashboard:gapsAboveNeed', {
          amount: amountText(bullet.aboveNeed),
        })}`
      : segmentTooltip(value, seriesIndex);

  // 2. Actions without international support received, committed or needed
  const without = data.withoutInternationalSupport;
  const cards = [
    { key: 'noReceived', title: t('dashboard:gapsNoReceivedTitle'), ...without.noReceived },
    { key: 'noCommitted', title: t('dashboard:gapsNoCommittedTitle'), ...without.noCommitted },
    { key: 'noNeeded', title: t('dashboard:gapsNoNeededTitle'), ...without.noNeeded },
  ];
  const yesNo = (flag: boolean) => (flag ? t('dashboard:yes') : t('dashboard:no'));
  const columns = [
    { title: t('actionList:actionId'), dataIndex: 'actionId', key: 'actionId', width: 100 },
    { title: t('actionList:titleOfAction'), dataIndex: 'title', key: 'title', width: 200 },
    { title: t('columnHeader:type'), dataIndex: 'type', key: 'type', width: 120 },
    { title: t('columnHeader:sectorAffected'), dataIndex: 'sector', key: 'sector', width: 120 },
    {
      title: t('dashboard:gapsNoReceivedColumn'),
      dataIndex: 'noReceived',
      key: 'noReceived',
      width: 110,
    },
    {
      title: t('dashboard:gapsNoCommittedColumn'),
      dataIndex: 'noCommitted',
      key: 'noCommitted',
      width: 110,
    },
    {
      title: t('dashboard:gapsNoNeededColumn'),
      dataIndex: 'noNeeded',
      key: 'noNeeded',
      width: 110,
    },
  ];
  const tableData = without.list.map((action) => ({
    key: action.actionId,
    actionId: action.actionId,
    title: action.title,
    type: action.type,
    sector: sectorLabel(t, action.sector),
    noReceived: yesNo(action.noReceived),
    noCommitted: yesNo(action.noCommitted),
    noNeeded: yesNo(action.noNeeded),
  }));

  return (
    <Row gutter={30}>
      <Col span={24}>
        <FinanceCard
          title={t('dashboard:gapsTotalTitle', { currency })}
          description={t('dashboard:gapsTotalDescription')}
          onInfo={onInfo}
          note={note}
        >
          <ApexChart
            id="climate_finance_gaps_total"
            horizontal
            stacked
            showDataLabels
            wrapAxisLabels
            height={260}
            categories={[t('dashboard:gapsTotalCategory')]}
            series={bulletSeries}
            colors={[
              climateFinanceColors.received,
              climateFinanceColors.committed,
              climateFinanceColors.needed,
              climateFinanceColors.gap,
            ]}
            hatchedSeries={[gapSeriesIndex]}
            targetLine={
              bullet.target > 0
                ? {
                    value: bullet.target,
                    label: t('dashboard:gapsTargetLabel', {
                      amount: amountText(bullet.target),
                    }),
                    color: climateFinanceColors.target,
                  }
                : undefined
            }
            noDataText={noData}
            valueFormatter={formatChartAmount}
            labelFormatter={(...[value, , seriesIndex]: [number, number, number]) =>
              value > 0 ? segmentLabel(value, seriesIndex) : ''
            }
            tooltipFormatter={(...[value, , seriesIndex]: [number, number, number]) =>
              hoverText(value, seriesIndex)
            }
            legendFormatter={(name, seriesIndex) =>
              `${name}: ${segmentTooltip(bulletSeries[seriesIndex].data[0], seriesIndex)}`
            }
          />
        </FinanceCard>
      </Col>

      {cards.map((card) => (
        <Col key={card.key} xs={24} xl={8}>
          <FinanceCard
            title={card.title}
            description={t('dashboard:gapsCardDescription')}
            onInfo={onInfo}
            className="stat-card-section"
          >
            <div className="finance-stat-cards">
              <Statistic title={t('dashboard:cardActions')} value={card.actions} />
              <Statistic title={t('dashboard:cardSectors')} value={card.sectors} />
            </div>
          </FinanceCard>
        </Col>
      ))}
      <Col span={24}>
        <FinanceCard
          title={t('dashboard:gapsListTitle')}
          description={t('dashboard:gapsListDescription')}
          onInfo={onInfo}
          note={t('dashboard:gapsListNote')}
        >
          <LayoutTable
            tableData={tableData}
            columns={columns}
            loading={false}
            pagination={
              showAllRows
                ? false
                : {
                    current: currentPage,
                    pageSize,
                    showSizeChanger: true,
                    pageSizeOptions: ['10', '20', '30'],
                    position: ['bottomRight'],
                  }
            }
            handleTableChange={(pagination: any) => {
              setCurrentPage(pagination.current);
              setPageSize(pagination.pageSize);
            }}
            emptyMessage={t('dashboard:noActionsAvailable')}
          />
        </FinanceCard>
      </Col>
    </Row>
  );
};

export default FinanceGapsSection;
