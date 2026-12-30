// The organisation's configuration of the engine: zurp-o-matic.yml, at the site's root, beside the
// engine's folder. It holds every value of the organisation the engine uses — its name, the site's
// URL, the repository of its README, where its members keep their sheet, their assets and their
// manual, the vocabulary of its catalog (sections, statuses, manual tabs: its baseline — a sheet
// out of them is published as written and said, never rewritten; one that writes a section or a
// status in another case is in them: catalog/schema.mjs), the fields of a sheet
// that are its own (`sheetFields`, beside the engine's: catalog/fields.mjs), the one of them the
// organisation README shows under the name of each project (`projectSummary`), the files attached to a
// release it reads (`artifacts`: kinds by a pattern of their name, downloaded or linked, and the
// kinds that select a release: catalog/artifacts.mjs), the files at the root of a member repository
// it reads (`repoFiles`), what the natures of a project require — the engine's natures require
// nothing — and the natures it adds (`natures`: catalog/natures.mjs; when not written, the engine's
// natures, none requiring anything), the slugs its site reserves, the files of the site the engine reads — the
// module of its site that interprets what was read among them (`files.interpretation`,
// catalog/interpretation.mjs) —, and whether a problem of what the build read fails the build
// (`strict`; false when not written): the comparison with the deployment before, and a notice of the
// interpretation, are only reported (STRICT_KINDS of catalog/problems.mjs). The engine writes none of these values
// itself: they come from here, and a function of the engine that needs one is given the
// configuration. It writes no route of the site: the site renders what the engine delivers.
//
// WHY A FILE OF ITS OWN, OUTSIDE THE ENGINE'S FOLDER. The engine is updated by replacing its
// folder; the organisation's configuration must survive that. And the engine reads nothing of the
// site that this file does not name (`files`): the site's own modules, astro.config.mjs and its
// content/ are none of its business.
//
// THE SITE'S REPOSITORY (`siteRepo`, owner/name, optional): where each member's signal workflow
// sends its event when the member changes (the README kit writes that workflow,
// catalog/member-kit.mjs). Left out, it is deduced when the site is the organisation's GitHub Pages
// site (`site` https://<org>.github.io: the repository <org>/<org>.github.io); for a site served
// elsewhere, without it, the kit writes no signal workflow and says so — it never guesses one.
//
// WHAT THE KIT COSTS AT EACH BUILD. Besides the catalog, the build reads two files of each published
// member, its README.md and its signal workflow (.github/workflows/zurp-site.yml), and looks for the
// line of the check in its workflows, for the README kit to check them (catalog/member-kit.mjs): on
// GitHub, THREE requests of the contents endpoint more per member and per build when the line is in
// the kit's workflow (.github/workflows/zurp-check.yml), FOUR when it is in .gitea/workflows/ci.yml;
// otherwise four, plus one per folder of workflows listed and one per other workflow read, up to the
// one that holds it — out of the 1,000 per hour of the build's token (.github/workflows/deploy.yml).
// Whatever the configuration: no key turns it off. The line of the check, in a member's CI, costs the API
// nothing: it fetches from raw.githubusercontent.com.
//
// A malformed configuration is refused with every problem named by its key: it is the
// organisation's file, edited by hand.
//
// Usage from a workflow: `node zurp-o-matic/config.mjs <value>` prints one value — `org`, `site`,
// `org-readme-repo` (owner/name) — on stdout.
//
// Every key, its meaning, whether it is required and its default: setup/README.md (§ 11), the setup
// of the engine in an organisation, beside its reference deployment (setup/deploy.yml).

import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELD_TYPES, engineField, withoutCase } from './catalog/fields.mjs';
import { naturesOf } from './catalog/natures.mjs';
import { notInstalled } from './packages.mjs';

const { default: yaml } = await import('js-yaml').catch(notInstalled('js-yaml'));

