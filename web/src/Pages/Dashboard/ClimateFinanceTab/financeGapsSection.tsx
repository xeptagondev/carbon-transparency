import { useState } from 'react';
import { Col, Row, Statistic } from 'antd';
import { useTranslation } from 'react-i18next';
import ApexChart from '../../../Components/Charts/ApexChart/apexChart';
import LayoutTable from '../../../Components/common/Table/layout.table';
import {
  FinanceGapsData,
  GapFigures,
} from '../../../Definitions/climateFinanceDashboard.definitions';
import { climateFinanceColors } from '../../../Definitions/dashboard.definitions';
import { formatAmount, formatChartAmount, formatPercent } from '../../../Utils/financeFormat';
import {
  FinanceCard,
  gapSeries,
  OnInfo,
  sectorLabel,
  shareFormatters,
} from './financeChartHelpers';

interface Props {
  data: FinanceGapsData;
  currency: string;
  onInfo: OnInfo;
}

/** A bar of every category with something to show (support needed or funding). */
const hasFigures = (row: GapFigures) =>
  row.supportNeeded > 0 ||
  row.received > 0 ||
  row.committed > 0 ||
  row.needed > 0 ||
  row.overfunded > 0;

const FinanceGapsSection: React.FC<Props> = ({ data, currency, onInfo }) => {
  const { t } = useTranslation(['dashboard', 'common', 'actionList', 'columnHeader']);
  const noData = t('dashboard:noChartDataAvailable');

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const names = {
    received: t('dashboard:seriesReceived'),
    committed: t('dashboard:seriesCommitted'),
    needed: t('dashboard:seriesPipeline'),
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

  /** A 100% stacked chart with one bar for each row. */
  const renderGapBars = (id: string, categories: string[], rows: GapFigures[], height: number) => {
    const { series, colors } = gapSeries(rows, names);
    return (
      <ApexChart
        id={id}
        horizontal
        stacked
        stackType="100%"
        showDataLabels
        height={height}
        categories={categories}
        fullLabels={categories}
        series={series}
        colors={colors}
        noDataText={noData}
        {...shareFormatters(series, currency)}
      />
    );
  };

  const typeRows = data.byType.filter(hasFigures);
  const sectorRows = data.bySector.filter(hasFigures);
  const barsHeight = (count: number) => Math.max(240, count * 52 + 110);

  // 4. Actions without international support received, committed or needed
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

  // 5. Gap by sector, largest first
  const ranked = [...data.bySector].filter(hasFigures).sort((a, b) => b.gap - a.gap);

  return (
    <Row gutter={30}>
      <Col span={24}>
        <FinanceCard
          title={t('dashboard:gapsTotalTitle', { currency })}
          description={t('dashboard:gapsTotalDescription')}
          onInfo={onInfo}
          note={note}
        >
          {renderGapBars(
            'climate_finance_gaps_total',
            [t('dashboard:gapsTotalCategory')],
            [data.total],
            240
          )}
        </FinanceCard>
      </Col>
      <Col span={24}>
        <FinanceCard
          title={t('dashboard:gapsByTypeTitle', { currency })}
          description={t('dashboard:gapsByTypeDescription')}
          onInfo={onInfo}
          note={note}
        >
          {renderGapBars(
            'climate_finance_gaps_by_type',
            typeRows.map((row) => row.type),
            typeRows,
            barsHeight(typeRows.length)
          )}
        </FinanceCard>
      </Col>
      <Col span={24}>
        <FinanceCard
          title={t('dashboard:gapsBySectorTitle', { currency })}
          description={t('dashboard:gapsBySectorDescription')}
          onInfo={onInfo}
          note={note}
        >
          {renderGapBars(
            'climate_finance_gaps_by_sector',
            sectorRows.map((row) => sectorLabel(t, row.sector)),
            sectorRows,
            barsHeight(sectorRows.length)
          )}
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
            pagination={{
              current: currentPage,
              pageSize,
              showSizeChanger: true,
              pageSizeOptions: ['10', '20', '30'],
              position: ['bottomRight'],
            }}
            handleTableChange={(pagination: any) => {
              setCurrentPage(pagination.current);
              setPageSize(pagination.pageSize);
            }}
            emptyMessage={t('dashboard:noActionsAvailable')}
          />
        </FinanceCard>
      </Col>

      <Col span={24}>
        <FinanceCard
          title={t('dashboard:gapsRankTitle', { currency })}
          description={t('dashboard:gapsRankDescription')}
          onInfo={onInfo}
          note={
            <>
              <div>{t('dashboard:gapsRankNote')}</div>
              {note}
            </>
          }
        >
          <ApexChart
            id="climate_finance_gaps_rank"
            horizontal
            height={barsHeight(ranked.length)}
            categories={ranked.map((row) => sectorLabel(t, row.sector))}
            fullLabels={ranked.map((row) => sectorLabel(t, row.sector))}
            series={[{ name: t('dashboard:seriesGap'), data: ranked.map((row) => row.gap) }]}
            colors={[climateFinanceColors.gapRank]}
            showLegend={false}
            labelsOutside
            noDataText={noData}
            valueFormatter={formatChartAmount}
            labelFormatter={(value, _series, index) =>
              `${formatChartAmount(value)} (${formatPercent(
                ranked[index]?.receivedAndCommittedPercent
              )})`
            }
            tooltipFormatter={(value, _series, index) =>
              `${formatAmount(value, currency)} (${t('dashboard:gapsRankLabel', {
                percent: formatPercent(ranked[index]?.receivedAndCommittedPercent),
              })})`
            }
          />
        </FinanceCard>
      </Col>
    </Row>
  );
};

export default FinanceGapsSection;
