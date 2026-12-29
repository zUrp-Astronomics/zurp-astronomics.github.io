#!/usr/bin/env node
// SOURCE: zurp-astronomics-site — post-build guard on dist/: the rendering of zUrp Astronomics — image weight ceiling, what each product page offers to install, its manual, its GitHub link, the styles
// AUTHOR: engineer
// DATE: 2026-10-03
// REVISED: 2026-10-10 (ticket #79) — cut down to the external contracts: what the human cannot see by
//   looking at the deployed site. Image dimensions and decoding, version and licence stamps, tile
//   order and width are gone: they are visible on the site.
// REVISED: 2026-10-12 (ticket #96) — the firmware TOML of each chip, at its stable URL, and every part
//   it cites, in dist/ at the size the catalog gives
// REVISED: 2026-10-12 (ticket #96, review) — what each product page shows of it: the « Flash » block
//   when the catalog holds a firmware, none (and no firmware/ folder) when it does not
//   (scripts/lib/check-firmware.mjs)
// REVISED: 2026-10-12 (ticket #101) — the ESP Launchpad TOML checks are gone: for a product whose
//   catalog holds an ESP Web Tools publication, its manifest and every file it names in dist/ at the
//   size the catalog gives, and the page's button on that manifest; on every page, the #install block
//   as the catalog says (scripts/lib/check-install.mjs)
// REVISED: 2026-10-16 (ticket #107) — the web bench: its file in dist/<slug>/bench/ byte for byte
//   the catalog's, its button, frame and « new tab » link in the #install block; none without one
// REVISED: 2026-10-20 (ticket #111) — the manual: on every page, its tabs as the built catalog says
//   (none without a manual), the #install block in the Setup tab, its images in dist/<slug>/manual/
// REVISED: 2026-10-21 (ticket #119) — no file of dist/ holds the marker of the simulator's manual
//   files that must not be published; « About » only without the tab that replaces it (site.yml)
//   byte for byte (scripts/lib/check-manual.mjs)
// REVISED: 2026-10-20 (ticket #115) — the two stable URLs of the product READMEs' footer block:
//   brand/zurp-plate.webp (the enamel plate) and brand/signature.png (the signature)
// REVISED: 2026-10-21 (ticket #117) — the GitHub link of every product page, on the row of its
//   manual's tabs (scripts/lib/check-manual.mjs); the site's styles straight but for the exceptions
//   scripts/lib/check-style.mjs names, still under the pointer, ↗ on every link opening a new tab
// STATUS: active
//
// Usage: node scripts/check-dist.mjs [distDir]   (default: dist/ at the repo root)
// Runs after the build, in CI (.gitea/workflows/ci.yml) and in the deploy workflow
// (.github/workflows/deploy.yml). Needs the catalog snapshot the build wrote
// (.zurp-catalog/remote.json): the products are THE CATALOG THE SITE WAS BUILT WITH, assembled by
// zurp-o-matic/catalog/built.mjs — never a hard-coded list.
//
// The URLs of the site the READMEs cite are not checked here: zurp-o-matic/kit-urls.mjs checks every
// one the README kit cites against dist/, after the kit (a page or a file of the site the READMEs do
// not cite is no contract). Nor is the structure of dist/ (which pages it holds): the site's.
//
// Fails (exit 1) when:
//   - the built catalog cannot be read, or holds no product (the checks that do not need it still run);
//   - an image file in dist/ weighs more than 600 KB (614 400 bytes);
//   - for a product whose built catalog holds an ESP Web Tools publication (ticket #101,
//     src/lib/install.mjs): its manifest <slug>/firmware/<id>/manifest.json is missing, not of the
//     size the catalog gives, or not JSON; a file it names is missing beside it or not of the size
//     the catalog gives; its folder dist/<slug>/firmware/ holds anything else (or exists without an
//     ESP publication);
//   - for EVERY product (scripts/lib/check-install.mjs): its page's #install block is not what the
//     built catalog says — one block (id="install") with the version, the ESP Web Tools button on
//     the copied manifest and a script of the page that defines it, the download links of the
//     catalog; none, and no button, without an install;
//   - for EVERY product (ticket #156, scripts/lib/check-fab.mjs): its page's #fab block is not what
//     the built catalog says — one block (id="fab") with, per board in the catalog's order, the link
//     to its zip and one link per file, each to the file's URL in the release; none, and no element
//     of it, without fabrication files; zurp-o-matic.yml does not declare the fabrication kinds as
//     src/lib/fab.mjs reads them;
//   - for a product whose built catalog holds a web bench (ticket #107): its file
//     <slug>/bench/<id>/<file> is missing or not the catalog's byte for byte, its folder holds
//     anything else; the #install block has not exactly one bench button on that file, one « new
//     tab » link to it, one frame allow="serial" without src. Without a bench: any of these, or any
//     file of dist/ ending in `_bench.html` that is not a bench of the catalog;
//   - for EVERY product (ticket #111, scripts/lib/check-manual.mjs): its page's manual is not what
//     the built catalog says — without a manual: any tab, and no « About »; with one: its tabs and
//     panels in the catalog's order, titled by content/site.yml and en.yml, the first one shown,
//     every one of them without JavaScript, by the page's styles, under its title and without the tabs, a
//     text for each file of a tab, in one group of the mechanism of languages (every language, the
//     one not shown without JavaScript marked so), each saying its file's words in its
//     language, the #install block in the Setup tab, the #fab block in the Assembly tab, « About » only without the tab
//     marked `replacesAbout` in content/site.yml (Overview),
//     every image of the panels a file of dist/, those of the texts the site's WebP variants at
//     most 1600 px wide; a file of dist/ is the original of an image of the manual, byte for byte
//     (the site serves its own variants only), or dist/<slug>/manual/ exists;
//   - (scripts/lib/check-manual.mjs) a text file of dist/ holds ZURP-NOT-PUBLISHED, the marker of
//     the simulator's manual files the site must not show: each such file is named;
//   - for EVERY product (ticket #117, scripts/lib/check-manual.mjs): its page has not exactly one
//     GitHub link to its repository, « GitHub ↗ » (content/site.yml) in a new tab, on the row of the
//     manual's tabs after the tab list — without a manual, under the pitch, before « About »;
//   - (ticket #117, scripts/lib/check-style.mjs) a rule of the site's CSS (dist/_astro/*.css, the
//     <style> and style="" of the pages) tilts anything but the elements it names, all of
//     the home page — no style a product page loads may tilt anything —, or moves anything under the
//     pointer (:hover); a link of a page opens a new tab without ↗, or shows ↗ without opening one. The
//     benches (*_bench.html) are the product repositories' pages, served as they are: not read;
//   - (scripts/lib/check-languages.mjs) the home page or a product page has not the engine's
//     mechanism of languages as the site gives it — <html lang> its default language, the <style> and
//     the inline <script> of langHead after the <title>, given the page's languages and its title in
//     each —, holds a language the mechanism is not given, has not its button of the languages (in
//     the compact bar; on the home page in the big header too) proposing each language of the page,
//     or carries an attribute of the FR/EN button of ticket #154; any other script of a page, or of
//     dist/_astro/, reads the browser's language or its storage;
//   - an image the home page or a product page shows (the `src` or a `srcset` candidate of an <img>
//     or a <source> of the site, its og:image) is not a file of dist/: a product the engine publishes
//     without a poster (`posterPath` null, zurp-o-matic/catalog/read.mjs) shows none, never a broken
//     one; such a product has a file at brand/posters/<slug>.webp, or no social card at
//     brand/social/<slug>.jpg (its og:image);
//   - (scripts/lib/check-icons.mjs) an icon the <head> of a page of dist/ declares is not a file of
//     dist/ — one written in the page (`data:`) is none, and the benches are not read —, or
//     /favicon.ico, which no page declares, is missing.

