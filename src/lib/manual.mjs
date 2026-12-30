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
// THE LANGUAGES: every file of a tab is shown, whatever its language — the page holds each language
// of the tab, each text marked with its language, and the reader sees one: theirs, else the site's
// default language (English), else the first the tab has (the engine's mechanism of languages,
// through src/lib/languages.mjs). A tab written in `.fr.md` and `.en.md` shows its French to a reader
// of French and its English to the others; a tab written in one language shows it to every reader.
// No file is left out for its language, and nothing says a tab misses one.
//
// THE NORM OF WRITING (§ 7 of the guide): no H1, the sections of a manual start at `##`. An H1 of a
// file the site shows (in any language) is rendered as written, and reported by the site's interpretation
// (`org-notice`: nothing is left out). The engine examines no heading.
//
// THE NAMES SHOWN: those of the vocabulary of the tabs (content/site.yml, `product.manual.tabs`), and
// no other. A file the engine delivers under another name (`api.en.md`, `notes.en.md`) is shown
// nowhere, and the site's interpretation reports it (`org-notice`: the page loses nothing it showed),
// as the guide promises (§ 7 of content/readme-kit/guide.md, « Demander un onglet »); a link to it is
// a link to the file on GitHub, like a link to any file of the repository.
//
// THE TABS OF A PAGE (the agency's, with the human's decision of 2026-10-20 on the Install block):
//   - a product WITHOUT a manual (no file of a tab of the vocabulary) has no tabs: its page is the
//     page it had before ticket #111, its #install block in its place;
//   - a product WITH a manual has one tab per name of the vocabulary it has a file of, in the order
//     of the vocabulary, each with every language of that name; the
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
//     page has that tab, whatever the language of the file named; a relative link to any other file goes to that file in the
//     repository, on GitHub, and one that climbs out of the repository to the repository; an
//     absolute link (a scheme, or `//`) is left as it is; a link to a section, below;
//   - an image the engine delivered is shown in its variant, one per image, whichever text shows it (manualImageOptions: WebP, never wider
//     than MANUAL_IMAGE_WIDTH, never enlarged — Astro's getImage on the page); one it did not deliver
//     (absent, outside the assets, of another format, undecodable: the engine reported it) is not
//     shown, and what its removal leaves empty is dropped with it: the link that held nothing else (a
//     stop of the keyboard without a name), its emphasis, the paragraph. A link the member wrote empty
//     stays as written;
//   - a block of code and a table scroll sideways when they are too wide (ManualTabs.astro): each is a
//     stop of the keyboard, since no browser is sure to make it one, a group named by the site
//     (content/site.yml and en.yml, `product.manual.frames`) in the reader's language — the name says
//     it is in that language (`lang`), what it holds that it is in its file's. The frame of a table is a
//     <figure> around it: the table stays one for screen readers. No <div>: scripts/lib/check-manual.mjs
//     reads a text up to the first `</div>`;
//   - an image the engine did not read at all — neither delivered nor reported — FAILS THE BUILD:
//     never shown and never reported, it would be lost in silence. It means the engine's reader and
//     markdown-it disagree on what an image is: a program error, named with the repository, the
//     file and the image.
//
// THE SECTIONS. A member writes a link to a section once, with the anchor GitHub gives its title
// (`#calibration`, `setup.fr.md#calibration`), and it leads there on GitHub and on the page:
//   - the anchor is GitHub's (github-slugger: the title in lower case, without its punctuation, `-`
//     for each space, `-1`, `-2`… on the titles of a file that say the same). GitHub reads the raw HTML of a
//     title, which the page shows as text: the anchor is computed without its tags;
//   - the `id` of a title on the page is `<tab>.<lang>.<anchor>` (`setup.fr.calibration`): the page
//     holds every language of a tab, and its own anchors (`#setup`, `#install`…) hold no `.`, so that
//     no title takes the place of another nor of an anchor of the page;
//   - a link leads to the section of the file it names, or of its own file. Without a section of that
//     name, an anchor of the page keeps its meaning: in a link without a file as written (`#setup`,
//     `#install`), in a link to a file when it is in the tab of that file (`setup.en.md#install`) —
//     else that link goes to the tab;
//   - the section may be in a text the reader does not see, their language being another: the link
//     then goes to the tab. The page's script sees to it (src/pages/[slug]/index.astro, `open`).
//     Without JavaScript the language of each tab is known here: a link shown then, to a text that is
//     not, has the tab for `href`, and the section in `data-manual-section`, which the script puts in
//     its place;
//   - an anchor that is neither a section of the file nor an anchor of the page is reported
//     (manualProblems); the link stays as written, or goes to the tab of the file it names.
// Why markdown-it and not Astro's Markdown pipeline: the same text, the same HTML as before the
// engine stopped rendering — Astro's (remark) turns quotes into typographic ones, links bare URLs
// and lets raw HTML through, three rules of the site it would take three plugins to undo.

