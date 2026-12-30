// SOURCE: zurp-astronomics-site — the catalog report of a build: every product published (origin, « Source » link, its manual, the artifacts of its release and which of them are published), every problem of the catalog with the reason — in the build log and, on GitHub Actions, in the job summary
// AUTHOR: engineer
// DATE: 2026-10-06
// STATUS: active — ticket #72
// REVISED: 2026-10-10 (ticket #92) — the products folder of content/ is gone: no folder ignored to
//   report any more
// REVISED: 2026-10-12 (ticket #101) — per product, what it publishes to install (version, ESP chip
//   families, files to download), « nothing to install », or that its ESP manifest was rejected
// REVISED: 2026-10-16 (ticket #107) — the web bench: per product, its bench or that it is not
//   published; the benches not published (`benchProblems`) in their own warnings, count and section,
//   apart from the ESP manifests rejected (whose labels are unchanged)
// REVISED: 2026-10-20 (ticket #111) — the manual: per product, the tabs published and the language
//   of each (« no manual »); every problem of a manual (an image left out, an H1, a file unreadable)
//   one warning of its own, naming the repository and the file, counted and listed in a section —
//   apart from the other labels, which are unchanged (the manual's state is written BEFORE the
//   install's on a line, and in the last column of the table: the install labels keep their place)
//
// WHY (ticket #72). The site publishes what it discovers: a repository whose sheet is invalid is
// skipped, not fatal (a poster not declared, absent or unreadable is not even that, since 2026-12-02: the product
// is published without one). Nothing fails any more, so it must be SEEN: each build writes, at
// its end, the catalog it found and what it left out, with the reason. On GitHub Actions (`GITHUB_STEP_SUMMARY` set by the
// runner for each step) the same report goes to the job summary of the build job of
// .github/workflows/deploy.yml, and every problem is also a `::warning::` annotation of the run — as
// many as GitHub shows (below).
//
// WHAT IT RENDERS. The catalog's one list of problems (problems.mjs), the comparison's with the
// snapshot published included (compare.mjs): one warning per problem, after the label of its kind
// (LABELS), each kind's problems listed in a section of the Markdown, the count of each severity,
// and one line on the comparison — « nothing compared » when no snapshot was published. The
// Markdown is also written to REPORT_FILE (astro.config.mjs), which a deployment pushes to the
// repository of the organisation README beside the snapshot (compare.mjs, PUBLISHED_REPORT): the
// same catalog gives the same text, with no date, so a deployment that changes nothing commits
// nothing.
//
// Called at the end of `astro build` (astro.config.mjs, hook `astro:build:done`) on the catalog the
// scripts after the build see (built.mjs: the snapshot, assembled by
// assemble.mjs) — the catalog that was built, read once more from what
// the build left, never from the source again.
//
// The members against the README kit (member-kit.mjs) are checked after the kit, not at the build:
// readme-kit.mjs renders their notices with memberKitReport, and writes them like this report — to
// the log, as `::warning::` annotations, and to the job summary of the same build job —, and, when
// there is at least one, at the end of REPORT_FILE, a section of its own (withMemberKitReport): the
// deployment publishes that file after the kit, so every notice is in a file anyone reads. Without a
// notice, REPORT_FILE is the build's, byte for byte.
//
// THE ANNOTATIONS OF A STEP ARE CAPPED. GitHub shows ANNOTATIONS_PER_STEP warning annotations per
// step, and drops the others without a sign. A report is written once per step (the build's at the
// end of the build, the members' at the end of the kit): up to that number, each warning is its
// annotation; past it, the first ones are, and the last annotation counts the others and names the
// file published that holds them all (reportAnnotations). The log keeps every warning, in full.
//
// These are build messages, for the maintainer: not a text of the site (content/ holds those).
//
// Per product, what the engine READ of its manual, never what a page of the site shows of it: each
// name with a file read, in the order the engine delivered them (the names of their files), with the
// languages of its files (manual.mjs) — the site chooses which names and which language it shows,
// and the report does not guess it.
//
// Per product, the artifacts of its release: those published, then those its organisation does not
// publish (artifacts.mjs, interpretation.mjs) — by name, the engine knows no format.
//
// A part its organisation leaves out (`org-left-out`) is noted where it is: in the manual when the
// problem names a file of the product's manual, with the artifacts otherwise.
//
// THE SHEET. What the build reads of a sheet and publishes without, or out of the vocabulary
// (schema.mjs, read.mjs), is said like the rest, each kind its warning and its section: a field
// left out (ill-formed), a field the organisation expects and the sheet does not write, a poster
// declared that cannot be shown (`poster-left-out`), a poster not declared (`poster-undeclared`: a
// notice, never counted among the products published without one of their parts), a field
// ignored (unknown or deduced), a section or a status out of the vocabulary, published as written —
// the message the upstream check prints, word for word, as a warning.
//
// THE NATURES. What the build notes of a product's natures (natures.mjs, read.mjs) are problems like
// the others, each kind its warning and its section: a fault of their declaration, a requirement not
// met by a project at the status published, one not met by a project at another status — the
// message the upstream check prints, word for word, as a warning: neither fails it. The projects of the nature `custom`, the outlet
// of a nature not encoded yet, are grouped by the label their sheet gives (customGroups), after the
// products: what the organisation has not encoded yet, at a glance.

