// What the site makes of a product's manual: the tabs of its page (in order, the Setup tab that
// carries the Install block, the Assembly tab that carries the block of the fabrication files), each tab's text RENDERED from the Markdown the engine delivers, the
// variant of each image it shows, the tab titles of content/site.yml.
//
// The engine (zurp-o-matic/catalog/manual.mjs) reads the manual of a member and delivers it as
// written: every file `<name>.<lang>.md`, whatever its name, in every language it is written in, the
// images in their original bytes, and the problems it reports. Choosing the names shown as tabs, the
// file a tab shows and rendering it are the site's: the rules below are zUrp Astronomics'. Plain
// JavaScript, so that the page (src/pages/[slug]/index.astro), the post-build guard
// (scripts/check-dist.mjs), the site's interpretation (src/lib/catalog-interpretation.mjs, for the
// problems below) and the tests share it.
//
// THE LANGUAGE SHOWN (zUrp Astronomics' choice, MANUAL_LANGS_SHOWN): for each tab, its `.en.md`;
// without it (absent, or unreadable: the engine did not deliver it), its `.fr.md`, with its language.
// A file in any other language is shown nowhere — on purpose: the site is in English, French is its
// fall-back. The site's interpretation reports such a file (`org-left-out`), since the guide promises
// it is reported at the build (§ 7 of content/readme-kit/guide.md).
//
// THE NORM OF WRITING (§ 7 of the guide): no H1, the sections of a manual start at `##`. An H1 of a
// file the site shows is rendered as written, and reported by the site's interpretation
// (`org-notice`: nothing is left out). The engine examines no heading.
//
// THE NAMES SHOWN: those of the vocabulary of the tabs (content/site.yml, `product.manual.tabs`), and
// no other. A file the engine delivers under another name (`api.en.md`, `notes.en.md`) is shown
// nowhere, and the site's interpretation reports it (`org-notice`: the page loses nothing it showed),
// as the guide promises (§ 7 of content/readme-kit/guide.md, « Demander un onglet »); a link to it is
// a link to the file on GitHub, like a link to any file of the repository.
//
// THE TABS OF A PAGE (the agency's, with the human's decision of 2026-10-20 on the Install block):
//   - a product WITHOUT a manual (no manual file shown) has no tabs: its page is the page it had
//     before ticket #111, its #install block in its place;
//   - a product WITH a manual has one tab per manual file shown, in the order of the vocabulary; the
//     Install block (#install) is in the Setup tab and in no other. A product with a manual and
//     something to install but no setup.*.md still has a Setup tab, holding only the Install block;
//   - each tab's anchor is its id (`#overview`, `#setup`…); `#install` opens the Setup tab. Without
//     an anchor, the page opens on its first tab;
//   - the titles of the tabs are the site's (content/site.yml, `product.manual.tabs[].title`), never
//     the product's: the same words on every page;
//   - when the tab marked `replacesAbout` in the vocabulary (Overview) exists, it replaces the
//     « About » section (the sheet's `description`, which the organisation still expects in the
//     sheet: a product without one is published, said `sheet-field-missing`).
//
// THE TEXT OF A TAB (§ 7 of content/readme-kit/guide.md), rendered by markdown-it — CommonMark, no
// typographic substitution, no autolink: the text comes out as written:
//   - raw HTML is NOT interpreted: it shows as text (`html: false`). The manuals come from many
//     repositories: the common form is the site's;
//   - a link to another file of the manual (`assembly.en.md`) goes to the anchor of its tab when the
//     page has a text for that tab; a relative link to any other file goes to that file in the
//     repository, on GitHub, and one that climbs out of the repository to the repository; an
//     absolute link (a scheme, or `//`) and an in-page `#anchor` are left as they are;
//   - an image the engine delivered is shown in its variant (manualImageOptions: WebP, never wider
//     than MANUAL_IMAGE_WIDTH, never enlarged — Astro's getImage on the page); one it did not deliver
//     (absent, outside the assets, of another format, undecodable: the engine reported it) is not
//     shown, and a paragraph left empty by its removal is dropped;
//   - an image the engine did not read at all — neither delivered nor reported — FAILS THE BUILD:
//     never shown and never reported, it would be lost in silence. It means the engine's reader and
//     markdown-it disagree on what an image is: a program error, named with the repository, the
//     file and the image.
// Why markdown-it and not Astro's Markdown pipeline: the same text, the same HTML as before the
// engine stopped rendering — Astro's (remark) turns quotes into typographic ones, links bare URLs
// and lets raw HTML through, three rules of the site it would take three plugins to undo.

