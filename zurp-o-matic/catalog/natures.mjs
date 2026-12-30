// The natures of a project: what a member says it is, in its sheet (`kinds`, a list the base of the
// engine reads: fields.mjs), and what each nature requires of what the engine reads of it. The
// project says what it is (the human's decision of 2026-11-30): a nature is a datum the engine
// passes on in the snapshot, never a presentation — which tab, which anchor, which badge a site
// makes of it is the site's.
//
// THE NATURES. The engine names those a sheet may declare (DEFAULT_NATURES: hardware, firmware,
// software, web, custom) and requires NOTHING of any of them: what a nature requires is the
// organisation's to declare, in the words of its own vocabulary, in `natures` of its zurp-o-matic.yml
// (../config.mjs, checked by naturesOf below) — each of the engine's natures given its requirements,
// or a nature of its own added. The engine is the mechanism (the forms of a requirement, their
// evaluation, the notices), never the content: it does not know the names of an organisation's
// manual, and requires nothing it does not know right for every organisation (the human's decision
// of 2026-12-03, which makes the requirements of 2026-12-02 — software: `usage` or the field
// `docs` — the declaration of the organisations, no longer a default of the engine). REACTIVATE a
// requirement of the engine's natures only if it comes to rest on what every organisation holds
// whatever its vocabulary — a field of the engine's base, never a name of a file of the manual —
// and protects what a page or an install would get wrong without it. `custom` (CUSTOM_NATURE) is
// the outlet for a nature not encoded yet: it requires nothing, its sheet carries its label
// (`custom: <what it is>`), and its meaning is fixed — no organisation redefines it.
//
// THE VOCABULARY. A requirement `{ manual: <name> }` names a file of a member's manual; the
// organisation names the files its site shows as tabs (`vocabulary.manualTabs`). A name out of them
// asks a member for a page its site does not show: the build says it, a notice of its log for each
// nature and name (vocabularyNotices), and goes on — the configuration is accepted, the
// requirement kept, the upstream check unchanged (the doctrine « blocking by danger only »: an
// incoherence of the organisation's declaration endangers nothing a page publishes). REACTIVATE a
// refusal of the configuration (../config.mjs) only if a file of the manual out of the tabs comes
// to be left out of what the engine delivers: the requirement could then never be met.
//
// THE REQUIREMENTS. Each rests on what the engine reads, and on nothing else, so that what a check
// of a member's repository finds is what the engine's build finds (REQUIREMENT_FORMS):
//   { manual: <name> }     a file of the manual of that name (`<name>.<lang>.md`, manual.mjs) delivered
//                          — readable — and not empty once its front matter is removed; one language
//                          is enough;
//   { field: <name> }      a field of the sheet, of the base or of the organisation, present;
//   { repoFile: <path> }   a file of the repository's root, present: one the organisation reads
//                          (`repoFiles` of zurp-o-matic.yml) — the engine reads no other;
//   { anyOf: [ … ] }       one of several requirements.
//
// THE EVALUATION (evaluateNatures) is a pure function: a product as the snapshot keeps it, the
// natures resolved, the status that is published. It returns what its declaration gets wrong and
// what its natures require that it does not hold, each with its product, its reason and its
// severity — the upstream check of a member and the build call it as it is, and say each finding in
// the same words, at the same place (findingPlace). During the build the engine publishes whatever
// the natures say: a fault of declaration is a notice of its report (`nature-notice`), a requirement
// not met one too (`nature-unmet`, or `nature-unmet-blocking` at the status published, its name kept
// by the snapshot's contract) — problems.mjs, read.mjs —, never a reason to leave the product out,
// strict mode included. The upstream check says each as a warning, and passes (the human's decision
// of 2026-12-02, which replaces the one of 2026-11-30: a nature not met endangers nothing — no flash,
// no page, no datum is false for it). REACTIVATE the check's red (../member-check/check.mjs) if a
// requirement of a nature comes to protect what a page or an install would get wrong without it.

import { BASE_SHEET_FIELDS, IMAGE_FIELDS } from './fields.mjs';
import { MANUAL_NAME } from './manual.mjs';