import { posix } from 'node:path';
import GithubSlugger from 'github-slugger';
import MarkdownIt from 'markdown-it';
import { imageTarget, isAbsoluteRef, manualFileOf, resolveInRepo, splitRef } from '../../zurp-o-matic/catalog/manual.mjs';
import { shownLang } from '../../zurp-o-matic/lang/page.mjs';
import { MANUAL_FAB_TAB, MANUAL_INSTALL_TAB, manualContentOf, manualTabIds } from './content.mjs';
import { SITE_LANG, SITE_TEXT_LANGS, attributesOf, inSiteLangs, siteTexts } from './languages.mjs';

/** Widest variant of an image of a manual: the manual's column is under 700 px, twice that covers dense screens (§ 7 of the guide). */
export const MANUAL_IMAGE_WIDTH = 1600;

/**
 * The variant of an image of a manual, as Astro's getImage takes it (beside its `src`): WebP, at most
 * MANUAL_IMAGE_WIDTH wide, never enlarged; the page makes it lighter when it would be over the weight
 * ceiling (src/lib/poster-images.ts). Its width is the one the engine read: a property of the
 * imported image itself is never read outside getImage (it would copy the original into dist/).
 * @param {{ width: number }} image an image of the manual, as delivered
 */
export const manualImageOptions = (image) => ({ format: 'webp', quality: 80, width: Math.min(MANUAL_IMAGE_WIDTH, image.width) });

/**
 * The files of the manual the page shows for tab `id`: every file of that name the engine delivered,
 * in its order, one per language, each with the id of its tab — none when it delivered none.
 * @param {null | undefined | { tabs: Array<{ id: string, files: Array<{ lang: string, file: string, markdown: string, images: Array<{ src: string, target: string | null }> }> }> }} manual
 * @param {string} id
 * @returns {Array<{ id: string, lang: string, file: string, markdown: string, images: Array<{ src: string, target: string | null }> }>}
 */
export function manualFilesShown(manual, id) {
  return (manual?.tabs.find((t) => t.id === id)?.files ?? []).map((f) => ({ id, ...f }));
}

/**
 * The tabs of a product's page, in order: null without a file of a tab of the vocabulary. Each: its
 * id (its anchor), its files — one per language, each with its language, path and Markdown
 * (manualFilesShown; none for a Setup tab that only carries the Install block, or an Assembly tab
 * that only carries the block of the fabrication files) —, whether the Install block is in it, and
 * whether the block of the fabrication files is.
 * @param {{ manual?: Parameters<typeof manualFilesShown>[0], install?: unknown, fab?: unknown } & Record<string, unknown>} product
 * @param {readonly string[]} [order] the ids of the vocabulary (default: content/site.yml's)
 * @returns {null | Array<{ id: string, files: ReturnType<typeof manualFilesShown>, install: boolean, fab: boolean }>}
 */
export function manualTabs(product, order) {
  const shown = (order ?? manualTabIds()).map((id) => ({ id, files: manualFilesShown(product.manual, id) }));
  if (!shown.some((t) => t.files.length)) return null;
  return shown.flatMap(({ id, files }) => {
    const install = id === MANUAL_INSTALL_TAB && Boolean(product.install);
    const fab = id === MANUAL_FAB_TAB && Boolean(product.fab);
    if (!files.length && !install && !fab) return [];
    return [{ id, files, install, fab }];
  });
}

const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false });

/**
 * The attributes, as HTML, of a frame that scrolls sideways (THE TEXT OF A TAB, above).
 * @param {ReturnType<typeof siteTexts>} texts
 * @param {'code' | 'table'} kind content/site.yml `product.manual.frames`
 */