import { appendFileSync, writeFileSync } from 'node:fs';
import { PUBLISHED_REPORT } from './compare.mjs';
import { CUSTOM_FIELD, CUSTOM_NATURE, KINDS_FIELD } from './natures.mjs';

/** Where the build writes the Markdown of its report, beside the snapshot (.zurp-catalog/): a deployment publishes it. */
export const REPORT_FILE = '.zurp-catalog/report.md';

/**
 * The annotations of one severity GitHub shows for one step: the 11th warning of a step and the
 * next ones are not shown, with no sign. Source: the documentation of GitHub's Actions toolkit,
 * « Problem Matchers », § Limitations — « 10 warning annotations, 10 error annotations, and 10
 * notice annotations per step », and 50 per job (the sum of its steps' annotations):
 * https://github.com/actions/toolkit/blob/main/docs/problem-matchers.md#limitations
 * Measured too: a deployment whose kit gave 22 `member-kit` notices showed 10 of them.
 */
export const ANNOTATIONS_PER_STEP = 10;

/** The title of the engine's annotations. */
const ANNOTATION_TITLE = 'catalog';

/** The title of the section of the members in a report (memberKitReport), the one H2 of it. */
const MEMBERS_TITLE = '## Members against the README kit';

/**
 * The URL of the report a deployment publishes in the repository of the organisation README `repo`
 * (owner/name): PUBLISHED_REPORT of its default branch (compare.mjs).
 * @param {string} repo
 */
export const publishedReportUrl = (repo) => `https://github.com/${repo}/blob/HEAD/${PUBLISHED_REPORT}`;

/** Whether the organisation publishes an artifact of `product` (interpretation.mjs). */
const publishesArtifacts = (product) => Boolean(product.artifacts?.files.some((f) => f.published));

/** Whether problem `p` is of `product` (its repository, whose name in lower case is the slug). */
const ofProduct = (p, product) => p.repo.toLowerCase() === product.slug;

/** Whether problem `p` names a file of the manual of `product` (manual.mjs). */
const ofManual = (p, product) => Boolean(product.manual?.tabs.some((t) => t.files.some((f) => f.file === p.file)));

/** The note of a column of `product` when its organisation left out a part of it there (`where`: whether the problem is of it). */
const leftOutNote = (product, problems, where) =>
  problems.some((p) => p.kind === 'org-left-out' && ofProduct(p, product) && where(p, product)) ? ['a part LEFT OUT (problems below)'] : [];

