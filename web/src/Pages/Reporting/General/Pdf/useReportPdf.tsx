import { ReactElement, ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { i18n as I18n } from 'i18next';
import { I18nextProvider, useTranslation } from 'react-i18next';
import {
  ChartDrawing,
  ChartPrintContext,
} from '../../../../Components/Charts/ApexChart/chartPrintContext';
import { useConnection } from '../../../../Context/ConnectionContext/connectionContext';
import { useUserContext } from '../../../../Context/UserInformationContext/userInformationContext';
import { GeneralReportFilter } from '../../../../Definitions/generalReport.definitions';
import { GeneralReport } from '../../../../Enums/report.enum';
import { isSectorRestricted } from '../../../../Utils/sectorAccess';
import { buildReportPdf } from './buildReportPdf';
import { loadReportCharts } from './loadReportCharts';
import { loadChartStyles } from './pdfFonts';
import { getPdfI18n } from './pdfI18n';
import { readPrintArea } from './readPrintArea';
import { filterLines, pdfFileName, reportTitle, Translate } from './reportPdfText';

/** Longest wait for the charts to be drawn, in milliseconds. */
const DRAWING_TIMEOUT = 30000;
/** A moment for the browser to settle the last chart before it is copied. */
const SETTLE_TIME = 200;

type PrintArea = { charts: ReactElement; i18n: I18n; drawing: ChartDrawing };

/** Placed after the charts: its effect runs once theirs have, so all of them are announced. */
const ChartsMounted = ({ drawing }: { drawing: ChartDrawing }) => {
  useEffect(() => {
    drawing.chartsMounted();
  }, []);
  return null;
};

/**
 * Makes the PDF summary of a General report (TRAN-290): the dashboard's charts are drawn outside the
 * screen with the report's filters, copied as pictures and put in an A4 file. `printArea` must be
 * rendered by the component that uses this.
 */
export const useReportPdf = () => {
  const { i18n: appI18n } = useTranslation(['report']);
  const { post } = useConnection();
  const { userInfoState } = useUserContext();

  const [area, setArea] = useState<PrintArea>();
  const areaElement = useRef<HTMLDivElement>(null);
  const currentDrawing = useRef<ChartDrawing>();
  const onPage = useRef<boolean>(true);

  useEffect(() => {
    onPage.current = true;
    return () => {
      // The user left the page: the file is no longer wanted
      onPage.current = false;
      currentDrawing.current?.cancel();
    };
  }, []);

  const makePdf = async (report: GeneralReport, filter: GeneralReportFilter) => {
    const [i18n, charts, chartStyles] = await Promise.all([
      getPdfI18n(appI18n),
      loadReportCharts(report, filter, post),
      loadChartStyles(),
      // The charts measure their labels, so the fonts must be there before they are drawn
      document.fonts.load('400 12px Inter'),
      document.fonts.load('600 12px Inter'),
    ]);
    if (!onPage.current) return;

    const drawing = new ChartDrawing(DRAWING_TIMEOUT);
    currentDrawing.current = drawing;
    setArea({ charts, i18n, drawing });
    await drawing.done;
    await new Promise((resolve) => setTimeout(resolve, SETTLE_TIME));
    if (!onPage.current || !areaElement.current) return;

    const blocks = await readPrintArea(areaElement.current, chartStyles);

    const t: Translate = (key, options) => String(i18n.t(key, options as any));
    const { userRole, userSectors } = userInfoState ?? {};
    const ownSectors = isSectorRestricted(userRole, userSectors) ? userSectors ?? [] : undefined;
    const title = reportTitle(report, t);
    const date = new Intl.DateTimeFormat(i18n.language === 'fr' ? 'fr-FR' : 'en-GB', {
      dateStyle: 'long',
    }).format(new Date());

    const doc = await buildReportPdf(
      {
        systemName: `${t('homepage:headingTitle')} ${t('homepage:headingSub')}`,
        title,
        lines: [
          { label: t('report:general.pdfDate'), value: date },
          ...filterLines(report, filter, t, ownSectors),
        ],
      },
      blocks,
      (page, total) => t('report:general.pdfPage', { page, total })
    );
    if (!onPage.current) return;
    doc.save(
      pdfFileName(title, report === GeneralReport.DONOR ? filter.internationalSource : undefined)
    );
  };

  /** Downloads the PDF; does nothing more once the user has left the page. */
  const generatePdf = async (report: GeneralReport, filter: GeneralReportFilter) => {
    try {
      await makePdf(report, filter);
    } catch (error) {
      if (onPage.current) throw error;
    } finally {
      currentDrawing.current = undefined;
      setArea(undefined);
    }
  };

  const printArea: ReactNode = area
    ? createPortal(
        <div className="report-pdf-area" aria-hidden ref={areaElement}>
          <I18nextProvider i18n={area.i18n}>
            <ChartPrintContext.Provider value={area.drawing}>
              <Suspense fallback={null}>
                {area.charts}
                <ChartsMounted drawing={area.drawing} />
              </Suspense>
            </ChartPrintContext.Provider>
          </I18nextProvider>
        </div>,
        document.body
      )
    : null;

  return { generatePdf, printArea };
};
