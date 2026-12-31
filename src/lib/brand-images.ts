// Stable-URL brand images for the GitHub READMEs: convention + renderer.
//
// WHY. Astro serves optimised images under /_astro/<name>.<hash>.webp: the address changes every
// time the image does. The READMEs of the GitHub organisation and of the product repositories
// link brand images BY URL, so they need addresses that never depend on the content.
//
// THE CONVENTION (what the READMEs link to — keep it stable, a README link is never updated):
//
//   https://zurp-astronomics.github.io/brand/low-tech-diy.webp        the worn "Low-Tech & DIY" panel
//                                                                     800 px wide (3:2, README header)
//   https://zurp-astronomics.github.io/brand/posters/<slug>.webp      series 2 poster of one product
//                                                                     600 × 600 px, <slug> = the
//                                                                     product's `slug` in the catalog
//                                                                     (src/data/catalog.ts)
//   https://zurp-astronomics.github.io/brand/icons/<slug>.webp        the image of one project in the
//                                                                     organisation README, 300 px wide at
//                                                                     most: the file `icon` of its sheet
//                                                                     names (often the poster's), only
//                                                                     when it can be shown
//   https://zurp-astronomics.github.io/brand/social/<slug>.jpg        GitHub "Social preview" card of
//                                                                     one product's repository,
//                                                                     1280 × 640 px JPEG (GitHub's
//                                                                     recommended size, < 1 MB)
//
// One more stable URL lives with the site icons, from the same drawing (src/lib/site-icons.ts):
//   https://zurp-astronomics.github.io/brand/avatar.png               the GitHub organisation avatar
//                                                                     480 × 480 px PNG
// And one, not an image, with the status badge of the product READMEs (src/lib/status-badge.mjs):
//   https://zurp-astronomics.github.io/brand/status/<slug>.json       shields.io endpoint JSON, the
//                                                                     product's status (ticket #53)
// And two, SVG badges drawn by the site, with the licence badges of the product READMEs
// (src/lib/license-badge.mjs, ticket #75):
//   https://zurp-astronomics.github.io/brand/badges/<slug>/software.svg   the software licence badge
//   https://zurp-astronomics.github.io/brand/badges/<slug>/hardware.svg   the hardware licence badge
//                                                                     (an empty SVG when the
//                                                                     repository declares none)
// And two with the footer block of the product READMEs (content/readme-kit/product-footer.md, ticket #115):
//   https://zurp-astronomics.github.io/brand/zurp-plate.webp          the zUrp Astronomics enamel plate
//                                                                     (the site header's photo), 800 px
//                                                                     wide WebP (~400 px displayed, 2×)
//   https://zurp-astronomics.github.io/brand/signature.png            the signature, drawn from
//                                                                     content/site.yml (`signature`,
//                                                                     `header.subtitle`), 800 px wide
//                                                                     opaque PNG (src/lib/signature-image.mjs)
// And one for the site itself, which link unfurlers keep in memory:
//   https://zurp-astronomics.github.io/brand/site-card.jpg            the site's social card (og:image of the
//                                                                     home page and of any page without its
//                                                                     own, V2Layout.astro): the enamel plate,
//                                                                     the English motto under it, a black band
//                                                                     with a red stripe along the bottom,
//                                                                     1200 × 630 px JPEG
//
// Panel, posters and icons are WebP; the social cards are JPEG (GitHub's upload form takes PNG, JPG or
// GIF). All under the 614 400-byte ceiling of scripts/check-dist.mjs: a poster too heavy at its size
// is served lighter, then narrower (brandPoster, src/lib/poster-images.ts), and so is an icon.
//
// HOW. Static endpoints write them at build time, from the SAME sources as the site, so they
// follow the next poster change on their own (nothing is copied by hand, but the site's card):
//   src/pages/brand/low-tech-diy.webp.ts        ← src/assets/header/low-tech-diy-poster.webp
//   src/pages/brand/posters/[slug].webp.ts      ← each catalog product's `poster` (src/data/catalog.ts:
//                                                 the product repository's sheet)
//   src/pages/brand/icons/[slug].webp.ts        ← the file `icon` names in the product's repository,
//                                                 read and encoded with the catalog, outside Astro's
//                                                 image service (src/lib/project-icon.mjs)
//   src/pages/brand/social/[slug].jpg.ts        ← each product's `poster`, `name`, `slogan`
//                                                 (composition: src/lib/social-card.ts)
//   src/pages/brand/zurp-plate.webp.ts          ← src/assets/header/zurp-astronomics-plate.webp
//   src/pages/brand/signature.png.ts            ← content/site.yml (src/lib/signature-image.mjs)
// The site's card is no endpoint: public/brand/site-card.jpg, the human's file, served as it is. It is
// not drawn at build time because its motto is set in Archivo Expanded, which the repository holds only
// as the browsers' files of the pages (src/assets/fonts/fonts.css), cut by alphabet, and not as a font
// the site draws images with. The motto (content/en.yml, `header.subtitle`) is therefore frozen in it:
// change the text, and the image has to be made again (test/social-card.test.mjs fails until it is).
// The README kit (zurp-o-matic/readme-kit.mjs → readme-kit/) links these URLs: its templates,
// content/readme-kit/*.md, write out in full those they cite — change the path of an endpoint above and
// there together, or never.
// The other pixels go through Astro's own configured image service (sharp), the one the pages use.
// zurp-o-matic/kit-urls.mjs, run after the build and the kit (CI and deployment), fails when a URL of
// the site the README kit cites is not a file of dist/: a broken README link turns CI red. A file the
// kit does not cite is not checked there.
// A poster read from a product repository is a local file too (.zurp-catalog/posters/<slug>.<ext>,
// imported by the content layer's image()): it has the same `fsPath`, and the same rule holds.