/**
 * What the report says of the artifacts of a product's release: the release, the files published,
 * those not published; and whether its organisation left a part of it out.
 * @param {{ slug: string, artifacts?: null | { tag: string, files: Array<{ name: string, published: boolean }> } }} product
 * @param {Array<{ kind: string, repo: string }>} problems
 */
function artifactsState(product, problems) {
  const notes = leftOutNote(product, problems, (p) => !ofManual(p, product));
  const artifacts = product.artifacts;
  if (!artifacts) return notes.length ? notes.join('; ') : 'no release artifact';
  const names = (published) => artifacts.files.filter((f) => f.published === published).map((f) => f.name);
  const parts = [];
  if (names(true).length) parts.push(`published ${names(true).join(', ')}`);
  if (names(false).length) parts.push(`not published ${names(false).join(', ')}`);
  return `artifacts ${artifacts.tag}: ${[...parts, ...notes].join('; ')}`;
}

/**
 * What the report says the engine read of a product's manual: each name read and the languages of
 * its files (`intro en/fr`), or « no manual »; and whether its organisation left a part of it out.
 * @param {{ slug: string, manual?: null | { tabs: Array<{ id: string, files: Array<{ lang: string, file: string }> }> } }} product
 * @param {Array<{ kind: string, repo: string, file: string | null }>} problems
 */
function manualState(product, problems) {
  if (!product.manual) return 'no manual';
  const notes = leftOutNote(product, problems, ofManual);
  return `manual ${[product.manual.tabs.map((t) => `${t.id} ${t.files.map((f) => f.lang).join('/')}`).join(', '), ...notes].join('; ')}`;
}

/**
 * How the report labels each kind of problem (problems.mjs): the prefix of its warning, and the
 * section of the job summary that lists it — in this order.
 */
const LABELS = [
  { kinds: ['product-skipped'], warning: 'product skipped', section: 'Products skipped (not published)' },
  { kinds: ['sheet-field-left-out'], warning: 'field of the sheet left out, ill-formed (product published without it)', section: 'Fields of a sheet left out, ill-formed (the product is published without them)' },
  { kinds: ['sheet-field-missing'], warning: 'field of the sheet expected, missing (product published without it)', section: 'Fields of a sheet expected and missing (the product is published without them)' },
  { kinds: ['poster-left-out'], warning: 'poster declared, left out (product published without one)', section: 'Posters declared and left out, absent or undecodable (the product is published without one)' },
  { kinds: ['readme-image-left-out'], warning: 'image of the README header left out (product published without it)', section: 'Images of a README header left out (the product is published without them)' },
  { kinds: ['poster-undeclared'], warning: 'no poster declared, optional (product published without one)', section: 'Products that declare no poster, optional (the product is published without one)' },
  { kinds: ['sheet-field-ignored'], warning: 'field of the sheet ignored, unknown or deduced (product published)', section: 'Fields of a sheet ignored, unknown or deduced (the product is published)' },
  { kinds: ['sheet-off-vocabulary'], warning: 'section or status out of the vocabulary (product published as written)', section: 'Sections or statuses out of the vocabulary (the product is published with them as written)' },
  { kinds: ['release-ignored'], warning: null, section: 'Releases ignored' },
  { kinds: ['org-left-out'], warning: 'left out by the organisation (product published)', section: 'Parts left out by the organisation (the product is published)' },
  { kinds: ['org-notice'], warning: 'notice of the organisation', section: 'Notices of the organisation' },
  { kinds: ['manual-left-out'], warning: 'manual problem (product published)', section: 'Manual problems (the product is published)' },
  { kinds: ['product-gone'], warning: 'product gone since the last deployment', section: 'Products gone since the last deployment (not published)' },
  { kinds: ['release-receded'], warning: 'release receded since the last deployment', section: 'Releases receded since the last deployment' },
  { kinds: ['comparison-impossible'], warning: 'comparison impossible', section: 'Comparison with the last deployment impossible' },
  { kinds: ['member-kit'], warning: 'member out of step with the README kit (product published)', section: 'Members out of step with the README kit (the product is published)' },
  { kinds: ['nature-notice'], warning: 'natures declared wrong (product published)', section: 'Natures declared wrong (the product is published with them as written)' },
  {
    kinds: ['nature-unmet-blocking'],
    warning: 'requirement of a nature not met, at the status published (product published)',
    section: 'Requirements of natures not met — the project is at the status published (the product is published)',
  },
  {
    kinds: ['nature-unmet'],
    warning: 'requirement of a nature not met (product published)',
    section: 'Requirements of natures not met — the project is not at the status published, or none is (the product is published)',
  },
];
const labelOf = (kind) => LABELS.find((l) => l.kinds.includes(kind));

