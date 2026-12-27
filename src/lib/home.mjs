// What the home page computes before it draws: how its slogan breaks into lines, and where its two
// chalk sketches fit on the catalog's shelves. Pure functions, read by src/pages/index.astro and
// tested by test/home.test.mjs.

/**
 * The lines of the slogan, one word each, the last one on the red block. A word of one or two letters
 * never stands alone: it stays on the line of the word before it (« Because / buying is / cheating. »).
 * @param {string} text content/site.yml `header.subtitle`, or its English
 * @returns {string[]}
 */
export function sloganLines(text) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  words.forEach((word, i) => {
    const short = word.replace(/[^\p{L}\p{N}]/gu, '').length <= 2;
    if (short && i > 0 && i < words.length - 1) lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  });
  return lines;
}

/** The cells the last row of a shelf leaves free: `count` products on `columns` columns. */
export const freeCells = (count, columns) => (columns - (count % columns)) % columns;

/** The columns of a shelf on a wide screen and on a medium one (src/pages/index.astro, `.grid`); a phone has one. */
export const WIDE = 3;
export const MEDIUM = 2;

/** The shelf each sketch hangs on, by the id of its section (content/catalog.yml). */
export const MOON_SECTION = 'mounts';
export const ROCKET_SECTION = 'future';

/**
 * The sketch of a shelf, or null. A sketch comes after the last product and never takes a product's
 * place, whatever the catalog holds:
 *   - the moon takes ONE free cell of the last row, on the screens whose row has one (`columns`), and
 *     is not drawn on the others: on a shelf full everywhere, it is null;
 *   - the rocket's sheet takes the free cells of the last row on a wide screen (`span`), or a row of
 *     its own after the last product when that row is full (`span` 0); on the narrower screens it
 *     always has a row of its own.
 * @param {string} section the shelf's section
 * @param {number} count its products
 * @returns {null | { kind: 'moon', columns: number[] } | { kind: 'rocket', span: number }}
 */
export function sketchOf(section, count) {
  if (count < 1) return null;
  if (section === MOON_SECTION) {
    const columns = [MEDIUM, WIDE].filter((n) => freeCells(count, n) > 0);
    return columns.length ? { kind: 'moon', columns } : null;
  }
  if (section === ROCKET_SECTION) return { kind: 'rocket', span: freeCells(count, WIDE) };
  return null;
}