/** The name of the configuration file, at the site's root. */
export const CONFIG_FILE = 'zurp-o-matic.yml';

/** The site's root: the folder that holds the engine's folder (and the configuration). */
export const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The keys the configuration accepts, by section (`''`, the top of the file; then each mapping of
 * it): a key out of these is refused. Every one is described in setup/README.md (§ 11).
 */
export const KEYS = {
  '': ['org', 'site', 'siteRepo', 'reservedSlugs', 'orgReadmeRepo', 'strict', 'members', 'vocabulary', 'readmeKit', 'sheetFields', 'projectSummary', 'artifacts', 'repoFiles', 'natures', 'files'],
  members: ['assets', 'sheet', 'manual'],
  vocabulary: ['sections', 'statuses', 'manualTabs'],
  readmeKit: ['releasedStatus', 'futureSection'],
  artifacts: ['kinds', 'select'],
  files: ['simulator', 'readmeKitTemplates', 'readmeKitSiteTexts', 'readmeKitSections', 'readmeKitPitch', 'dist', 'interpretation'],
};
/**
 * The keys that may be left out, and their value then: not strict; the site's repository deduced
 * from the site's URL, or unknown (`siteRepo`, siteRepoOf); no field of a sheet under the name of a
 * project in the organisation README (`projectSummary`); no file attached to a release
 * read, no file of a member's root read; the engine's natures only, none requiring anything
 * (`natures`: null here, the engine's DEFAULT_NATURES resolved by naturesOf); no interpretation of the organisation (its site renders
 * what the engine delivers, and reports nothing of its own); no grouping of the organisation README
 * of its own (`readmeKit`, either of its keys); none of its files for the README kit (`readmeKit*`
 * of `files`: the kit is the engine's own, readme-kit.mjs). A key of KEYS that is not here is
 * required in its section.
 */
export const DEFAULTS = {
  '': { strict: false, siteRepo: null, projectSummary: null, artifacts: { kinds: {}, select: [] }, repoFiles: [], natures: null, readmeKit: null },
  readmeKit: { releasedStatus: null, futureSection: null },
  files: { interpretation: null, readmeKitTemplates: null, readmeKitSiteTexts: null, readmeKitSections: null, readmeKitPitch: null },
};
/** How the engine gets the files of a kind of artifact: their bytes downloaded, or their URL only. */
export const ARTIFACT_FETCH = /** @type {const} */ (['download', 'link']);

const isMapping = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
/** One name of a path: no separator, not `.` or `..`. */
const isName = (v) => isText(v) && v === v.trim() && !/[/\\]/.test(v) && v !== '.' && v !== '..';
/** An identifier: a tab of the manual (a file name, an anchor), a kind of artifact. */
const ID = /^[a-z][a-z0-9_-]*$/;
/** The name of a field of a sheet: a JavaScript identifier in camel case (`basedOn`). */
const FIELD = /^[a-z][A-Za-z0-9]*$/;
/** A repository of GitHub, owner/name. */
const REPO = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/;
/** A product's slug: its repository's name in lower case, when it can be a page of the site. */
export const SLUG = /^[a-z0-9][a-z0-9_-]*$/;

/**
 * The declaration of a field of the organisation (`sheetFields.<name>`, or the `items` of a list),
 * checked: { type, optional, pattern?, means?, items? }. Its types are FIELD_TYPES
 * (catalog/fields.mjs): text, number, list, and opaque — any value of the sheet, passed on as
 * written and checked by the organisation's interpretation, not here. Its problems are pushed on
 * `problems`.
 * @param {unknown} spec
 * @param {string} at its key, for the messages
 * @param {string[]} problems
 * @param {boolean} [item] a list's `items`: no `optional`
 */
