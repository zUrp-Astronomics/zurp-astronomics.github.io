// One line of text as an image, set in the font of a FILE — or an error: never another font in
// silence. A tool for the site, which composes its own images (a social card, a signature, a
// provisional poster) and brings its own fonts: the engine draws nothing with it and ships no font.
//
//   const { data, width, height } = await textLine('Rock & <roll>', {
//     fontFile: 'src/assets/fonts/Title-Bold.ttf', size: 64, colour: '#f4ead0', maxWidth: 600, spacing: 2,
//   });
//
// THE TRAP. sharp sets a text through Pango and fontconfig, which take the NAME of a font, not its
// file: `fontfile` only adds the file to the fonts of the machine. A name misread — the last words of
// « Some Condensed ExtraBold Italic » are a style to Pango, the family is then « Some » — matches no
// font, and fontconfig gives one of the machine's in its place, without an error. A machine without
// another font shows nothing of it: the fault is seen once online.
//
// THE NAME. The caller gives none. The file is copied to a temporary folder under a family name of
// its own, drawn from its bytes: no word for Pango to read, no font of the machine with the same name.
//
// THE CHECK. A name can still be given another font: a rule of the machine's fontconfig is enough. So
// each line is drawn twice, from two copies of the file that differ by their scale alone: the second
// declares twice the units per em, and is asked at twice the size. From the file, the two images have
// the same size. A font put in the place of both copies knows nothing of the second's scale: its
// second image is twice as large, however close to the file's font it is. This compares no shape and
// no metric of two fonts, so no pair of fonts is too alike for it.
//
// THE CHARACTERS. One the file has no glyph for would be drawn in another font, or as an empty box: it
// is refused first, by name, from the file's character map. This error alone has the property
// `missingCharacters`, the characters the font lacks: a site that draws a text a member wrote tells it
// from the faults of its own (another font, no font file), and chooses what its image becomes.
//
// The same inputs give the same bytes on one machine. From one machine to another the smoothing of
// the edges may differ (fontconfig sets the hinting), not the font. Nothing is read from the network.
// On a machine without a fontconfig setup, « Fontconfig error: Cannot load default config file » is
// printed: harmless.

import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const fail = (message, cause) => new Error(`text line: ${message}`, { cause });

// --- The font file ---------------------------------------------------------------------------------

/** The tables of the font `bytes` (TrueType or OpenType, one font per file), by tag. Throws on anything else. */
function tablesOf(bytes) {
  if (!['\0\x01\0\0', 'OTTO', 'true'].includes(bytes.toString('latin1', 0, 4))) throw new Error('its first bytes are not those of a .ttf or .otf file');
  const tables = new Map();
  for (let i = 0, at = 12; i < bytes.readUInt16BE(4); i++, at += 16) {
    const [offset, length] = [bytes.readUInt32BE(at + 8), bytes.readUInt32BE(at + 12)];
    const tag = bytes.toString('latin1', at, at + 4);
    if (offset + length > bytes.length) throw new Error(`its table « ${tag} » is cut short`);
    tables.set(tag, bytes.subarray(offset, offset + length));
  }
  for (const tag of ['cmap', 'head', 'hhea', 'hmtx', 'maxp']) if (!tables.has(tag)) throw new Error(`it has no table « ${tag} »`);
  if (!['glyf', 'CFF ', 'CFF2'].some((tag) => tables.has(tag))) throw new Error('it has no outlines');
  return tables;
}

/** Whether the font has a glyph for a code point, from its table `cmap`: `(code) => boolean`. */
function coverageOf(cmap) {
  const subtables = Array.from({ length: cmap.readUInt16BE(2) }, (_, i) => {
    const [platform, encoding, offset] = [cmap.readUInt16BE(4 + 8 * i), cmap.readUInt16BE(6 + 8 * i), cmap.readUInt32BE(8 + 8 * i)];
    return { unicode: platform === 0 || (platform === 3 && [1, 10].includes(encoding)), format: cmap.readUInt16BE(offset), at: offset };
  }).filter((s) => s.unicode);
  const full = subtables.find((s) => s.format === 12);
  const basic = subtables.find((s) => s.format === 4);
  if (full) {
    const groups = Array.from({ length: cmap.readUInt32BE(full.at + 12) }, (_, i) => [0, 4, 8].map((k) => cmap.readUInt32BE(full.at + 16 + 12 * i + k)));
    return (code) => groups.some(([first, last, glyph]) => first <= code && code <= last && glyph + code - first !== 0);
  }
  if (!basic) throw new Error('it has no Unicode character map');
  const size = cmap.readUInt16BE(basic.at + 6); // twice the number of segments: the length of each array
  const ends = basic.at + 14;
  const segments = Array.from({ length: size / 2 }, (_, i) => {
    const start = ends + size + 2 + 2 * i;
    const range = start + 2 * size;
    return { first: cmap.readUInt16BE(start), last: cmap.readUInt16BE(ends + 2 * i), delta: cmap.readUInt16BE(start + size), range, offset: cmap.readUInt16BE(range) };
  });
  return (code) => {
    const s = segments.find(({ last }) => code <= last);
    if (!s || code < s.first) return false;
    const glyph = s.offset ? cmap.readUInt16BE(s.range + s.offset + 2 * (code - s.first)) : code;
    return glyph !== 0 && ((glyph + s.delta) & 0xffff) !== 0;
  };
}

