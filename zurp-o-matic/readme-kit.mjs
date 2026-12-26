#!/usr/bin/env node
// The README kit of the organisation, from the catalog the site was built with: the organisation
// README, the guide of its members, the header of each product repository's README and the footer
// of all of them.
//
// Usage (after the build, which writes the catalog snapshot .zurp-catalog/remote.json):
//   npm run readme-kit                     writes the kit into .zurp-catalog/readme-kit/ (git-ignored)
//   node zurp-o-matic/readme-kit.mjs [--root <site>] [--catalog <remote.json>] [--out <dir>]
// `--root`: the site whose zurp-o-matic.yml is read (default: the one holding this engine).
// Then zurp-o-matic/kit-urls.mjs checks that every URL of the site the kit cites is a file of dist/.
//
// The output mirrors the repository of the organisation README (`orgReadmeRepo` of
// zurp-o-matic.yml), where the site's deployment copies it after EACH deployment:
//   profile/README.md                  the organisation README (GitHub shows it on the org page)
//   readme-kit/README.md               the guide of the members: the contract a member repository
//                                      keeps (its sheet, its poster, its manual), how to paste the
//                                      header and the footer
//   readme-kit/repos/<slug>.md         the header block of each product repository's README, pasted
//                                      ONCE: it holds only URLs whose content is served and kept up
//                                      to date elsewhere (see repoHeader below)
//   readme-kit/footer.md               the footer block of every product repository's README, the
//                                      same for all, pasted ONCE at its end (see repoFooter below)
//   readme-kit/<signal workflow>       the workflow each product repository copies ONCE, as is, to
//                                      signal the site when it changes (catalog/member-kit.mjs:
//                                      .github/workflows/zurp-site.yml, written here under its name);
//                                      only when the site's repository is known (`siteRepo` of the
//                                      configuration, or deduced), else not written, and the kit says so
//   readme-kit/member-check.yml        the step of CI each product repository pastes ONCE in its CI
//                                      (catalog/member-kit.mjs: .gitea/workflows/ci.yml): its line
//                                      fetches the two files below at each run and checks the
//                                      repository with them — the same line for every member
//   readme-kit/check/member-check.mjs  the check of a member, the one file member-check/bundle.mjs
//                                      makes of it (run by that command, from the folder holding the
//                                      engine), byte for byte
//   readme-kit/check/zurp-o-matic.yml  the organisation's configuration, its file as is: what the
//                                      check reads (`--config`)
//   readme-kit/<assets>/<sheet>.example
//                                      the sheet of a new member, to copy ONCE to <assets>/<sheet>
//                                      (`members` of the configuration) and fill: every field of the
//                                      organisation's sheet, each said by a comment (its type,
//                                      whether it is required, what it must be), drawn from the
//                                      schema — the required ones empty, so that a copy left unfilled
//                                      is said by the build and the check, naming each field; the
//                                      optional ones commented out (see sheetExample below)
//   readme-kit/member-readme.md        the skeleton of a member's README, to copy ONCE: where to
//                                      paste the header block and the footer block, no licence
//
// THEN, THE MEMBERS AGAINST THE KIT (catalog/member-kit.mjs). The build kept, beside its snapshot,
// the README.md, the signal workflow and the CI of each published member; once the kit is written, each one
// is compared with what the kit gives it — the header block of its product, the footer block, the
// signal workflow, the line of the check in its CI —, and a member out of step is a notice (`member-kit`): in the log and, on GitHub
// Actions, in the job summary (catalog/report.mjs, memberKitReport). Never a failure: the kit is
// written, the exit status is 0, the strict mode included. Every notice is also written at the end
// of the build's report, report.md beside the snapshot, which the deployment publishes after the
// kit in the repository of the organisation README (catalog/compare.mjs, PUBLISHED_REPORT): the
// annotations of a step are capped by GitHub, that file holds them all. Without a notice, the
// report is left as the build wrote it.
//
// WHY NOT COMMITTED. Part of the catalog is read on GitHub at build time (the product
// repositories' sheets and releases): a committed file could not be the truth of the org README, it
// would silently drift from the deployed site. The kit is generated from the SAME catalog the site
// was just built with (catalog/built.mjs: the build's snapshot, assembled by the site's own
// function), so the org README always shows what the site shows, in the same order.
//
// TEMPLATES. Every word and the whole layout of the kit are logic-less Mustache templates, which
// the organisation edits without touching this script: `org-readme.md` (with its partial
// `projects-table.md`, `{{> projects}}`), `product-header.md`, `product-footer.md`, `guide.md`,
// `signal-workflow.md` (a workflow in YAML: its delimiters are `<% %>`, GitHub's `${{ }}` kept),
// `member-check.md` (the step of CI of the check, YAML too, the same delimiters), `member-sheet.md`
// (the example of a sheet, YAML), `member-readme.md` (the skeleton of a member's README). The
// engine ships its own, in English, in its folder (readme-kit/ beside this script): an organisation
// that gives none gets a complete kit. An organisation replaces one by writing a file of the same
// name in the folder `files.readmeKitTemplates` of its configuration names — that template, and
// only that one: the others stay the engine's. A kit in another language is the templates whose
// text is to be translated, replaced; there is no other mechanism of language. This script computes
// the values the templates show (URLs, the products by section, the contract of a member from the
// configuration) and provides three helpers, `{{#badge}}label|message|colour{{/badge}}`: a shields.io
// static badge, `{{#urlencode}}…{{/urlencode}}`: its content URL-encoded (a URL given to another
// one), and `{{#inLang}}<lang>|…{{/inLang}}`: its content in one language (« Fields written by
// language » below). `{{x}}` is HTML-escaped (for HTML tags), `{{{x}}}` is inserted as is (for
// Markdown).
// What each view holds is said in the front matter of the engine's template of that name, and in
// readme-kit/README.md of the site.
//
// THE NATURES. Every view holds the natures a sheet may declare, resolved from the configuration
// (`natures`: each with its id and its requirements, in a shape a template walks without logic), and
// the status the organisation publishes (`releasedStatus`, or null), at which a requirement not met
// is the gravest finding of the check of a member — a warning all the same:
// what each one requires is shown from the data, never written by hand in a template (see « The
// natures of a project » below; their shape, in the front matter of each template).
//
// A product's view holds every field of a product, an absent one as null: `{{#basedOn}}` of a
// product without it is empty, never a key of the same name higher in the context (the site's
// `name` or `tagline` of the organisation README).
//
// FIELDS WRITTEN BY LANGUAGE (catalog/languages.mjs: a field of the organisation a sheet writes as a
// table of languages, `{ <lang>: <value>, … }`). A README has no reader whose language is known: the
// kit chooses no language, and a template names such a field as it names a value written once.
//   - `{{tagline}}` writes EVERY language of the field, in the order the sheet writes them, joined by
//     LANG_SEPARATOR (` / `): `The text / Le texte`. A list (`{{#description}}…{{/description}}`)
//     walks the items of every language, one language after the other; a number is written as a
//     text; an opaque field whose values are not all texts or numbers walks its values, one per
//     language. Never `[object Object]`, never a form of the snapshot;
//   - `{{#inLang}}fr|…{{/inLang}}` renders its content with every field written by language in that
//     one language — `fr` here, any language tag (LANG_TAG) before the first `|` —, or, for a field
//     not written in it, in the first language the sheet writes: a field never shows empty for a
//     missing translation. A value written once is the same in every language;
//   - a value written once is rendered as before, whatever the language.
//
// DETERMINISTIC. The output depends only on the catalog, the files of the site the configuration
// names, the configuration (zurp-o-matic.yml: the site's URL, the organisation's folders and
// vocabulary), the engine's templates and this script — and, for the check it publishes, the
// engine's code and the esbuild of the site's lockfile: no date, no hash, no build stamp — so the
// sync only commits in the organisation README's repository when something really changed.
//
// WHAT IT READS OF THE SITE: only the files zurp-o-matic.yml names (`files.readmeKit*`), each
// optional — a key left out is the engine's default, never a path guessed:
//   - `files.readmeKitTemplates`, the organisation's folder of templates: each template of the
//     engine's names it holds, and `kit.yml`, its short texts, when it holds one (every key of it is
//     given to every template; a key the engine gives a view itself is refused);
//   - `files.readmeKitSiteTexts`, the site's texts: its `name`, `tagline` and `signature` (its
//     {{name}} / {{affiliation}} filled) for the organisation README, the titles of the manual's
//     tabs and what each holds (`product.manual.tabs`, when it has them);
//   - `files.readmeKitSections`, the titles of the sections (`sections[].title`); without it, a
//     section's title is its identifier;
// these two files are a dictionary of titles — the vocabulary fixes the list and the order: an
// identifier one of them, when the site gives it, does not title is titled by itself, said by a
// notice of the kit's log (`README kit: notice: …`), never a failure;
//   - `files.readmeKitPitch`, the pitch of the organisation README (Markdown with a front matter);
// and the module of the organisation's interpretation (`files.interpretation`), for the values of
// its domain the guide shows (`readmeKitValues`). A text of the site is read here as the site reads
// it (a YAML file parsed; a Markdown file without its front matter, which every one of them carries).
//
// THE ORGANISATION'S OWN GROUPING. `readmeKit` of the configuration, when written, gives the
// organisation README three lists more: the products not released by section, the « future »
// section on its own, the released products by section (`releasedStatus`, `futureSection`). Without
// it, the README lists the products by section, in the catalog's order (`sections`), which every
// view of it holds anyway.
//
// URLS. The routes of the site are the organisation's: its templates write them, from `siteUrl`
// (the configuration's `site`, without a trailing slash) and the product's `slug`. This script
// names none, and the engine's templates cite no page of the site but its root, which every site
// has. What keeps them true is kit-urls.mjs: after the kit, every URL of the site it cites must be
// a file of the built site (dist/), or the deployment stops.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import Mustache from 'mustache';
import { readConfig } from './config.mjs';
import { loadBuiltCatalog } from './catalog/built.mjs';
import { KIT_DIR } from './kit-urls.mjs';
import { BASE_PRODUCT_FIELDS, BASE_SHEET_FIELDS } from './catalog/fields.mjs';
import { loadInterpretation } from './catalog/interpretation.mjs';
import { CUSTOM_FIELD, CUSTOM_NATURE, KINDS_FIELD, REQUIREMENT_FORMS, describeRequirement } from './catalog/natures.mjs';
import { POSTER_EXT } from './catalog/schema.mjs';
import { MANUAL_LANG_TAG, manualPath } from './catalog/manual.mjs';
import { LANG_TAG, isLangTag, langEntries } from './catalog/languages.mjs';
import { installKitView } from './install/install.mjs';
import { SNAPSHOT_FILE } from './catalog/loader.mjs';
import {
  CHECK_CONFIG,
  CHECK_DIR,
  CHECK_SCRIPT,
  CHECK_STEP,
  KIT_FOOTER,
  KIT_SIGNAL,
  MEMBER_CI,
  MEMBER_FILES_NAME,
  SIGNAL_EVENT,
  SIGNAL_SECRET,
  SIGNAL_WORKFLOW,
  checkLine,
  checkSource,
  kitHeader,
  memberKitProblems,
  parseMemberFiles,
  watchedPaths,
} from './catalog/member-kit.mjs';
import { REPORT_FILE, memberKitReport, publishCatalogReport, publishedReportUrl, withMemberKitReport } from './catalog/report.mjs';