function fieldSpec(spec, at, problems, item = false) {
  const types = Object.keys(FIELD_TYPES);
  if (!isMapping(spec)) {
    problems.push(`\`${at}\`: must be a mapping (type: ${types.join(' | ')})`);
    return null;
  }
  if (!types.includes(spec.type)) {
    problems.push(`\`${at}.type\`: ${JSON.stringify(spec.type ?? null)} is not one of ${types.join(', ')}`);
    return null;
  }
  if (item && spec.type === 'opaque') {
    problems.push(`\`${at}.type\`: an opaque value is passed on whole, never as the items of a list — declare the list itself opaque`);
    return null;
  }
  const allowed = ['type', ...(item ? [] : ['optional']), ...FIELD_TYPES[spec.type]];
  for (const k of Object.keys(spec)) if (!allowed.includes(k)) problems.push(`\`${at}.${k}\`: unknown key for a${/^[aeiou]/.test(spec.type) ? 'n' : ''} ${spec.type} (expected one of: ${allowed.join(', ')})`);
  const out = { type: spec.type, optional: false };
  if ('optional' in spec && !item) {
    if (typeof spec.optional !== 'boolean') problems.push(`\`${at}.optional\`: must be true or false`);
    else out.optional = spec.optional;
  }
  if (spec.type === 'text') {
    if ('pattern' in spec) {
      try {
        if (!isText(spec.pattern)) throw new Error('empty');
        new RegExp(spec.pattern);
        out.pattern = spec.pattern;
      } catch {
        problems.push(`\`${at}.pattern\`: ${JSON.stringify(spec.pattern)} is not a regular expression`);
      }
    }
    if ('means' in spec) {
      if (!isText(spec.means)) problems.push(`\`${at}.means\`: must be a non-empty text`);
      else out.means = spec.means.trim();
    }
  }
  if (spec.type === 'list') {
    if (!('items' in spec)) problems.push(`\`${at}.items\`: missing (the type of each item)`);
    else out.items = fieldSpec(spec.items, `${at}.items`, problems, true);
  }
  return out;
}

/**
 * The organisation's fields of a sheet (`sheetFields`), checked, in their order: none may be one of
 * the engine's (catalog/fields.mjs). Its problems are pushed on `problems`.
 * @param {unknown} raw
 * @param {string[]} problems
 */
function sheetFieldsOf(raw, problems) {
  if (!isMapping(raw)) {
    problems.push('`sheetFields`: must be a mapping of field names to their declaration ({} when the organisation has no field of its own)');
    return {};
  }
  const fields = {};
  for (const [name, spec] of Object.entries(raw)) {
    const at = `sheetFields.${name}`;
    if (!FIELD.test(name)) {
      problems.push(`\`${at}\`: not a field name (a letter in lower case, then letters and digits)`);
      continue;
    }
    const why = engineField(name);
    if (why) {
      problems.push(`\`${at}\`: ${why}`);
      continue;
    }
    const field = fieldSpec(spec, at, problems);
    if (field) fields[name] = field;
  }
  return fields;
}

/**
 * The field of a sheet the organisation README shows under the name of each project
 * (`projectSummary`), checked: a field of `sheetFields`, of type text. One whose declaration is
 * refused is said by that declaration only. Its problems are pushed on `problems`.
 * @param {unknown} name
 * @param {unknown} declared `sheetFields`, as written
 * @param {Record<string, { type: string }>} fields those of it that are sound (sheetFieldsOf)
 * @param {string[]} problems
 */
function projectSummaryOf(name, declared, fields, problems) {
  if (typeof name !== 'string' || !isMapping(declared) || !Object.hasOwn(declared, name)) {
    problems.push(`\`projectSummary\`: ${JSON.stringify(name ?? null)} is not a field of \`sheetFields\` (${Object.keys(fields).join(', ') || 'none declared'})`);
  } else if (Object.hasOwn(fields, name) && fields[name].type !== 'text') {
    problems.push(`\`projectSummary\`: ${JSON.stringify(name)} is a field of type ${fields[name].type} in \`sheetFields\`, not a text`);
  }
  return name;
}

