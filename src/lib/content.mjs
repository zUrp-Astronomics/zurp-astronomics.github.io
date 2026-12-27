// SOURCE: zurp-astronomics-site — reads content/: the texts and short data of the site and of the README kit (YAML, Markdown, Mustache markers)
// AUTHOR: engineer
// DATE: 2026-10-06
// STATUS: active
// REVISED: 2026-10-06 (ticket #66) — content/licences/ is gone: a product's licence is its repository's
//   LICENSE, as GitHub detects it (src/lib/license-stamp.mjs); the site holds no licence rule of its own
// REVISED: 2026-10-06 (ticket #72) — content/catalog.yml lists no products any more: the site
//   publishes the products it discovers in the organisation's repositories (src/lib/catalog/)
// REVISED: 2026-10-06 (ticket #75) — content/licences.yml (licenseContent): the vocabulary of the two
//   licences of a product, software and hardware — stamps, badges, the titles of the hardware
//   licences. Still no licence of a product here: each one is its repository's file
//
// THE RULE (the human's, ticket #49): a fixed structure on one side (src/, scripts/), the resources
// on the other — content/, at the repository root. Every text meant for a reader (prose, titles, link
// texts, labels, alt / title / aria-label, meta, the README templates) is in
// content/, and the code only places it. content/README.md says what is where.
//
// Plain JavaScript, so that the site (Astro), the script that runs after the build
// (scripts/check-dist.mjs) and the tests read content/ through the SAME functions. The engine
// (zurp-o-matic/) imports none of the site: its README kit reads the files of content/ that
// zurp-o-matic.yml names, the way these functions do. Read with node:fs from the repository root (the working directory of `npm run …`,
// like src/lib/social-card.ts and its font), never cached: `astro dev` sees an edit at the next
// page load.
//
// FORMATS
//   *.yml   short data (js-yaml);
//   *.md    prose and templates. A YAML front matter (`---` … `---`, the file's own header) opens
//           every one of them and is never part of the text. Markers `{{…}}` are filled by Mustache
//           (logic-less: values, `{{#list}}…{{/list}}` loops and `{{^x}}…{{/x}}` when-absent blocks,
//           no code); prose is then rendered by markdown-it (CommonMark, inline HTML allowed, no
//           typographic substitution: the text comes out as written).
//   *.en.md the English of the prose file of the same name (`home/pitch.en.md` beside
//           `home/pitch.md`); the English of the short texts is content/en.yml (englishContent).

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';
import Mustache from 'mustache';
import MarkdownIt from 'markdown-it';
import { FAB_FILES } from './fab.mjs';

export const CONTENT_DIR = 'content';

/** content/ under `root` (default: the working directory, the repository root for `npm run …`). */
export function contentDir(root = process.cwd()) {
  const dir = resolve(root, CONTENT_DIR);
  if (!existsSync(dir)) {
    throw new Error(`content: no ${CONTENT_DIR}/ directory at ${dir} — run from the repository root`);
  }
  return dir;
}

function readFile(rel, root) {
  const file = join(contentDir(root), rel);
  if (!existsSync(file)) throw new Error(`content: missing file ${CONTENT_DIR}/${rel}`);
  return readFileSync(file, 'utf8');
}

/** A YAML file of content/, parsed. */
export function readYaml(rel, root) {
  return yaml.load(readFile(rel, root), { filename: `${CONTENT_DIR}/${rel}` });
}

const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * A Markdown file of content/, without its front matter (and the blank lines right after it).
 * The rest is returned as written, trailing newline included: a template keeps its exact layout.
 */
export function readMarkdown(rel, root) {
  const text = readFile(rel, root);
  if (!FRONT_MATTER.test(text)) throw new Error(`content: ${CONTENT_DIR}/${rel} has no front matter (--- … ---)`);
  return text.replace(FRONT_MATTER, '').replace(/^(?:[ \t]*\r?\n)+/, '');
}

/**
 * The English of a prose file of content/: `<name>.en.md`, beside the French `<name>.md` — the
 * file name, `.md` replaced by `.en.md`.
 */