import { posix } from 'node:path';
import MarkdownIt from 'markdown-it';
import { imageTarget, isAbsoluteRef, manualFileOf, resolveInRepo, splitRef } from '../../zurp-o-matic/catalog/manual.mjs';
import { MANUAL_FAB_TAB, MANUAL_INSTALL_TAB, manualContentOf, manualTabIds } from './content.mjs';

/** Widest variant of an image of a manual: the manual's column is under 700 px, twice that covers dense screens (§ 7 of the guide). */
export const MANUAL_IMAGE_WIDTH = 1600;

/**
 * The variant of an image of a manual, as Astro's getImage takes it (beside its `src`): WebP, at most
 * MANUAL_IMAGE_WIDTH wide, never enlarged. Its width is the one the engine read: a property of the
 * imported image itself is never read outside getImage (it would copy the original into dist/).
 * @param {{ width: number }} image an image of the manual, as delivered
 */
export const manualImageOptions = (image) => ({ format: 'webp', quality: 80, width: Math.min(MANUAL_IMAGE_WIDTH, image.width) });

/** The languages a tab of the manual is shown in, the first one preferred, the next its fall-back: zUrp Astronomics' choice. */
export const MANUAL_LANGS_SHOWN = Object.freeze(['en', 'fr']);

/**
 * The file of the manual the page shows for tab `id`: the one in the first language of
 * MANUAL_LANGS_SHOWN the engine delivered, or null.
 * @param {null | undefined | { tabs: Array<{ id: string, files: Array<{ lang: string, file: string, markdown: string, images: Array<{ src: string, target: string | null }> }> }> }} manual
 * @param {string} id
 */
export function manualFileShown(manual, id) {
  const files = manual?.tabs.find((t) => t.id === id)?.files ?? [];
  for (const lang of MANUAL_LANGS_SHOWN) {
    const file = files.find((f) => f.lang === lang);
    if (file) return file;
  }
  return null;
}

/**
 * The tabs of a product's page, in order: null without a manual file shown. Each: its id (its
 * anchor), the language, path and Markdown of the file shown (manualFileShown; null for a Setup tab
 * that only carries the Install block, or an Assembly tab that only carries the block of the
 * fabrication files), whether the Install block is in it, and whether the block of the fabrication
 * files is.
 * @param {{ manual?: Parameters<typeof manualFileShown>[0], install?: unknown, fab?: unknown }} product
 * @param {readonly string[]} [order] the ids of the vocabulary (default: content/site.yml's)
 * @returns {null | Array<{ id: string, lang: string | null, file: string | null, markdown: string | null, install: boolean, fab: boolean }>}
 */
export function manualTabs(product, order) {
  const shown = (order ?? manualTabIds()).map((id) => ({ id, file: manualFileShown(product.manual, id) }));
  if (!shown.some((t) => t.file)) return null;
  return shown.flatMap(({ id, file }) => {
    const install = id === MANUAL_INSTALL_TAB && Boolean(product.install);
    const fab = id === MANUAL_FAB_TAB && Boolean(product.fab);
    if (!file && !install && !fab) return [];
    return [{ id, lang: file?.lang ?? null, file: file?.file ?? null, markdown: file?.markdown ?? null, install, fab }];
  });
}

const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false });

/**
 * What the site reports of a product's manual (the rules above), as problems of its interpretation
 * (zurp-o-matic/catalog/interpretation.mjs), in the order of the manual: a file whose name is no tab
 * of the vocabulary (`org-notice`: shown nowhere, the page loses nothing), a file in a language the
 * site does not show (`org-left-out`), an H1 of a file it shows (`org-notice`, one per heading, as
 * markdown-it — the site's renderer — reads it).
 * @param {{ origin: string, manual?: Parameters<typeof manualFileShown>[0] }} product
 * @param {readonly string[]} [order] the ids of the vocabulary (default: content/site.yml's)
 * @returns {Array<{ kind: 'org-left-out' | 'org-notice', release: null, file: string, field: null, message: string }>}
 */