/**
 * The kinds of artifact of the organisation (`artifacts`), checked: each kind an identifier, with
 * `match`, the name of a file attached to a release where `*` stands for one character or more (the
 * name has no `/`: a release's files have none), and `fetch`, `download` (the engine downloads its
 * bytes, delivered by their SHA-256) or `link` (the engine gives its URL only); `select`, the kinds
 * of which a release must carry a file to be the one read (catalog/artifacts.mjs), at least one when
 * there is a kind. Its problems are pushed on `problems`.
 * @param {unknown} raw
 * @param {string[]} problems
 * @returns {{ kinds: Record<string, { match: string, fetch: 'download' | 'link' }>, select: string[] }}
 */
function artifactsOf(raw, problems) {
  if (!isMapping(raw)) {
    problems.push(`\`artifacts\`: must be a mapping of ${KEYS.artifacts.join(', ')}`);
    return { kinds: {}, select: [] };
  }
  for (const k of Object.keys(raw)) if (!KEYS.artifacts.includes(k)) problems.push(`\`artifacts.${k}\`: unknown key (expected one of: ${KEYS.artifacts.join(', ')})`);
  for (const k of KEYS.artifacts) if (!(k in raw)) problems.push(`\`artifacts.${k}\`: missing`);
  const kinds = {};
  if ('kinds' in raw) {
    if (!isMapping(raw.kinds)) problems.push('`artifacts.kinds`: must be a mapping of kinds of artifact to their declaration (match, fetch)');
    else {
      for (const [id, spec] of Object.entries(raw.kinds)) {
        const at = `artifacts.kinds.${id}`;
        if (!ID.test(id)) {
          problems.push(`\`${at}\`: not an identifier (lower case letters, digits, - and _, starting with a letter)`);
          continue;
        }
        if (!isMapping(spec)) {
          problems.push(`\`${at}\`: must be a mapping (match, fetch)`);
          continue;
        }
        let ok = true;
        for (const k of Object.keys(spec)) {
          if (!['match', 'fetch'].includes(k)) {
            problems.push(`\`${at}.${k}\`: unknown key (expected one of: match, fetch)`);
            ok = false;
          }
        }
        if (!('match' in spec)) {
          problems.push(`\`${at}.match\`: missing`);
          ok = false;
        } else if (!(isText(spec.match) && spec.match === spec.match.trim() && !/[/\\]/.test(spec.match))) {
          problems.push(`\`${at}.match\`: ${JSON.stringify(spec.match ?? null)} is not the name of a file attached to a release (no /; \`*\` for one character or more)`);
          ok = false;
        }
        if (!('fetch' in spec)) {
          problems.push(`\`${at}.fetch\`: missing`);
          ok = false;
        } else if (!ARTIFACT_FETCH.includes(spec.fetch)) {
          problems.push(`\`${at}.fetch\`: ${JSON.stringify(spec.fetch ?? null)} is not one of ${ARTIFACT_FETCH.join(', ')}`);
          ok = false;
        }
        if (ok) kinds[id] = { match: spec.match, fetch: spec.fetch };
      }
    }
  }
  const select = [];
  if ('select' in raw) {
    const list = raw.select;
    if (!Array.isArray(list)) problems.push('`artifacts.select`: must be a list of kinds of `artifacts.kinds`');
    else {
      list.forEach((id, i) => {
        if (typeof id !== 'string' || !Object.hasOwn(raw.kinds ?? {}, id)) problems.push(`\`artifacts.select[${i}]\`: ${JSON.stringify(id ?? null)} is not a kind of \`artifacts.kinds\``);
        else if (list.indexOf(id) !== i) problems.push(`\`artifacts.select[${i}]\`: ${JSON.stringify(id)} is listed twice`);
        else select.push(id);
      });
      if (isMapping(raw.kinds) && Object.keys(raw.kinds).length && !list.length) problems.push('`artifacts.select`: must name at least one kind (no release would ever be read)');
    }
  }
  return { kinds, select };
}

