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
//                                      keeps (its sheet, its images, its manual), how to paste the
//                                      header and the footer
//   readme-kit/repos/<slug>.md         the header block of each product repository's README, pasted
//                                      ONCE: it holds only URLs whose content is served and kept up
//                                      to date elsewhere (kit-render.mjs, `header`) — again only
//                                      when its sheet names another image for it
//   readme-kit/footer.md               the footer block of every product repository's README, the
//                                      same for all, pasted ONCE at its end (kit-render.mjs, `footer`)
//   readme-kit/<signal workflow>       the workflow each product repository copies ONCE, as is, to
//                                      signal the site when it changes (catalog/member-kit.mjs:
//                                      .github/workflows/zurp-site.yml, written here under its name);
//                                      only when the site's repository is known (`siteRepo` of the
//                                      configuration, or deduced), else not written, and the kit says so
//   readme-kit/<check workflow>        the workflow each product repository copies ONCE, as is, to run
//                                      the check of a member in its CI (catalog/member-kit.mjs:
//                                      .github/workflows/zurp-check.yml, written here under its name):
//                                      its line fetches the two files below at each run and checks the
//                                      repository with them — the same line for every member
//   readme-kit/member-check.yml        the step of CI that runs the same line, for a product repository
//                                      that has a CI: pasted ONCE in it, in place of that workflow
//   readme-kit/check/member-check.mjs  the check of a member, the one file member-check/bundle.mjs
//                                      makes of it from the folder holding the engine, byte for byte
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
// the README.md and the signal workflow of each published member, and which of its workflows holds the
// line of the check; once the kit is written, each one is compared with what the kit gives it — the
// header block of its product, the footer block, the signal workflow, the line of the check in a
// workflow of it —, and a member out of step is a notice (`member-kit`): in the log and, on GitHub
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
// `check-workflow.md` and `member-check.md` (the workflow and the step of CI of the check, YAML too,
// the same delimiters), `member-sheet.md`
// (the example of a sheet, YAML), `member-readme.md` (the skeleton of a member's README). The
// engine ships its own, in English, in its folder (readme-kit/ beside this script): an organisation
// that gives none gets a complete kit. An organisation replaces one by writing a file of the same
// name in the folder `files.readmeKitTemplates` of its configuration names — that template, and
// only that one: the others stay the engine's. A kit in another language is the templates whose
// text is to be translated, replaced; there is no other mechanism of language. This script computes
// the values the templates show (URLs, the products by section, the contract of a member from the
// configuration); kit-render.mjs, which seedfault.mjs shares, renders them, and the blocks and the
// workflow of a member, and provides three helpers, `{{#badge}}label|message|colour{{/badge}}`: a shields.io
// static badge, `{{#urlencode}}…{{/urlencode}}`: its content URL-encoded (a URL given to another
// one), and `{{#inLang}}<lang>|…{{/inLang}}`: its content in one language (« Fields written by
// language » below); the guide has a fourth, `{{#tableCell}}…{{/tableCell}}`: its content as a cell of a
// Markdown table. `{{x}}` is HTML-escaped (for HTML tags), `{{{x}}}` is inserted as is (for
// Markdown).
// What each view holds is said in the front matter of the engine's template of that name, and in
// readme-kit/README.md of the site.
//
// THE NATURES. Every view holds the natures a sheet may declare, resolved from the configuration
// (`natures`: each with its id and its requirements, in a shape a template walks without logic), and
// the status the organisation publishes (`releasedStatus`, or null), at which a requirement not met
// is the gravest finding of the check of a member — a warning all the same:
// what each one requires is shown from the data, never written by hand in a template (see « The
// natures of a project » of kit-render.mjs; their shape, in the front matter of each template).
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
// THE ORGANISATION README WITHOUT A TEMPLATE. The engine's `org-readme.md` and `projects-table.md`
// show what the configuration gives, and add no sentence of their own: the site's `name` for title
// (else the organisation's), its `tagline` and `signature`, the pitch, and under the name of each
// project the field of its sheet `projectSummary` names. They read them in one value of their view,
// `org_readme` (`shown` below; the front matter of org-readme.md says each): a name no field of a
// sheet can have (config.mjs, FIELD) and, when a kit.yml has a key of that name, the organisation's in
// its own templates (kit-render.mjs, render) — so an organisation with its own templates gets from
// this value nothing it did not ask for. The other names of the view are what they were.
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