/** A table `name` that calls a font `family`, of the style Regular. */
function nameTable(family) {
  const texts = [[1, family], [2, 'Regular'], [4, family], [6, family]].map(([id, text]) => [id, Buffer.from(text, 'utf16le').swap16()]);
  const records = [0, texts.length, 6 + 12 * texts.length];
  let at = 0;
  for (const [id, text] of texts) {
    records.push(3, 1, 0x409, id, text.length, at); // Windows, Unicode, English
    at += text.length;
  }
  const head = Buffer.alloc(2 * records.length);
  records.forEach((v, i) => head.writeUInt16BE(v, 2 * i));
  return Buffer.concat([head, ...texts.map(([, text]) => text)]);
}

/** What makes a font variable, left out of the copies: they are its default instance, what the file draws as it is. */
const VARIATIONS = ['fvar', 'gvar', 'avar', 'cvar', 'HVAR', 'VVAR', 'MVAR', 'STAT'];

/**
 * The bytes of a copy of the font `tables`, called `family`, its units per em multiplied by `scale`.
 * The checksums of the directory stay at 0 and the signature is left out: nothing here reads them.
 */
function copyOf(tables, family, scale) {
  const head = Buffer.from(tables.get('head'));
  head.writeUInt16BE(Math.round(head.readUInt16BE(18) * scale), 18);
  const kept = [...new Map([...tables, ['head', head], ['name', nameTable(family)]])].filter(([tag]) => tag !== 'DSIG' && !VARIATIONS.includes(tag)).sort(([a], [b]) => (a < b ? -1 : 1));
  const power = Math.floor(Math.log2(kept.length));
  const directory = Buffer.alloc(12 + 16 * kept.length);
  directory.write(tables.has('glyf') ? '\0\x01\0\0' : 'OTTO', 'latin1');
  [kept.length, 16 << power, power, 16 * kept.length - (16 << power)].forEach((v, i) => directory.writeUInt16BE(v, 4 + 2 * i));
  const parts = [directory];
  let at = directory.length;
  kept.forEach(([tag, data], i) => {
    directory.write(tag, 12 + 16 * i, 'latin1');
    directory.writeUInt32BE(at, 20 + 16 * i);
    directory.writeUInt32BE(data.length, 24 + 16 * i);
    const padding = Buffer.alloc(-data.length & 3);
    parts.push(data, padding);
    at += data.length + padding.length;
  });
  return Buffer.concat(parts);
}

/** The fonts read by this process, by the SHA-256 of their bytes: fontconfig keeps the path of a copy until the process ends. */
const fonts = new Map();
let folder = null;

/** The font `file`: the characters it has (`covers`), and its two copies, each `{ file, family, scale }`. */
function fontOf(file) {
  let bytes;
  try {
    bytes = readFileSync(file);
  } catch (e) {
    throw fail(`${file}: the font file cannot be read (${e.code ?? e.message})`, e);
  }
  const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
  if (fonts.has(id)) return fonts.get(id);
  let covers, copies;
  try {
    const tables = tablesOf(bytes);
    covers = coverageOf(tables.get('cmap'));
    // Halved rather than doubled above 8192: a font has 16384 units per em at most.
    const other = tables.get('head').readUInt16BE(18) > 8192 ? 0.5 : 2;
    copies = [1, other].map((scale, i) => ({ family: `text-line-${id}-${i}`, scale })).map((c) => ({ ...c, bytes: copyOf(tables, c.family, c.scale) }));
  } catch (e) {
    throw fail(`${file}: not a font that can be read, a .ttf or .otf file is needed — ${e.message}`, e);
  }
  if (!folder) {
    folder = mkdtempSync(join(tmpdir(), 'text-line-'));
    process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  }
  const font = {
    covers,
    copies: copies.map(({ bytes: copy, ...c }) => {
      const path = join(folder, `${c.family}.font`);
      writeFileSync(path, copy);
      return { ...c, file: path };
    }),
  };
  fonts.set(id, font);
  return font;
}

// --- The line --------------------------------------------------------------------------------------

const escapeMarkup = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Pango counts in 1/1024 pt; at 72 dpi, 1 pt is 1 px. */
const pango = (px) => Math.round(px * 1024);

