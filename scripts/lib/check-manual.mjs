// SOURCE: zurp-astronomics-site — what a product's page must be in dist/ after the build: the manual's tabs as the catalog says, the Install block in the Setup tab, the images in place as the site's variants, never an original; nothing of a manual without one
// AUTHOR: engineer
// DATE: 2026-10-20
// STATUS: active — ticket #111
// REVISED: 2026-10-21 (ticket #117) — the product's GitHub link (repoLinkProblems), on every product
//   page: on the row of the manual's tabs, beside the tab list and never in it; without a manual, the
//   same row with the link alone, under the pitch. The guard of a page without a manual is unchanged:
//   the link is no tab, its row no [data-manual]
// REVISED: 2026-10-21 (ticket #119) — the Setup tab is MANUAL_INSTALL_TAB (src/lib/content.mjs), the
//   tabs and their titles those of the vocabulary of content/site.yml, the tab that replaces « About »
//   the one it marks `replacesAbout` (`texts.aboutTab`); unpublishedProblems: no file of dist/ holds
//   the marker of the simulator's manual files that must not be published
//
// Pure checks, called by scripts/check-dist.mjs on every product of the built catalog and tested by
// test/manual.test.mjs. Each returns the list of its problems, empty when the product is as the
// catalog says (src/lib/manual.mjs, manualTabs).
//
// THE PAGE (src/pages/[slug]/index.astro, src/components/v2/ManualTabs.astro):
//   - a product WITHOUT a manual: no [data-manual], no role="tab", no role="tabpanel" — « About »,
//     then the #install block when it has one, as before ticket #111 (the GitHub link's row above
//     them, ticket #117, is neither a tab nor a manual);
//   - a product WITH a manual: exactly one [data-manual]; its tabs (role="tab") are the catalog's, in
//     order, each `id="tab-<tab>"`, `aria-controls="<tab>"`, titled with content/site.yml
//     `product.manual.tabs`; the first one selected (aria-selected="true", tabindex 0), the others
//     not (-1); one panel (role="tabpanel", `id="<tab>"`, aria-labelledby its tab) per tab, in the
//     same order, only the first one without `hidden`; a panel holds the texts ([data-manual-text])
//     of the files its page shows for the tab (src/lib/manual.mjs, manualTextsShown), in order, each
//     the words of its file, in its language (`lang`): one, shown in both languages of the page — or,
//     on a page with the FR/EN button and a tab written in both, the French one (`data-lang-only="fr"`)
//     then the English one (`data-lang-only="en"`, `hidden` at load); the Install block ([data-install]),
//     when the product has one, inside the Setup panel; the block of the fabrication files
//     ([data-fab], ticket #156), when the product has one, inside the Assembly panel; no « About » section when there is an
//     Overview tab, one when there is none; every image of a panel a file of dist/, those of its
//     text the site's variants: WebP, at most MANUAL_IMAGE_WIDTH wide (src/lib/manual.mjs);
//   - THE GITHUB LINK (ticket #117), on every product page: exactly one <a data-repo-link> to the
//     product's repository, in a new tab (target="_blank", rel="noopener"), saying content/site.yml
//     `product.repoLink` then `product.newTabArrow`, no role; with a manual, after the tab list
//     (out of it: not a tab, out of the arrow keys) and before the first panel; without one, after
//     the pitch (the « lead » section), before « About » and the #install block;
//   - THE FR/EN BUTTON (ticket #154, src/lib/page-language.mjs): on the page of a product whose sheet
//     writes an English field, the manual in its bilingual page — each tab carries the English title
//     of content/en.yml (`data-en`), the tab list its English name (`data-en-aria-label`), the texts of
//     the panels no English of their own (each is its file's, in its language) — and
//     the button (languageSwitchProblems): one group, hidden until its script runs, a button pressed
//     for French and one not for English, <html lang="fr">. On every other page: no button, and no
//     attribute of it anywhere (`data-en`, `data-en-<attribute>`, `data-lang-only`): the page as it was;
//   - THE ORIGINALS: no file of dist/ is the original of an image of a manual, byte for byte
//     (SHA-256): the site serves its variants only, never what the engine delivered as is; and no
//     dist/<slug>/manual/ folder (the engine no longer has a route of the site).
// The weight of every image of dist/ (600 KB) is checked by scripts/check-dist.mjs, on every image.
// Found by attributes (`role`, `data-…`), never by a class: a class is styling.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MANUAL_IMAGE_WIDTH, manualTabs, manualWords } from '../../src/lib/manual.mjs';
import { MANUAL_FAB_TAB, MANUAL_INSTALL_TAB, fill } from '../../src/lib/content.mjs';
import { OTHER_LANGUAGE, PAGE_LANGUAGE, hasEnglish } from '../../src/lib/page-language.mjs';
import { attributesOf, textOf } from './check-install.mjs';

