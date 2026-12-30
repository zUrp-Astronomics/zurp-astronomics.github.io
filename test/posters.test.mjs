// What a project puts in its poster, in its sheet or in its manual never stops the publication of the
// site: an image too heavy is served lighter (src/lib/poster-images.ts, in the order of
// src/lib/poster-weight.mjs), a « ↗ » in a link of a manual or in a text of a sheet is a word like
// another (scripts/lib/check-style.mjs). And a poster whose file says its orientation is upright on its
// social card (src/lib/social-card.ts); one that is not square is whole, in its proportions and centred in
// the same square as the others, on the card, on its page and on its tile.
//
// Every picture here is made by this file. Test 3 builds a site of its own, from a catalog of such
// pictures, in a temporary root; test 2c, the only one to read dist/, is run after a build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';

import { socialCard } from '../src/lib/social-card.ts';
import { readConfig } from '../zurp-o-matic/config.mjs';
import { styled } from './support.mjs';

const ROOT = join(import.meta.dirname, '..');
const MAX_BYTES = 614_400; // scripts/check-dist.mjs

// 1 -------------------------------------------------------------------------------------------------
test('1. src/lib/poster-weight.mjs is the copy, to the byte, of the file common to the three sites', () => {
  assert.equal(
    createHash('sha256').update(readFileSync(join(ROOT, 'src/lib/poster-weight.mjs'))).digest('hex'),
    'd182634ef6b9fae0afc8496e5a9331cc8970c855ec048a9c65187c79f15ba019',
    'src/lib/poster-weight.mjs is common to the three sites (zUrp Astronomics, zUrp Embedded, zUrp SoftWorks) and comes from zurp-embedded-site: never change it here, comments included. To change it, change it in zurp-embedded-site, copy its file here as it is, and write its new SHA-256 in this test',
  );
});

