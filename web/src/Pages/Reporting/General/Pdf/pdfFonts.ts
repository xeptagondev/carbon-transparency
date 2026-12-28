import interRegularTtf from '../../../../Assets/Fonts/Inter-Regular.ttf';
import interSemiBoldTtf from '../../../../Assets/Fonts/Inter-SemiBold.ttf';
import interRegularWoff2 from '../../../../Assets/Fonts/Inter-Regular.woff2';
import interSemiBoldWoff2 from '../../../../Assets/Fonts/Inter-SemiBold.woff2';

const fetchBase64 = async (url: string): Promise<string> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Font not loaded: ${url}`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
};

/** The fonts of the PDF's own text. */
export const loadPdfFonts = async () => {
  const [normal, bold] = await Promise.all([
    fetchBase64(interRegularTtf),
    fetchBase64(interSemiBoldTtf),
  ]);
  return { normal, bold };
};

/** Styles for a chart's picture: it is drawn apart from the page, so it needs its own fonts. */
export const loadChartStyles = async (): Promise<string> => {
  const [normal, bold] = await Promise.all([
    fetchBase64(interRegularWoff2),
    fetchBase64(interSemiBoldWoff2),
  ]);
  const face = (data: string, weight: number) =>
    `@font-face{font-family:'Inter';font-weight:${weight};` +
    `src:url(data:font/woff2;base64,${data}) format('woff2');}`;
  return (
    `${face(normal, 400)}${face(bold, 600)}*{box-sizing:border-box;}` +
    `text,tspan,.apexcharts-legend-text{font-family:'Inter',Arial,sans-serif !important;}`
  );
};
