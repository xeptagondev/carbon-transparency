/** An A4 page, in millimetres. */
export const PAGE = { width: 210, height: 297, margin: 15, top: 15, bottom: 277 };

export const CONTENT_WIDTH = PAGE.width - 2 * PAGE.margin;

const MAX_CHARTS_PER_PAGE = 2;

/** Where the next block goes, and how many charts the page already has. */
export type PagePosition = { y: number; charts: number };

/** A block is never cut: it goes to a new page when it does not fit, or would be a third chart. */
export const needsNewPage = (
  position: PagePosition,
  block: { height: number; charts: number }
): boolean => {
  if (position.y <= PAGE.top) return false;
  if (position.y + block.height > PAGE.bottom) return true;
  return (
    block.charts > 0 && position.charts > 0 && position.charts + block.charts > MAX_CHARTS_PER_PAGE
  );
};

/**
 * Sizes in millimetres of pictures drawn at `drawnWidth` pixels for the full width of the page. They
 * are only made smaller, all by the same amount, when together they are higher than `maxHeight`.
 */
export const fitPictures = (
  pictures: { width: number; height: number }[],
  drawnWidth: number,
  maxHeight: number
): { width: number; height: number }[] => {
  const scale = CONTENT_WIDTH / drawnWidth;
  const total = pictures.reduce((sum, picture) => sum + picture.height * scale, 0);
  const shrink = total > maxHeight ? maxHeight / total : 1;
  return pictures.map(({ width, height }) => ({
    width: width * scale * shrink,
    height: height * scale * shrink,
  }));
};