// 2 -------------------------------------------------------------------------------------------------
test('2. the social card shows a poster upright, whatever orientation its file says; without one, as it is', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'zurp-card-'));
  try {
    const card = async (name, bytes) => {
      const fsPath = join(dir, name);
      writeFileSync(fsPath, bytes);
      return Buffer.from(await (await socialCard({ fsPath }, 'Gizmo', 'Any poster', 'zUrp')).arrayBuffer());
    };
    // Red on its left half as it is stored: orientation 6 (a quarter turn clockwise) puts the red at the top.
    const stored = sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#0000ff"/><rect width="300" height="600" fill="#ff0000"/></svg>'));
    const plain = await stored.clone().jpeg().toBuffer();
    const turned = await stored.clone().withMetadata({ orientation: 6 }).jpeg().toBuffer();
    assert.deepEqual([(await sharp(plain).metadata()).orientation, (await sharp(turned).metadata()).orientation], [undefined, 6]);
    /** The colour of the card at two places of its poster (576 px square at 32 px of the corner). */
    const seen = async (image) => {
      const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      return [[464, 176], [176, 464]].map(([x, y]) => (data[(y * info.width + x) * 3] > 128 ? 'red' : 'blue'));
    };
    assert.deepEqual(await seen(await card('turned.jpg', turned)), ['red', 'blue'], 'orientation 6: red at the top right, blue at the bottom left');
    assert.deepEqual(await seen(await card('plain.jpg', plain)), ['blue', 'red'], 'no orientation: the picture as stored');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** A poster of `w` × `h` px: a red rim, a blue middle. */
const RIM = 40;
const rimmed = (w, h) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#ff0000"/><rect x="${RIM}" y="${RIM}" width="${w - 2 * RIM}" height="${h - 2 * RIM}" fill="#0000ff"/></svg>`)).png().toBuffer();

test('2b. the social card shows a poster twice as wide as high, or as high as wide, whole, in its proportions, in the middle of the square of the others, the card\'s wall on what it leaves; a square one fills it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'zurp-card-'));
  try {
    for (const [w, h] of [[1200, 600], [600, 1200], [900, 900]]) {
      const fsPath = join(dir, `${w}x${h}.png`);
      writeFileSync(fsPath, await rimmed(w, h));
      const card = Buffer.from(await (await socialCard({ fsPath }, 'Gizmo', 'Any poster', 'zUrp')).arrayBuffer());
      const { data, info } = await sharp(card).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const seen = (x, y) => {
        const [r, , b] = data.subarray((Math.round(y) * info.width + Math.round(x)) * 3);
        return r > 128 && b < 100 ? 'red' : b > 128 && r < 100 ? 'blue' : Math.max(r, b) < 80 ? 'wall' : `${r}, ${b}`;
      };
      const scale = 576 / Math.max(w, h);
      const [dw, dh] = [w * scale, h * scale];
      const [left, top] = [32 + (576 - dw) / 2, 32 + (576 - dh) / 2];
      const rim = (RIM * scale) / 2;
      const where = `${w} × ${h}`;
      // Each side: the wall just out of the poster, then its rim, then its middle.
      for (const [side, at] of Object.entries({
        left: (d) => [left + d, 320],
        right: (d) => [left + dw - 1 - d, 320],
        top: (d) => [320, top + d],
        bottom: (d) => [320, top + dh - 1 - d],
      })) assert.deepEqual([-8, rim, 3 * rim].map((d) => seen(...at(d))), ['wall', 'red', 'blue'], `${where}: its ${side}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const DIST = readConfig(ROOT).files.dist;
test('2c. the page of a product and its tile show any poster whole, in its proportions, in the middle of a square, the black of the posters on what it leaves, never the wall; the tile takes 2.6 % at most off each side', { skip: !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first' }, () => {
  const read = (file) => new JSDOM(readFileSync(join(DIST, file), 'utf8')).window.document;
  const square = (ratio) => /^1(\s*\/\s*1)?$/.test(ratio);
  const percent = (v) => Number(v.match(/^(-?[\d.]+)%$/)[1]);
  const places = { page: read('basilisk/index.html').querySelector('.mount img'), tile: read('index.html').querySelector('.tile img[data-catalog-tile]') };
  for (const [place, img] of Object.entries(places)) {
    const css = styled(img.ownerDocument);
    for (const width of [320, 719, 720, 1440]) {
      const where = `${place}, ${width} px`;
      const get = (p, el = img) => css.value(el, p, width);
      assert.equal(get('object-fit'), 'contain', `${where}: whole, in its proportions`);
      assert.ok([undefined, 'center', '50%', '50% 50%'].includes(get('object-position')), `${where}: in the middle`);
      // The image's box, square; on the tile, that of its frame but for the margin it cuts.
      if (place === 'page') assert.deepEqual([get('width'), get('height'), square(get('aspect-ratio'))], ['100%', 'auto', true], where);
      else {
        const frame = img.parentElement;
        assert.ok(square(get('aspect-ratio', frame)), `${where}: a square frame`);
        const [w, h, top, left] = ['width', 'height', 'top', 'left'].map((p) => percent(get(p)));
        assert.equal(w, h, `${where}: a square image`);
        for (const cut of [-top, h + top - 100, -left, w + left - 100]) assert.ok(cut >= 0 && cut <= 2.61, `${where}: ${cut} % cut`);
      }
      // What lies right under the image: its own ground, else that of the nearest element that has one.
      let on = img;
      const groundOf = (el) => get('background', el) ?? get('background-color', el);
      while (groundOf(on) === undefined) on = on.parentElement;
      assert.ok(img.closest('.mount, .frame').contains(on), `${where}: a ground of the poster's own frame`);
      const black = ['--z2-soot', '--z2-soot-deep'].map((v) => css.resolved(img, v, width));
      assert.ok(black.includes(css.substitute(on, groundOf(on), width).trim()), `${where}: ${groundOf(on)}`);
    }
  }
});

// 3 -------------------------------------------------------------------------------------------------
/** A noise of squares of `grain` px, each channel `amplitude` around the middle, by a generator of fixed seed. */
async function noise(width, height, { grain = 2, amplitude = 127 } = {}) {
  const [w, h] = [width / grain, height / grain];
  const data = Buffer.alloc(w * h * 3);
  for (let i = 0, state = 299; i < data.length; i++) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    data[i] = 128 + ((state >>> 16) & 1 ? amplitude : -amplitude);
  }
  return sharp(data, { raw: { width: w, height: h, channels: 3 } }).resize(width, height, { kernel: 'nearest' }).png().toBuffer();
}

/** The products of the site built here, each with its poster. */
const POSTERS = {
  // Too heavy at the top of its page and in its og:image.
  noisy: () => noise(1254, 1254),
  // Too heavy at 600 px too, its tile and its stable URL: five times higher than wide.
  'noisy-strip': () => noise(600, 3000),
  // Wider than the widest of its page's srcset, and light.
  'wide-light': () => sharp({ create: { width: 1800, height: 1800, channels: 3, background: '#e3c98f' } }).png().toBuffer(),
  // As wide, its fallback src alone too heavy: a fine grain, which the reduction to 1254 px blurs.
  'wide-heavy': () => noise(2400, 2400, { grain: 1, amplitude: 40 }),
};