/** `text` drawn from a copy of a font: `{ data, width, height }`, a transparent PNG cut to the ink. */
async function draw(text, copy, { size, colour, spacing }) {
  const span = `<span font_family="${copy.family}" font_size="${pango(size * copy.scale)}" letter_spacing="${pango(spacing)}" foreground="${colour}" fallback="false">${escapeMarkup(text)}</span>`;
  const { data, info } = await sharp({ text: { text: span, fontfile: copy.file, dpi: 72, rgba: true } }).png().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** px between the images of the two copies: the hinting moves an edge by a pixel or so, never by the size of the image. */
const TOLERANCE = 3;
/** px: the size a line is checked at too when its image is too low for its double to be out of TOLERANCE (a small size, a dash). */
const CHECK_SIZE = 128;

/** Whether `image`, `text` drawn from the first copy, is in the font of the file (header: THE CHECK). */
async function isInItsFont(image, text, copies, style) {
  const other = await draw(text, copies[1], style);
  if (Math.abs(image.width - other.width) > TOLERANCE || Math.abs(image.height - other.height) > TOLERANCE) return false;
  if (image.height > 4 * TOLERANCE || style.size === CHECK_SIZE) return true;
  // Its first characters: enough to tell the font, and never too wide to be drawn.
  const start = [...text.trimStart()].slice(0, 32).join('');
  const large = { ...style, size: CHECK_SIZE };
  return isInItsFont(await draw(start, copies[0], large), start, copies, large);
}

/**
 * A line of text as a transparent PNG, cut to its ink, in the font of `fontFile`. Throws, naming the
 * file, when it is absent or not a font, when it has no glyph for a character of the text, and when
 * the text does not come out in its font. The error of a character without a glyph, and no other, has
 * the property `missingCharacters`: those characters, each once, in the order of the text (`string[]`).
 * @param {string} text  as it is read: `&`, `<` and `>` are characters like the others; one line
 * @param {object} options
 * @param {string} options.fontFile  the path of a .ttf or .otf file (from the current directory when it
 *   is relative); a variable font is drawn in its default instance
 * @param {number} options.size  the size of the font, in px
 * @param {string} options.colour  `#rgb` or `#rrggbb`
 * @param {number} [options.maxWidth]  px: a wider line is set smaller, its spacing with it, never cut
 * @param {number} [options.spacing]  px added between the letters
 * @returns {Promise<{ data: Buffer, width: number, height: number }>}
 */
export async function textLine(text, { fontFile, size, colour, maxWidth = Infinity, spacing = 0 } = {}) {
  if (typeof fontFile !== 'string' || !fontFile) throw fail('`fontFile` is the path of a font file');
  if (typeof text !== 'string' || !text.trim()) throw fail('the text is empty');
  if (/[\n\r\v\f\u0085\u2028\u2029]/.test(text)) throw fail(`one line only, not ${JSON.stringify(text)}`);
  if (!(Number.isFinite(size) && size >= 1)) throw fail(`\`size\` is a number of px, 1 or more, not ${size}`);
  if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(colour)) throw fail(`\`colour\` is written #rgb or #rrggbb, not ${colour}`);
  if (!(maxWidth > 0)) throw fail(`\`maxWidth\` is a number of px above 0, not ${maxWidth}`);
  if (!Number.isFinite(spacing)) throw fail(`\`spacing\` is a number of px, not ${spacing}`);

  const file = resolve(fontFile);
  const { covers, copies } = fontOf(file);
  const missing = [...new Set(text)].filter((c) => !covers(c.codePointAt(0)));
  if (missing.length) {
    const named = missing.map((c) => `« ${c} » (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`);
    throw Object.assign(fail(`${file}: the font has no glyph for ${named.join(', ')}, in ${JSON.stringify(text)}`), { missingCharacters: missing });
  }

  let style = { size, colour, spacing };
  let image, faithful;
  try {
    image = await draw(text, copies[0], style);
    while (image.width > maxWidth) {
      // In proportion, and always a step down: the widths of the letters are rounded.
      const smaller = Math.min((style.size * maxWidth) / image.width, style.size - 0.25);
      if (smaller < 1) break;
      style = { ...style, size: smaller, spacing: (spacing * smaller) / size };
      image = await draw(text, copies[0], style);
    }
    faithful = await isInItsFont(image, text, copies, style);
  } catch (e) {
    throw fail(`${file}: ${JSON.stringify(text)} cannot be drawn with this font — ${e.message}`, e);
  }
  if (!faithful) throw fail(`${file}: ${JSON.stringify(text)} came out in another font than this file's — the font configuration of this machine (fontconfig) puts one in its place`);
  if (image.width > maxWidth) throw fail(`${JSON.stringify(text)} does not fit ${maxWidth} px on one line, even at 1 px`);
  return image;
}