export const englishMarkdownFile = (rel) => rel.replace(/\.md$/, '.en.md');

/** The English of the prose file `rel` (its `.en.md`, englishMarkdownFile), read as readMarkdown. */
export const readEnglishMarkdown = (rel, root) => readMarkdown(englishMarkdownFile(rel), root);

/**
 * The prose of the site that has its English beside it (`<name>.en.md`): the pitch and the manifesto.
 * englishContent requires each one; test/catalog.test.mjs checks that no other French prose of
 * content/ lacks one.
 */
export const ENGLISH_MARKDOWN = ['home/pitch.md', 'home/manifesto.md'];

/** The escape of `{{x}}` in the README templates: HTML special characters (`{{{x}}}` is as is). */
export const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Fills the Mustache markers of `template` with `view`. `escape` is what `{{x}}` applies (default:
 * nothing — the text is Markdown, rendered and escaped afterwards); `{{{x}}}` is never escaped.
 */
export function fill(template, view = {}, { escape = (s) => String(s) } = {}) {
  return Mustache.render(template, view, {}, { escape });
}

const markdown = new MarkdownIt({ html: true, linkify: false, typographer: false });
// An HTML entity is written out as the author wrote it (`10&nbsp;million` stays `&nbsp;`, not the
// raw U+00A0 character markdown-it would decode it to: the same text, but invisible in the page
// source). That needs the entity tokens kept apart from the text around them (core rule
// `text_join` off) and rendered by hand; a backslash escape (`\*`) renders its character, escaped.
markdown.core.ruler.disable('text_join');
markdown.renderer.rules.text_special = (tokens, idx) =>
  tokens[idx].info === 'entity' ? tokens[idx].markup : markdown.utils.escapeHtml(tokens[idx].content);

/** One paragraph of Markdown as inline HTML (no <p> around it: the page places it). */
export function inlineMarkdown(text) {
  return markdown.renderInline(text.trim());
}

/** Markdown prose as a list of paragraphs (blank-line separated), each as inline HTML. */
export function markdownParagraphs(text) {
  return text
    .trim()
    .split(/\r?\n[ \t]*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => markdown.renderInline(p));
}

// --- The files ------------------------------------------------------------------------------------

/**
 * content/site.yml: the site's name, tagline, signature, titles, labels and alt texts.
 * `signature` comes back filled (its `{{name}}` / `{{affiliation}}` markers: one source for the
 * affiliation, which the footer's `productLine` shares — that one is filled where its product is
 * known, with `siteView(site)` plus `product`).
 */
export function siteContent(root) {
  const site = readYaml('site.yml', root);
  return { ...site, signature: fill(site.signature, siteView(site)) };
}

/** The site-wide markers of content/site.yml's texts: `{{name}}`, `{{affiliation}}`. */
export const siteView = (site) => ({ name: site.name, affiliation: site.affiliation });

/**
 * The one tab the code knows by name (ticket #119): the Install block of a product page is in it.
 * The vocabulary must hold it.
 */
export const MANUAL_INSTALL_TAB = 'setup';
/**
 * The other tab the code knows by name (ticket #156): the block of a product page that offers the
 * fabrication files of its boards (`#fab`, src/lib/fab.mjs) is in it. The vocabulary must hold it.
 */
export const MANUAL_FAB_TAB = 'assembly';
/** An id of the vocabulary: a file name and an anchor — lower case letters, digits and `-`. */
const MANUAL_TAB_ID = /^[a-z][a-z0-9-]*$/;
/** Anchors of a product page that a tab may not take: `#install` opens the Setup tab, `#fab` the Assembly tab. */
const MANUAL_RESERVED_IDS = new Set(['install', 'fab']);