function frameAttributes(texts, kind) {
  const name = inSiteLangs(texts, (x) => x.site.product.manual.frames[kind]);
  const lang = Object.fromEntries(SITE_TEXT_LANGS.map((l) => [l, l]));
  return Object.entries({ tabindex: '0', role: 'group', ...attributesOf({ 'aria-label': name, lang }) })
    .map(([key, value]) => ` ${key}="${markdown.utils.escapeHtml(value)}"`)
    .join('');
}

// The frames, on the page only: `env.frames`, set by renderManualText (the attributes of each, the language of the file).
for (const rule of ['fence', 'code_block']) {
  const written = markdown.renderer.rules[rule];
  markdown.renderer.rules[rule] = (tokens, i, options, env, self) => {
    const html = written(tokens, i, options, env, self);
    return env.frames ? html.replace(/^<pre><code/, () => `<pre${env.frames.code}><code lang="${env.frames.lang}"`) : html;
  };
}
markdown.renderer.rules.table_open = (tokens, i, options, env, self) => {
  if (!env.frames) return self.renderToken(tokens, i, options);
  tokens[i].attrSet('lang', env.frames.lang);
  return `<figure${env.frames.table}>\n${self.renderToken(tokens, i, options)}`;
};
markdown.renderer.rules.table_close = (tokens, i, options, env, self) => `${self.renderToken(tokens, i, options)}${env.frames ? '</figure>\n' : ''}`;

/**
 * The HTML the site's renderer makes of `text`, its links and images as written: the words a text of
 * the manual shows on its page — what renderManualText rewrites (links, images) carries none. The
 * guard of dist/ (scripts/lib/check-manual.mjs) checks each text of a page against its file with it.
 * @param {string} text a file's Markdown
 */
export const manualWords = (text) => markdown.render(text);

/** Reads a title as GitHub does, its raw HTML as HTML. */
const githubMarkdown = new MarkdownIt({ html: true });

/** The anchor GitHub gives each title of a text parsed (`tokens`, `env`), by the title's token ('' for a title that leaves none). */
function anchorsOf(tokens, env) {
  const slugger = new GithubSlugger();
  const anchors = new Map();
  tokens.forEach((t, i) => {
    if (t.type !== 'heading_open') return;
    const [title] = githubMarkdown.parseInline(tokens[i + 1].content, env);
    const words = title.children.map((c) => (c.type === 'text' || c.type === 'code_inline' ? c.content : c.type.endsWith('break') ? '\n' : ''));
    anchors.set(t, slugger.slug(words.join('')));
  });
  return anchors;
}

/** The `id`, on the page, of the section `anchor` of a file of a tab. */
const sectionId = ({ id, lang }, anchor) => `${id}.${lang}.${anchor}`;

/**
 * The `id` of each section of a file of a tab on its page, in order (THE SECTIONS, above).
 * @param {{ id: string, lang: string, markdown: string }} file one of manualFilesShown
 * @returns {string[]}
 */
export function manualSectionIds(file) {
  const env = {};
  return [...anchorsOf(markdown.parse(file.markdown, env), env).values()].filter(Boolean).map((anchor) => sectionId(file, anchor));
}

/**
 * What the links of a manual may name on the page of `product`: `files`, each file shown by its path,
 * with the `id` of its sections and whether it is shown without JavaScript (`bare`); `anchors`, each
 * anchor of the page with the tab it is in (`top`, every browser's own, in none).
 */
function linkable(product, tabIds) {
  const files = new Map();
  const anchors = new Map([['top', null]]);
  for (const tab of manualTabs(product, tabIds) ?? []) {
    anchors.set(tab.id, tab.id);
    if (tab.install) anchors.set('install', tab.id);
    if (tab.fab) anchors.set('fab', tab.id);
    const bare = shownLang(tab.files.map((f) => f.lang), SITE_LANG);
    for (const f of tab.files) files.set(f.file, { ...f, sections: new Set(manualSectionIds(f)), bare: f.lang === bare });
  }
  return { files, anchors, tabs: new Set([...files.values()].map((f) => f.id)) };
}

/**
 * Where a link of the file `from` leads on the page (THE SECTIONS, above): null for one that does not
 * lead to the page, else its `href`; `section`, the one the script gives it, when the `href` cannot
 * be it without JavaScript; `missing`, the file and the anchor it names, when there is no such section.
 * @param {ReturnType<typeof linkable>} page
 * @param {string} from the path of the file, one of `page.files`
 * @param {string} href as markdown-it writes it
 * @returns {null | { href: string, section?: string, missing?: { file: string, anchor: string } }}
 */