export function manualProblems(product, order) {
  const tabIds = order ?? manualTabIds();
  const problems = [];
  for (const tab of product.manual?.tabs ?? []) {
    if (!tabIds.includes(tab.id)) {
      for (const f of tab.files) {
        problems.push({ kind: 'org-notice', release: null, file: f.file, field: null, message: `${product.origin}, ${f.file}: ${JSON.stringify(tab.id)} is no tab of the site (${tabIds.join(', ')}) — not shown` });
      }
      continue;
    }
    const shown = manualFileShown(product.manual, tab.id);
    for (const f of tab.files) {
      if (!MANUAL_LANGS_SHOWN.includes(f.lang)) {
        const langs = MANUAL_LANGS_SHOWN.join(', ');
        problems.push({ kind: 'org-left-out', release: null, file: f.file, field: null, message: `${product.origin}, ${f.file}: written in ${JSON.stringify(f.lang)} — a manual is shown in ${langs} only; not published` });
      } else if (f === shown) {
        const tokens = markdown.parse(f.markdown, {});
        tokens.forEach((t, i) => {
          if (t.type !== 'heading_open' || t.tag !== 'h1') return;
          problems.push({ kind: 'org-notice', release: null, file: f.file, field: null, message: `${product.origin}, ${f.file}: a level-1 heading (# ${tokens[i + 1].content}) — the sections of a manual start at ##; rendered as written` });
        });
      }
    }
  }
  return problems;
}

/** Every inline token of a token list, children included, with the list that holds it. */
function* inlineTokens(tokens) {
  for (const t of tokens) {
    if (t.children) for (let i = 0; i < t.children.length; i++) yield { token: t.children[i], list: t.children };
  }
}

const decoded = (ref) => {
  try {
    return decodeURIComponent(ref);
  } catch {
    return ref;
  }
};

/**
 * The text of a tab parsed, its links rewritten, and each of its images with what the engine says
 * of it: `source` the path of the image delivered, null for one it reported. Throws on an image the
 * engine did not read.
 */
function parsed(product, tab, order) {
  const tabIds = order ?? manualTabIds();
  const manualDir = posix.dirname(tab.file);
  const read = product.manual.tabs.find((t) => t.id === tab.id)?.files.find((f) => f.file === tab.file);
  if (!read) throw new Error(`manual of ${product.origin}: ${tab.file} is no file of its ${tab.id} tab the engine delivered`);
  const tabsShown = new Set(tabIds.filter((id) => manualFileShown(product.manual, id)));
  const repoUrl = product.repo.replace(/\/+$/, '');
  const blob = (path) => `${repoUrl}${path ? `/blob/HEAD/${path.split('/').map(encodeURIComponent).join('/')}` : ''}`;
  const env = {};
  const tokens = markdown.parse(tab.markdown, env);
  const images = [];
  for (const { token, list } of inlineTokens(tokens)) {
    if (token.type === 'link_open') {
      const href = token.attrGet('href') ?? '';
      if (!href || href.startsWith('#') || href.startsWith('?') || isAbsoluteRef(href)) continue;
      const { path, suffix } = splitRef(href);
      const target = resolveInRepo(path, manualDir);
      const name = target !== null && target.startsWith(`${manualDir}/`) ? target.slice(manualDir.length + 1) : null;
      const toTab = name !== null && manualFileOf(name)?.name;
      if (toTab && tabsShown.has(toTab)) token.attrSet('href', `#${toTab}`);
      else token.attrSet('href', target === null ? repoUrl : `${blob(target)}${suffix.startsWith('#') ? suffix : ''}`);
    } else if (token.type === 'image') {
      const src = token.attrGet('src') ?? '';
      const target = imageTarget(src, manualDir);
      const seen =
        target !== null
          ? read.images.some((r) => r.target === target)
          : read.images.some((r) => r.target === null && decoded(r.src).toLowerCase() === decoded(src).toLowerCase());
      if (!seen) {
        throw new Error(
          `manual of ${product.origin}, ${tab.file}: image ${JSON.stringify(src)} is in the text, but the engine read it neither as delivered nor as reported ` +
            '(zurp-o-matic/catalog/manual.mjs, markdownImages, and markdown-it disagree on what an image is) — it would vanish from the page without a word',
        );
      }
      const delivered = target !== null && product.manual.images.find((i) => i.source === target);
      images.push({ token, list, source: delivered ? delivered.source : null });
    }
  }
  return { tokens, env, images };
}