import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from './config.mjs';
import { loadBuiltCatalog } from './catalog/built.mjs';
import { KIT_DIR } from './kit-urls.mjs';
import { isMapping, kitRenderer, langField, plainText, repoPath, withLast } from './kit-render.mjs';
import { BASE_PRODUCT_FIELDS, BASE_SHEET_FIELDS, IMAGE_FIELDS } from './catalog/fields.mjs';
import { loadInterpretation } from './catalog/interpretation.mjs';
import { CUSTOM_FIELD, CUSTOM_NATURE, KINDS_FIELD } from './catalog/natures.mjs';
import { POSTER_EXT } from './catalog/schema.mjs';
import { MANUAL_LANG_TAG, manualPath } from './catalog/manual.mjs';
import { langEntries } from './catalog/languages.mjs';
import { installKitView } from './install/install.mjs';
import { SNAPSHOT_FILE } from './catalog/loader.mjs';
import {
  CHECK_CONFIG,
  CHECK_DIR,
  CHECK_NODE,
  CHECK_SCRIPT,
  CHECK_STEP,
  CHECK_WORKFLOW,
  KIT_CHECK,
  KIT_FOOTER,
  KIT_SIGNAL,
  MEMBER_CI,
  MEMBER_FILES_NAME,
  WORKFLOW_DIRS,
  checkLine,
  checkSource,
  kitHeader,
  memberKitProblems,
  parseMemberFiles,
} from './catalog/member-kit.mjs';
import { REPORT_FILE, memberKitReport, publishCatalogReport, publishedReportUrl, withMemberKitReport } from './catalog/report.mjs';
import { notInstalled } from './packages.mjs';

const { default: yaml } = await import('js-yaml').catch(notInstalled('js-yaml'));
const { default: Mustache } = await import('mustache').catch(notInstalled('mustache'));

/** The engine's folder. */
const ENGINE_DIR = dirname(fileURLToPath(import.meta.url));

/** The check of a member, made once per process: the engine it is made of does not change under it. */
let checkBytes = null;

/** The check of a member, one file, as member-check/bundle.mjs writes it from the folder holding the engine. */
async function bundledCheck() {
  if (checkBytes !== null) return checkBytes;
  let box = null;
  try {
    // Before the folder is made: without esbuild, this import ends the command (packages.mjs).
    const { bundleCheck } = await import('./member-check/bundle.mjs');
    box = mkdtempSync(join(tmpdir(), 'readme-kit-check-'));
    const out = join(box, CHECK_SCRIPT);
    await bundleCheck(out, { from: dirname(ENGINE_DIR) });
    checkBytes = readFileSync(out);
    return checkBytes;
  } catch (e) {
    throw new Error(`readme-kit: the check of a member could not be bundled (member-check/bundle.mjs) — ${String(e.message).trim()}`);
  } finally {
    if (box !== null) rmSync(box, { recursive: true, force: true });
  }
}

/**
 * The command: reads its arguments, writes the kit, says what it wrote and the members out of step.
 * Returns its exit code; throws, nothing written, on what makes no kit (a file or a template refused).
 * @param {string[]} argv the arguments after the script
 * @param {{ log?: (line: string) => void, error?: (line: string) => void, env?: Record<string, string | undefined> }} [io]
 */