import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { readConfig } from '../zurp-o-matic/config.mjs';
import { artifactFile } from '../zurp-o-matic/catalog/loader.mjs';
import { withInterpretation } from '../src/lib/catalog-interpretation.mjs';
import { installArtifactProblems, installBlockProblems, installDistProblems } from './lib/check-install.mjs';
import { fabBlockProblems } from './lib/check-fab.mjs';
import { iconProblems, readsIcons } from './lib/check-icons.mjs';
import { fabArtifactProblems } from '../src/lib/fab.mjs';
import { manualOriginalProblems, manualPageProblems, repoLinkProblems, unpublishedProblems, UNPUBLISHED_MARKER } from './lib/check-manual.mjs';
import { pageLanguageProblems, scriptLanguageProblems } from './lib/check-languages.mjs';
import { TILTED, TILTED_EVERYWHERE, inlineStyles, newTabProblems, styleProblems } from './lib/check-style.mjs';
import { manualTabs } from '../src/lib/manual.mjs';
import { fill } from '../src/lib/content.mjs';
import { inSiteLangs, pageLangsOf, productLangs, sheetValue, siteTexts, valueIn } from '../src/lib/languages.mjs';

const MAX_IMAGE_BYTES = 600 * 1024; // 614 400

/** Each URL of an image `html` shows: the `src` and every candidate of the `srcset` of each <img> and <source>, and its og:image. */
function imageUrlsOf(html) {
  const urls = [];
  for (const [, attrs] of html.matchAll(/<(?:img|source)\b([^>]*)>/gi)) {
    const src = attrs.match(/\ssrc="([^"]*)"/i)?.[1];
    if (src) urls.push(src);
    const srcset = attrs.match(/\ssrcset="([^"]*)"/i)?.[1];
    if (srcset) urls.push(...srcset.split(',').map((c) => c.trim().split(/\s+/)[0]).filter(Boolean));
  }
  const og = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i)?.[1];
  if (og) urls.push(og);
  return urls;
}
const IMAGE_EXT = /\.(webp|jpe?g|png|avif|gif|svg|ico)$/i;
const HOME_PAGE = 'index.html';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(process.argv[2] ?? join(repoRoot, 'dist'));