/**
 * The images a tab of a product's page shows: the paths of the images delivered its text meets, for
 * the page to produce their variants. Throws, naming it, on an image the engine did not read.
 * @param {any} product a product of the catalog, with its manual
 * @param {{ id: string, file: string, markdown: string }} tab a tab of manualTabs with a file
 * @param {{ order?: readonly string[] }} [options] `order`: the ids of the vocabulary (default: content/site.yml's)
 * @returns {string[]}
 */
export function manualImagesShown(product, tab, { order } = {}) {
  return [...new Set(parsed(product, tab, order).images.map((i) => i.source).filter((s) => s !== null))];
}

/**
 * The HTML of a tab of a product's page, from its Markdown (the rules above). `variants`: each image
 * shown, by its path in the repository, as the page produced it ({ src, width, height } of its
 * <img>). Throws, naming it, on an image the engine did not read, or one without its variant.
 * @param {any} product a product of the catalog, with its manual
 * @param {{ id: string, file: string, markdown: string }} tab a tab of manualTabs with a file
 * @param {{ variants: Map<string, { src: string, width: number, height: number }>, order?: readonly string[] }} options
 * @returns {string}
 */
export function renderManualText(product, tab, { variants, order }) {
  const { tokens, env, images } = parsed(product, tab, order);
  const drop = [];
  for (const { token, list, source } of images) {
    if (source === null) {
      drop.push({ token, list });
      continue;
    }
    const variant = variants.get(source);
    if (!variant) throw new Error(`manual of ${product.origin}, ${tab.file}: no variant of the image ${source}`);
    token.attrSet('src', variant.src);
    token.attrSet('width', String(variant.width));
    token.attrSet('height', String(variant.height));
    token.attrSet('loading', 'lazy');
    token.attrSet('decoding', 'async');
  }
  for (const { token, list } of drop) list.splice(list.indexOf(token), 1);
  // A paragraph left with nothing but blanks once its images are dropped is dropped too.
  const lists = new Set(drop.map((d) => d.list));
  const kept = tokens.filter((t, i, all) => {
    const blank = (inline) => inline?.type === 'inline' && lists.has(inline.children) && inline.children.every((c) => c.type.endsWith('break') || (c.type === 'text' && !c.content.trim()));
    if (t.type === 'paragraph_open') return !blank(all[i + 1]);
    if (t.type === 'inline') return !(all[i - 1]?.type === 'paragraph_open' && blank(t));
    if (t.type === 'paragraph_close') return !(all[i - 2]?.type === 'paragraph_open' && blank(all[i - 1]));
    return true;
  });
  return markdown.renderer.render(kept, markdown.options, env);
}

/**
 * The texts of the tabs, from content/site.yml `product.manual`: `label` (the tab list's name for
 * screen readers, `{{product}}` the product's name), `tabs`, each tab's title by its id, and
 * `aboutTab`, the id of the tab that replaces « About » (null: none). Fails
 * with the key named when the vocabulary is malformed (src/lib/content.mjs, manualContentOf).
 * @param {unknown} site content/site.yml, parsed
 * @returns {{ label: string, tabs: Record<string, string>, aboutTab: string | null }}
 */
export function manualTexts(site) {
  const { label, tabs, aboutTab } = manualContentOf(site);
  return { label, tabs: Object.fromEntries(tabs.map((t) => [t.id, t.title])), aboutTab };
}