/**
 * The files at the root of a member repository the organisation reads (`repoFiles`), checked: a
 * list of paths relative to that root, each once. Its problems are pushed on `problems`.
 * @param {unknown} raw
 * @param {string[]} problems
 */
function repoFilesOf(raw, problems) {
  if (!Array.isArray(raw)) {
    problems.push('`repoFiles`: must be a list of paths of a member repository ([] when the organisation reads none)');
    return [];
  }
  const out = [];
  raw.forEach((path, i) => {
    const ok = isText(path) && path === path.trim() && !path.startsWith('/') && !path.includes('\\') && !path.split('/').some((s) => s === '' || s === '.' || s === '..');
    if (!ok) problems.push(`\`repoFiles[${i}]\`: ${JSON.stringify(path ?? null)} is not a path relative to the root of a member repository (no leading /, no . or ..)`);
    else if (raw.indexOf(path) !== i) problems.push(`\`repoFiles[${i}]\`: ${JSON.stringify(path)} is listed twice`);
    else out.push(path);
  });
  return out;
}

/**
 * The repository of the site, the target of the members' signal: the one the configuration declares
 * (`siteRepo`); else, when the site is the organisation's GitHub Pages site, the repository GitHub
 * serves it from (its rule: the repository named after its host, <org>.github.io); else null —
 * unknown, never guessed.
 * @param {string | null} declared
 * @param {string} org
 * @param {string | null} site the site's URL, without a trailing slash
 */
