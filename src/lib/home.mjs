// The shelves of the home page's catalog: the `id` of each one's title, and where the page's two chalk
// sketches fit on them (the notes beside the poster are placed by their styles,
// src/components/v2/home/PosterNote.astro). Pure functions, read by src/pages/index.astro and tested by
// test/home.test.mjs.

/**
 * The `id` of the title of a section's shelf, which its `aria-labelledby` names. A section out of the
 * vocabulary is any text a member writes: as it is, a space would make the `id` invalid and cut
 * `aria-labelledby` in two. Letters without accent, digits and hyphens are kept (`shelf-mounts`);
 * every other character is written as its code between underscores (`deep sky`: `shelf-deep_20_sky`).
 * The underscore is one of those others: two different sections never have the same `id`.
 * @param {string} section
 */
export const shelfId = (section) => `shelf-${section.replace(/[^A-Za-z0-9-]/gu, (c) => `_${c.codePointAt(0).toString(16)}_`)}`;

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