export async function main(argv, { log = console.log, error = console.error, env = process.env } = {}) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i > -1 ? argv[i + 1] : undefined;
  };
  const config = readConfig(arg('--root') ? resolve(arg('--root')) : undefined);
  const outDir = resolve(arg('--out') ?? join(config.root, KIT_DIR));
  const snapshotFile = arg('--catalog') && resolve(arg('--catalog'));

  // --- What renders the templates (kit-render.mjs, shared with seedfault.mjs) --------------------------

  const { kit, common, fileLabel, readYaml, readMarkdown, templateFile, render, header: repoHeader, footer, signal, signalWorkflow: renderSignal, noSignal, absentNames } = kitRenderer(config);

  // --- Sources ---------------------------------------------------------------------------------------

  const { products, sections: builtSections } = await loadBuiltCatalog({ snapshotFile, root: config.root, config });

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

  if (!products?.length || !sections?.length) throw new Error('readme-kit: empty catalog — the files the configuration names, or the snapshot, changed shape?');

  // --- 1. Organisation README (<orgReadmeRepo> → profile/README.md) -----------------------------------

  // Every field a product may have: the engine's base and the organisation's (`sheetFields`).
  // An image of the sheet is not one: a product carries the path it names (`posterPath`,
  // `readmeImagePath`).
  const PRODUCT_FIELDS = [...BASE_SHEET_FIELDS.filter((k) => !Object.hasOwn(IMAGE_FIELDS, k)), ...BASE_PRODUCT_FIELDS, ...Object.keys(config.sheetFields)];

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

  const pitch = config.files.readmeKitPitch === null ? null : readMarkdown(config.files.readmeKitPitch).trim();

  /**
   * What the engine's own template and its table show of the site's texts, of the pitch and of the
   * field the configuration names (« The organisation README without a template » at the top of this
   * file): each ready to insert as is (`{{{…}}}`), null when there is nothing to show. A function is
   * called on what the template is showing (Mustache: `this`, the innermost view).
   */
  const shown = {
    title: plainText(site?.name) || plainText(config.org),
    tagline: plainText(site?.tagline) || null,
    signature: plainText(site?.signature) || null,
    pitch: pitch || null,
    // On a section: its title, or its identifier when the title is blank.
    heading() {
      return plainText(this.title) || plainText(this.id) || null;
    },
    // On a product: its field `projectSummary` of the configuration, in every language.
    summary() {
      const value = config.projectSummary === null ? null : this[config.projectSummary];
      return plainText(typeof value === 'function' ? value() : value) || null;
    },
    text: () => (text, render) => plainText(render(text)),
  };

  function orgReadme() {
    return render(
      'org-readme',
      {
        ...common,
        // Every product, by catalog section, in the catalog's order.
        sections: bySection(products),
        ...(site !== null && { name: site.name, tagline: site.tagline, signature: site.signature }),
        ...(pitch !== null && { pitch }),
        ...(config.readmeKit !== null && grouping()),
      },
      { projects: 'projects-table' },
      { org_readme: shown },
    );
  }

  // --- 2. The blocks and the workflow of each product repository (kit-render.mjs) ---------------------

  const footerBlock = footer();
  const signalWorkflow = renderSignal();

  // --- 2b. The check of a member, and the line of CI that runs it -------------------------------------
  //
  // PUBLISHED AT EACH DEPLOYMENT, FETCHED AT EACH CI (the human's decision of 2026-11-30): nothing of it
  // is copied into a member. The kit writes the check, bundled by member-check/bundle.mjs as that
  // command makes it from the folder holding the engine, where a site runs it: the same file, byte
  // for byte (esbuild names each module in a comment, by its path from there) —, and the
  // organisation's configuration, its file as is: the check reads the file, not the configuration
  // resolved. Both go to CHECK_DIR, beside the rest of the kit, where the deployment copies the kit.
  // The workflow a member copies once (`check-workflow.md`) and the step it pastes once in a CI it has
  // (`member-check.md`) show the line (catalog/member-kit.mjs, checkLine): the organisation's address
  // in it, nothing of a member; the kit refuses a template that does not show it as is, since the build
  // looks for it in the members' workflows.

  const CHECK_SOURCE = checkSource(config.orgReadmeRepo);
  /** What the templates of the step and of the workflow, and the guide, are given of the check. */
  const check = {
    file: basename(CHECK_STEP),
    ci: MEMBER_CI,
    source: CHECK_SOURCE,
    script: CHECK_SCRIPT,
    config: CHECK_CONFIG,
    line: checkLine(CHECK_SOURCE),
  };
  /** The workflow of the check: where a member keeps it, its name in the kit, the version of Node it sets up. */
  const checkWorkflowView = { workflow: CHECK_WORKFLOW, file: basename(KIT_CHECK), nodeVersion: CHECK_NODE };
  /** The template `name` rendered with `values`, refused when it does not show the line of the check as is. */
  const showingLine = (name, values) => {
    const text = render(name, { ...common, orgReadmeRepo: config.orgReadmeRepo, ...values });
    if (!text.includes(check.line)) {
      throw new Error(`readme-kit: ${fileLabel(templateFile(name))} does not show the line of the check as is (\`line\`, with <% %> delimiters: <%&line%>) — the build looks for that line in the members' workflows`);
    }
    return text;
  };
  const checkStep = showingLine('member-check', check);
  const checkWorkflow = showingLine('check-workflow', { ...check, ...checkWorkflowView });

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
   * the product is published without a poster: catalog/read.mjs); the image of the README header,
   * optional (without one, the header shows the poster); the natures of the project, the
   * label of its `custom` nature, the URL of its page and of its documentation, optional
   * (catalog/natures.mjs).
   */
  const BASE_RULES = {
    name: {},
    section: { values: { ids: withLast(sections) } },
    status: { values: { ids: withLast(config.vocabulary.statuses.map((id) => ({ id }))) } },
    poster: { poster: true, required: false },
    readmeImage: { required: false, means: `the image the header of its README shows in place of the poster, by its path in \`${config.members.assets}/\`, a file of one of the formats of the poster` },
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
    // A comment of YAML is one line: what a field means, on one line, and each section and status.
    fields: withLast(
      fieldsOfSheet.map((f) => ({
        ...f,
        means: f.means === null ? null : f.means.replace(/\s+/g, ' ').trim(),
        values: f.values && { ids: f.values.ids.map((v) => ({ ...v, id: v.id.replace(/\s*[\r\n\u2028\u2029]\s*/g, ' ') })) },
        opaque: f.type === 'opaque',
      })),
    ),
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

  /**
   * `{{#tableCell}}…{{/tableCell}}`, a helper of the guide: its content, rendered, as a cell of a
   * Markdown table holds it — on one line, each `|` written `\|`, which GitHub reads as a `|`, in a
   * code span too, a `\` before it included. The configuration's texts are free (a `pattern`
   * `^(a|b)$`, a section on two lines): as they are, one would end the cell or the table. The values
   * of the view stay as written, for a template that shows them out of a table.
   */
  const tableCell = () => (text, render) => render(text).replace(/\s*[\r\n\u2028\u2029]\s*/g, ' ').replace(/\|/g, '\\|');

  function guide() {
    const values = {
      ...common,
      tableCell,
      orgReadmeRepo: config.orgReadmeRepo,
      orgSettingsUrl: `${common.orgUrl.replace('github.com/', 'github.com/organizations/')}/settings/profile`,
      // The site's repository: the configuration's `siteRepo`, else the organisation's GitHub Pages
      // site when the site is one (GitHub's rule: the repository named after its host,
      // <org>.github.io); null for a site served elsewhere, not declared.
      siteRepo: config.siteRepo,
      // The signal workflow a member copies (2), with the paths a push to main must touch to send it
      // (`watched`, as the workflow lists them), null when the kit writes none.
      signal,
      // The check of a member and what runs it in its CI (2b): the step, as the kit writes it, the
      // workflow, and the folders whose workflows the build looks for the line in.
      check: { ...check, step: checkStep.trim(), workflow: checkWorkflowView, folders: withLast(WORKFLOW_DIRS.map((path) => ({ path }))) },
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
    ...(signalWorkflow === null ? [] : [[KIT_SIGNAL, signalWorkflow]]),
    [KIT_CHECK, checkWorkflow],
    [CHECK_STEP, checkStep],
    [`${CHECK_DIR}/${CHECK_SCRIPT}`, await bundledCheck()],
    [`${CHECK_DIR}/${CHECK_CONFIG}`, readFileSync(config.file)],
    [SHEET_EXAMPLE, sheetExample],
    [README_SKELETON, readmeSkeleton],
    ...products.map((p) => [kitHeader(p.slug), repoHeader(p)]),
  ]);

  const absent = absentNames();
  if (absent !== null) {
    error(absent);
    return 1;
  }

  rmSync(outDir, { recursive: true, force: true });
  for (const [path, content] of files) {
    const abs = join(outDir, path);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  log(`README kit written to ${outDir} (${files.size} files, ${products.length} products): ${[...files.keys()].join(', ')}`);
  for (const notice of kitNotices) log(`README kit: notice: ${notice}`);
  if (signal === null) {
    log(`README kit: ${noSignal}`);
  }

  // --- The members against the kit ---------------------------------------------------------------------

  const memberFilesFile = join(dirname(snapshotFile ?? join(config.root, SNAPSHOT_FILE)), MEMBER_FILES_NAME);
  if (!existsSync(memberFilesFile)) {
    log(`README kit: the members are not checked against the kit — no ${fileLabel(memberFilesFile)} (written by the build, beside its snapshot)`);
  } else {
    const { members } = parseMemberFiles(readFileSync(memberFilesFile, 'utf8'), fileLabel(memberFilesFile));
    const headerOf = (slug) => {
      const file = kitHeader(slug);
      return files.has(file) ? { file, text: files.get(file) } : null;
    };
    const problems = memberKitProblems(members, {
      header: headerOf,
      footer: { file: KIT_FOOTER, text: footerBlock },
      workflow: signalWorkflow === null ? null : { file: KIT_SIGNAL, text: signalWorkflow },
      check: { file: KIT_CHECK, step: CHECK_STEP },
    });
    const checked = { members: members.length, workflow: signalWorkflow === null ? null : KIT_SIGNAL, check: CHECK_STEP, problems };
    // The notices at the end of the build's report, beside the snapshot: what the deployment publishes.
    const reportFile = join(dirname(memberFilesFile), basename(REPORT_FILE));
    let published = null;
    if (existsSync(reportFile)) {
      const text = readFileSync(reportFile, 'utf8');
      const next = withMemberKitReport(text, memberKitReport(checked));
      if (next !== text) writeFileSync(reportFile, next);
      if (problems.length) published = publishedReportUrl(config.orgReadmeRepo);
    } else if (problems.length) {
      log(`README kit: the notices of the members are written in no report — no ${fileLabel(reportFile)} (written by the build, beside its snapshot)`);
    }
    publishCatalogReport(memberKitReport({ ...checked, published }), { env, log });
  }
  return 0;
}

// The real path: a script reached through a link is this one all the same.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