if (!existsSync(distDir) || !statSync(distDir).isDirectory()) {
  console.error(`FAIL: ${distDir} does not exist — run the build first.`);
  process.exit(1);
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else if (entry.isFile()) out.push(p);
  }
  return out;
}

const files = walk(distDir).map((abs) => ({ abs, rel: relative(distDir, abs).split(sep).join('/') }));
const errors = [];

// --- 1. Image weight ceiling ---------------------------------------------------------------------
const images = files.filter((f) => IMAGE_EXT.test(f.rel)).map((f) => ({ ...f, size: statSync(f.abs).size }));
for (const img of images) {
  if (img.size > MAX_IMAGE_BYTES) errors.push(`image too heavy: dist/${img.rel} is ${img.size} bytes > ${MAX_IMAGE_BYTES} bytes (600 KB)`);
}
console.log(`Images in dist/: ${images.length} (ceiling ${MAX_IMAGE_BYTES} bytes)`);

// --- 2. The catalog the site was built with ---------------------------------------------------------
// What the pages read: each product with the site's interpretation (src/data/catalog.ts does the same).
// A catalog that cannot be read is a problem of the verdict, not a crash: the checks of dist/ alone
// (1., 4.'s marker, 6.) still say theirs.
let catalog = { read: 'unread', products: [] };
try {
  const built = await loadBuiltCatalog();
  catalog = { ...built, products: built.products.map((p) => withInterpretation(p, (sha256) => readFileSync(artifactFile(repoRoot, sha256)))) };
} catch (e) {
  errors.push(`the built catalog cannot be read (run the build first): ${e.message}`);
}
const slugs = catalog.products.map((p) => p.slug);
if (slugs.length === 0) errors.push('the built catalog holds no product');
console.log(`Catalog source of the build: ${catalog.read} — ${slugs.length} product(s): ${slugs.join(', ')}`);
// The pages whose styles are read (6.): the home page and each product's.
const readPages = new Set([HOME_PAGE, ...slugs.map((s) => `${s}/index.html`)]);

// --- 3. What each product offers to install: its ESP folder, its page's #install block -------------
// The guard of the engine's install tool (zurp-o-matic/install/check-dist.mjs): it reads the block
// against the catalog, never its words, which are the site's.
errors.push(...installArtifactProblems(readConfig(repoRoot).artifacts).map((p) => `zurp-o-matic.yml: ${p}`));
errors.push(...installDistProblems(distDir, catalog.products));
for (const p of catalog.products) {
  const page = join(distDir, p.slug, 'index.html');
  if (existsSync(page)) errors.push(...installBlockProblems(readFileSync(page, 'utf8'), p, { distDir }));
}
const withEsp = catalog.products.filter((p) => p.install?.esp).map((p) => p.slug);
const withBench = catalog.products.filter((p) => p.install?.bench).map((p) => p.slug);
console.log(
  `Install: #install block on ${catalog.products.filter((p) => p.install).length} page(s), absent from ${catalog.products.filter((p) => !p.install).length}; ` +
    `ESP Web Tools manifest: ${withEsp.join(', ') || 'none'}; bench: ${withBench.join(', ') || 'none'}`,
);