/**
 * The manual's texts and its VOCABULARY (ticket #119), from a parsed content/site.yml
 * `product.manual`: `label` (the tab list's name for screen readers) and `tabs`, the tabs a manual
 * may have, in the order of the page — each `{ id, title, holds }` — and `aboutTab`, the id of the
 * tab marked `replacesAbout: true` (at most one; null when none), which replaces the « About »
 * section of a page that has it. The site's source of the tabs: the order and titles of the page
 * (src/lib/manual.mjs) and the schema of the catalog (src/content.config.ts) come from it; the
 * titles and what each tab holds, for the table of § 7 of the README kit guide, too. The same ids,
 * in the same order, are in zurp-o-matic.yml (`vocabulary.manualTabs`, which the README kit reads —
 * the engine delivers every file of 9_Assets/manual/, whatever its name): test/engine.test.mjs keeps
 * them equal.
 * A malformed vocabulary is the site's fault, not a project's: it fails, with the key named.
 * @param {unknown} site content/site.yml, parsed
 * @returns {{ label: string, tabs: Array<{ id: string, title: string, holds: string }>, aboutTab: string | null }}
 */
export function manualContentOf(site) {
  const m = site?.product?.manual;
  const text = (v) => typeof v === 'string' && v.trim() !== '';
  const problems = [];
  if (!text(m?.label)) problems.push('`product.manual.label` missing');
  const tabs = m?.tabs;
  if (!Array.isArray(tabs) || !tabs.length) problems.push('`product.manual.tabs` must be a non-empty list of { id, title, holds }');
  else {
    const seen = new Set();
    tabs.forEach((t, i) => {
      const at = (key) => `\`product.manual.tabs[${i}]${key ? `.${key}` : ''}\``;
      if (!t || typeof t !== 'object' || Array.isArray(t)) return problems.push(`${at()} is not { id, title, holds }`);
      if (typeof t.id !== 'string' || !MANUAL_TAB_ID.test(t.id)) problems.push(`${at('id')} ${JSON.stringify(t.id ?? null)} is not an id (lower case letters, digits and -, starting with a letter)`);
      else if (MANUAL_RESERVED_IDS.has(t.id)) problems.push(`${at('id')} ${JSON.stringify(t.id)} is reserved (an anchor of the product page)`);
      else if (seen.has(t.id)) problems.push(`${at('id')} ${JSON.stringify(t.id)} is listed twice`);
      else seen.add(t.id);
      for (const key of ['title', 'holds']) if (!text(t[key])) problems.push(`${at(key)} missing`);
      if (t.replacesAbout !== undefined && typeof t.replacesAbout !== 'boolean') problems.push(`${at('replacesAbout')} is not true or false`);
    });
    if (tabs.filter((t) => t?.replacesAbout === true).length > 1) problems.push('`product.manual.tabs`: `replacesAbout` on more than one tab');
    if (!problems.length && !seen.has(MANUAL_INSTALL_TAB)) problems.push(`\`product.manual.tabs\` has no \`${MANUAL_INSTALL_TAB}\` tab: the Install block is in it`);
    if (!problems.length && !seen.has(MANUAL_FAB_TAB)) problems.push(`\`product.manual.tabs\` has no \`${MANUAL_FAB_TAB}\` tab: the block of the fabrication files is in it`);
  }
  if (problems.length) throw new Error(`content: ${CONTENT_DIR}/site.yml: ${problems.join('; ')}`);
  return {
    label: m.label.trim(),
    tabs: tabs.map((t) => ({ id: t.id, title: t.title.trim(), holds: t.holds.trim() })),
    aboutTab: tabs.find((t) => t.replacesAbout === true)?.id ?? null,
  };
}

/** The manual's texts and vocabulary of content/site.yml under `root` (manualContentOf). */
export const manualContent = (root) => manualContentOf(readYaml('site.yml', root));

/** The ids of the vocabulary, in the order of the page. */
export const manualTabIds = (root) => manualContent(root).tabs.map((t) => t.id);

/**
 * content/catalog.yml: the sections (display order, titles), the status labels and badge colours,
 * the texts of the status badge JSON (src/lib/status-badge.mjs).
 */
