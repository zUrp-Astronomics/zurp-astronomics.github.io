// A product's poster never stops the publication by its weight (ticket #198): scripts/check-dist.mjs
// refuses an image of dist/ over MAX_IMAGE_BYTES, and a refusal stops the whole site. A poster is any
// picture a project chooses, of any proportions: a very noisy one weighs over 1 MB at the site's
// settings (1200 px, quality 78). This module holds the order in which a poster too heavy is made
// lighter; src/lib/poster-images.ts weighs the images the site makes of it, one by one, as the build
// encodes them. A poster that holds at the first encoding, the settings of the page, keeps it: its
// images are the same to the byte.
//
// THE ORDER: the quality first, down to QUALITY_DROP under the settings', at the widths asked; then the
// widest image goes, the settings' quality back — a narrower image at a fair quality beats a wide one
// in blocks —; once a single width is left, it narrows. Whatever the poster, one holds in the end.

/** bytes: the ceiling of every image of dist/ (MAX_IMAGE_BYTES of scripts/check-dist.mjs). */
export const MAX_IMAGE_BYTES = 600 * 1024;

const QUALITY_STEP = 10;
/** The most the quality goes down before the width does. */
export const QUALITY_DROP = 30;
/** What is left of the last width at each step. */
const NARROWER = 0.8;

/**
 * The encodings to try, in their order: the widths of the images of one poster (ascending) and their
 * quality. The first is the settings'.
 * @param {number[]} widths
 * @param {number} quality
 * @returns {Generator<{ widths: number[], quality: number }>}
 */
export function* encodings(widths, quality) {
  let left = [...new Set(widths)].sort((a, b) => a - b);
  while (left.at(-1) >= 1) {
    for (let q = quality; q >= quality - QUALITY_DROP; q -= QUALITY_STEP) yield { widths: [...left], quality: q };
    left = left.length > 1 ? left.slice(0, -1) : [Math.floor(left[0] * NARROWER)];
  }
}

/**
 * The first of these encodings whose every image is under the ceiling.
 * @param {number[]} widths
 * @param {number} quality
 * @param {(encoding: { widths: number[], quality: number }) => AsyncIterable<number> | Iterable<number>} weights
 *   the weight in bytes of each image of an encoding, as the build makes it; read up to the first one too heavy
 * @param {string} where the poster, for the message
 */
export async function underCeiling(widths, quality, weights, where) {
  attempt: for (const encoding of encodings(widths, quality)) {
    for await (const bytes of weights(encoding)) if (bytes > MAX_IMAGE_BYTES) continue attempt;
    return encoding;
  }
  throw new Error(`poster: ${where} stays over ${MAX_IMAGE_BYTES} bytes at every width and quality`);
}