/** Every opening tag `tag` of a page carrying `role="<role>"`: its attributes, its offset, and (for a button) its text. */
const byRole = (html, tag, role) =>
  [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'gi'))]
    .map((m) => ({ attrs: attributesOf(m[1]), at: m.index, end: m.index + m[0].length }))
    .filter(({ attrs }) => attrs.role === role)
    .map((t) => (tag === 'button' ? { ...t, text: textOf(html.slice(t.end, html.indexOf('</button>', t.end))) } : t));

/** Offsets of the opening tags carrying the attribute `marker`. */
const markedAt = (html, marker) =>
  [...html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)].filter((m) => marker in attributesOf(m[2])).map((m) => ({ at: m.index, attrs: attributesOf(m[2]) }));

/**
 * The problems of the manual on the page of `product`.
 * @param {string} html the page, dist/<slug>/index.html
 * @param {{ slug: string, install?: unknown, fab?: unknown, manual?: null | { tabs: Array<{ id: string, files: Array<{ lang: string, file: string, markdown: string }> }>, images: Array<{ name: string }> } }} product from the built catalog
 * @param {{ texts: { tabs: Record<string, string>, aboutTab: string | null }, english?: { label: string, tabs: Record<string, string> }, distDir: string }} options
 *   `texts`: src/lib/manual.mjs manualTexts(content/site.yml); `english`: content/en.yml
 *   `product.manual` (englishContent), needed for the page of a product with the FR/EN button
 * @returns {string[]}
 */
