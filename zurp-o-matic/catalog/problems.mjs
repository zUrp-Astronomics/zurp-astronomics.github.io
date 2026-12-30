// The one model of a problem of the catalog: every gap the engine finds between what a member
// repository holds and what the catalog publishes — a product skipped, a field of its sheet ignored,
// left out or expected and missing, a section or a status out of the organisation's vocabulary
// published as written, a poster not declared, a poster declared that cannot be shown, the image of a
// README header left out, a release
// ignored, a part of a manual not published, what the organisation's interpretation does not publish
// (interpretation.mjs), and what the comparison with the snapshot published the time before finds
// (compare.mjs), and a declaration of natures the engine publishes as written, or a requirement of
// them not met (natures.mjs). The snapshot keeps them in ONE list
// (`problems`, loader.mjs), the report renders that list (report.mjs), whole; the strict mode of the
// organisation (`strict` of zurp-o-matic.yml) fails the build on the kinds that say what THIS build
// read (STRICT_KINDS below), never on those that compare it with the deployment before.
//
// A problem is
//   { kind, severity, repo, release, file, field, message }
//   kind      what happened, one of KINDS below;
//   severity  what is not published because of it, the kind's (KINDS): never chosen by the emitter;
//   repo      the member repository (its name, as the organisation lists it; for the comparison, the
//             slug of the product the published snapshot holds);
//   release   the tag of the release the file is attached to, or null;
//   file      the file of the repository (or of the release) the problem is in, or null;
//   field     the field of that file, or null;
//   message   the sentence the build log prints: it names its place itself (repository, release,
//             file, field), as the report has always printed it, so it reads alone.
//
// THE SEVERITIES say what is left out of the publication:
//   unpublished  a product is not published (skipped this build, or gone since the last one);
//   partial      a product is published without one of its parts (a field of its sheet,
//                the poster it declares, the image of its README header, a release, a file or an image of its
//                manual, a part the organisation's interpretation leaves out);
//   notice       nothing is left out: published as written, or a comparison that says something.
//
// THE STRICT MODE fails the build on what this build read and leaves out of the publication — a
// problem of the read that is not a notice —, and on a section or a status out of the organisation's
// vocabulary (sheet-off-vocabulary): published as written, a notice, but what the organisation
// declared the bounds of — its sections and statuses —, which a build skipped until 2026-12-03 and
// strict mode failed on; an organisation in strict mode turns that inattention into a failure, its
// choice. It only REPORTS the rest:
//   - what the comparison with the snapshot published finds (compare.mjs): a failed build publishes
//     nothing, so the snapshot it is compared with is never replaced, and the same gap would come
//     back at every build — a product removed on purpose, a release deleted, a snapshot of another
//     contract would lock the site for good. A gap with the deployment before is said (the build's
//     log, the report), never a reason to fail;
//   - a notice of the organisation's interpretation (org-notice): nothing is left out of the
//     publication;
//   - a poster not declared (poster-undeclared): the poster is optional, and nothing the sheet declares
//     is left out. Said all the same, being often an oversight. A poster the sheet declares and that
//     cannot be shown is a fault (poster-left-out, or sheet-field-left-out for one ill-formed): it
//     fails;
//   - a field of a sheet ignored (sheet-field-ignored): nothing is left out of what the sheet
//     declares of the schema;
//   - a fault of the declaration of a product's natures (nature-notice: natures.mjs), or a
//     requirement of its natures not met (nature-unmet, nature-unmet-blocking): the product is
//     published with its natures as written, and the upstream check says each as a warning (the
//     doctrine « blocking by danger only », 2026-12-02: a nature not met endangers nothing).
//
// THE TABLE of what each kind means, its severity, and whether it fails the strict mode (`fails`)
// or is only reported (`reported`):
//   product-skipped        unpublished  fails     nothing to publish: its sheet, a field of the base it cannot do without (name, section, status), or its slug (read.mjs)
//   sheet-field-left-out   partial      fails     a field of its sheet is ill-formed: left out, the product published without it (schema.mjs, read.mjs)
//   sheet-field-missing    partial      fails     a field the organisation expects (not `optional`) is not written: the product published without it (schema.mjs, read.mjs)
//   poster-left-out        partial      fails     the poster its sheet declares cannot be shown, its file absent or bytes that do not decode: the product published without one (read.mjs)
//   poster-undeclared      notice       reported  its sheet declares no poster, which is optional: the product published without one (read.mjs)
//   readme-image-left-out  partial      fails     the image its sheet names for its README header is absent, or does not decode: the header shows the poster, if any (read.mjs)
//   sheet-field-ignored    notice       reported  its sheet writes a field unknown or deduced: ignored, the product published (schema.mjs, read.mjs)
//   sheet-off-vocabulary   notice       fails     its sheet's section or status is a text out of the vocabulary: published as written (schema.mjs, read.mjs)
//   release-ignored        partial      fails     a release whose published_at cannot be read (read.mjs)
//   org-left-out           partial      fails     the organisation's interpretation leaves a part of it out (interpretation.mjs)
//   org-notice             notice       reported  the organisation's interpretation says something, nothing left out (interpretation.mjs)
//   manual-left-out        partial      fails     a file or an image of its manual is not published (manual.mjs)
//   product-gone           unpublished  reported  in the published snapshot, not in this catalog (compare.mjs)
//   release-receded        notice       reported  its latest release is older than the published one, or gone (compare.mjs)
//   comparison-impossible  notice       reported  the published snapshot cannot be read (compare.mjs)
//   member-kit             notice       reported  a published member's README or signal workflow out of step with the README kit (member-kit.mjs)
//   nature-notice          notice       reported  its sheet declares its natures wrong — unknown, listed twice, `custom` and its label at odds (natures.mjs, read.mjs)
//   nature-unmet           notice       reported  a requirement of a nature it declares is not met, not at the status published, or none is (natures.mjs, read.mjs)
//   nature-unmet-blocking  notice       reported  a requirement of a nature it declares is not met, at the status published — its name kept by the contract, it blocks nothing: a warning of the upstream check too (natures.mjs, read.mjs)
//
// A `member-kit` is found AFTER the kit, which renders what a member should hold (../readme-kit.mjs,
// member-kit.mjs): it is in the kit's log, the job summary and the report the deployment publishes
// (report.mjs, withMemberKitReport: the kit writes it at the end), never in the snapshot — the strict
// mode, which reads the snapshot's, never sees one, and it is no reason to fail anyway: a member's
// README is not the catalog's, its product is published.

