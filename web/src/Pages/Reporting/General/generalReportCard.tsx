import { ReactNode, useState } from 'react';
import { Button, message, Row } from 'antd';
import { DownloadOutlined, FilePdfOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useConnection } from '../../../Context/ConnectionContext/connectionContext';
import { GeneralReportFilter } from '../../../Definitions/generalReport.definitions';
import { GeneralReport } from '../../../Enums/report.enum';
import { displayErrorMessage } from '../../../Utils/errorMessageHandler';
import { useReportPdf } from './Pdf/useReportPdf';

type Props = {
  report: GeneralReport;
  title: string;
  description: string;
  /** What is sent when the user downloads. */
  filter: GeneralReportFilter;
  /** Set while a required filter is missing; it says what to choose. */
  missingFilterHint?: ReactNode;
  /** The filter columns. */
  children: ReactNode;
  /** Shown in the card under the download buttons. */
  footer?: ReactNode;
};

/** One General report: its description, filters, Excel download and PDF summary. */
const GeneralReportCard = ({
  report,
  title,
  description,
  filter,
  missingFilterHint,
  children,
  footer,
}: Props) => {
  const { t } = useTranslation(['report']);
  const { post } = useConnection();
  const [downloading, setDownloading] = useState<boolean>(false);
  const [preparingPdf, setPreparingPdf] = useState<boolean>(false);
  const { generatePdf, printArea } = useReportPdf();

  const download = async () => {
    // One message per report, so two downloads at once do not replace each other's
    const key = `general-report-${report}`;
    setDownloading(true);
    message.loading({
      key,
      content: t('general.preparingReport'),
      duration: 0,
      style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
    });
    try {
      const response: any = await post(`national/generalReports/${report}/export`, filter);
      const a = document.createElement('a');
      a.href = response.data.url;
      a.download = response.data.outputFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      message.destroy(key);
    } catch (error: any) {
      message.destroy(key);
      displayErrorMessage(error, error.message || t('general.downloadFailed'));
    } finally {
      setDownloading(false);
    }
  };

  const downloadPdf = async () => {
    const key = `general-report-pdf-${report}`;
    setPreparingPdf(true);
    message.loading({
      key,
      content: t('general.preparingReport'),
      duration: 0,
      style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
    });
    try {
      await generatePdf(report, filter);
      message.destroy(key);
    } catch (error: any) {
      message.destroy(key);
      displayErrorMessage(error, t('general.downloadFailed'));
    } finally {
      setPreparingPdf(false);
    }
  };

  return (
    <div className="general-report-card">
      <div className="general-report-title">{title}</div>
      <div className="general-report-description">{description}</div>
      <Row gutter={[20, 15]}>{children}</Row>
      <div className="general-report-actions">
        <Button
          type="primary"
          size="large"
          icon={<DownloadOutlined />}
          loading={downloading}
          disabled={!!missingFilterHint}
          onClick={download}
        >
          {t('general.downloadExcel')}
        </Button>
        <Button
          size="large"
          icon={<FilePdfOutlined />}
          loading={preparingPdf}
          disabled={!!missingFilterHint}
          onClick={downloadPdf}
        >
          {t('general.downloadPdf')}
        </Button>
        {missingFilterHint && <span className="general-report-hint">{missingFilterHint}</span>}
      </div>
      {footer}
      {printArea}
    </div>
  );
};

export default GeneralReportCard;