import { readFile } from 'node:fs/promises';
import type { ImageMetadata } from 'astro';
import { getConfiguredImageService, imageConfig } from 'astro:assets';

/** The published paths the pages link too, relative to the site root. */
export const brandSocialPath = (slug: string) => `brand/social/${slug}.jpg`;
export const SITE_CARD_PATH = 'brand/site-card.jpg';

/** README sizes: posters ~600 px (a README column), the panel a header-wide 800 px. */
export const BRAND_POSTER_WIDTH = 600;
export const BRAND_PANEL_WIDTH = 800;
/** The README footer's plate (2172 × 724 source): ~400 px displayed, at double density. */
export const BRAND_PLATE_WIDTH = 800;

/** The original file of an imported image: `fsPath` is the one property to read (encodeWebp says why). */
export function sourcePath(image: ImageMetadata): string {
  const fsPath = (image as ImageMetadata & { fsPath?: string }).fsPath;
  if (!fsPath) {
    throw new Error('brand image: no fsPath on the imported image — Astro internals changed?');
  }
  return fsPath;
}

/** Astro's configured image service, the one the pages' images go through. */
export async function localImageService() {
  const service = await getConfiguredImageService();
  if (!('transform' in service) || typeof service.transform !== 'function') {
    throw new Error('brand image: the configured image service cannot transform local images');
  }
  return service;
}

/**
 * Re-encodes an imported image (src/assets/…, a poster) as a WebP of the given width. Reads the
 * original file through the import's `fsPath`, which Astro exposes on image imports evaluated
 * server-side (static endpoints are). No fallback: if it is ever missing, the build fails here rather
 * than publishing a wrong or empty file.
 *
 * ⚠ Touch nothing else on `image` (not even `image.src`): on a static build, reading a property of
 * an image import marks the ORIGINAL file as used, and Astro then copies it to dist/_astro as is
 * (the 1536 px panel source is ~840 KB, over the weight ceiling). `fsPath` is the one property
 * that does not.
 */
export async function encodeWebp(image: ImageMetadata, width: number, quality: number) {
  const fsPath = sourcePath(image);
  const service = await localImageService();
  const source = await readFile(fsPath);
  const { data } = await service.transform(
    new Uint8Array(source),
    { src: fsPath, width, format: 'webp', quality },
    imageConfig,
  );
  return data;
}

/** That WebP as an endpoint Response. */
export async function brandWebp(image: ImageMetadata, width: number, quality: number): Promise<Response> {
  return new Response(await encodeWebp(image, width, quality), { headers: { 'Content-Type': 'image/webp' } });
}