/** The severities, from the gravest. */
export const SEVERITIES = /** @type {const} */ (['unpublished', 'partial', 'notice']);

/** Each kind of problem and its severity (the table above). */
export const KINDS = Object.freeze({
  'product-skipped': 'unpublished',
  'sheet-field-left-out': 'partial',
  'poster-left-out': 'partial',
  'poster-undeclared': 'notice',
  'readme-image-left-out': 'partial',
  'sheet-field-missing': 'partial',
  'sheet-field-ignored': 'notice',
  'sheet-off-vocabulary': 'notice',
  'release-ignored': 'partial',
  'org-left-out': 'partial',
  'org-notice': 'notice',
  'manual-left-out': 'partial',
  'product-gone': 'unpublished',
  'release-receded': 'notice',
  'comparison-impossible': 'notice',
  'member-kit': 'notice',
  'nature-notice': 'notice',
  'nature-unmet': 'notice',
  'nature-unmet-blocking': 'notice',
});

/**
 * The kinds of problem that fail the build in the strict mode (`fails` of the table above): those of
 * the read that leave something out, and a section or a status out of the vocabulary. The others are
 * only reported.
 */
export const STRICT_KINDS = Object.freeze(['product-skipped', 'sheet-field-left-out', 'sheet-field-missing', 'sheet-off-vocabulary', 'poster-left-out', 'readme-image-left-out', 'release-ignored', 'org-left-out', 'manual-left-out']);

/**
 * Whether problem `p` fails the build in the strict mode (STRICT_KINDS).
 * @param {{ kind: string }} p
 */
export const failsStrict = (p) => STRICT_KINDS.includes(p.kind);

/**
 * The kinds of what the build reads of a sheet and publishes without, or out of the vocabulary
 * (schema.mjs, read.mjs) — its images included: the upstream check of a member says each as a
 * warning, word for word (../member-check/check.mjs).
 */
export const SHEET_KINDS = Object.freeze(['sheet-field-left-out', 'sheet-field-missing', 'poster-left-out', 'poster-undeclared', 'readme-image-left-out', 'sheet-field-ignored', 'sheet-off-vocabulary']);

/**
 * The kinds of what the build notes of a product's natures (natures.mjs): the upstream check of a
 * member says the same findings itself, with its severities (../member-check/check.mjs).
 */
export const NATURE_KINDS = Object.freeze(['nature-notice', 'nature-unmet', 'nature-unmet-blocking']);

/**
 * The kinds an organisation's interpretation reports (interpretation.mjs): never `unpublished` —
 * leaving a product out is the engine's decision, on its sheet.
 */
export const ORGANISATION_KINDS = Object.freeze(['org-left-out', 'org-notice']);

/**
 * A problem of `kind`, its severity the table's.
 * @param {keyof typeof KINDS} kind
 * @param {{ repo: string, release?: string | null, file?: string | null, field?: string | null, message: string }} where
 */
export function problem(kind, { repo, release = null, file = null, field = null, message }) {
  if (!Object.hasOwn(KINDS, kind)) throw new Error(`zurp-o-matic: no kind of problem ${JSON.stringify(kind)}`);
  return { kind, severity: KINDS[kind], repo, release, file, field, message };
}

/**
 * The field a problem's text names, by the convention of the checks of a sheet and of a manifest
 * (schema.mjs `issueProblems`; an organisation's interpretation may use it too): `field \`<field>\`: …`; null for
 * a text that names none.
 * @param {string} text
 */
export function fieldOf(text) {
  const m = /^field `([^`]+)`:/.exec(text);
  return m ? m[1] : null;
}

const isText = (v) => typeof v === 'string' && v !== '';
const textOrNull = (v) => v === null || isText(v);

/**
 * Why `p` is not a problem of this model, or null when it is one (read back from a snapshot,
 * loader.mjs).
 * @param {unknown} p
 */
export function problemShapeError(p) {
  if (p === null || typeof p !== 'object' || Array.isArray(p)) return 'not an object';
  const keys = ['kind', 'severity', 'repo', 'release', 'file', 'field', 'message'];
  const extra = Object.keys(p).filter((k) => !keys.includes(k));
  if (extra.length) return `unknown key(s) ${extra.join(', ')}`;
  if (!Object.hasOwn(KINDS, p.kind)) return `unknown kind ${JSON.stringify(p.kind ?? null)}`;
  if (p.severity !== KINDS[p.kind]) return `severity ${JSON.stringify(p.severity ?? null)}, the kind ${p.kind} is ${KINDS[p.kind]}`;
  if (!isText(p.repo) || !isText(p.message)) return 'without its repository or its message';
  if (!textOrNull(p.release) || !textOrNull(p.file) || !textOrNull(p.field)) return '`release`, `file` and `field` must each be a text or null';
  return null;
}