/** The nature without requirements, whose sheet carries a label: its meaning is the engine's, fixed. */
export const CUSTOM_NATURE = 'custom';

/** The field of a sheet that declares its natures, and the one that carries the label of `custom`. */
export const KINDS_FIELD = 'kinds';
export const CUSTOM_FIELD = 'custom';

/** The forms of a requirement, each the one key of its mapping. */
export const REQUIREMENT_FORMS = /** @type {const} */ (['manual', 'field', 'repoFile', 'anyOf']);

/**
 * The engine's natures, those a sheet of every organisation may declare: none requires anything —
 * what each one requires is the organisation's (`natures` of zurp-o-matic.yml, naturesOf).
 * Until 2026-12-03 the engine required hardware a file of the manual `assembly`, firmware `setup`,
 * software `docs` or the field `docs`, web the field `url`: names of an organisation's manual the
 * engine cannot know. REACTIVATE one only on the condition said at the head of this file.
 */
export const DEFAULT_NATURES = deepFreeze({
  hardware: { requires: [] },
  firmware: { requires: [] },
  software: { requires: [] },
  web: { requires: [] },
  [CUSTOM_NATURE]: { requires: [] },
});

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

const isMapping = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
/** The name of a nature: an identifier of the catalog. */
const NATURE = /^[a-z][a-z0-9_-]*$/;

/**
 * Every name of a file of the manual the requirements of `natures` name, in their order, each once
 * (through `anyOf` too).
 * @param {Record<string, { requires: any[] }>} natures
 */
export function manualNamesRequired(natures) {
  const names = [];
  const walk = (req) => {
    if ('manual' in req && !names.includes(req.manual)) names.push(req.manual);
    if ('anyOf' in req) req.anyOf.forEach(walk);
  };
  for (const { requires } of Object.values(natures)) requires.forEach(walk);
  return names;
}

/**
 * What the build says of the requirements of `natures` against the organisation's tabs of a manual
 * (`vocabulary.manualTabs`): one notice per nature and per name of a file of the manual it requires
 * (through `anyOf` too) that is none of `manualTabs`, in the order of the natures and of their
 * requirements — each { nature, manual, message }, the message naming the nature, the file and the
 * vocabulary. None without `manualTabs` (absent or empty): nothing to compare with. A notice only:
 * the configuration is accepted and the requirement kept (see « THE VOCABULARY » above).
 * @param {Record<string, { requires: any[] }>} natures the natures resolved (naturesOf)
 * @param {readonly string[] | null | undefined} manualTabs
 * @returns {Array<{ nature: string, manual: string, message: string }>}
 */
export function vocabularyNotices(natures, manualTabs) {
  if (!Array.isArray(manualTabs) || !manualTabs.length) return [];
  const out = [];
  for (const [nature, { requires }] of Object.entries(natures)) {
    for (const manual of manualNamesRequired({ [nature]: { requires } })) {
      if (manualTabs.includes(manual)) continue;
      out.push({
        nature,
        manual,
        message: `\`natures.${nature}\`: requires a file of the manual named \`${manual}\`, which is none of \`vocabulary.manualTabs\` (${manualTabs.join(', ')}) — a member is asked for a page its site shows no tab of; the requirement is kept`,
      });
    }
  }
  return out;
}

/**
 * A requirement of the configuration (`at`, its key), checked: a mapping of one of
 * REQUIREMENT_FORMS. Its problems are pushed on `problems`; null when it is not one.
 * @param {unknown} raw
 * @param {string} at
 * @param {{ fields: readonly string[], repoFiles: readonly string[] }} known the fields of a sheet
 *   (the base's and the organisation's) and the files of a member's root the organisation reads
 * @param {string[]} problems
 */
