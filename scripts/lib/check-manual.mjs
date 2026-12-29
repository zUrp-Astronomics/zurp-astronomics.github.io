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
//     same order, only the first one without `hidden`; without JavaScript, every panel in reach
//     (reachProblems): shown all the same by the styles the page loads, under its tab's title
//     ([data-manual-title]), the tabs, which could do nothing, not shown, the rest of their row, which
//     holds the GitHub link, shown; each tab titled in every language of the site
//     (content/site.yml and en.yml, a group of the mechanism of languages when they differ), the tab
//     list named so (`aria-label`, its other languages in `data-lang-attrs`); a panel with files holds
//     ONE group of the engine's mechanism of languages (`data-lang-group`, its languages those of the
//     tab's files, in order) and in it one text ([data-manual-text]) per file of the tab
//     (src/lib/manual.mjs, manualTabs), in order, each the words of its file, in its language
//     (`lang`), all but the one shown without JavaScript (the site's default language, else the
//     first the tab has) `data-lang-off`, each title with the `id` of its section
//     (manualSectionIds), and no `id` twice on the page; the Install block ([data-install]),
//     when the product has one, inside the Setup panel; the block of the fabrication files
//     ([data-fab], ticket #156), when the product has one, inside the Assembly panel; no « About » section when there is an
//     Overview tab, one when there is none; every image of a panel a file of dist/, those of its
//     text the site's variants: WebP, at most MANUAL_IMAGE_WIDTH wide (src/lib/manual.mjs);
//   - THE GITHUB LINK (ticket #117), on every product page: exactly one <a data-repo-link> to the
//     product's repository, in a new tab (target="_blank", rel="noopener"), saying content/site.yml
//     `product.repoLink` then `product.newTabArrow`, no role; with a manual, after the tab list
//     (out of it: not a tab, out of the arrow keys) and before the first panel; without one, after
//     the pitch (the « lead » section), before « About » and the #install block;
//   - THE ORIGINALS: no file of dist/ is the original of an image of a manual, byte for byte
//     (SHA-256): the site serves its variants only, never what the engine delivered as is; and no
//     dist/<slug>/manual/ folder (the engine no longer has a route of the site).
// The weight of every image of dist/ (600 KB) is checked by scripts/check-dist.mjs, on every image.
// Found by attributes (`role`, `data-…`), never by a class: a class is styling.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MANUAL_IMAGE_WIDTH, manualSectionIds, manualTabs, manualTexts, manualWords } from '../../src/lib/manual.mjs';
import { MANUAL_FAB_TAB, MANUAL_INSTALL_TAB, fill } from '../../src/lib/content.mjs';
import { SITE_LANG, inSiteLangs } from '../../src/lib/languages.mjs';
import { LANG_ATTRIBUTES, shownLang } from '../../zurp-o-matic/lang/page.mjs';
import { attributesOf, textOf } from './check-install.mjs';
import { langAttributeProblems, langTextProblems } from './check-languages.mjs';
import { cssRules } from './check-style.mjs';

/** Every opening tag `tag` of a page carrying `role="<role>"`: its attributes, its offset, and (for a button) its text. */
const byRole = (html, tag, role) =>
  [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'gi'))]
    .map((m) => ({ attrs: attributesOf(m[1]), at: m.index, end: m.index + m[0].length }))
    .filter(({ attrs }) => attrs.role === role)
    .map((t) => (tag === 'button' ? { ...t, text: textOf(html.slice(t.end, html.indexOf('</button>', t.end))) } : t));

/** Offsets of the opening tags carrying the attribute `marker`. */
const markedAt = (html, marker) =>
  [...html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)].filter((m) => marker in attributesOf(m[2])).map((m) => ({ at: m.index, attrs: attributesOf(m[2]) }));

/** What a selector starts with when its rule holds without JavaScript only: the root, which the script of the mechanism of languages marks. */
const WITHOUT_SCRIPT = `html:not([${LANG_ATTRIBUTES.root}]) `;