export function manualPageProblems(html, product, { texts, english, distDir }) {
  const where = `dist/${product.slug}/index.html`;
  const expected = manualTabs(product);
  const roots = markedAt(html, 'data-manual');
  const tabs = byRole(html, 'button', 'tab');
  const panels = byRole(html, 'div', 'tabpanel');
  const about = /<section\b[^>]*\bclass="[^"]*\bdescription\b/i.test(html);
  if (!expected) {
    const found = [[roots, 'manual block [data-manual]'], [tabs, 'tab'], [panels, 'tab panel']].filter(([l]) => l.length);
    const problems = found.map(([l, what]) => `${where}: ${l.length} ${what}(s), the catalog holds no manual for ${product.slug}`);
    if (!about) problems.push(`${where}: no « About » section, the catalog holds no manual for ${product.slug} (its page must not change)`);
    return problems;
  }

  const problems = [];
  if (roots.length !== 1) problems.push(`${where}: ${roots.length} manual block(s) [data-manual], expected 1`);
  const ids = expected.map((t) => t.id);
  const tabIds = tabs.map((t) => t.attrs['aria-controls'] ?? null);
  if (JSON.stringify(tabIds) !== JSON.stringify(ids)) problems.push(`${where}: tabs ${JSON.stringify(tabIds)}, the catalog gives ${JSON.stringify(ids)}`);
  const panelIds = panels.map((p) => p.attrs.id ?? null);
  if (JSON.stringify(panelIds) !== JSON.stringify(ids)) problems.push(`${where}: tab panels ${JSON.stringify(panelIds)}, the catalog gives ${JSON.stringify(ids)}`);
  if (problems.length) return problems;

  // The manual in its bilingual page (THE FR/EN BUTTON above), and in no other.
  const bilingual = hasEnglish(product);
  const list = byRole(html, 'div', 'tablist');
  const englishOf = (attrs) => Object.keys(attrs).filter((a) => a === 'data-en' || a.startsWith('data-en-'));
  if (bilingual && !english) problems.push(`${where}: the page has the FR/EN button, and no English of the manual (content/en.yml) was given to check it`);
  else if (bilingual) {
    const label = fill(english.label, { product: product.name });
    if (list.length !== 1 || list[0].attrs['data-en-aria-label'] !== label) {
      problems.push(`${where}: the tab list's English name is ${JSON.stringify(list[0]?.attrs['data-en-aria-label'] ?? null)}, expected ${JSON.stringify(label)} (content/en.yml)`);
    }
    expected.forEach((want, i) => {
      if (tabs[i].attrs['data-en'] !== english.tabs[want.id]) problems.push(`${where}: the ${want.id} tab says ${JSON.stringify(tabs[i].attrs['data-en'] ?? null)} in English, expected ${JSON.stringify(english.tabs[want.id] ?? null)} (content/en.yml)`);
    });
  } else {
    for (const t of [...list, ...tabs]) {
      const found = englishOf(t.attrs);
      if (found.length) problems.push(`${where}: ${t.attrs.id ?? 'the tab list'} carries ${found.join(', ')}, the page has no FR/EN button`);
    }
  }
  for (const t of markedAt(html, 'data-manual-text')) {
    const found = englishOf(t.attrs);
    if (found.length) problems.push(`${where}: a text of the manual carries ${found.join(', ')}: it keeps the language of its file in both languages of the page`);
  }

  expected.forEach((want, i) => {
    const tab = tabs[i];
    const panel = panels[i];
    const first = i === 0;
    if (tab.attrs.id !== `tab-${want.id}`) problems.push(`${where}: the ${want.id} tab's id is ${JSON.stringify(tab.attrs.id ?? null)}, expected "tab-${want.id}"`);
    if (tab.text !== textOf(texts.tabs[want.id])) problems.push(`${where}: the ${want.id} tab says ${JSON.stringify(tab.text)}, expected ${JSON.stringify(texts.tabs[want.id])} (content/site.yml)`);
    if (tab.attrs['aria-selected'] !== String(first)) problems.push(`${where}: the ${want.id} tab's aria-selected is ${JSON.stringify(tab.attrs['aria-selected'] ?? null)}, expected "${first}"`);
    if (tab.attrs.tabindex !== (first ? '0' : '-1')) problems.push(`${where}: the ${want.id} tab's tabindex is ${JSON.stringify(tab.attrs.tabindex ?? null)}, expected "${first ? 0 : -1}"`);
    if (panel.attrs['aria-labelledby'] !== `tab-${want.id}`) problems.push(`${where}: the ${want.id} panel is labelled by ${JSON.stringify(panel.attrs['aria-labelledby'] ?? null)}, expected "tab-${want.id}"`);
    if (('hidden' in panel.attrs) === first) problems.push(`${where}: the ${want.id} panel is ${first ? 'hidden' : 'shown'} at load, expected ${first ? 'shown (the first tab)' : 'hidden'}`);
    const segment = html.slice(panel.at, panels[i + 1]?.at ?? html.length);
    const text = markedAt(segment, 'data-manual-text');
    if (!want.texts.length) {
      if (text.length) problems.push(`${where}: the ${want.id} panel has a text, the catalog holds no file for it (${want.fab ? 'fabrication files' : 'Install'} only)`);
    } else if (text.length !== want.texts.length) {
      problems.push(`${where}: the ${want.id} panel has ${text.length} text(s), expected ${want.texts.length} (${want.texts.map((x) => x.file).join(', ')})`);
    } else {
      want.texts.forEach((x, j) => {
        const { attrs, at } = text[j];
        const which = want.texts.length > 1 ? `${want.id} text ${j + 1} (${x.file})` : `${want.id} text (${x.file})`;
        if (attrs.lang !== x.lang) problems.push(`${where}: the ${which}'s lang is ${JSON.stringify(attrs.lang ?? null)}, expected ${JSON.stringify(x.lang)} (the file shown)`);
        if ((attrs['data-lang-only'] ?? null) !== x.only) problems.push(`${where}: the ${which} is shown in ${JSON.stringify(attrs['data-lang-only'] ?? 'both languages')}, expected ${JSON.stringify(x.only ?? 'both languages')}`);
        if (('hidden' in attrs) !== x.hidden) problems.push(`${where}: the ${which} is ${x.hidden ? 'shown' : 'hidden'} at load, expected ${x.hidden ? 'hidden (English, until the button shows it)' : 'shown'}`);
        // Its words: the text of the block, up to its end (a text of the manual holds no <div>: raw HTML is text).
        const start = segment.indexOf('>', at) + 1;
        const words = textOf(segment.slice(start, segment.indexOf('</div>', start)));
        if (words !== textOf(manualWords(x.markdown))) problems.push(`${where}: the ${which} does not say what its file says: ${JSON.stringify(words.slice(0, 80))}`);
      });
    }
  });

  // The Install block, in the Setup panel and in no other.
  const install = markedAt(html, 'data-install');
  if (product.install) {
    const s = ids.indexOf(MANUAL_INSTALL_TAB);
    const start = panels[s]?.at;
    const end = panels[s + 1]?.at ?? html.length;
    if (s < 0) problems.push(`${where}: no Setup tab, the product has something to install`);
    else if (install.length !== 1 || !(install[0].at > start && install[0].at < end)) {
      problems.push(`${where}: the #install block is not in the Setup tab (${install.length} block(s))`);
    }
  }

  // The block of the fabrication files, in the Assembly panel and in no other (ticket #156).
  const fab = markedAt(html, 'data-fab');
  if (product.fab) {
    const a = ids.indexOf(MANUAL_FAB_TAB);
    const start = panels[a]?.at;
    const end = panels[a + 1]?.at ?? html.length;
    if (a < 0) problems.push(`${where}: no Assembly tab, the product has fabrication files`);
    else if (fab.length !== 1 || !(fab[0].at > start && fab[0].at < end)) {
      problems.push(`${where}: the #fab block is not in the Assembly tab (${fab.length} block(s))`);
    }
  }

  const replaced = texts.aboutTab !== null && texts.aboutTab !== undefined && ids.includes(texts.aboutTab);
  const aboutTitle = texts.tabs[texts.aboutTab] ?? 'replacesAbout';
  if (replaced && about) problems.push(`${where}: an « About » section beside the ${aboutTitle} tab, which replaces it`);
  if (!replaced && !about) problems.push(`${where}: no « About » section, and no ${aboutTitle} tab to replace it`);

  // Every image of the panels (and of what follows them on the page), served from dist/; those of
  // the manual's texts, the site's variants: WebP, at most MANUAL_IMAGE_WIDTH wide.
  const textsAt = markedAt(html, 'data-manual-text').map((t) => t.at);
  for (const m of html.slice(panels[0].at).matchAll(/<img\b([^>]*)>/gi)) {
    const img = attributesOf(m[1]);
    const src = img.src ?? '';
    const file = src.startsWith('/') ? join(distDir, decodeURIComponent(src.slice(1).split(/[?#]/)[0])) : null;
    if (!file || !existsSync(file)) {
      problems.push(`${where}: an image of the manual, ${JSON.stringify(src)}, is not a file of dist/`);
      continue;
    }
    const at = panels[0].at + m.index;
    const inText = textsAt.some((t) => t < at && html.lastIndexOf('</div>', at) < t);
    if (!inText) continue;
    if (!/\.webp$/i.test(file)) problems.push(`${where}: an image of the manual, ${JSON.stringify(src)}, is not a WebP variant of the site`);
    if (!(Number(img.width) > 0 && Number(img.width) <= MANUAL_IMAGE_WIDTH)) {
      problems.push(`${where}: an image of the manual, ${JSON.stringify(src)}, is ${JSON.stringify(img.width ?? null)} px wide, expected at most ${MANUAL_IMAGE_WIDTH}`);
    }
  }
  return problems;
}

/**
 * The problems of the GitHub link on the page of `product` (ticket #117).
 * @param {string} html the page, dist/<slug>/index.html
 * @param {{ slug: string, repo: string, manual?: unknown }} product from the built catalog
 * @param {{ texts: { repoLink: string, newTabArrow: string } }} options content/site.yml `product`
 * @returns {string[]}
 */
export function repoLinkProblems(html, product, { texts }) {
  const where = `dist/${product.slug}/index.html`;
  const links = [...html.matchAll(/<a\b([^>]*)>/gi)]
    .map((m) => ({ attrs: attributesOf(m[1]), at: m.index, end: m.index + m[0].length }))
    .filter(({ attrs }) => 'data-repo-link' in attrs);
  if (links.length !== 1) return [`${where}: ${links.length} GitHub link(s) [data-repo-link], expected 1`];
  const [link] = links;
  const problems = [];
  const text = textOf(html.slice(link.end, html.indexOf('</a>', link.end)));
  const want = textOf(`${texts.repoLink} ${texts.newTabArrow}`);
  if (link.attrs.href !== product.repo) problems.push(`${where}: the GitHub link goes to ${JSON.stringify(link.attrs.href ?? null)}, the product's repository is ${JSON.stringify(product.repo)}`);
  if (link.attrs.target !== '_blank' || !/(^|\s)noopener(\s|$)/.test(link.attrs.rel ?? '')) problems.push(`${where}: the GitHub link does not open a new tab (target="_blank" rel="noopener")`);
  if (text !== want) problems.push(`${where}: the GitHub link says ${JSON.stringify(text)}, expected ${JSON.stringify(want)} (content/site.yml)`);
  if ('role' in link.attrs) problems.push(`${where}: the GitHub link has role=${JSON.stringify(link.attrs.role)}, it is a link`);

  if (manualTabs(product)) {
    const list = byRole(html, 'div', 'tablist');
    const tabs = byRole(html, 'button', 'tab');
    const panels = byRole(html, 'div', 'tabpanel');
    const listEnd = tabs.length ? html.indexOf('</div>', html.indexOf('</button>', tabs.at(-1).end)) : -1;
    if (list.length !== 1 || !panels.length || listEnd < 0) problems.push(`${where}: no tab list to put the GitHub link beside`);
    else if (!(link.at > listEnd && link.at < panels[0].at)) problems.push(`${where}: the GitHub link is not on the row of the tabs, after the tab list and before the panels`);
  } else {
    const lead = html.search(/<section\b[^>]*\bclass="[^"]*\blead\b/i);
    const after = [html.search(/<section\b[^>]*\bclass="[^"]*\bdescription\b/i), ...markedAt(html, 'data-install').map((m) => m.at)].filter((n) => n >= 0);
    if (lead < 0 || link.at < lead || after.some((n) => link.at > n)) problems.push(`${where}: the GitHub link is not under the pitch, before « About » and the #install block`);
  }
  return problems;
}

/**
 * The problems of dist/ for the images of the manual of `product`: no file of `files` is one of them
 * as the engine delivered it, byte for byte (the site serves its own variants, never an original),
 * and no dist/<slug>/manual/ folder.
 * @param {Array<{ rel: string, abs: string }>} files every file of dist/
 * @param {{ slug: string, manual?: null | { images: Array<{ source: string, size: number, sha256: string }> } }} product
 * @param {string} distDir
 * @returns {string[]}
 */
export function manualOriginalProblems(files, product, distDir) {
  const problems = [];
  if (existsSync(join(distDir, product.slug, 'manual'))) problems.push(`dist/${product.slug}/manual/ exists: the site publishes no folder of manual images, only its variants`);
  for (const image of product.manual?.images ?? []) {
    for (const f of files) {
      if (statSync(f.abs).size !== image.size) continue;
      if (createHash('sha256').update(readFileSync(f.abs)).digest('hex') === image.sha256) {
        problems.push(`dist/${f.rel} is the original of ${image.source} (manual of ${product.slug}), served as is: the site serves its own variants only`);
      }
    }
  }
  return problems;
}

/**
 * The marker every file of the simulator's demo manuals that the site must NOT publish carries
 * (ticket #119: Basilisk's api.en.md, Overview.md, notes.en.md — outside the vocabulary — and
 * drafts/assembly.en.md — in a sub-folder; catalog-simulator/README.md). Never in a page of the
 * site: on a build of the organisation it is simply never there.
 */
export const UNPUBLISHED_MARKER = 'ZURP-NOT-PUBLISHED';
/** The text files of dist/ the marker is looked for in. */
const TEXT_EXT = /\.(html|js|mjs|css|json|md|txt|xml|svg)$/i;

/**
 * The files of dist/ that hold UNPUBLISHED_MARKER: a file of a manual the site reports, or does not
 * walk, published all the same.
 * @param {Array<{ rel: string, abs: string }>} files every file of dist/
 * @returns {string[]}
 */
export function unpublishedProblems(files) {
  return files
    .filter((f) => TEXT_EXT.test(f.rel) && readFileSync(f.abs, 'utf8').includes(UNPUBLISHED_MARKER))
    .map((f) => `dist/${f.rel} holds ${UNPUBLISHED_MARKER}: a file of a manual outside the vocabulary, or in a sub-folder of manual/, is published`);
}

/**
 * The problems of the FR/EN button on the page of `product` (ticket #154, src/lib/page-language.mjs):
 * with an English field in its sheet, one group of buttons (role="group", `data-lang-switch`), hidden
 * until its script shows it — the page is complete in French without JavaScript —, holding a button
 * per language (`data-lang`, type="button"), French's pressed (aria-pressed), in a page whose
 * <html lang> is French; without one, no button, and no attribute of it on any element of the page.
 * @param {string} html the page, dist/<slug>/index.html
 * @param {Record<string, unknown> & { slug: string }} product from the built catalog
 * @returns {string[]}
 */
export function languageSwitchProblems(html, product) {
  const where = `dist/${product.slug}/index.html`;
  const tags = [...html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)].map((m) => ({ tag: m[1].toLowerCase(), attrs: attributesOf(m[2]), at: m.index, end: m.index + m[0].length }));
  const switches = tags.filter((t) => 'data-lang-switch' in t.attrs);
  if (!hasEnglish(product)) {
    const carriers = tags.filter((t) => Object.keys(t.attrs).some((a) => a === 'data-en' || a.startsWith('data-en-') || a === 'data-lang-only' || a === 'data-lang-switch'));
    return carriers.length ? [`${where}: ${carriers.length} element(s) carry the FR/EN button or its English (${[...new Set(carriers.map((t) => t.tag))].join(', ')}), the sheet of ${product.slug} writes no English field`] : [];
  }
  const problems = [];
  const html0 = tags.find((t) => t.tag === 'html');
  if (html0?.attrs.lang !== PAGE_LANGUAGE) problems.push(`${where}: <html lang> is ${JSON.stringify(html0?.attrs.lang ?? null)}, expected ${JSON.stringify(PAGE_LANGUAGE)} (the page's language, without JavaScript)`);
  if (switches.length !== 1) return [...problems, `${where}: ${switches.length} FR/EN button(s) [data-lang-switch], the sheet of ${product.slug} writes an English field: expected 1`];
  const [group] = switches;
  if (group.attrs.role !== 'group') problems.push(`${where}: the FR/EN button's role is ${JSON.stringify(group.attrs.role ?? null)}, expected "group"`);
  if (!('hidden' in group.attrs)) problems.push(`${where}: the FR/EN button is shown before its script runs: without JavaScript it would do nothing`);
  if (!group.attrs['aria-label']) problems.push(`${where}: the FR/EN button has no name (aria-label)`);
  const close = html.indexOf(`</${group.tag}>`, group.end);
  const buttons = tags.filter((t) => t.tag === 'button' && t.at > group.at && t.at < close);
  const langs = buttons.map((b) => b.attrs['data-lang'] ?? null);
  if (JSON.stringify(langs) !== JSON.stringify([PAGE_LANGUAGE, OTHER_LANGUAGE])) problems.push(`${where}: the FR/EN button's buttons are ${JSON.stringify(langs)}, expected ${JSON.stringify([PAGE_LANGUAGE, OTHER_LANGUAGE])}`);
  for (const b of buttons) {
    const pressed = String(b.attrs['data-lang'] === PAGE_LANGUAGE);
    if (b.attrs.type !== 'button') problems.push(`${where}: the ${b.attrs['data-lang']} button of the FR/EN button is not type="button"`);
    if (b.attrs['aria-pressed'] !== pressed) problems.push(`${where}: the ${b.attrs['data-lang']} button's aria-pressed is ${JSON.stringify(b.attrs['aria-pressed'] ?? null)}, expected "${pressed}" (French, the page's language, at load)`);
  }
  return problems;
}