function requirementOf(raw, at, known, problems) {
  const forms = REQUIREMENT_FORMS.join(', ');
  if (!isMapping(raw)) {
    problems.push(`\`${at}\`: must be a mapping of one requirement (${forms})`);
    return null;
  }
  const keys = Object.keys(raw);
  const unknown = keys.filter((k) => !REQUIREMENT_FORMS.includes(k));
  if (unknown.length) {
    for (const k of unknown) problems.push(`\`${at}.${k}\`: unknown form of requirement (expected one of: ${forms})`);
    return null;
  }
  if (keys.length !== 1) {
    problems.push(`\`${at}\`: must hold one requirement (${forms}), not ${keys.length}${keys.length ? ` (${keys.join(', ')})` : ''} — several of which one is enough: \`anyOf\``);
    return null;
  }
  const [form] = keys;
  const value = raw[form];
  if (form === 'manual') {
    if (!(isText(value) && MANUAL_NAME.test(value))) {
      problems.push(`\`${at}.manual\`: ${JSON.stringify(value ?? null)} is not the name of a file of the manual (\`<name>\` of \`<name>.<lang>.md\`: no \`.\`, no \`/\`)`);
      return null;
    }
    return { manual: value };
  }
  if (form === 'field') {
    if (!(typeof value === 'string' && known.fields.includes(value))) {
      problems.push(`\`${at}.field\`: ${JSON.stringify(value ?? null)} is not a field of the sheet (one of: ${known.fields.join(', ')})`);
      return null;
    }
    return { field: value };
  }
  if (form === 'repoFile') {
    if (!(typeof value === 'string' && known.repoFiles.includes(value))) {
      const read = known.repoFiles.length ? `: ${known.repoFiles.join(', ')}` : ', none';
      problems.push(`\`${at}.repoFile\`: ${JSON.stringify(value ?? null)} is not a file of \`repoFiles\` — the engine reads no other file of a member's root (\`repoFiles\`${read})`);
      return null;
    }
    return { repoFile: value };
  }
  if (!Array.isArray(value) || value.length < 2) {
    problems.push(`\`${at}.anyOf\`: must be a list of two requirements or more, one of which is enough`);
    return null;
  }
  const anyOf = value.map((r, i) => requirementOf(r, `${at}.anyOf[${i}]`, known, problems));
  return anyOf.every(Boolean) ? { anyOf } : null;
}

/**
 * The natures of an organisation (`natures` of zurp-o-matic.yml), checked and resolved: the engine's
 * (DEFAULT_NATURES, requiring nothing), each given the organisation's definition of the same name,
 * then the organisation's own, in their order. A nature is an identifier and holds `requires`, a list of
 * requirements (REQUIREMENT_FORMS: a `field` one of the sheet's, a `repoFile` one of `repoFiles`);
 * `custom` is not the organisation's to define. Its problems are pushed on `problems`. Left out
 * (`raw` undefined): the engine's natures, none requiring anything.
 * @param {unknown} raw
 * @param {{ sheetFields: Record<string, unknown>, repoFiles: readonly string[] }} config the
 *   organisation's fields of a sheet and the files of a member's root it reads, checked
 * @param {string[]} problems
 * @returns {Record<string, { requires: any[] }>}
 */
export function naturesOf(raw, { sheetFields, repoFiles }, problems) {
  const natures = structuredClone(DEFAULT_NATURES);
  if (raw === undefined) return natures;
  if (!isMapping(raw)) {
    problems.push('`natures`: must be a mapping of natures to their definition (requires), the engine\'s replaced or new ones');
    return natures;
  }
  const known = { fields: [...BASE_SHEET_FIELDS, ...Object.keys(sheetFields)], repoFiles };
  for (const [name, spec] of Object.entries(raw)) {
    const at = `natures.${name}`;
    if (!NATURE.test(name)) {
      problems.push(`\`${at}\`: not an identifier (lower case letters, digits, - and _, starting with a letter)`);
      continue;
    }
    if (name === CUSTOM_NATURE) {
      problems.push(`\`${at}\`: the nature of a project not encoded yet, requiring nothing but its label (\`${CUSTOM_FIELD}\` of the sheet) — the engine's, never redefined`);
      continue;
    }
    if (!isMapping(spec)) {
      problems.push(`\`${at}\`: must be a mapping (requires)`);
      continue;
    }
    let ok = true;
    for (const k of Object.keys(spec)) {
      if (k !== 'requires') {
        problems.push(`\`${at}.${k}\`: unknown key (expected one of: requires)`);
        ok = false;
      }
    }
    if (!('requires' in spec)) {
      problems.push(`\`${at}.requires\`: missing (its requirements, [] for none)`);
      continue;
    }
    if (!Array.isArray(spec.requires)) {
      problems.push(`\`${at}.requires\`: must be a list of requirements (${REQUIREMENT_FORMS.join(', ')})`);
      continue;
    }
    const requires = spec.requires.map((r, i) => requirementOf(r, `${at}.requires[${i}]`, known, problems));
    if (ok && requires.every(Boolean)) natures[name] = { requires };
  }
  return natures;
}