/** The group of the projects of the nature `custom` whose sheet gives no label (a `nature-notice`). */
const NO_LABEL = 'without a label (a notice below)';

/**
 * The projects of the nature `custom` (natures.mjs), grouped by the label their sheet gives
 * (`custom`, as written, its spaces around removed): each label once, in the order of the labels,
 * then those without one; each group its products in the catalog's order.
 * @param {Array<{ slug: string, name: string, kinds?: string[], custom?: string }>} products
 * @returns {Array<{ label: string, products: Array<{ slug: string, name: string }> }>}
 */
export function customGroups(products) {
  const groups = new Map();
  for (const p of products) {
    if (!(Array.isArray(p[KINDS_FIELD]) && p[KINDS_FIELD].includes(CUSTOM_NATURE))) continue;
    const label = typeof p[CUSTOM_FIELD] === 'string' && p[CUSTOM_FIELD].trim() !== '' ? p[CUSTOM_FIELD].trim() : null;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(p);
  }
  const labels = [...groups.keys()].filter((l) => l !== null).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (groups.has(null)) labels.push(null);
  return labels.map((label) => ({ label: label ?? NO_LABEL, products: groups.get(label) }));
}

/** What each severity means, in the report. */
const SEVERITY_MEANS = { unpublished: 'a product not published', partial: 'a product published without one of its parts', notice: 'nothing left out' };

/**
 * The warning of a problem (the build log, a `::warning::` annotation on GitHub Actions): its
 * message, after the label of its kind (a release ignored: its message, which says so).
 * @param {{ kind: string, message: string }} p
 */
export function problemWarning(p) {
  const label = labelOf(p.kind)?.warning;
  return label ? `${label} — ${p.message}` : p.message;
}

/**
 * The line of the report on the comparison with the snapshot published, or null when the catalog
 * says nothing of one.
 * @param {null | { repo: string, file: string, state: string, products: number | null }} comparison
 * @param {Array<{ kind: string }>} problems
 */
function comparisonLine(comparison, problems) {
  if (!comparison) return null;
  const at = `${comparison.repo}, ${comparison.file}`;
  if (comparison.state === 'none') return `comparison: no snapshot published (${at}) — a first publication, nothing compared`;
  if (comparison.state === 'impossible') return `comparison: impossible with the snapshot published (${at}) — nothing compared, the reason in the problems`;
  const found = problems.filter((p) => p.kind === 'product-gone' || p.kind === 'release-receded').length;
  return `comparison: with the snapshot published (${at}), ${comparison.products} product(s) — ${found} problem(s)`;
}

/**
 * The report of a built catalog: rendered from its one list of problems (problems.mjs), those of
 * the comparison with the snapshot published included. The same catalog gives the same text: no
 * date, no time — the Markdown is published in the repository of the organisation README, which a
 * deployment commits only when it changes.
 * @param {{ read: string, products: Array<{ slug: string, name: string, origin: string, repo: string, artifacts?: any, manual?: any }>, problems?: Array<{ kind: string, severity: string, repo: string, file: string | null, message: string }>, comparison?: null | { repo: string, file: string, state: string, products: number | null } }} catalog
 * @returns {{ lines: string[], warnings: string[], markdown: string, published: string | null }}
 *   `published`: the URL of the report the deployment publishes (publishedReportUrl), of the
 *   repository the comparison names — null for a catalog without a comparison, never a build's
 */
