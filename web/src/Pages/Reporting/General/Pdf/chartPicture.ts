import { ChartPicture } from './reportPdf.definitions';

/** Three times the size on screen: about 340 dots per inch at the width of an A4 page. */
const SCALE = 3;

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The chart could not be drawn'));
    image.src = url;
  });

/**
 * A sharp picture of a drawn chart. ApexCharts' own export is not used: its `scale` makes the picture
 * larger, but not the chart in it.
 */
export const chartPicture = async (svg: SVGSVGElement, styles: string): Promise<ChartPicture> => {
  const { width, height } = svg.getBoundingClientRect();

  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('viewBox', `0 0 ${width} ${height}`);
  copy.setAttribute('width', `${width * SCALE}`);
  copy.setAttribute('height', `${height * SCALE}`);
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = styles;
  copy.insertBefore(style, copy.firstChild);

  // A data URL, not a blob URL: the legend is HTML, which makes a canvas unreadable from a blob URL
  const source = new XMLSerializer().serializeToString(copy);
  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * SCALE);
  canvas.height = Math.round(height * SCALE);
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('The chart could not be drawn');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  return { dataUrl: canvas.toDataURL('image/png'), width, height };
};