export function catalogContent(root) {
  const c = readYaml('catalog.yml', root);
  const problems = [];
  if (!Array.isArray(c?.sections) || !c.sections.length || !c.sections.every((s) => s && typeof s.id === 'string' && typeof s.title === 'string')) {
    problems.push('`sections` must be a non-empty list of { id, title }');
  }
  for (const status of ['wip', 'future', 'released']) {
    if (typeof c?.statuses?.[status]?.label !== 'string') problems.push(`\`statuses.${status}.label\` missing`);
    if (typeof c?.statuses?.[status]?.badgeColor !== 'string') problems.push(`\`statuses.${status}.badgeColor\` missing`);
  }
  for (const key of ['label', 'message']) {
    if (typeof c?.statusBadge?.[key] !== 'string' || !c.statusBadge[key].trim()) problems.push(`\`statusBadge.${key}\` missing`);
  }
  if (problems.length) throw new Error(`content: ${CONTENT_DIR}/catalog.yml: ${problems.join('; ')}`);
  return { sections: c.sections, statuses: c.statuses, statusBadge: c.statusBadge };
}

/** The two kinds of licence of a product (ticket #75), in the order they are shown. */
export const LICENSE_KINDS = /** @type {const} */ (['software', 'hardware']);

/**
 * content/licences.yml: the stamps of the product pages, the licence badges of the README headers,
 * the titles of the hardware licences (src/lib/license-stamp.mjs, src/lib/license-badge.mjs).
 * Validated here: a missing text or colour, or two hardware titles that read the same (case and
 * spaces aside), fails with the key named.
 */
export function licenseContent(root) {
  const c = readYaml('licences.yml', root);
  const problems = [];
  const text = (v) => typeof v === 'string' && v.trim() !== '';
  const colour = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  for (const kind of LICENSE_KINDS) {
    const k = c?.[kind];
    if (!text(k?.stamp) || !k.stamp.includes('{{licence}}')) problems.push(`\`${kind}.stamp\` missing, or without its {{licence}} marker`);
    if (!text(k?.unrecognised)) problems.push(`\`${kind}.unrecognised\` missing`);
    if (!text(k?.badge?.label)) problems.push(`\`${kind}.badge.label\` missing`);
    if (!colour(k?.badge?.color)) problems.push(`\`${kind}.badge.color\` is not a #rrggbb colour`);
  }
  if (!colour(c?.badge?.labelColor)) problems.push('`badge.labelColor` is not a #rrggbb colour');
  const titles = c?.hardware?.titles;
  if (!Array.isArray(titles)) problems.push('`hardware.titles` must be a list of { title, label, name }');
  else {
    const seen = new Map();
    titles.forEach((t, i) => {
      for (const key of ['title', 'label', 'name']) if (!text(t?.[key])) problems.push(`\`hardware.titles[${i}].${key}\` missing`);
      if (!text(t?.title)) return;
      const key = licenseTitleKey(t.title);
      if (seen.has(key)) problems.push(`\`hardware.titles[${i}].title\` reads like \`hardware.titles[${seen.get(key)}].title\` (case and spaces aside)`);
      else seen.set(key, i);
    });
  }
  if (problems.length) throw new Error(`content: ${CONTENT_DIR}/licences.yml: ${problems.join('; ')}`);
  const trim = (s) => s.trim();
  const kindTexts = (k) => ({ stamp: trim(k.stamp), unrecognised: trim(k.unrecognised), badge: { label: trim(k.badge.label), color: k.badge.color } });
  return {
    software: kindTexts(c.software),
    hardware: { ...kindTexts(c.hardware), titles: titles.map((t) => ({ title: trim(t.title), label: trim(t.label), name: trim(t.name) })) },
    badge: { labelColor: c.badge.labelColor },
  };
}

/**
 * The texts of content/en.yml, each a key path of it: the English of the keys of the same path in
 * site.yml (`product.fab.files.<id>`: one per file of src/lib/fab.mjs, FAB_FILES), plus
 * `sections.<id>` and `statuses.<id>` (catalog.yml) and `product.manual.tabs.<id>` (the vocabulary of
 * site.yml), checked against the French ones.
 */