function linkOnPage(page, from, href) {
  if (!href || href.startsWith('?') || isAbsoluteRef(href)) return null;
  const manualDir = posix.dirname(from);
  const { path, suffix } = splitRef(href);
  const file = path ? resolveInRepo(path, manualDir) : from;
  const name = file?.startsWith(`${manualDir}/`) ? file.slice(manualDir.length + 1) : null;
  const tab = name !== null && manualFileOf(name)?.name;
  if (!tab || !page.tabs.has(tab)) return null;
  const toTab = path ? `#${tab}` : href;
  const anchor = suffix.includes('#') ? decoded(suffix.slice(suffix.indexOf('#') + 1)) : '';
  if (!anchor) return { href: toTab };
  const named = page.files.get(file);
  const id = named && sectionId(named, anchor);
  if (named?.sections.has(id)) {
    const section = markdown.normalizeLink(`#${id}`);
    return page.files.get(from).bare && !named.bare ? { href: `#${tab}`, section } : { href: section };
  }
  if (page.anchors.has(anchor)) return { href: page.anchors.get(anchor) === tab ? `#${anchor}` : toTab };
  return { href: toTab, missing: { file, anchor } };
}

/**
 * What the site reports of a product's manual (the rules above), as problems of its interpretation
 * (zurp-o-matic/catalog/interpretation.mjs), in the order of the manual: a file whose name is no tab
 * of the vocabulary (`org-notice`: shown nowhere, the page loses nothing), an H1 of a file it shows
 * (`org-notice`, one per heading, as markdown-it — the site's renderer — reads it), then its links to
 * a section that does not exist (`org-notice`, one per section named). A file is never
 * reported for its language: every language is shown.
 * @param {{ origin: string, manual?: Parameters<typeof manualFilesShown>[0], install?: unknown, fab?: unknown } & Record<string, unknown>} product
 *   with what the page shows of its release (`install`, `fab`): `#install` and `#fab` are anchors of
 *   the page only then
 * @param {readonly string[]} [order] the ids of the vocabulary (default: content/site.yml's)
 * @returns {Array<{ kind: 'org-notice', release: null, file: string, field: null, message: string }>}
 */