// --- 3b. What each product offers to fabricate: its page's #fab block (ticket #156) -------------------
// The fabrication files of its release, linked where GitHub serves them: never a file of dist/.
errors.push(...fabArtifactProblems(readConfig(repoRoot).artifacts).map((p) => `zurp-o-matic.yml: ${p}`));
for (const p of catalog.products) {
  const page = join(distDir, p.slug, 'index.html');
  if (existsSync(page)) errors.push(...fabBlockProblems(readFileSync(page, 'utf8'), p));
}
console.log(
  `Fabrication: #fab block on ${catalog.products.filter((p) => p.fab).length} page(s) (${catalog.products.filter((p) => p.fab).map((p) => `${p.slug}: ${p.fab.boards.length} board(s)`).join(', ') || 'none'}), absent from ${catalog.products.filter((p) => !p.fab).length}`,
);

// --- 4. The manual of each product: its tabs, the #install block in Setup, the #fab block in Assembly, its images
// Its titles in every language of the site (content/site.yml, content/en.yml), its texts in every
// language they are written in.
const texts = siteTexts(repoRoot);
for (const p of catalog.products) {
  errors.push(...manualOriginalProblems(files, p, distDir));
  const page = join(distDir, p.slug, 'index.html');
  if (existsSync(page)) errors.push(...manualPageProblems(readFileSync(page, 'utf8'), p, { texts, distDir }));
}
console.log(
  `Manual: ${catalog.products.filter((p) => manualTabs(p)).map((p) => `${p.slug} (${manualTabs(p).map((t) => t.id).join(', ')})`).join(', ') || 'none'}; ` +
    `${catalog.products.reduce((n, p) => n + (p.manual?.images.length ?? 0), 0)} image(s) of manuals`,
);
// Every file the engine delivers reaches the site, whatever its name (ticket #66): one it does not
// show — outside the vocabulary of its tabs — carries, in the simulator, a marker no file of dist/ holds.
const unpublished = unpublishedProblems(files);
errors.push(...unpublished);
console.log(`Manual files not published: ${unpublished.length ? `${unpublished.length} file(s) of dist/` : 'no file of dist/'} hold ${UNPUBLISHED_MARKER}`);

// --- 5. The GitHub link of each product page, on the row of its tabs ------------------------------
const productTexts = texts.fr.site.product;
for (const p of catalog.products) {
  const page = join(distDir, p.slug, 'index.html');
  if (existsSync(page)) errors.push(...repoLinkProblems(readFileSync(page, 'utf8'), p, { texts }));
}
console.log(`GitHub link: checked on ${catalog.products.length} product page(s)`);

// --- 5b. The languages of every page: the engine's mechanism, given the page's languages; the button --
// of the languages in its header; nothing of the FR/EN button of ticket #154; no other script reading
// the browser's language or its storage (src/lib/languages.mjs, scripts/lib/check-languages.mjs).
const titlesOf = (title, langs) => Object.fromEntries(langs.map((lang) => [lang, String(valueIn(title, lang))]));
const homeLangs = pageLangsOf(catalog.products.flatMap((p) => [sheetValue(p, 'tagline'), sheetValue(p, 'posterAlt') ?? p.name]));
if (existsSync(join(distDir, HOME_PAGE))) {
  errors.push(...pageLanguageProblems(readFileSync(join(distDir, HOME_PAGE), 'utf8'), { where: `dist/${HOME_PAGE}`, langs: homeLangs, titles: titlesOf(texts.fr.site.name, homeLangs), switches: 2 }));
} else errors.push(`missing file: dist/${HOME_PAGE}`);
for (const p of catalog.products) {
  const page = join(distDir, p.slug, 'index.html');
  const langs = productLangs(p, manualTabs(p));
  const title = inSiteLangs(texts, (x) => fill(x.site.product.title, { product: p.name }));
  if (existsSync(page)) errors.push(...pageLanguageProblems(readFileSync(page, 'utf8'), { where: `dist/${p.slug}/index.html`, langs, titles: titlesOf(title, langs), switches: 1 }));
}
errors.push(...scriptLanguageProblems(files.filter((f) => f.rel.startsWith('_astro/') && /\.m?js$/.test(f.rel)).map((f) => ({ rel: f.rel, text: readFileSync(f.abs, 'utf8') }))));
console.log(`Languages: the mechanism on the home page (${homeLangs.join(', ')}) and on ${catalog.products.length} product page(s), each with its button of the languages`);

