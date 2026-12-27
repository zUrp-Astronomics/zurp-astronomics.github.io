// The preview of a link to the site (Discord and the others read og: and twitter: tags): the home
// page's, which is every page's without an image or a description of its own — the site's card, at its
// stable URL, and the motto —, and the product pages', which keep theirs.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { fixedOf, sheetValue, siteTexts } from '../src/lib/languages.mjs';

const ROOT = join(import.meta.dirname, '..');
const { site: SITE, files } = readConfig(ROOT);
const DIST = files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';
const CARD_URL = new URL('/brand/site-card.jpg', SITE).href;
const MOTTO = siteTexts(ROOT).en.site.header.subtitle;

/** The motto written in the pixels of public/brand/site-card.jpg. Change it only with the image. */
const MOTTO_ON_CARD = 'Because buying is cheating.';

/** What a page of dist/ tells a link unfurler: its two images, its three descriptions. */
function previewOf(file) {
  const doc = new JSDOM(readFileSync(join(DIST, file), 'utf8')).window.document;
  const all = (...selectors) => selectors.map((s) => {
    const found = doc.querySelectorAll(`meta[${s}]`);
    assert.equal(found.length, 1, `${file}: one <meta ${s}>`);
    return found[0].getAttribute('content');
  });
  return {
    images: all('property="og:image"', 'name="twitter:image"'),
    descriptions: all('name="description"', 'property="og:description"', 'name="twitter:description"'),
  };
}

test('1. the home page\'s image, in og:image and twitter:image: the site\'s card at its stable URL, a JPEG of 1200 × 630 px in dist/', { skip }, async () => {
  assert.deepEqual(previewOf('index.html').images, [CARD_URL, CARD_URL]);
  const { format, width, height } = await sharp(join(DIST, 'brand/site-card.jpg')).metadata();
  assert.deepEqual({ format, width, height }, { format: 'jpeg', width: 1200, height: 630 });
});

test('2. the home page\'s description, in its three tags: the site\'s motto, `header.subtitle` in English', { skip }, () => {
  assert.deepEqual(previewOf('index.html').descriptions, [MOTTO, MOTTO, MOTTO]);
});

test('3. the motto of the texts is the one the image of the card is written with', () => {
  assert.equal(
    MOTTO,
    MOTTO_ON_CARD,
    `the English motto (content/en.yml, header.subtitle) is now « ${MOTTO} », and the image of the site's card, public/brand/site-card.jpg, still says « ${MOTTO_ON_CARD} »: make the image again with the new motto, then write it in MOTTO_ON_CARD`,
  );
});

test('4. a product page keeps its own image, never the site\'s card, and its sheet\'s tagline; without a tagline (Hydra), the site\'s motto', { skip }, async () => {
  const { products } = await loadBuiltCatalog();
  const without = [];
  for (const p of products) {
    const { images, descriptions } = previewOf(`${p.slug}/index.html`);
    const own = p.posterPath === null ? `/brand/social/${p.slug}\\.jpg` : `/_astro/${p.slug}\\.[^/]+\\.jpg`;
    assert.match(new URL(images[0]).pathname, new RegExp(`^${own}$`), `${p.slug}: its poster, or its card without one`);
    assert.equal(images[1], images[0], `${p.slug}: the same image in both tags`);
    const tagline = fixedOf(sheetValue(p, 'tagline'));
    if (tagline === undefined) without.push(p.slug);
    for (const d of descriptions) assert.equal(d.trim(), (tagline ?? MOTTO).trim(), `${p.slug}: its description`);
  }
  assert.deepEqual(without, ['hydra'], 'the simulator\'s product without a tagline');
});

test('5. the Low-Tech & DIY panel stays served at its stable URL, for the organisation README', { skip }, () => {
  assert.ok(statSync(join(DIST, 'brand/low-tech-diy.webp')).size > 0);
});