export function manualProblems(product, order) {
  const tabIds = order ?? manualTabIds();
  const problems = [];
  const page = linkable(product, tabIds);
  for (const tab of product.manual?.tabs ?? []) {
    if (!tabIds.includes(tab.id)) {
      for (const f of tab.files) {
        problems.push({ kind: 'org-notice', release: null, file: f.file, field: null, message: `${product.origin}, ${f.file}: ${JSON.stringify(tab.id)} is no tab of the site (${tabIds.join(', ')}) — not shown` });
      }
      continue;
    }
    for (const f of tab.files) {
      const tokens = markdown.parse(f.markdown, {});
      tokens.forEach((t, i) => {
        if (t.type !== 'heading_open' || t.tag !== 'h1') return;
        problems.push({ kind: 'org-notice', release: null, file: f.file, field: null, message: `${product.origin}, ${f.file}: a level-1 heading (# ${tokens[i + 1].content}) — the sections of a manual start at ##; rendered as written` });
      });
      const missing = new Set();
      for (const { token } of inlineTokens(tokens)) {
        const to = token.type === 'link_open' && linkOnPage(page, f.file, token.attrGet('href') ?? '')?.missing;
        if (to) missing.add(`a link to ${JSON.stringify(`#${to.anchor}`)}${to.file === f.file ? ': no section of this file' : ` of ${to.file}: no section of that file`} has this anchor, nor does the page — the link leads to no section`);
      }
      for (const why of missing) problems.push({ kind: 'org-notice', release: null, file: f.file, field: null, message: `${product.origin}, ${f.file}: ${why}` });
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
 * The text of a tab parsed, its titles given their `id`, its links rewritten, and each of its images with what the engine says
 * of it: `source` the path of the image delivered, null for one it reported. Throws on an image the
 * engine did not read.
 */
function parsed(product, tab, order) {
  const tabIds = order ?? manualTabIds();
  const manualDir = posix.dirname(tab.file);
  const read = product.manual.tabs.find((t) => t.id === tab.id)?.files.find((f) => f.file === tab.file);
  if (!read) throw new Error(`manual of ${product.origin}: ${tab.file} is no file of its ${tab.id} tab the engine delivered`);
  const page = linkable(product, tabIds);
  const repoUrl = product.repo.replace(/\/+$/, '');
  const blob = (path) => `${repoUrl}${path ? `/blob/HEAD/${path.split('/').map(encodeURIComponent).join('/')}` : ''}`;
  const env = {};
  const tokens = markdown.parse(tab.markdown, env);
  for (const [title, anchor] of anchorsOf(tokens, env)) if (anchor) title.attrSet('id', sectionId(tab, anchor));
  const images = [];
  for (const { token, list } of inlineTokens(tokens)) {
    if (token.type === 'link_open') {
      const href = token.attrGet('href') ?? '';
      const onPage = linkOnPage(page, tab.file, href);
      if (onPage) {
        token.attrSet('href', onPage.href);
        if (onPage.section) token.attrSet('data-manual-section', onPage.section);
        continue;
      }
      if (!href || href.startsWith('#') || href.startsWith('?') || isAbsoluteRef(href)) continue;
      const { path, suffix } = splitRef(href);
      const target = resolveInRepo(path, manualDir);
      token.attrSet('href', target === null ? repoUrl : `${blob(target)}${suffix.startsWith('#') ? suffix : ''}`);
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
 * The images a text of a tab of a product's page shows: the paths of the images delivered its text meets, for
 * the page to produce their variants. Throws, naming it, on an image the engine did not read.
 * @param {any} product a product of the catalog, with its manual
 * @param {{ id: string, file: string, markdown: string }} tab a file of a tab of manualTabs (one of its `files`), with the tab's id
 * @param {{ order?: readonly string[] }} [options] `order`: the ids of the vocabulary (default: content/site.yml's)
 * @returns {string[]}
 */
export function manualImagesShown(product, tab, { order } = {}) {
  return [...new Set(parsed(product, tab, order).images.map((i) => i.source).filter((s) => s !== null))];
}

/** Whether an inline token shows nothing: a line break, a blank text. */
const blankToken = (t) => t.type.endsWith('break') || (t.type === 'text' && !t.content.trim());

/**
 * The inline tokens `list` without the images `dropped`, nor what held one of them and nothing else —
 * a link, a mark of emphasis, one in another —, its blanks kept. What was empty as written stays.
 */
function withoutImages(list, dropped) {
  const out = [];
  const open = []; // each element open: where it starts in `out`, whether it lost an image
  for (const t of list) {
    if (dropped.has(t)) {
      for (const o of open) o.lost = true;
      continue;
    }
    if (t.nesting === 1) open.push({ at: out.length, lost: false });
    out.push(t);
    if (t.nesting !== -1) continue;
    const { at, lost } = open.pop();
    const held = out.slice(at + 1, -1);
    if (lost && held.every(blankToken)) out.splice(at, Infinity, ...held);
  }
  return out;
}

/**
 * The HTML of a text of a tab of a product's page, from its Markdown (the rules above). `variants`: each image
 * shown, by its path in the repository, as the page produced it ({ src, width, height } of its
 * <img>). `texts`: the site's texts, for the names of the frames (default: content/'s). Throws, naming
 * it, on an image the engine did not read, or one without its variant.
 * @param {any} product a product of the catalog, with its manual
 * @param {{ id: string, file: string, markdown: string }} tab a file of a tab of manualTabs (one of its `files`), with the tab's id
 * @param {{ variants: Map<string, { src: string, width: number, height: number }>, order?: readonly string[], texts?: ReturnType<typeof siteTexts> }} options
 * @returns {string}
 */
export function renderManualText(product, tab, { variants, order, texts = siteTexts() }) {
  const { tokens, env, images } = parsed(product, tab, order);
  env.frames = { code: frameAttributes(texts, 'code'), table: frameAttributes(texts, 'table'), lang: tab.lang };
  const dropped = new Set();
  const lists = new Set(); // the inline lists that lost an image
  for (const { token, list, source } of images) {
    if (source === null) {
      dropped.add(token);
      lists.add(list);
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
  for (const list of lists) list.splice(0, Infinity, ...withoutImages(list, dropped));
  // A paragraph left with nothing but blanks once its images are dropped is dropped too.
  const kept = tokens.filter((t, i, all) => {
    const blank = (inline) => inline?.type === 'inline' && lists.has(inline.children) && inline.children.every(blankToken);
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
