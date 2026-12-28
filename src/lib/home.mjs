// Where the home page's two chalk sketches of the catalog fit on its shelves (the notes beside the
// poster are placed by their styles, src/components/v2/home/PosterNote.astro). Pure functions, read by
// src/pages/index.astro and tested by test/home.test.mjs.

/** The cells the last row of a shelf leaves free: `count` products on `columns` columns. */
export const freeCells = (count, columns) => (columns - (count % columns)) % columns;

/** The columns of a shelf from 720 px of window on (src/pages/index.astro, `.grid`). */
export const COLUMNS = 3;

/** The shelf each sketch hangs on, by the id of its section (content/catalog.yml). */
export const MOON_SECTION = 'mounts';
export const ROCKET_SECTION = 'future';

/**
 * The sketch of a shelf, or null. A sketch comes after the last product and never takes a product's
 * place, whatever the catalog holds:
 *   - the moon takes ONE free cell of the last row; on a full row, it is null;
 *   - the rocket's sheet takes the free cells of the last row (`span`), or a row of its own after the
 *     last product when that row is full (`span` 0).
 * Under 720 px (the styles of the two sketches), the moon is not drawn and the sheet always has a row
 * of its own.
 * @param {string} section the shelf's section
 * @param {number} count its products
 * @returns {null | { kind: 'moon' } | { kind: 'rocket', span: number }}
 */
export function sketchOf(section, count) {
  if (count < 1) return null;
  const free = freeCells(count, COLUMNS);
  if (section === MOON_SECTION) return free > 0 ? { kind: 'moon' } : null;
  if (section === ROCKET_SECTION) return { kind: 'rocket', span: free };
  return null;
}