/** The engine's folder. */
const ENGINE_DIR = dirname(fileURLToPath(import.meta.url));
/** The engine's own templates: those of an organisation that gives none of that name. */
const DEFAULT_TEMPLATES = join(ENGINE_DIR, 'readme-kit');

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const config = readConfig(arg('--root') ? resolve(arg('--root')) : undefined);
const outDir = resolve(arg('--out') ?? join(config.root, KIT_DIR));
const snapshotFile = arg('--catalog') && resolve(arg('--catalog'));

// --- The files: the site's the configuration names, the engine's templates ---------------------------

const isMapping = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** A file's name for the messages: relative to the site's root, or to the engine's parent for the engine's own. */
const fileLabel = (file) => {
  const inEngine = !relative(ENGINE_DIR, file).startsWith('..');
  return relative(inEngine ? dirname(ENGINE_DIR) : config.root, file).split('\\').join('/');
};
const configLabel = relative(config.root, config.file);

/** A file named by the configuration (or one of the engine's), as text, with its name for the messages. */
function readFile(file) {
  const name = fileLabel(file);
  if (!existsSync(file)) throw new Error(`readme-kit: missing file ${name} (named by ${configLabel})`);
  return { name, text: readFileSync(file, 'utf8') };
}
const readYaml = (file) => {
  const { name, text } = readFile(file);
  return yaml.load(text, { filename: name });
};
const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
/** A Markdown file without its front matter (and the blank lines right after it), the rest as written. */
const readMarkdown = (file) => {
  const { name, text } = readFile(file);
  if (!FRONT_MATTER.test(text)) throw new Error(`readme-kit: ${name} has no front matter (--- … ---)`);
  return text.replace(FRONT_MATTER, '').replace(/^(?:[ \t]*\r?\n)+/, '');
};
/** The escape of `{{x}}` in the templates: HTML special characters (`{{{x}}}` is as is). */
const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The organisation's folder of templates, or null: the engine's templates only. */
const orgTemplates = config.files.readmeKitTemplates;
if (orgTemplates !== null && !(existsSync(orgTemplates) && statSync(orgTemplates).isDirectory())) {
  throw new Error(`readme-kit: missing folder ${fileLabel(orgTemplates)} (named by ${configLabel}, \`files.readmeKitTemplates\`)`);
}