/**
 * The severities of an evaluation, how grave a finding is: `error`, what the project publishes is
 * wrong for its natures (a fault of their declaration, or a requirement not met at the status
 * published — the build's `nature-unmet-blocking`); `warning`, the rest. Neither fails the upstream
 * check, which says each as a warning, nor leaves a product out of the build.
 */
export const NATURE_SEVERITIES = /** @type {const} */ (['error', 'warning']);

/**
 * The reasons of an evaluation, and their severity (NATURE_SEVERITIES):
 *   declaration  the sheet's declaration of its natures is wrong — an unknown nature, one listed
 *                twice, `custom` without its label, a label without `custom`: `error`, whatever
 *                the status;
 *   undeclared   no nature declared (`kinds` absent or empty): `warning`, whatever the status;
 *   requirement  a requirement of a nature declared is not met: `error` when the product's status
 *                is the status published, `warning` otherwise (always, without a status published).
 */
export const NATURE_REASONS = /** @type {const} */ (['declaration', 'undeclared', 'requirement']);

/** The product's key of a field of the sheet: an image is carried as its path. */
const productKey = (field) => (Object.hasOwn(IMAGE_FIELDS, field) ? IMAGE_FIELDS[field] : field);

/**
 * Whether `product` (as the snapshot keeps it) meets requirement `req`.
 * @param {any} req
 * @param {any} product
 * @returns {boolean}
 */
export function meetsRequirement(req, product) {
  if ('manual' in req) {
    const tab = product.manual?.tabs?.find((t) => t.id === req.manual);
    return Boolean(tab?.files?.some((f) => typeof f.markdown === 'string' && f.markdown.trim() !== ''));
  }
  if ('field' in req) {
    const v = product[productKey(req.field)];
    return v !== undefined && v !== null;
  }
  if ('repoFile' in req) return typeof product.repoFiles?.[req.repoFile] === 'string';
  if ('anyOf' in req) return req.anyOf.some((r) => meetsRequirement(r, product));
  throw new Error(`zurp-o-matic: no form of requirement in ${JSON.stringify(req)}`);
}

/** What a requirement asks, in a sentence. */
export function describeRequirement(req) {
  if ('manual' in req) return `a file of the manual named \`${req.manual}\` (\`${req.manual}.<lang>.md\`, readable and not empty)`;
  if ('field' in req) return `the field \`${req.field}\` in the sheet`;
  if ('repoFile' in req) return `the file \`${req.repoFile}\` at the root of the repository`;
  return `one of: ${req.anyOf.map(describeRequirement).join('; or ')}`;
}

/**
 * The evaluation of the natures of `product`, a product as the snapshot keeps it (its `slug`,
 * `status`, `kinds`, `custom` and what the requirements read: its manual, its fields, its files of
 * the root): every fault of its declaration, its natures undeclared, and every requirement of a
 * nature it declares that it does not meet — in that order, each
 *   { product, reason, severity, nature, field, requirement, message }
 *   product      its slug;
 *   reason       one of NATURE_REASONS;
 *   severity     `error` or `warning` (NATURE_SEVERITIES), by its reason and the status;
 *   nature       the nature it is about, or null;
 *   field        the field of the sheet it is about (`kinds`, `custom`), or null;
 *   requirement  the requirement not met (REQUIREMENT_FORMS), or null;
 *   message      the sentence that says it, alone.
 * Pure: it reads nothing but its arguments, and changes none of them.
 * @param {{ slug: string, status: string, kinds?: string[], custom?: string } & Record<string, any>} product
 * @param {Record<string, { requires: any[] }>} natures the natures resolved (the configuration's
 *   `natures`, naturesOf)
 * @param {string | null} releasedStatus the status published (`readmeKit.releasedStatus` of the
 *   configuration), null when the organisation has none: then no requirement is ever of severity
 *   `error`
 * @returns {Array<{ product: string, reason: string, severity: 'error' | 'warning', nature: string | null, field: string | null, requirement: any, message: string }>}
 */