function siteRepoOf(declared, org, site) {
  if (declared !== null) return declared;
  const host = String(site).replace(/^https?:\/\//, '');
  return host.toLowerCase() === `${String(org).toLowerCase()}.github.io` ? `${org}/${host}` : null;
}

/**
 * The configuration of `raw` (zurp-o-matic.yml, parsed), checked and with its derived values:
 * `members.sheet` and `members.manual` as paths of a member repository, `siteRepo` declared,
 * deduced or null (siteRepoOf), `orgReadmeRepo` as
 * owner/name, `strict` false when not written, `site` without a trailing slash, `sheetFields` with each declaration completed
 * (`optional` false when not written), `projectSummary` null when not written, `artifacts` and
 * `repoFiles` (none when not written),
 * `natures` resolved (the engine's, requiring nothing, each replaced by the organisation's of the
 * same name, then the organisation's own: catalog/natures.mjs),
 * `readmeKit` null when not written (and each of its keys null when not written), every path of
 * `files` absolute (under `root`; `files.interpretation` and the `files.readmeKit*` null when not
 * written).
 * Throws with every problem named by its key.
 * @param {unknown} raw
 * @param {{ root: string, file?: string }} where `root`: the folder the paths of `files` are relative to
 */
export function parseConfig(raw, { root, file = join(root, CONFIG_FILE) }) {
  const problems = [];
  const key = (section, k) => `\`${section ? `${section}.` : ''}${k}\``;
  const mapping = (section, value) => {
    if (!isMapping(value)) {
      problems.push(`${section ? `\`${section}\`` : 'the file'} must be a mapping of ${KEYS[section].join(', ')}`);
      return {};
    }
    for (const k of Object.keys(value)) if (!KEYS[section].includes(k)) problems.push(`${key(section, k)}: unknown key (expected one of: ${KEYS[section].join(', ')})`);
    for (const k of KEYS[section]) if (!(k in value) && !Object.hasOwn(DEFAULTS[section] ?? {}, k)) problems.push(`${key(section, k)}: missing`);
    return value;
  };
  const top = mapping('', raw);
  const members = mapping('members', top.members);
  const vocabulary = mapping('vocabulary', top.vocabulary);
  const readmeKit = 'readmeKit' in top ? mapping('readmeKit', top.readmeKit) : null;
  const files = mapping('files', top.files);
  const sheetFields = 'sheetFields' in top ? sheetFieldsOf(top.sheetFields, problems) : {};
  const projectSummary = 'projectSummary' in top ? projectSummaryOf(top.projectSummary, top.sheetFields, sheetFields, problems) : DEFAULTS[''].projectSummary;
  const artifacts = 'artifacts' in top ? artifactsOf(top.artifacts, problems) : structuredClone(DEFAULTS[''].artifacts);
  const repoFiles = 'repoFiles' in top ? repoFilesOf(top.repoFiles, problems) : [];
  const natures = naturesOf('natures' in top ? top.natures : undefined, { sheetFields, repoFiles }, problems);

  if ('org' in top && !(isText(top.org) && /^[A-Za-z0-9][A-Za-z0-9-]*$/.test(top.org))) problems.push('`org`: not the name of a GitHub organisation');
  let site = null;
  if ('site' in top) {
    try {
      const url = new URL(String(top.site));
      if (url.protocol !== 'https:' || url.search || url.hash) throw new Error();
      site = String(top.site).replace(/\/+$/, '');
    } catch {
      problems.push(`\`site\`: ${JSON.stringify(top.site)} is not an https:// URL`);
    }
  }
  if ('siteRepo' in top && !(isText(top.siteRepo) && REPO.test(top.siteRepo))) {
    problems.push(`\`siteRepo\`: ${JSON.stringify(top.siteRepo ?? null)} is not a repository owner/name (the repository of the site, the target of the members' signal)`);
  }
  if ('orgReadmeRepo' in top && !(isName(top.orgReadmeRepo) && /^[A-Za-z0-9._-]+$/.test(top.orgReadmeRepo))) {
    problems.push('`orgReadmeRepo`: not the name of a repository of the organisation');
  }
  const strict = 'strict' in top ? top.strict : DEFAULTS[''].strict;
  if (typeof strict !== 'boolean') problems.push('`strict`: must be true (a problem of what the build read fails the build; the comparison with the last deployment is only reported) or false (the catalog publishes what it finds, and reports)');
  for (const k of KEYS.members) if (k in members && !isName(members[k])) problems.push(`${key('members', k)}: must be one name (no /, not . or ..)`);
  let reservedSlugs = [];
  if ('reservedSlugs' in top) {
    const list = top.reservedSlugs;
    if (!Array.isArray(list)) problems.push('`reservedSlugs`: must be a list of slugs ([] when the site reserves none)');
    else {
      list.forEach((s, i) => {
        if (typeof s !== 'string' || !SLUG.test(s)) problems.push(`\`reservedSlugs[${i}]\`: ${JSON.stringify(s ?? null)} is not a slug (lower-case letters, digits, - and _)`);
        else if (list.indexOf(s) !== i) problems.push(`\`reservedSlugs[${i}]\`: ${JSON.stringify(s)} is listed twice`);
      });
      reservedSlugs = list;
    }
  }

  // A list of the vocabulary: `what` its entries are, `wrong(entry)` what is wrong with one, or null.
  const entries = (k, what, wrong) => {
    const list = vocabulary[k];
    if (!(k in vocabulary)) return [];
    if (!Array.isArray(list) || !list.length) {
      problems.push(`${key('vocabulary', k)}: must be a non-empty list of ${what}`);
      return [];
    }
    const seen = new Map();
    list.forEach((entry, i) => {
      const say = (text) => problems.push(`\`vocabulary.${k}[${i}]\`: ${JSON.stringify(entry ?? null)} ${text}`);
      const bad = wrong(entry);
      if (bad !== null) return say(bad);
      const first = seen.get(withoutCase(entry));
      if (first === undefined) seen.set(withoutCase(entry), entry);
      else say(first === entry ? 'is listed twice' : `is listed twice, the first time as ${JSON.stringify(first)} (upper and lower case make no difference)`);
    });
    return list;
  };
  // A section or a status is only compared (whatever its case) and titled: any text will do.
  const notText = (v) => (!isText(v) ? 'is not a non-empty text' : v !== v.trim() ? 'starts or ends with a space' : null);
  const notId = (v) => (typeof v !== 'string' || !ID.test(v) ? 'is not an identifier (lower case letters, digits, - and _, starting with a letter)' : null);
  const sections = entries('sections', 'texts', notText);
  const statuses = entries('statuses', 'texts', notText);
  const manualTabs = entries('manualTabs', 'identifiers', notId);
  const oneOf = (k, value, list, listKey) => {
    if (value !== undefined && !list.includes(value)) problems.push(`${k}: ${JSON.stringify(value)} is not one of ${listKey} (${list.join(', ')})`);
  };
  oneOf('`readmeKit.releasedStatus`', readmeKit?.releasedStatus, statuses, '`vocabulary.statuses`');
  oneOf('`readmeKit.futureSection`', readmeKit?.futureSection, sections, '`vocabulary.sections`');
  for (const k of KEYS.files) {
    if (k in files && !(isText(files[k]) && !isAbsolute(files[k]))) problems.push(`${key('files', k)}: must be a path relative to the folder of ${CONFIG_FILE}`);
  }
  const filePath = (k) => (k in files ? resolve(root, files[k]) : DEFAULTS.files[k]);

  if (problems.length) throw new Error(`zurp-o-matic: ${file}: ${problems.join('; ')}`);
  return {
    root,
    file,
    org: top.org,
    site,
    siteRepo: siteRepoOf(top.siteRepo ?? null, top.org, site),
    reservedSlugs: [...reservedSlugs],
    orgReadmeRepo: `${top.org}/${top.orgReadmeRepo}`,
    strict,
    members: {
      assets: members.assets,
      sheet: `${members.assets}/${members.sheet}`,
      manual: `${members.assets}/${members.manual}`,
    },
    vocabulary: {
      sections: [...sections],
      statuses: [...statuses],
      manualTabs: [...manualTabs],
    },
    readmeKit: readmeKit && Object.fromEntries(KEYS.readmeKit.map((k) => [k, k in readmeKit ? readmeKit[k] : DEFAULTS.readmeKit[k]])),
    sheetFields,
    projectSummary,
    artifacts,
    repoFiles,
    natures,
    files: Object.fromEntries(KEYS.files.map((k) => [k, filePath(k)])),
  };
}