/** The file of the template `name`: the organisation's of that name when it has one, else the engine's. */
function templateFile(name) {
  const own = orgTemplates === null ? null : join(orgTemplates, `${name}.md`);
  return own !== null && existsSync(own) ? own : join(DEFAULT_TEMPLATES, `${name}.md`);
}
const template = (name) => readMarkdown(templateFile(name));

// --- Sources ---------------------------------------------------------------------------------------

const { products, sections: builtSections } = await loadBuiltCatalog({ snapshotFile, root: config.root, config });

/** The organisation's short texts of its templates (kit.yml in its folder of templates), or none. */
const kitFile = orgTemplates === null ? null : join(orgTemplates, 'kit.yml');
const kit = kitFile !== null && existsSync(kitFile) ? (readYaml(kitFile) ?? {}) : {};
if (!isMapping(kit)) throw new Error(`readme-kit: ${fileLabel(kitFile)} must be a mapping of the texts its templates show`);

/** The site's texts, or null. The signature comes filled: its {{name}} / {{affiliation}} markers, the site's. */
const siteTexts = config.files.readmeKitSiteTexts === null ? null : readYaml(config.files.readmeKitSiteTexts);
const fill = (text) => (typeof text === 'string' ? Mustache.render(text, { name: siteTexts.name, affiliation: siteTexts.affiliation }, {}, { escape: (v) => String(v) }) : text);
const site = siteTexts === null ? null : { ...siteTexts, signature: fill(siteTexts.signature) };

/**
 * The notices of the kit: an identifier the site's file of texts gives no title, its title then the
 * identifier itself (the vocabulary fixes the list and the order, the files of texts are a
 * dictionary of titles). Each a line of the kit's log, never a failure: the kit is written.
 */
const kitNotices = [];

/**
 * The sections of the catalog, each with its title: the site's, or its identifier (`titled` says
 * which). `sections`, the configuration's in its order — the rule the guide says; `catalogSections`,
 * those then the sections the products write out of them, by name (catalog/assemble.mjs) — the
 * organisation README shows every product. A section the site's file of titles does not title is
 * titled by its identifier, with a notice, when the site has such a file (`files.readmeKitSections`):
 * without one, every title is its identifier, said by nothing.
 */
const sectionTitles = config.files.readmeKitSections === null ? null : (readYaml(config.files.readmeKitSections)?.sections ?? []);
const titledSection = (id) => {
  if (sectionTitles === null) return { id, title: id, titled: false };
  const title = Array.isArray(sectionTitles) ? sectionTitles.find((s) => s?.id === id)?.title : undefined;
  if (typeof title !== 'string') {
    kitNotices.push(`section ${JSON.stringify(id)} has no title in ${fileLabel(config.files.readmeKitSections)} — titled by its identifier`);
    return { id, title: id, titled: false };
  }
  return { id, title, titled: true };
};
const sections = config.vocabulary.sections.map(titledSection);
const catalogSections = builtSections.map(({ id }) => sections.find((s) => s.id === id) ?? titledSection(id));

/**
 * The manual's tabs in the configuration's order (`vocabulary.manualTabs`: the names of the manual
 * the organisation's site shows, the only use of that key), each with its title and what it holds: the
 * site's (`product.manual.tabs` of its texts, when it has them), or its identifier and nothing
 * (`titled` says which) — a tab the site's texts do not title and say, when they have tabs, with a
 * notice.
 */
const tabTexts = site?.product?.manual?.tabs;
const manualTabs = config.vocabulary.manualTabs.map((id) => {
  if (!Array.isArray(tabTexts)) return { id, title: id, holds: null, titled: false };
  const t = tabTexts.find((tab) => tab?.id === id);
  if (typeof t?.title !== 'string' || typeof t?.holds !== 'string') {
    kitNotices.push(`tab ${JSON.stringify(id)} has no title and holds in ${fileLabel(config.files.readmeKitSiteTexts)} — titled by its identifier`);
    return { id, title: id, holds: null, titled: false };
  }
  return { id, title: t.title.trim(), holds: t.holds.trim(), titled: true };
});

const SITE = config.site;
if (!products?.length || !sections?.length) throw new Error('readme-kit: empty catalog — the files the configuration names, or the snapshot, changed shape?');

// --- What the templates are given of the site and of the organisation ------------------------------

