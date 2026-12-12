/** Most characters on one line of a wrapped axis label. */
export const WRAP_LABEL_LENGTH = 56;

/**
 * Splits a label into lines of at most `maxLength` characters, breaking between words. A word longer
 * than a line is cut, so that no text is ever left out of the label.
 */
export const wrapLabel = (label: string, maxLength: number = WRAP_LABEL_LENGTH): string[] => {
  const lines: string[] = [];
  let line = '';
  const flush = () => {
    if (line) lines.push(line);
    line = '';
  };
  String(label ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .forEach((word) => {
      let rest = word;
      while (rest.length > maxLength) {
        flush();
        lines.push(rest.slice(0, maxLength));
        rest = rest.slice(maxLength);
      }
      if (line && `${line} ${rest}`.length > maxLength) flush();
      line = line ? `${line} ${rest}` : rest;
    });
  flush();
  return lines.length ? lines : [''];
};