export function evaluateNatures(product, natures, releasedStatus) {
  const out = [];
  const say = (reason, severity, { nature = null, field = null, requirement = null }, message) =>
    out.push({ product: product.slug, reason, severity, nature, field, requirement, message });
  const kinds = Array.isArray(product[KINDS_FIELD]) ? product[KINDS_FIELD] : [];
  const label = product[CUSTOM_FIELD];
  const declared = [];
  kinds.forEach((nature, i) => {
    if (!Object.hasOwn(natures, nature)) {
      say('declaration', 'error', { nature, field: KINDS_FIELD }, `field \`${KINDS_FIELD}\`: unknown nature ${JSON.stringify(nature)} (expected one of: ${Object.keys(natures).join(', ')})`);
    } else if (kinds.indexOf(nature) !== i) {
      say('declaration', 'error', { nature, field: KINDS_FIELD }, `field \`${KINDS_FIELD}\`: nature ${JSON.stringify(nature)} listed twice`);
    } else {
      declared.push(nature);
    }
  });
  const custom = kinds.includes(CUSTOM_NATURE);
  const labelled = typeof label === 'string' && label.trim() !== '';
  if (custom && !labelled) {
    say('declaration', 'error', { nature: CUSTOM_NATURE, field: CUSTOM_FIELD }, `field \`${CUSTOM_FIELD}\`: \`${KINDS_FIELD}\` holds ${CUSTOM_NATURE}, and the sheet has no label for it (\`${CUSTOM_FIELD}: <what it is>\`)`);
  }
  if (!custom && label !== undefined && label !== null) {
    say('declaration', 'error', { nature: CUSTOM_NATURE, field: CUSTOM_FIELD }, `field \`${CUSTOM_FIELD}\`: the label ${JSON.stringify(label)} is written, and \`${KINDS_FIELD}\` does not hold ${CUSTOM_NATURE}`);
  }
  if (!kinds.length) say('undeclared', 'warning', { field: KINDS_FIELD }, `field \`${KINDS_FIELD}\`: no nature declared`);
  const severity = releasedStatus !== null && releasedStatus !== undefined && product.status === releasedStatus ? 'error' : 'warning';
  for (const nature of declared) {
    for (const requirement of natures[nature].requires) {
      if (!meetsRequirement(requirement, product)) say('requirement', severity, { nature, requirement }, `nature ${nature}: requires ${describeRequirement(requirement)}`);
    }
  }
  return out;
}

/**
 * Where a requirement is looked for in a member repository: the file of the manual, the sheet (a
 * field), the file of the root — each place of an `anyOf`, joined by « or ».
 * @param {any} req
 * @param {{ sheet: string, manual: string }} members the paths of a member repository (`members` of
 *   the configuration, ../config.mjs: the sheet's and the manual's, from the repository's root)
 */
export function requirementPlace(req, members) {
  if ('manual' in req) return `${members.manual}/${req.manual}.<lang>.md`;
  if ('field' in req) return members.sheet;
  if ('repoFile' in req) return req.repoFile;
  return req.anyOf.map((r) => requirementPlace(r, members)).join(' or ');
}

/**
 * Where a finding of evaluateNatures is in a member repository: the place of its requirement
 * (requirementPlace), the sheet for the others. The check of a member and the build say a finding
 * of `repo` as `repository <repo> (<its place>): <its message>`, the same words.
 * @param {{ reason: string, requirement: any }} finding
 * @param {{ sheet: string, manual: string }} members
 */
export const findingPlace = (finding, members) => (finding.reason === 'requirement' ? requirementPlace(finding.requirement, members) : members.sheet);
