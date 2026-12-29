// The text of the images the site draws (the social cards, src/lib/social-card.ts; the READMEs'
// signature, src/lib/signature-image.mjs), set by sharp (Pango) in Black Ops One, their face, from the
// font file vendored in src/assets/fonts/: never a font of the machine.

import sharp from 'sharp';

/**
 * The font file, from the repository root, where the build and the tests run: the bundled endpoints do
 * not live next to their source. Each image resolves it, and fails when it is not there.
 */
export const IMAGE_FONT_FILE = 'src/assets/fonts/BlackOpsOne-Regular.ttf';
const FONT = 'Black Ops One';

/** A text as Pango markup reads it literally. */
export const escapeMarkup = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * A line of text as a transparent PNG, set at `size` px (72 dpi: 1 pt = 1 px); only a line wider than
 * `maxWidth` is shrunk to fit it.
 * @param {string} markup Pango markup
 * @param {number} size
 * @param {number} maxWidth
 * @param {string} fontfile
 */
export async function textLine(markup, size, maxWidth, fontfile) {
  const render = (text) =>
    sharp({ text: { text: markup, fontfile, rgba: true, align: 'centre', ...text } })
      .png()
      .toBuffer({ resolveWithObject: true });
  let { data, info } = await render({ font: `${FONT} ${size}`, dpi: 72 });
  if (info.width > maxWidth) {
    ({ data, info } = await render({ font: FONT, width: maxWidth, height: info.height }));
  }
  return { data, width: info.width, height: info.height };
}