// --- 6. The styles: straight but for the chosen exceptions, still under the pointer, ↗ for a new tab --
const sheets = files.filter((f) => f.rel.startsWith('_astro/') && f.rel.endsWith('.css'));
for (const f of sheets) errors.push(...styleProblems(readFileSync(f.abs, 'utf8'), `dist/${f.rel}`));
const pages = files.filter((f) => readPages.has(f.rel));
for (const f of pages) {
  const html = readFileSync(f.abs, 'utf8');
  // A product page: its own styles and every stylesheet it loads, without the home page's own exceptions.
  const allowed = f.rel === HOME_PAGE ? TILTED : TILTED_EVERYWHERE;
  errors.push(...styleProblems(inlineStyles(html), `dist/${f.rel} (inline)`, allowed));
  if (f.rel !== HOME_PAGE) {
    for (const s of sheets.filter((s) => html.includes(`/${s.rel}"`))) errors.push(...styleProblems(readFileSync(s.abs, 'utf8'), `dist/${f.rel} (${s.rel})`, allowed));
  }
  errors.push(...newTabProblems(html, `dist/${f.rel}`, productTexts.newTabArrow));
}
console.log(`Styles: ${sheets.length} stylesheet(s) and ${pages.length} page(s) read`);

// --- 7. The images the pages show: each a file of dist/; none for a poster a product does not have -----
const siteHost = new URL(readConfig(repoRoot).site).host;
const base = new URL('https://x.invalid/');
let shown = 0;
for (const f of pages) {
  for (const url of imageUrlsOf(readFileSync(f.abs, 'utf8'))) {
    const at = new URL(url, base);
    if (at.protocol === 'data:' || (at.host !== base.host && at.host !== siteHost)) continue;
    shown++;
    const path = decodeURIComponent(at.pathname).replace(/^\/+/, '');
    if (!existsSync(join(distDir, path)) || !statSync(join(distDir, path)).isFile()) errors.push(`dist/${f.rel}: its image ${url} is not a file of dist/`);
  }
}
const posterless = catalog.products.filter((p) => p.posterPath === null).map((p) => p.slug);
for (const slug of posterless) {
  if (existsSync(join(distDir, `brand/posters/${slug}.webp`))) errors.push(`dist/brand/posters/${slug}.webp is served: ${slug} has no poster`);
  if (!existsSync(join(distDir, `brand/social/${slug}.jpg`))) errors.push(`missing file: dist/brand/social/${slug}.jpg, the social card of ${slug}, which has no poster`);
}
console.log(`Images shown: ${shown} on ${pages.length} page(s), each a file of dist/; without a poster: ${posterless.join(', ') || 'no product'}`);

// --- 8. The icons the pages declare, and /favicon.ico: each a file of dist/ ------------------------------
const iconPages = files.filter((f) => readsIcons(f.rel)).map((f) => ({ rel: f.rel, html: readFileSync(f.abs, 'utf8') }));
const icons = iconProblems(iconPages, { distDir, site: readConfig(repoRoot).site });
errors.push(...icons.problems);
console.log(`Icons: ${icons.declared} declared on ${iconPages.length} page(s), and /favicon.ico`);

// --- Verdict ---------------------------------------------------------------------------------------
if (errors.length) {
  console.error(`\nFAIL: ${errors.length} problem(s)`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('\nOK: every image ≤ 600 KB, every ESP manifest and its files in place, every bench in place, every #install block as the catalog says, every #fab block as the catalog says, every manual as the catalog says, no file of dist/ holding the marker of an unpublished manual file, every GitHub link on its row, the mechanism of languages and its button on every page, every style straight and still but for the chosen exceptions, every image a page shows and every icon it declares a file of dist/, /favicon.ico in place.');