export function catalogReport({ read, products, problems = [], comparison = null }) {
  const of = (...kinds) => problems.filter((p) => kinds.includes(p.kind));
  const repos = (list) => new Set(list.map((p) => p.repo)).size;
  const warnings = LABELS.flatMap((l) => of(...l.kinds).map(problemWarning));
  const withArtifacts = products.filter((p) => p.artifacts).length;
  const publishing = products.filter(publishesArtifacts).length;
  const withManual = products.filter((p) => p.manual).length;
  const counts =
    `${products.length} product(s) published, ${repos(of('product-skipped'))} skipped, ${of('release-ignored').length} release(s) ignored, ` +
    `${withManual} with a manual, ${of('manual-left-out').length} manual problem(s), ` +
    `${withArtifacts} with release artifacts, ${publishing} publishing some, ` +
    `${of('org-left-out').length} part(s) left out and ${of('org-notice').length} notice(s) of the organisation`;
  const severities = `problems: ${Object.entries(SEVERITY_MEANS)
    .map(([severity, means]) => `${problems.filter((p) => p.severity === severity).length} ${severity} (${means})`)
    .join(', ')}`;
  const compared = comparisonLine(comparison, problems);
  const artifacts = (p) => artifactsState(p, problems);
  const manual = (p) => manualState(p, problems);
  const width = (key) => Math.max(0, ...products.map((p) => p[key].length));
  const customs = customGroups(products);
  const lines = [
    `catalog of this build — source: ${read} — ${counts}`,
    severities,
    ...(compared ? [compared] : []),
    ...products.map((p) => `  ${p.slug.padEnd(width('slug'))}  ${p.origin.padEnd(width('origin'))}  ${p.repo}  ${manual(p)}  ${artifacts(p)}`),
    ...customs.map((g) => `  ${CUSTOM_NATURE}, ${g.label}: ${g.products.map((p) => p.slug).join(', ')}`),
    ...warnings.map((w) => `  ${w}`),
  ];

  const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const md = [
    '## Catalog of this build',
    '',
    `Source: ${cell(read)} — ${counts}.`,
    '',
    `${severities[0].toUpperCase()}${severities.slice(1)}.`,
    '',
    ...(compared ? [`${compared[0].toUpperCase()}${cell(compared.slice(1))}.`, ''] : []),
    '| Product | Slug | Origin | Source link | Artifacts | Manual |',
    '| --- | --- | --- | --- | --- | --- |',
    ...products.map((p) => `| ${cell(p.name)} | \`${cell(p.slug)}\` | ${cell(p.origin)} | ${cell(p.repo)} | ${cell(artifacts(p))} | ${cell(manual(p))} |`),
    '',
  ];
  const section = (title, items) => (items.length ? [`### ${title}`, '', ...items.map((i) => `- ${cell(i)}`), ''] : []);
  md.push(...section(`Projects of the nature \`${CUSTOM_NATURE}\`, by label`, customs.map((g) => `${g.label}: ${g.products.map((p) => `${p.name} (\`${p.slug}\`)`).join(', ')}`)));
  for (const l of LABELS) md.push(...section(l.section, of(...l.kinds).map((p) => p.message)));
  return { lines, warnings, markdown: md.join('\n') + '\n', published: comparison ? publishedReportUrl(comparison.repo) : null };
}

/**
 * The report of the members against the README kit (member-kit.mjs), rendered after the kit: the
 * members checked, what was compared, and one warning per `member-kit` notice — in the same form as
 * the catalog's (a line per warning, a section of the Markdown), for the same log and job summary.
 * @param {{ members: number, workflow: string | null, check?: string | null, problems: Array<{ kind: string, message: string }>, published?: string | null }} checked
 *   `workflow`: the kit's file of the signal workflow compared, or null when none (the site's
 *   repository unknown); `check`: the kit's file of the step of CI whose line is looked for in their
 *   CI, or null when none; `published`: the URL of the report published that holds its notices
 *   (withMemberKitReport, publishedReportUrl), or null when they are written in none
 * @returns {{ lines: string[], warnings: string[], markdown: string, published: string | null }}
 */
export function memberKitReport({ members, workflow, check = null, problems, published = null }) {
  const label = labelOf('member-kit');
  const warnings = problems.filter((p) => p.kind === 'member-kit').map(problemWarning);
  const parts = [
    'the header and the footer blocks of their README.md',
    ...(workflow ? [`their signal workflow against ${workflow}`] : []),
    ...(check ? [`their CI for the line of the check of ${check}`] : []),
  ];
  const compared =
    (parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}` : parts[0]) +
    (workflow ? '' : "; no signal workflow (the site's repository is unknown)");
  const summary = `${members} member(s) checked against the README kit — ${compared}: ${warnings.length} notice(s), nothing left out of the publication`;
  const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const md = [MEMBERS_TITLE, '', `${summary[0].toUpperCase()}${cell(summary.slice(1))}.`, ''];
  if (warnings.length) md.push(`### ${label.section}`, '', ...problems.filter((p) => p.kind === 'member-kit').map((p) => `- ${cell(p.message)}`), '');
  return { lines: [summary, ...warnings.map((w) => `  ${w}`)], warnings, markdown: md.join('\n') + '\n', published };
}

/**
 * The text of the report of a build (REPORT_FILE) with the members' (memberKitReport) at its end —
 * only when they have a notice: without one, the build's text as it wrote it. A section of the
 * members already there (the kit run once more) is replaced, never added twice.
 * @param {string} text the report's file as it is
 * @param {{ warnings: string[], markdown: string }} members
 * @returns {string}
 */
export function withMemberKitReport(text, members) {
  const at = text.indexOf(`\n${MEMBERS_TITLE}\n`);
  const build = at === -1 ? text : text.slice(0, at + 1);
  return members.warnings.length ? build + members.markdown : build;
}

/**
 * The annotations of a report, as many as GitHub shows for a step (ANNOTATIONS_PER_STEP): each
 * warning when they fit; past it, the first ones, then one that counts the others and says where
 * every one is in full — the report published (`published`), else the log and the job summary.
 * @param {{ warnings: string[], published?: string | null }} report
 * @returns {string[]}
 */
export function reportAnnotations({ warnings, published = null }) {
  if (warnings.length <= ANNOTATIONS_PER_STEP) return warnings;
  const shown = warnings.slice(0, ANNOTATIONS_PER_STEP - 1);
  const where = published ? `in the report the deployment publishes, ${published}` : 'in the log of this step and the job summary';
  return [
    ...shown,
    `${warnings.length - shown.length} more warning(s) not annotated — GitHub shows ${ANNOTATIONS_PER_STEP} per step; all ${warnings.length}, each in full, are ${where}`,
  ];
}

/**
 * Writes a report: its lines to the log; on GitHub Actions, its annotations (reportAnnotations:
 * never more than GitHub shows for a step), each a `::warning::`; when `GITHUB_STEP_SUMMARY` names a
 * file, the Markdown appended to it; when `file` is given, the Markdown written there (REPORT_FILE:
 * what a deployment publishes, compare.mjs). One report per step: two would share the cap.
 * @param {{ lines: string[], warnings: string[], markdown: string, published?: string | null }} report
 * @param {{ env?: Record<string, string | undefined>, log?: (line: string) => void, file?: string }} [options]
 */
export function publishCatalogReport(report, { env = process.env, log = console.log, file } = {}) {
  if (file) writeFileSync(file, report.markdown);
  for (const line of report.lines) log(line);
  if (env.GITHUB_ACTIONS === 'true') {
    for (const w of reportAnnotations(report)) log(`::warning title=${ANNOTATION_TITLE}::${w.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
  }
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, report.markdown);
}