/**
 * The configuration of the site at `root` (default: the site holding this engine): its
 * zurp-o-matic.yml, checked. Throws when it is missing or malformed — never a default.
 * @param {string} [root]
 * @param {string} [file] the configuration's file, when it is not `root`'s zurp-o-matic.yml: the
 *   check of a member is given the organisation's (member-check/check.mjs)
 */
export function readConfig(root = siteRoot, file = join(root, CONFIG_FILE)) {
  if (!existsSync(file)) throw new Error(`zurp-o-matic: no configuration at ${file} — the organisation's ${CONFIG_FILE} sits at the site's root`);
  let raw;
  try {
    raw = yaml.load(readFileSync(file, 'utf8'), { filename: file });
  } catch (e) {
    throw new Error(`zurp-o-matic: ${file}: not valid YAML — ${String(e?.message ?? e).split('\n')[0]}`);
  }
  return parseConfig(raw, { root, file });
}

/** The values `node zurp-o-matic/config.mjs <value>` prints. */
const PRINTED = { org: (c) => c.org, site: (c) => c.site, 'org-readme-repo': (c) => c.orgReadmeRepo };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const what = process.argv[2];
  if (!PRINTED[what]) {
    console.error(`usage: node zurp-o-matic/config.mjs <${Object.keys(PRINTED).join(' | ')}>`);
    process.exit(2);
  }
  console.log(PRINTED[what](readConfig()));
}