/** What their sheets write besides, « ↗ » in every text: first each place of the tile of the home page, a link. */
const TEXTS = {
  noisy: { name: 'Noisy ↗' },
  'noisy-strip': { tagline: { fr: '↗ Plus haut', en: 'Higher ↗ & "further"' } },
  'wide-light': { posterAlt: { fr: 'De a > b ↗', en: 'From a > b ↗' } },
  'wide-heavy': { slogan: 'Up ↗', category: 'Rocket ↗', basedOn: 'Another ↗', description: { fr: ['Un ↗', 'Deux'], en: ['One ↗', 'Two'] } },
};

test('3. a site whose products have too heavy a poster or image of a manual, and a « ↗ » in a link of a manual and in every text of a sheet, a block of code, a table and the link of an absent image in a manual, is built and passes scripts/check-dist.mjs: every image under the ceiling; what holds at the settings of the page keeps them; nothing published but what a page shows', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-posters-'));
  try {
    // The site's own code and texts, its dependencies linked, a simulator of these products alone.
    for (const name of ['src', 'public', 'content', 'scripts', 'zurp-o-matic', 'astro.config.mjs', 'package.json', 'zurp-o-matic.yml']) cpSync(join(ROOT, name), join(root, name), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'));
    const assetsOf = (slug) => join(root, 'catalog-simulator', 'repos', slug, '9_Assets');
    for (const [slug, poster] of Object.entries(POSTERS)) {
      mkdirSync(assetsOf(slug), { recursive: true });
      writeFileSync(join(assetsOf(slug), 'poster.png'), await poster());
      writeFileSync(join(assetsOf(slug), 'zurp.yml'), JSON.stringify({ name: slug, section: 'gadgets', status: 'wip', poster: 'poster.png', ...TEXTS[slug] })); // JSON is YAML
    }
    const manual = join(assetsOf('noisy'), 'manual');
    mkdirSync(manual);
    writeFileSync(join(manual, 'view.png'), await noise(1600, 1200));
    writeFileSync(join(manual, 'overview.en.md'), '## Links\n\n[Datasheet ↗](https://example.org)\n\n[![Gone](absent.png)](https://example.org/gone)\n\n```\na block of code\n```\n\n| a | table |\n| --- | --- |\n| of | a manual |\n\n![The view](view.png)\n\nThe end.\n');

    const run = (...args) => promisify(execFile)(process.execPath, args, { cwd: root, maxBuffer: 1e8, env: { ...process.env, ZURP_CATALOG: 'simulator', ASTRO_TELEMETRY_DISABLED: '1' } });
    await run(join('node_modules', 'astro', 'bin', 'astro.mjs'), 'build');
    const dist = join(root, 'dist');
    const { stdout } = await run(join('scripts', 'check-dist.mjs')); // it exits 1 on an image too heavy, or on a link
    assert.match(stdout, /— 4 product\(s\): /);

    const docOf = (page) => new JSDOM(readFileSync(join(dist, page), 'utf8')).window.document;
    const home = docOf('index.html');
    const srcset = (img) => img.getAttribute('srcset').split(', ').map((c) => c.split(' '));
    /** The bytes of a poster at given settings, as the site encodes them. */
    const encoded = (slug, width, quality) => sharp(join(assetsOf(slug), 'poster.png'), { failOn: 'none', pages: -1 }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality }).toBuffer();
    const cited = new Set();
    const read = {};
    for (const slug of Object.keys(POSTERS)) {
      const page = docOf(`${slug}/index.html`);
      const top = page.querySelector('.mount img');
      const tile = home.querySelector(`a[href*="${slug}"] img[data-catalog-tile]`);
      const og = new URL(page.querySelector('meta[property="og:image"]').content).pathname;
      const shown = [...page.querySelectorAll('[data-manual-text] img')].map((img) => img.getAttribute('src'));
      const urls = [...[top, tile].flatMap((img) => [img.getAttribute('src'), ...srcset(img).map(([url]) => url)]), og, ...shown];
      for (const url of urls) cited.add(url);
      const said = [];
      for (const url of new Set([...urls, `/brand/posters/${slug}.webp`, `/brand/social/${slug}.jpg`])) {
        const bytes = statSync(join(dist, url)).size;
        const { width } = await sharp(join(dist, url)).metadata();
        said.push(`${width} px ${bytes}`);
        assert.ok(bytes <= MAX_BYTES, `${slug}: ${url} weighs ${bytes} bytes`);
      }
      for (const [url, descriptor] of [...srcset(top), ...srcset(tile)]) assert.equal(`${(await sharp(join(dist, url)).metadata()).width}w`, descriptor, `${slug}: ${url} is as wide as its srcset says`);
      t.diagnostic(`${slug}: ${said.join(', ')}`);
      read[slug] = { top, tile, shown };
    }

    // The texts of the sheets are shown as written, « ↗ » included, in both languages.
    const tileOf = (slug) => home.querySelector(`a.tile[href*="/${slug}/"]`);
    const saidIn = (el) => ['fr', 'en'].map((lang) => el.querySelector(`[lang="${lang}"]`).textContent);
    assert.equal(tileOf('noisy').querySelector('.name').textContent, TEXTS.noisy.name);
    assert.deepEqual(saidIn(tileOf('noisy-strip').querySelector('.tagline')), Object.values(TEXTS['noisy-strip'].tagline));
    assert.equal(read['wide-light'].tile.getAttribute('alt'), TEXTS['wide-light'].posterAlt.en);
    assert.equal(docOf('noisy/index.html').querySelector('h1').textContent, TEXTS.noisy.name);
    assert.deepEqual(saidIn(docOf('noisy-strip/index.html').querySelector('.pitch')), Object.values(TEXTS['noisy-strip'].tagline));

    // The pictures are what they are here for: too heavy at the settings of the page, or not.
    for (const [slug, width] of [['noisy', 1254], ['noisy-strip', 600], ['wide-heavy', 2400]]) {
      const { length } = await encoded(slug, width, 76);
      assert.ok(length > MAX_BYTES, `${slug}: ${length} bytes at ${width} px`);
    }
    assert.ok((await sharp(join(manual, 'view.png')).webp({ quality: 80 }).toBuffer()).length > MAX_BYTES);
    assert.equal(read.noisy.shown.length, 1, 'the image of the manual is shown');

    // The manual's block of code and table, on the page: stops of the keyboard, named; the link of an absent image is gone.
    const text = docOf('noisy/index.html').querySelector('[data-manual-text]');
    assert.deepEqual([...text.querySelectorAll('[tabindex="0"]')].map((el) => [el.tagName, el.getAttribute('aria-label')]), [['PRE', 'Code block'], ['FIGURE', 'Table']]);
    assert.deepEqual([...text.querySelectorAll('a')].map((a) => a.getAttribute('href')), ['https://example.org']);

    // What holds keeps the settings of the page, to the byte.
    for (const slug of ['wide-light', 'wide-heavy']) {
      const { top, tile } = read[slug];
      assert.deepEqual([top, tile].map((img) => srcset(img).map(([, w]) => w)), [['400w', '640w', '960w', '1254w'], ['320w', '480w', '600w']], `${slug}: every width`);
      for (const [url, w] of srcset(top)) assert.ok(readFileSync(join(dist, url)).equals(await encoded(slug, parseInt(w, 10), 76)), `${slug}: ${w}, at the page's settings`);
    }
    // The fallback src of the top of the page: as wide as the original while it holds.
    const fallback = async (slug) => (await sharp(join(dist, read[slug].top.getAttribute('src'))).metadata()).width;
    assert.deepEqual([await fallback('wide-light'), await fallback('wide-heavy')], [1800, 1254]);

    // Weighing publishes nothing: neither an original nor an image no page shows.
    const own = new RegExp(`^(${Object.keys(POSTERS).join('|')}|view|[0-9a-f]{64})\\.`);
    const published = readdirSync(join(dist, '_astro')).filter((f) => own.test(f)).map((f) => `/_astro/${f}`);
    assert.deepEqual(published.sort(), [...cited].sort());

    // The net stays: one byte over the ceiling, whatever the image, and the site is refused.
    writeFileSync(join(dist, 'heavy.webp'), Buffer.alloc(MAX_BYTES + 1));
    await assert.rejects(run(join('scripts', 'check-dist.mjs')), /image too heavy: dist\/heavy\.webp is 614401 bytes/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