const ENGLISH_KEYS = [
  'affiliation', 'tagline',
  'header.plateAlt', 'header.homeLabel', 'header.subtitle', 'language.label',
  'home.posterAlt', 'home.orgLink', 'home.catalogTitle', 'home.manifestoTitle',
  ...['first', 'second', 'third', 'almost'].map((k) => `home.sketches.moon.${k}`),
  ...['number', 'thrust', 'brakes', 'up', 'author'].map((k) => `home.sketches.rocket.${k}`),
  'product.basedOn', 'product.aboutTitle', 'product.repoLink', 'product.manual.label',
  'product.install.title', 'product.install.version', 'product.install.esp.intro', 'product.install.esp.button',
  'product.install.download', 'product.install.hex', 'product.install.img',
  'product.install.bench.intro', 'product.install.bench.button', 'product.install.bench.tab', 'product.install.bench.close', 'product.install.bench.frame',
  'product.fab.title', 'product.fab.version', 'product.fab.intro', 'product.fab.board', 'product.fab.all', 'product.fab.file', 'product.fab.variant',
  ...FAB_FILES.map((f) => `product.fab.files.${f.id}`),
  'footer.orgLabel', 'footer.homeLead', 'footer.productLine', 'footer.stamp.lead', 'footer.stamp.dateRev',
  'licences.software.stamp', 'licences.software.unrecognised', 'licences.hardware.stamp', 'licences.hardware.unrecognised',
];

/**
 * content/en.yml: the English of the site's own texts (ticket #166), which every page holds beside
 * their French, the reader seeing one (src/lib/languages.mjs, siteTexts). Every key is
 * required — those of ENGLISH_KEYS, the title of every section and the label of every status of
 * catalog.yml, the title of every tab of the vocabulary —, each a non-empty text, and so is the
 * `.en.md` of each prose file of ENGLISH_MARKDOWN: one missing fails, the key or the file named. The
 * French stays the page's own: site.yml, catalog.yml, licences.yml, the `.md` files.
 * @returns {{ affiliation: string, tagline: string, header: Record<string, string>, home: Record<string, string>, product: any, footer: Record<string, any>, sections: Record<string, string>, statuses: Record<string, string>, licences: Record<'software' | 'hardware', { stamp: string, unrecognised: string }> }}
 */
export function englishContent(root) {
  const en = readYaml('en.yml', root);
  const at = (path) => path.split('.').reduce((v, k) => (v && typeof v === 'object' ? v[k] : undefined), en);
  const catalog = catalogContent(root);
  const keys = [
    ...ENGLISH_KEYS,
    ...catalog.sections.map((s) => `sections.${s.id}`),
    ...Object.keys(catalog.statuses).map((id) => `statuses.${id}`),
    ...manualTabIds(root).map((id) => `product.manual.tabs.${id}`),
  ];
  const missing = keys.filter((k) => typeof at(k) !== 'string' || at(k).trim() === '');
  if (missing.length) throw new Error(`content: ${CONTENT_DIR}/en.yml: ${missing.map((k) => `\`${k}\` missing`).join('; ')}`);
  const prose = ENGLISH_MARKDOWN.map(englishMarkdownFile).filter((rel) => !existsSync(join(contentDir(root), rel)) || readMarkdown(rel, root).trim() === '');
  if (prose.length) throw new Error(`content: ${prose.map((rel) => `${CONTENT_DIR}/${rel}`).join(', ')}: missing or empty (the English of ${prose.map((rel) => rel.replace(/\.en\.md$/, '.md')).join(', ')})`);
  if (!en.licences.software.stamp.includes('{{licence}}') || !en.licences.hardware.stamp.includes('{{licence}}')) {
    throw new Error(`content: ${CONTENT_DIR}/en.yml: \`licences.<kind>.stamp\` without its {{licence}} marker`);
  }
  return en;
}

/**
 * How a licence title is compared (ticket #75: « la correspondance tolère la casse et les espaces »):
 * case folded, every white space removed.
 */
export const licenseTitleKey = (title) => String(title).normalize('NFC').toLowerCase().replace(/\s+/g, '');