/** The rules of the styles a page loads: its <style> elements and its stylesheets of dist/. */
function pageRules(html, distDir) {
  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
  const sheets = [...html.matchAll(/<link\b([^>]*)>/gi)]
    .map((m) => attributesOf(m[1]))
    .filter((a) => a.rel === 'stylesheet' && /^\/(?!\/)/.test(a.href ?? ''))
    .map((a) => join(distDir, a.href.slice(1).split(/[?#]/)[0]))
    .filter((file) => existsSync(file))
    .map((file) => readFileSync(file, 'utf8'));
  return [...styles, ...sheets].flatMap(cssRules);
}

/** Whether `selector`, classes and attributes of one element (nothing else is read), is that of an element of attributes `attrs`. */
function selects(selector, attrs) {
  const parts = selector.match(/\.[\w-]+|\[[\w-]+(?:=(?:"[^"]*"|'[^']*'|[^\]"']*))?\]/g) ?? [];
  if (!parts.length || parts.join('') !== selector) return false;
  const classes = (attrs.class ?? '').split(/\s+/);
  return parts.every((part) => {
    if (part[0] === '.') return classes.includes(part.slice(1));
    const [, name, value] = part.match(/^\[([\w-]+)(?:=["']?(.*?)["']?)?\]$/);
    return name in attrs && (value === undefined || attrs[name] === value);
  });
}

/**
 * Whether the styles show an element of attributes `attrs` without JavaScript: the last rule written
 * for that case says it; without one, neither `hidden` nor a rule of every case hides it. A rule that
 * holds at some widths only may hide it, never show it.
 */
function shownWithoutScript(rules, attrs) {
  const displays = (prefix) =>
    rules
      .filter((r) => r.selectors.some((s) => s.startsWith(prefix) && selects(s.slice(prefix.length), attrs)))
      .flatMap((r) => r.declarations.filter((d) => d.property === 'display').map((d) => ({ none: d.value === 'none', conditional: r.conditional })))
      .filter((d) => d.none || !d.conditional);
  const own = displays(WITHOUT_SCRIPT);
  if (own.length) return !own.at(-1).none;
  return !('hidden' in attrs) && !displays('').at(-1)?.none;
}

/** What keeps a reader without JavaScript from the manual, or offers them a tab that does nothing. */
function reachProblems(html, { where, distDir, panels, list, titles }) {
  const rules = pageRules(html, distDir);
  const shown = (attrs) => shownWithoutScript(rules, attrs);
  const problems = [];
  panels.forEach((panel, i) => {
    const { id } = panel.attrs;
    if (!shown(panel.attrs)) problems.push(`${where}: the ${id} panel is out of reach without JavaScript: no style of the page shows it (${WITHOUT_SCRIPT.trim()})`);
    const segment = html.slice(panel.at, panels[i + 1]?.at ?? html.length);
    const found = markedAt(segment, 'data-manual-title');
    if (found.length !== 1) {
      problems.push(`${where}: the ${id} panel has ${found.length} title(s) [data-manual-title], expected 1: without JavaScript nothing else says which tab it is`);
      return;
    }
    if (!shown(found[0].attrs)) problems.push(`${where}: the ${id} panel's title is not shown without JavaScript`);
    const inner = segment.slice(segment.indexOf('>', found[0].at) + 1, segment.indexOf('</h2>', found[0].at));
    problems.push(...langTextProblems(inner, titles[i]).map((p) => `${where}: the ${id} panel's title: ${p}`));
  });
  if (shown(list.attrs)) problems.push(`${where}: the tabs are shown without JavaScript, where they do nothing`);
  for (const marker of ['data-manual', 'data-manual-band', 'data-manual-scroll', 'data-repo-link']) {
    if (markedAt(html, marker).some((x) => !shown(x.attrs))) problems.push(`${where}: [${marker}] is not shown without JavaScript`);
  }
  return problems;
}

/**
 * The problems of the manual on the page of `product`.
 * @param {string} html the page, dist/<slug>/index.html
 * @param {{ slug: string, name: string, install?: unknown, fab?: unknown, manual?: null | { tabs: Array<{ id: string, files: Array<{ lang: string, file: string, markdown: string }> }>, images: Array<{ name: string }> } }} product from the built catalog
 * @param {{ texts: ReturnType<typeof import('../../src/lib/languages.mjs').siteTexts>, distDir: string }} options
 *   `texts`: the site's texts in each of its languages (src/lib/languages.mjs, siteTexts)
 * @returns {string[]}
 */
export function manualPageProblems(html, product, { texts, distDir }) {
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

  // The tab list's name and the tabs' titles, in every language of the site.
  const list = byRole(html, 'div', 'tablist');
  const label = inSiteLangs(texts, (x) => fill(x.site.product.manual.label, { product: product.name }));
  if (list.length !== 1) problems.push(`${where}: ${list.length} tab list(s), expected 1`);
  else problems.push(...langAttributeProblems(list[0].attrs, { 'aria-label': label }).map((p) => `${where}: the tab list's ${p}`));

  if (list.length === 1) problems.push(...reachProblems(html, { where, distDir, panels, list: list[0], titles: ids.map((id) => inSiteLangs(texts, (x) => x.tabs[id])) }));

  expected.forEach((want, i) => {
    const tab = tabs[i];
    const panel = panels[i];
    const first = i === 0;
    if (tab.attrs.id !== `tab-${want.id}`) problems.push(`${where}: the ${want.id} tab's id is ${JSON.stringify(tab.attrs.id ?? null)}, expected "tab-${want.id}"`);
    const inner = html.slice(tab.end, html.indexOf('</button>', tab.end));
    problems.push(...langTextProblems(inner, inSiteLangs(texts, (x) => x.tabs[want.id])).map((p) => `${where}: the ${want.id} tab's title: ${p}`));
    if (tab.attrs['aria-selected'] !== String(first)) problems.push(`${where}: the ${want.id} tab's aria-selected is ${JSON.stringify(tab.attrs['aria-selected'] ?? null)}, expected "${first}"`);
    if (tab.attrs.tabindex !== (first ? '0' : '-1')) problems.push(`${where}: the ${want.id} tab's tabindex is ${JSON.stringify(tab.attrs.tabindex ?? null)}, expected "${first ? 0 : -1}"`);
    if (panel.attrs['aria-labelledby'] !== `tab-${want.id}`) problems.push(`${where}: the ${want.id} panel is labelled by ${JSON.stringify(panel.attrs['aria-labelledby'] ?? null)}, expected "tab-${want.id}"`);
    if (('hidden' in panel.attrs) === first) problems.push(`${where}: the ${want.id} panel is ${first ? 'hidden' : 'shown'} at load, expected ${first ? 'shown (the first tab)' : 'hidden'}`);
    const segment = html.slice(panel.at, panels[i + 1]?.at ?? html.length);
    const text = markedAt(segment, 'data-manual-text');
    const groups = markedAt(segment, 'data-lang-group').filter((g) => /\bmanual-texts\b/.test(g.attrs.class ?? ''));
    if (!want.files.length) {
      if (text.length) problems.push(`${where}: the ${want.id} panel has a text, the catalog holds no file for it (${want.fab ? 'fabrication files' : 'Install'} only)`);
      return;
    }
    const langs = want.files.map((f) => f.lang);
    if (groups.length !== 1 || groups[0].attrs['data-lang-group'] !== langs.join(' ')) {
      problems.push(`${where}: the ${want.id} panel's texts are not one group of the mechanism of languages [data-lang-group=${JSON.stringify(langs.join(' '))}] (${groups.map((g) => JSON.stringify(g.attrs['data-lang-group'])).join(', ') || 'none'})`);
    }
    if (text.length !== want.files.length) {
      problems.push(`${where}: the ${want.id} panel has ${text.length} text(s), expected ${want.files.length} (${want.files.map((x) => x.file).join(', ')})`);
      return;
    }
    const shown = shownLang(langs, SITE_LANG);
    want.files.forEach((x, j) => {
      const { attrs, at } = text[j];
      const which = want.files.length > 1 ? `${want.id} text ${j + 1} (${x.file})` : `${want.id} text (${x.file})`;
      if (attrs.lang !== x.lang) problems.push(`${where}: the ${which}'s lang is ${JSON.stringify(attrs.lang ?? null)}, expected ${JSON.stringify(x.lang)} (its file's)`);
      const off = x.lang !== shown;
      if (('data-lang-off' in attrs) !== off) problems.push(`${where}: the ${which} is ${off ? 'shown' : 'hidden'} without JavaScript, expected ${off ? `hidden (the tab shows ${shown})` : 'shown'}`);
      // Its words: the text of the block, up to its end (a text of the manual holds no <div>: raw HTML is text).
      const start = segment.indexOf('>', at) + 1;
      const inner = segment.slice(start, segment.indexOf('</div>', start));
      const words = textOf(inner);
      if (words !== textOf(manualWords(x.markdown))) problems.push(`${where}: the ${which} does not say what its file says: ${JSON.stringify(words.slice(0, 80))}`);
      const sections = [...inner.matchAll(/<h[1-6]\b([^>]*)>/gi)].map((m) => attributesOf(m[1]).id).filter(Boolean);
      const wanted = manualSectionIds(x);
      if (JSON.stringify(sections) !== JSON.stringify(wanted)) problems.push(`${where}: the ${which}'s titles have the ids ${JSON.stringify(sections)}, expected ${JSON.stringify(wanted)}`);
    });
  });

  const seen = markedAt(html, 'id').map((x) => x.attrs.id);
  for (const id of new Set(seen.filter((x, i) => seen.indexOf(x) !== i))) problems.push(`${where}: the id ${JSON.stringify(id)} is on several elements`);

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

  const { aboutTab, tabs: titles } = manualTexts(texts.fr.site);
  const replaced = aboutTab !== null && aboutTab !== undefined && ids.includes(aboutTab);
  const aboutTitle = titles[aboutTab] ?? 'replacesAbout';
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
 * @param {{ texts: ReturnType<typeof import('../../src/lib/languages.mjs').siteTexts> }} options the site's texts in each of its languages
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
  const inner = html.slice(link.end, html.indexOf('</a>', link.end));
  const arrow = texts.fr.site.product.newTabArrow;
  const label = inSiteLangs(texts, (x) => `${x.site.product.repoLink} ${arrow}`);
  if (link.attrs.href !== product.repo) problems.push(`${where}: the GitHub link goes to ${JSON.stringify(link.attrs.href ?? null)}, the product's repository is ${JSON.stringify(product.repo)}`);
  if (link.attrs.target !== '_blank' || !/(^|\s)noopener(\s|$)/.test(link.attrs.rel ?? '')) problems.push(`${where}: the GitHub link does not open a new tab (target="_blank" rel="noopener")`);
  problems.push(...langTextProblems(inner, label).map((p) => `${where}: the GitHub link: ${p} (content/site.yml)`));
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