const ORG_URL = `https://github.com/${config.org}`;
const siteHost = SITE.replace(/^https?:\/\//, '');

/** `Org/Widget` for https://github.com/Org/Widget. */
const repoPath = (p) => p.repo.replace(/^https:\/\/github\.com\//, '').replace(/\/+$/, '');

/** `last` on the last item of a list, for the separators of a template (`{{^last}}, {{/last}}`). */
const withLast = (list) => list.map((item, i) => ({ ...item, last: i === list.length - 1 }));

// --- Template helpers ---------------------------------------------------------------------------------

/** shields.io static badge: `-` and `_` are escaped by doubling, the rest is URL-encoded. */
const shieldPart = (s) => encodeURIComponent(s.replace(/-/g, '--').replace(/_/g, '__'));
const shield = (label, message, color) =>
  `![${label}: ${message}](https://img.shields.io/badge/${shieldPart(label)}-${shieldPart(message)}-${color})`;

/** `{{#badge}}label|message|colour{{/badge}}` (the message may itself hold a `|`). */
const badge = () => (text, render) => {
  const s = render(text);
  const first = s.indexOf('|');
  const last = s.lastIndexOf('|');
  if (first < 0 || first === last) throw new Error(`readme-kit: badge ${JSON.stringify(s)} is not label|message|colour`);
  return shield(s.slice(0, first).trim(), s.slice(first + 1, last).trim(), s.slice(last + 1).trim());
};

/** `{{#urlencode}}…{{/urlencode}}`: the content, rendered, then URL-encoded (encodeURIComponent). */
const urlencode = () => (text, render) => encodeURIComponent(render(text));

/** The one language `{{#inLang}}` asks the fields written by language for while it renders its content; null: every language. */
let kitLang = null;

/**
 * `{{#inLang}}<lang>|…{{/inLang}}`: the content after the first `|`, rendered with every field
 * written by language in the language before it (langField). A tag that is no language tag
 * (LANG_TAG) fails the kit, naming it.
 */
const inLang = () => (text, render) => {
  const bar = text.indexOf('|');
  const tag = bar < 0 ? null : text.slice(0, bar).trim();
  if (!isLangTag(tag)) {
    throw new Error(`readme-kit: {{#inLang}}${text.slice(0, 40)}…{{/inLang}} does not start with a language tag (${LANG_TAG.source}) and a | — {{#inLang}}<lang>|…{{/inLang}}`);
  }
  const outer = kitLang;
  kitLang = tag;
  try {
    return render(text.slice(bar + 1));
  } finally {
    kitLang = outer;
  }
};

/** What joins the languages of a field written by language when a template shows them all. */
const LANG_SEPARATOR = ' / ';

/**
 * A field written by language, as a template looks it up: a function, which Mustache calls at each
 * lookup (Context.lookup), so that the language `{{#inLang}}` asks for (kitLang) is the one of the
 * moment. Every language, or the one asked for — the first language written when the field has not
 * that one (« Fields written by language » at the top).
 * @param {Array<[string, unknown]>} entries the field's languages, in its order (langEntries)
 * @param {string} type its declared type
 */
const langField = (entries, type) => () => {
  const asked = kitLang === null ? null : (entries.find(([lang]) => lang === kitLang) ?? entries[0]);
  const values = asked === null ? entries.map(([, v]) => v) : [asked[1]];
  if (type === 'list') return values.flat();
  if (values.every((v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) return values.map(String).join(LANG_SEPARATOR);
  return asked === null ? values : asked[1];
};

// --- Rendering: every name a template looks up is in its view ----------------------------------------
//
// Mustache shows a name its view does not have as nothing: a template naming a value the engine no
// longer gives (`{{plateUrl}}`) would publish `<img src="">` without a word, and kit-urls.mjs, which
// checks the URLs written, never sees an empty one. So the kit is rendered by Mustache itself, through
// a context that notes each name its lookup does not find — in the view, nor higher in the context,
// Mustache's own rule (Context.lookup) — and each partial it is not given; nothing is written while
// one is noted, and the failure names every one, by template file. A name present but empty (null,
// '', false, an empty list: an optional field a product does not have) is found, and so are the
// helpers of the view (`badge`, `urlencode`). Only what Mustache looks up is checked: the inside of
// a section that renders nothing is never looked up. The templates stay logic-less: nothing to learn.
//
// Mustache is pinned to an exact version in package.json (the one of package-lock.json), never a
// range: this guard leans on its internals, not on its documented API — `found` re-implements the
// rule of Context.lookup, NotingContext overrides Context.lookup and push, and render() overrides
// Writer.renderPartial. A release that changed one of them could make the guard miss a name, or note
// one that is there, with no test of the API failing; an upgrade re-reads these three against the
// new source, and test/kit.test.mjs keeps package.json and the lockfile on the same version.

/** The names the templates looked up and their view does not have: template file → names, in order. */
const absent = new Map();

/** `obj` holds `key`, its prototype included (Mustache's hasProperty). */
const holds = (obj, key) => obj != null && typeof obj === 'object' && key in obj;

/** Whether Mustache's lookup finds `name` from `context` up: Context.lookup's own rule, a dotted name included. */
function found(context, name) {
  if (name === '.') return true;
  for (let c = context; c; c = c.parent) {
    if (name.indexOf('.') > 0) {
      const names = name.split('.');
      let value = c.view;
      let hit = false;
      for (let i = 0; value != null && i < names.length; i++) {
        if (i === names.length - 1) hit = holds(value, names[i]) || (typeof value !== 'object' && Object.hasOwn(Object(value), names[i]));
        value = value[names[i]];
      }
      if (hit) return true;
    } else if (holds(c.view, name)) return true;
  }
  return false;
}

/** A Mustache context that notes each name its lookup does not find. */
class NotingContext extends Mustache.Context {
  constructor(view, parent, note) {
    super(view, parent);
    this.note = note;
  }
  push(view) {
    return new NotingContext(view, this, this.note);
  }
  lookup(name) {
    if (!found(this, name)) this.note(name);
    return super.lookup(name);
  }
}

/**
 * The view of the template `name`: the organisation's short texts (kit.yml), then what the engine
 * gives it. A key of kit.yml the engine gives that view itself is refused: one of the two would be
 * hidden.
 */
function viewOf(name, values) {
  for (const key of Object.keys(kit)) {
    if (Object.hasOwn(values, key)) throw new Error(`readme-kit: ${fileLabel(kitFile)}: \`${key}\` is a value the engine gives the template ${name}`);
  }
  return { ...kit, ...values };
}

/**
 * The template `name` rendered with `values` (kit.yml's texts and the helpers beside them);
 * `partials`: each partial's name → the template it is. A name it looks up that is not in the view
 * is noted against the file that names it, the partial's own when it is in a partial; a partial it
 * is not given, as `{{> name}}`.
 */
function render(name, values, partials = {}) {
  const files = [fileLabel(templateFile(name))];
  const note = (missing) => {
    const file = files.at(-1);
    if (!absent.has(file)) absent.set(file, new Set());
    absent.get(file).add(missing);
  };
  const texts = Object.fromEntries(Object.entries(partials).map(([p, t]) => [p, template(t)]));
  const writer = new Mustache.Writer();
  writer.renderPartial = function renderPartial(token, ...rest) {
    if (!Object.hasOwn(partials, token[1])) return void note(`{{> ${token[1]}}}`);
    files.push(fileLabel(templateFile(partials[token[1]])));
    try {
      return Mustache.Writer.prototype.renderPartial.call(this, token, ...rest);
    } finally {
      files.pop();
    }
  };
  return writer.render(template(name), new NotingContext({ ...viewOf(name, values), badge, urlencode, inLang }, undefined, note), texts, { escape: escapeHtml });
}

// --- The natures of a project, as every template is given them ---------------------------------------
//
// The natures a sheet may declare (`kinds`), resolved from the configuration — the engine's, which
// require nothing, each given the organisation's requirements under its name, then the
// organisation's own (catalog/natures.mjs, naturesOf) —, each with its requirements, so that a guide
// says what each one requires from the data, never from a copy: a requirement changed in `natures`
// of zurp-o-matic.yml changes the guide at the next deployment. Logic-less: a requirement holds every form of
// REQUIREMENT_FORMS as a key, the one it is holding what it names, the others null, so that
// `{{#manual}}…{{/manual}}` shows only for its form; `anyOf` is a mapping (its `requires`, the
// requirements one of which is enough, of the same shape), shown once by `{{#anyOf}}`; `said` is the
// requirement in a sentence, ready to show (describeRequirement), the only way a template shows an
// `anyOf` nested in another without logic. The status the organisation publishes is beside them
// (`releasedStatus`, null when it publishes none): a requirement not met at it is the gravest
// finding of the natures, a warning of the check of a member all the same — none fails it.

/** A requirement as a template shows it: every form a key, null but its own; `manualFile`, the file it names; `said`, its sentence. */
const requirementView = (req) => ({
  ...Object.fromEntries(REQUIREMENT_FORMS.map((form) => [form, null])),
  ...('manual' in req && { manual: req.manual }),
  manualFile: 'manual' in req ? manualPath(config.members.manual, req.manual, '<lang>') : null,
  ...('field' in req && { field: req.field }),
  ...('repoFile' in req && { repoFile: req.repoFile }),
  ...('anyOf' in req && { anyOf: { requires: withLast(req.anyOf.map(requirementView)) } }),
  said: describeRequirement(req),
});

/** The natures, in the configuration's order: id, custom (the label's field for the nature `custom`, else null), requires, last. */
const naturesView = withLast(
  Object.entries(config.natures).map(([id, { requires }]) => ({
    id,
    custom: id === CUSTOM_NATURE ? { field: CUSTOM_FIELD } : null,
    requires: withLast(requires.map(requirementView)),
  })),
);

/** What every template is given: the site, the organisation, the natures of a project and the status the organisation publishes. */
const common = {
  siteUrl: SITE,
  siteHost,
  org: config.org,
  orgUrl: ORG_URL,
  natures: naturesView,
  releasedStatus: config.readmeKit?.releasedStatus ?? null,
};

// --- 1. Organisation README (<orgReadmeRepo> → profile/README.md) -----------------------------------

// Every field a product may have: the engine's base and the organisation's (`sheetFields`).
// The sheet's `poster` is not one: a product carries the path it names (`posterPath`).
const PRODUCT_FIELDS = [...BASE_SHEET_FIELDS.filter((k) => k !== 'poster'), ...BASE_PRODUCT_FIELDS, ...Object.keys(config.sheetFields)];

// A product of the projects table: every field of the product — the engine's and the
// organisation's, which the templates name and this script does not —, one it does not have as null.
// Present, the key ends Mustache's lookup there: an optional field left out of a sheet shows
// nothing, never the value of the same key higher in the context (`name`, `tagline`: the site's).
// A field of the organisation written by language is a function of the language asked (langField).
const projectView = (p) => {
  const view = { ...Object.fromEntries(PRODUCT_FIELDS.map((k) => [k, null])), ...p };
  for (const [name, spec] of Object.entries(config.sheetFields)) {
    const entries = langEntries(p[name]);
    if (entries !== null) view[name] = langField(entries, spec.type);
  }
  return view;
};

/**
 * Products of `list`, one entry per catalog section (sections order — the vocabulary's, then those
 * out of it by name, each titled by its identifier when the site gives it no title —, empty ones
 * skipped): every product, whatever its section.
 */
const bySection = (list) =>
  catalogSections
    .map((s) => ({ id: s.id, title: s.title, products: list.filter((p) => p.section === s.id).map(projectView) }))
    .filter((s) => s.products.length > 0);

/**
 * The organisation's grouping (`readmeKit` of the configuration, when written): the products not
 * released by catalog section, then the « future » section on its own, then the released products
 * by section (the template says what shows while there is none). A released product leaves the
 * first list for the last one.
 */
function grouping() {
  const FUTURE = config.readmeKit.futureSection;
  const RELEASED = config.readmeKit.releasedStatus;
  const notReleased = products.filter((p) => p.status !== RELEASED);
  const released = products.filter((p) => p.status === RELEASED);
  const future = notReleased.filter((p) => p.section === FUTURE);
  return {
    wipSections: bySection(notReleased.filter((p) => p.section !== FUTURE)),
    future: future.length ? { title: catalogSections.find((s) => s.id === FUTURE).title, products: future.map(projectView) } : null,
    releasedSections: bySection(released),
  };
}

function orgReadme() {
  return render(
    'org-readme',
    {
      ...common,
      // Every product, by catalog section, in the catalog's order.
      sections: bySection(products),
      ...(site !== null && { name: site.name, tagline: site.tagline, signature: site.signature }),
      ...(config.files.readmeKitPitch !== null && { pitch: readMarkdown(config.files.readmeKitPitch).trim() }),
      ...(config.readmeKit !== null && grouping()),
    },
    { projects: 'projects-table' },
  );
}

// --- 2. Product README headers (top of each product repository's README.md) -------------------------
//
// PASTED ONCE. The site never writes in the product repositories, so a header that copied the sheet
// would go stale at the first change or release. The block holds only URLs whose content is served,
// and kept up to date, elsewhere — and no text of the sheet (its name, any field of the
// organisation): it is never pasted again, such a text would go stale. The poster is the file its
// sheet names (`poster:`), by its path in the repository itself, relative: an offline clone shows it
// too — null for a product published without one, which the templates show as no image. The view:
// the site, the organisation, the product's slug, repository and poster.

function repoHeader(p) {
  return render('product-header', { ...common, slug: p.slug, repo: p.repo, repoPath: repoPath(p), posterPath: p.posterPath });
}

// --- 2b. Product README footer (end of every product repository's README.md) ------------------------
//
// PASTED ONCE, like the header, and the same for every product: no product in its view. What may
// change is served at stable URLs; the links, to the site and to the organisation, are stable.

const footerBlock = render('product-footer', { ...common });

// --- 2c. The signal workflow (each product repository's .github/workflows/) --------------------------
//
// COPIED ONCE, as is: it sends the site's repository the event its deployment listens to, at each
// release published, unpublished or deleted, and at each push to main that touches what the engine
// reads of the member (catalog/member-kit.mjs, watchedPaths: its assets, the files of its root the
// organisation reads, its licence, its README, the workflow itself, its CI). Only when the site's
// repository is known (`siteRepo` of the configuration, declared or deduced): the kit never guesses a
// target. The guide is given the same paths (`signal.watched`): it says them, never a list of its own.

/**
 * The signal: where the member keeps the workflow, its name in the kit, its target, its event and
 * secret, what a push to main must touch to send it (`watched`) — or null.
 */
const signal =
  config.siteRepo === null
    ? null
    : {
        workflow: SIGNAL_WORKFLOW,
        file: basename(SIGNAL_WORKFLOW),
        siteRepo: config.siteRepo,
        event: SIGNAL_EVENT,
        secret: SIGNAL_SECRET,
        watched: withLast(watchedPaths(config).map((path) => ({ path }))),
      };
const SIGNAL_FILE = KIT_SIGNAL;
const signalWorkflow = signal && render('signal-workflow', { ...common, ...signal, orgReadmeRepo: config.orgReadmeRepo });

// --- 2d. The check of a member, and the line of CI that runs it -------------------------------------
//
// PUBLISHED AT EACH DEPLOYMENT, FETCHED AT EACH CI (the human's decision of 2026-11-30): nothing of it
// is copied into a member. The kit writes the check, bundled by member-check/bundle.mjs — that
// command, run from the folder holding the engine, as a site runs it: the file is the one it makes,
// byte for byte (esbuild names each module in a comment, by its path from there) —, and the
// organisation's configuration, its file as is: the check reads the file, not the configuration
// resolved. Both go to CHECK_DIR, beside the rest of the kit, where the deployment copies the kit.
// The step a member pastes once (`member-check.md`) shows the line (catalog/member-kit.mjs,
// checkLine): the organisation's address in it, nothing of a member; the kit refuses a template that
// does not show it as is, since the build looks for it in the members' CI.

/** The check of a member, one file, as member-check/bundle.mjs writes it. */
function bundledCheck() {
  const box = mkdtempSync(join(tmpdir(), 'readme-kit-check-'));
  const out = join(box, CHECK_SCRIPT);
  try {
    execFileSync(process.execPath, [join(ENGINE_DIR, 'member-check', 'bundle.mjs'), '--out', out], { cwd: dirname(ENGINE_DIR), stdio: 'pipe' });
    return readFileSync(out);
  } catch (e) {
    throw new Error(`readme-kit: the check of a member could not be bundled (member-check/bundle.mjs) — ${String(e.stderr || e.message).trim()}`);
  } finally {
    rmSync(box, { recursive: true, force: true });
  }
}

const CHECK_SOURCE = checkSource(config.orgReadmeRepo);
/** What the step's template and the guide are given of the check. */
const check = {
  file: basename(CHECK_STEP),
  ci: MEMBER_CI,
  source: CHECK_SOURCE,
  script: CHECK_SCRIPT,
  config: CHECK_CONFIG,
  line: checkLine(CHECK_SOURCE),
};
const checkStep = render('member-check', { ...common, orgReadmeRepo: config.orgReadmeRepo, ...check });
if (!checkStep.includes(check.line)) {
  throw new Error(`readme-kit: ${fileLabel(templateFile('member-check'))} does not show the line of the check as is (\`line\`, with <% %> delimiters: <%&line%>) — the build looks for that line in the members' CI`);
}

// --- 3. The guide of the members ---------------------------------------------------------------------

// The values of the organisation's domain its guide shows: its interpretation's (`readmeKitValues`,
// catalog/interpretation.mjs), never the engine's.
const interpretation = await loadInterpretation(config);
const orgValues = interpretation?.readmeKitValues ?? {};

/** The extensions of a poster, as POSTER_EXT names them (`jpe?g`: jpg and jpeg). */
const posterFormats = (POSTER_EXT.source.match(/\(([^()]*)\)/)?.[1].split('|') ?? [])
  .flatMap((alt) => {
    const m = alt.match(/^([a-z0-9]*)([a-z0-9])\?([a-z0-9]*)$/i);
    return m ? [m[1] + m[3], m[1] + m[2] + m[3]] : [alt];
  })
  .filter((ext) => /^[a-z0-9]+$/i.test(ext) && POSTER_EXT.test(`x.${ext}`));
if (!posterFormats.length) throw new Error(`readme-kit: no extension of a poster read in ${POSTER_EXT}`);

/** The type of a field, for the guide: its type, and the type of its items when it is a list. */
const typeOf = (spec) => ({ type: spec.type, items: spec.items ? typeOf(spec.items) : null });

/** The type of a field in words, at any depth of its items: `list of list of text`. */
const typeSaid = (t) => (t.items ? `${t.type} of ${typeSaid(t.items)}` : t.type);

/** The natures a sheet may declare, as the guide says them: `hardware`, `firmware`… (the configuration's, resolved). */
const naturesSaid = Object.keys(config.natures).map((id) => `\`${id}\``).join(', ');

/**
 * The rule of each field of the engine's base (catalog/schema.mjs, sheetShape) the guide says: a
 * text; one of the sections; one of the statuses — the vocabulary: another text is published as
 * written, said (catalog/schema.mjs, readSheet); the file of the poster, optional (without one,
 * the product is published without a poster: catalog/read.mjs); the natures of the project, the
 * label of its `custom` nature, the URL of its page and of its documentation, optional
 * (catalog/natures.mjs).
 */
const BASE_RULES = {
  name: {},
  section: { values: { ids: withLast(sections) } },
  status: { values: { ids: withLast(config.vocabulary.statuses.map((id) => ({ id }))) } },
  poster: { poster: true, required: false },
  [KINDS_FIELD]: { type: 'list', items: { type: 'text', items: null }, required: false, means: `the natures of the project, each one of ${naturesSaid} — an empty list declares none` },
  [CUSTOM_FIELD]: { required: false, means: `what the project is, the label of the nature \`${CUSTOM_NATURE}\`: written when \`${KINDS_FIELD}\` holds \`${CUSTOM_NATURE}\`, and only then` },
  url: { required: false, means: 'an https:// URL, the page of the project' },
  docs: { required: false, means: 'an https:// URL, the documentation of the project where it lives' },
};

/**
 * The fields of a sheet, in its order — the engine's base, then the organisation's (`sheetFields`) —
 * each with every key a template may name, null or false when it does not apply: `name`, `type` and
 * `items` (the type of a list's items), `typeSaid` (its type in words, every level of its items
 * said), `required`, `means` and `pattern` (a text's), `values` (its `ids`, the identifiers it must
 * be one of), `poster` (the file of the poster), `base` (the engine's own).
 */
const fieldsOfSheet = [
  ...BASE_SHEET_FIELDS.map((name) => {
    if (!Object.hasOwn(BASE_RULES, name)) throw new Error(`readme-kit: no rule for the guide of the base field ${JSON.stringify(name)}`);
    return { name, type: 'text', items: null, required: true, means: null, pattern: null, values: null, poster: false, base: true, ...BASE_RULES[name] };
  }),
  ...Object.entries(config.sheetFields).map(([name, spec]) => ({
    name,
    ...typeOf(spec),
    required: !spec.optional,
    means: spec.means ?? null,
    pattern: spec.pattern ?? null,
    values: null,
    poster: false,
    base: false,
  })),
].map((f) => ({ ...f, typeSaid: typeSaid(f) }));

// --- 3b. The start of a project: the example of its sheet, the skeleton of its README ---------------
//
// COPIED ONCE by a new member, then its own: the kit writes nothing in a member. The example of the
// sheet is drawn from the schema of the organisation — the fields of a sheet, the engine's base then
// `sheetFields`, in their order (fieldsOfSheet above) —, each field under a comment that says its
// rule: a field added to `sheetFields` is in it, with no change here. A required field is written
// empty (`name:`, null), so that a copy left unfilled is said — the build skips the product for an
// empty `name`, `section` or `status`, the check of a member fails on it; a field of the
// organisation written empty is left out, said —, each naming a field to fill (catalog/schema.mjs);
// an optional field is commented out, absent until it is uncommented. The engine never reads the example: a
// repository is a member when it holds `members.sheet`, and the example is named after it,
// `.example` added. The skeleton of the README says where the header block and the footer block go,
// and holds no licence: that is each project's choice.

/** The example of a sheet and the skeleton of a README, in the kit. */
const SHEET_EXAMPLE = `readme-kit/${config.members.sheet}.example`;
const README_SKELETON = 'readme-kit/member-readme.md';

const sheetExample = render('member-sheet', {
  ...common,
  orgReadmeRepo: config.orgReadmeRepo,
  members: { ...config.members },
  file: SHEET_EXAMPLE,
  // A comment of YAML is one line: what a field means, on one line.
  fields: withLast(fieldsOfSheet.map((f) => ({ ...f, means: f.means === null ? null : f.means.replace(/\s+/g, ' ').trim(), opaque: f.type === 'opaque' }))),
  posterFormats: withLast(posterFormats.map((ext) => ({ ext }))),
});
try {
  const parsed = yaml.load(sheetExample);
  if (!isMapping(parsed)) throw new Error('not a mapping of fields');
} catch (e) {
  throw new Error(`readme-kit: ${fileLabel(templateFile('member-sheet'))} does not make a sheet in YAML (${String(e.message).split('\n')[0]}) — the example a member copies to ${config.members.sheet}`);
}

const readmeSkeleton = render('member-readme', {
  ...common,
  orgReadmeRepo: config.orgReadmeRepo,
  kitUrl: `https://github.com/${config.orgReadmeRepo}/tree/HEAD/readme-kit`,
});

function guide() {
  const values = {
    ...common,
    orgReadmeRepo: config.orgReadmeRepo,
    orgSettingsUrl: `${ORG_URL.replace('github.com/', 'github.com/organizations/')}/settings/profile`,
    // The site's repository: the configuration's `siteRepo`, else the organisation's GitHub Pages
    // site when the site is one (GitHub's rule: the repository named after its host,
    // <org>.github.io); null for a site served elsewhere, not declared.
    siteRepo: config.siteRepo,
    // The signal workflow a member copies (2c), with the paths a push to main must touch to send it
    // (`watched`, as the workflow lists them), null when the kit writes none.
    signal,
    // The check of a member and the step of CI that runs it (2d), the step as the kit writes it.
    check: { ...check, step: checkStep.trim() },
    // The start of a project (3b): the example of its sheet and the skeleton of its README, by
    // their path in this folder.
    sheetExample: SHEET_EXAMPLE.slice('readme-kit/'.length),
    readmeSkeleton: README_SKELETON.slice('readme-kit/'.length),
    // The contract of a member, from the configuration: where it keeps what the engine reads, the
    // fields of its sheet, the identifiers it may write, its poster, its manual, its releases.
    members: { ...config.members },
    sheetFields: withLast(fieldsOfSheet),
    sections: withLast(sections),
    statuses: withLast(config.vocabulary.statuses.map((id) => ({ id }))),
    posterFormats: withLast(posterFormats.map((ext) => ({ ext }))),
    // The vocabulary of the manual's tabs: the names the organisation's site shows, in the order of
    // its page, each with its file (`vocabulary.manualTabs`; the engine delivers every name).
    manualTabs: withLast(manualTabs.map((t) => ({ ...t, file: manualPath(config.members.manual, t.id, '<lang>') }))),
    manualFile: manualPath(config.members.manual, '<name>', '<lang>'),
    manualLangTag: MANUAL_LANG_TAG.source,
    // The files attached to a release the engine reads (`artifacts`), null when none; the files of
    // a member's root it reads (`repoFiles`), null when none.
    artifacts: Object.keys(config.artifacts.kinds).length
      ? { kinds: withLast(Object.entries(config.artifacts.kinds).map(([id, k]) => ({ id, match: k.match, download: k.fetch === 'download', selects: config.artifacts.select.includes(id) }))) }
      : null,
    repoFiles: config.repoFiles.length ? { paths: withLast(config.repoFiles.map((path) => ({ path }))) } : null,
    // What a member attaches to its release to be installable, when the organisation uses the
    // engine's install tool (install/install.mjs, installKitView); null when it does not.
    install: installKitView(config.artifacts),
    // The footer block as the kit writes it (readme-kit/footer.md), without its last line break.
    footerBlock: footerBlock.trim(),
    products: withLast(products.map((p) => ({ name: p.name, slug: p.slug, repo: p.repo, repoPath: repoPath(p) }))),
    // A kit.yml of the shape of zUrp Astronomics' (`header` and `footer`, each with its `begin` and
    // `end`): the markers of the two blocks, under the names its guide gives them.
    ...(isMapping(kit.header) && { begin: kit.header.begin, end: kit.header.end }),
    ...(isMapping(kit.footer) && { footerBegin: kit.footer.begin, footerEnd: kit.footer.end }),
  };
  for (const key of Object.keys(orgValues)) {
    if (Object.hasOwn(values, key)) throw new Error(`readme-kit: ${interpretation.file}: \`readmeKitValues.${key}\` is a value the engine gives the guide`);
  }
  return render('guide', { ...values, ...orgValues });
}

// --- Write ------------------------------------------------------------------------------------------

const files = new Map([
  ['profile/README.md', orgReadme()],
  ['readme-kit/README.md', guide()],
  [KIT_FOOTER, footerBlock],
  ...(signalWorkflow === null ? [] : [[SIGNAL_FILE, signalWorkflow]]),
  [CHECK_STEP, checkStep],
  [`${CHECK_DIR}/${CHECK_SCRIPT}`, bundledCheck()],
  [`${CHECK_DIR}/${CHECK_CONFIG}`, readFileSync(config.file)],
  [SHEET_EXAMPLE, sheetExample],
  [README_SKELETON, readmeSkeleton],
  ...products.map((p) => [kitHeader(p.slug), repoHeader(p)]),
]);

if (absent.size > 0) {
  const lines = [...absent].map(([file, names]) => `  - ${file}: ${[...names].join(', ')}`);
  console.error(
    `readme-kit: the templates name ${[...absent.values()].reduce((n, s) => n + s.size, 0)} value(s) their view does not have — Mustache would show them empty; nothing is written.\n${lines.join('\n')}\n` +
      "A template names only values its view holds; one that shows nothing is held empty (null, '', false, an empty list), never left out.",
  );
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
for (const [path, content] of files) {
  const abs = join(outDir, path);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}
console.log(`README kit written to ${outDir} (${files.size} files, ${products.length} products): ${[...files.keys()].join(', ')}`);
for (const notice of kitNotices) console.log(`README kit: notice: ${notice}`);
if (signal === null) {
  console.log(
    `README kit: no signal workflow written — the site's repository is unknown: ${SITE} is not ${config.org}'s GitHub Pages site (<org>.github.io), and ${configLabel} declares no \`siteRepo\``,
  );
}

// --- The members against the kit ---------------------------------------------------------------------

const memberFilesFile = join(dirname(snapshotFile ?? join(config.root, SNAPSHOT_FILE)), MEMBER_FILES_NAME);
if (!existsSync(memberFilesFile)) {
  console.log(`README kit: the members are not checked against the kit — no ${fileLabel(memberFilesFile)} (written by the build, beside its snapshot)`);
} else {
  const { members } = parseMemberFiles(readFileSync(memberFilesFile, 'utf8'), fileLabel(memberFilesFile));
  const headerOf = (slug) => {
    const file = kitHeader(slug);
    return files.has(file) ? { file, text: files.get(file) } : null;
  };
  const problems = memberKitProblems(members, {
    header: headerOf,
    footer: { file: KIT_FOOTER, text: footerBlock },
    workflow: signalWorkflow === null ? null : { file: SIGNAL_FILE, text: signalWorkflow },
    check: { file: CHECK_STEP, line: check.line },
  });
  const checked = { members: members.length, workflow: signalWorkflow === null ? null : SIGNAL_FILE, check: CHECK_STEP, problems };
  // The notices at the end of the build's report, beside the snapshot: what the deployment publishes.
  const reportFile = join(dirname(memberFilesFile), basename(REPORT_FILE));
  let published = null;
  if (existsSync(reportFile)) {
    const text = readFileSync(reportFile, 'utf8');
    const next = withMemberKitReport(text, memberKitReport(checked));
    if (next !== text) writeFileSync(reportFile, next);
    if (problems.length) published = publishedReportUrl(config.orgReadmeRepo);
  } else if (problems.length) {
    console.log(`README kit: the notices of the members are written in no report — no ${fileLabel(reportFile)} (written by the build, beside its snapshot)`);
  }
  publishCatalogReport(memberKitReport({ ...checked, published }));
}
