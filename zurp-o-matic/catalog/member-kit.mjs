// What each published member keeps of the README kit, and how far it is from it. The kit
// (../readme-kit.mjs) gives every member four things to put in place ONCE and never touch again: the
// header block of its README (readme-kit/repos/<slug>.md), the footer block of its README
// (readme-kit/footer.md), the workflow that signals the site when the member changes
// (readme-kit/<the workflow's name>, written only when the site's repository is known: `siteRepo` of
// ../config.mjs) and the line of its CI that runs the check of the organisation (CHECK_STEP, below).
// Nobody sees a member that never put them in place, or edited them: this module does.
//
// READ AT THE BUILD, CHECKED AFTER THE KIT. The build reads, for each PUBLISHED member (a product of
// the catalog: a repository without a valid sheet is no member), its README.md, its signal workflow
// and its CI (MEMBER_FILES), through the backend it reads everything else with (readRepoFiles of
// read.mjs): three requests of the contents endpoint per member and per build on GitHub, a 404 is
// « absent ». Nothing else of the member is read for this. The loader keeps them BESIDE the snapshot,
// in MEMBER_FILES_NAME, never in it: the snapshot is published in the repository of the organisation
// README, the members' READMEs have no business there, and its contract does not change. The kit,
// which renders the reference blocks and the reference workflow with the organisation's templates,
// then compares (memberKitProblems): a member out of step is a problem of kind `member-kit`
// (problems.mjs), a NOTICE — it leaves nothing out of the publication and never fails the build, the
// strict mode included: a member's README is not the catalog's. The notices go to the kit's log and,
// on GitHub Actions, to the job summary of the build job (report.mjs, memberKitReport), and to the
// end of the build's report, which the deployment publishes (report.mjs, withMemberKitReport).
//
// COMPARED AS IS. The kit says « pasted as is, never edited »: a difference is a gap, even in a
// comment, even in the line endings. A workflow is compared whole with the reference. A block of
// the README must appear in it whole (the rendered block, without its leading and trailing
// whitespace); when it does not, the block is « edited » if the README holds its first or its last line
// (its opening or its closing comment, in the engine's and Astronomics' templates), « absent »
// otherwise. An organisation that wants its workflow translated or adapted replaces the template
// (`signal-workflow.md` in its folder of templates): its own is then the reference.
//
// THE CHECK IN THE CI OF A MEMBER (the human's decision of 2026-11-30: the check is fetched at each
// CI, never copied into a member). The kit publishes the check of a member (member-check/, bundled
// into one file) and the organisation's configuration, as is, in CHECK_DIR of the repository of the
// organisation README, and gives the line of CI that runs them (checkLine): the same for every
// member, the organisation's address in it, nothing of a member. At each run it fetches both from
// raw.githubusercontent.com — never the API, whose 60 anonymous requests per hour an address shares
// — and runs the check on the repository, exiting as the check does; when they cannot be fetched,
// it warns that no check ran and passes. raw keeps a file in its cache for 300 s: a change of the
// rules reaches the CI of the members within 5 minutes. The member pastes the line ONCE in its CI,
// MEMBER_CI (the CI of a project of the fleet); the build says a member whose CI does not hold it —
// the line anywhere in the file, as written (a `run:` of one line or a line of a `run: |` block).
//
// THE SAME GAPS, SAID UPSTREAM. The check of a member (../member-check/check.mjs) runs
// memberKitProblems too, on the files of the repository it checks (readMemberFiles, the same three)
// and the kit as published (kitSource: the blocks and the workflow read where the deployment copies
// them; the line computed, as the kit computes it): its warnings are these notices, word for word —
// one text, never two that could drift. The line of CI does not change for it: the check finds the
// kit's address in the organisation's configuration it is given.
//
// THE ENGINE NEVER WRITES IN A MEMBER. It reads, it says; the human fixes the member.

import { CONFIG_FILE } from '../config.mjs';
import { readRepoFiles } from './read.mjs';
import { problem } from './problems.mjs';

/** The README of a member repository, at its root. */
export const README = 'README.md';
/**
 * The workflow of a member repository that signals the site, where the members of both
 * organisations of the engine already keep it (.github/workflows/deploy.yml of the site names it).
 */
export const SIGNAL_WORKFLOW = '.github/workflows/zurp-site.yml';
/** The event the signal sends to the site's repository (`repository_dispatch` of its deployment). */
export const SIGNAL_EVENT = 'zurp-catalog';
/** The organisation secret the signal sends it with: a token allowed to dispatch on the site's repository. */
export const SIGNAL_SECRET = 'ZURP_SITE_DISPATCH';
/**
 * The CI of a member repository, where the build looks for the line of the check: the file of the CI
 * of a project of the fleet, whose steps are `run:` lines.
 */
export const MEMBER_CI = '.gitea/workflows/ci.yml';
/** The files of a member the build reads for the kit, and nothing else: three requests per member. */
export const MEMBER_FILES = Object.freeze([README, SIGNAL_WORKFLOW, MEMBER_CI]);
/** Where the loader keeps them, beside the snapshot (.zurp-catalog/): never published. */
export const MEMBER_FILES_NAME = 'member-files.json';

/**
 * The files of a member's root GitHub detects its licence in — the software licence of a product,
 * as the list of the organisation's repositories gives it (source.mjs, repoLicense): the engine never
 * reads them, GitHub does —, as patterns of the `paths` of a workflow of GitHub Actions: LICENSE or
 * LICENCE, UNLICENSE, COPYING, with or without an extension or a suffix (`LICENSE.md`,
 * `LICENSE-MIT`), each in capitals or with only its first letter a capital, or none — GitHub
 * detects the name whatever its case, and a pattern of `paths` is written in each case so that it
 * matches them whether or not GitHub compares paths to the case. `*` never crosses a `/`: the root
 * only.
 */
export const LICENSE_PATHS = Object.freeze(['LICEN[CS]E*', '[Ll]icen[cs]e*', 'UNLICENSE*', '[Uu]nlicense*', 'COPYING*', '[Cc]opying*']);

/**
 * What a push to `main` of a member must touch to signal the site: every file the engine reads of
 * it, as patterns of the `paths` of a workflow of GitHub Actions — its assets folder, everything in
 * it (its sheet, its poster, its manual: `members` of the configuration), the files of its root the
 * organisation reads (`repoFiles`), the files its licence is detected in (LICENSE_PATHS), and the
 * files of the kit the build reads (MEMBER_FILES: its README, the signal workflow itself, its CI) —
 * each once, in that order. The signal workflow lists them as is, and the guide of the kit says them.
 * @param {{ members: { assets: string }, repoFiles: string[] }} config
 * @returns {string[]}
 */
export const watchedPaths = (config) => [...new Set([`${config.members.assets}/**`, ...config.repoFiles, ...LICENSE_PATHS, ...MEMBER_FILES])];

/** The folder of the kit in the repository of the organisation README, where the deployment copies it. */
export const KIT_FOLDER = 'readme-kit';
/** The footer block of every member's README, in the kit. */
export const KIT_FOOTER = `${KIT_FOLDER}/footer.md`;
/** The signal workflow a member copies, in the kit, under its name (written only when the site's repository is known). */
export const KIT_SIGNAL = `${KIT_FOLDER}/${SIGNAL_WORKFLOW.split('/').pop()}`;
/**
 * The header block of the README of the member whose product is `slug`, in the kit.
 * @param {string} slug
 */
export const kitHeader = (slug) => `${KIT_FOLDER}/repos/${slug}.md`;

/** Where the kit publishes the check of a member and the configuration it reads: a folder of the kit, so of the repository of the organisation README. */
export const CHECK_DIR = `${KIT_FOLDER}/check`;
/** The check of a member, the one file member-check/bundle.mjs makes of it, in CHECK_DIR. */
export const CHECK_SCRIPT = 'member-check.mjs';
/** The organisation's configuration, its file as is, in CHECK_DIR: the check reads it (`--config`). */
export const CHECK_CONFIG = CONFIG_FILE;
/** The step of CI the kit gives every member, the line of the check in it. */
export const CHECK_STEP = `${KIT_FOLDER}/member-check.yml`;
/** Where the line fetches them: GitHub's raw files, never its API. */
export const RAW_HOST = 'https://raw.githubusercontent.com';

/**
 * The root of the repository of the organisation README (`owner/name`), on its default branch, as
 * GitHub's raw files serve it: the kit is under it (KIT_FOLDER), each file at its path in the kit.
 * The check of a member reads there the blocks and the workflow it compares a member with.
 * @param {string} orgReadmeRepo
 */
export const kitSource = (orgReadmeRepo) => `${RAW_HOST}/${orgReadmeRepo}/HEAD/`;

/**
 * The address the line of the check fetches from: CHECK_DIR of the repository of the organisation
 * README (`owner/name`), on its default branch, where the site's deployment publishes the kit.
 * @param {string} orgReadmeRepo
 */
export const checkSource = (orgReadmeRepo) => `${kitSource(orgReadmeRepo)}${CHECK_DIR}/`;

/**
 * The line of CI that runs the check of the organisation on the repository it is run in, its
 * `source` filled (checkSource): one shell command, node alone — the runner of a member has node,
 * not always curl. It fetches the check and the configuration, each in 60 s at most; then runs the
 * check on the current folder, the repository's name from GITHUB_REPOSITORY when the CI gives it
 * (else the check takes the folder's), the check's log as it writes it, and exits as the check does
 * (1 on its red, 0 otherwise; 2 for a configuration refused). When either file cannot be fetched (no
 * network, an HTTP error, too slow), it prints a warning that NO CHECK RAN, saying why, as a
 * `::warning::` annotation, and exits 0. It holds no `: ` and no ` #`: it reads the same as a plain
 * YAML scalar (`run: <line>`) and in a block (`run: |`).
 * @param {string} source
 * @returns {string}
 */
export function checkLine(source) {
  if (!/^https?:\/\/[A-Za-z0-9._~:/-]+\/$/.test(source)) throw new Error(`member kit: ${JSON.stringify(source)} is not the address of a folder the line can fetch from`);
  const q = JSON.stringify;
  const program = [
    'import{mkdtempSync as m,writeFileSync as w}from"node:fs";import{tmpdir as t}from"node:os";import{join as j}from"node:path";import{spawnSync as s}from"node:child_process";',
    `const u=${q(source)},f=[${q(CHECK_SCRIPT)},${q(CHECK_CONFIG)}],d=m(j(t(),"member-check-"));`,
    'try{for(const n of f){const r=await fetch(u+n,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error("HTTP "+r.status+" for "+u+n);w(j(d,n),Buffer.from(await r.arrayBuffer()))}}',
    'catch(e){console.log("::warning title=zurp-o-matic::NO CHECK RAN - the check of the organisation could not be fetched from "+u+" ("+(e.cause?.code??e.cause?.message??e.message)+") - this step passes without it");process.exit(0)}',
    'const g=process.env.GITHUB_REPOSITORY;',
    'process.exit(s(process.execPath,[j(d,f[0]),"--config",j(d,f[1]),...(g?["--repo",g.split("/").pop()]:[])],{stdio:"inherit"}).status??1)',
  ].join('');
  return `node --input-type=module -e '${program}'`;
}

/**
 * Whether the CI of a member, `text`, holds the line of the check: anywhere in it, as written.
 * @param {string} text
 * @param {string} line
 */
export const holdsCheckLine = (text, line) => text.includes(line);

/** The name of a product's repository: the last segment of its URL (`repo`). */
const repoName = (product) => String(product.repo).replace(/\/+$/, '').split('/').pop();

/**
 * The files of the kit of every published member, as the backend reads them: each its text (UTF-8,
 * as written) or null when absent. A failed read (anything but a 404) throws, like every read.
 * @param {{ readFile(repo: string, path: string): Promise<Buffer | null> }} backend
 * @param {Array<{ slug: string, repo: string }>} products the products of the catalog
 * @returns {Promise<{ paths: string[], members: Array<{ slug: string, repo: string, files: Record<string, string | null> }> }>}
 */
export async function readMemberFiles(backend, products) {
  const members = [];
  for (const p of products) {
    const repo = repoName(p);
    members.push({ slug: p.slug, repo, files: await readRepoFiles(backend, repo, MEMBER_FILES) });
  }
  return { paths: [...MEMBER_FILES], members };
}

/**
 * The files of the members as the loader kept them (`text`: the content of MEMBER_FILES_NAME).
 * Throws when they are not of this module's shape — never read askew.
 * @param {string} text
 * @param {string} file for the message
 */
export function parseMemberFiles(text, file) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`${file}: unreadable JSON (${String(e?.message ?? e).split('\n')[0]}) — rebuild the site`);
  }
  const ok =
    data !== null &&
    typeof data === 'object' &&
    Array.isArray(data.paths) &&
    data.paths.length === MEMBER_FILES.length &&
    MEMBER_FILES.every((p, i) => data.paths[i] === p) &&
    Array.isArray(data.members) &&
    data.members.every(
      (m) =>
        m !== null &&
        typeof m === 'object' &&
        typeof m.slug === 'string' &&
        typeof m.repo === 'string' &&
        m.files !== null &&
        typeof m.files === 'object' &&
        MEMBER_FILES.every((p) => Object.hasOwn(m.files, p) && (m.files[p] === null || typeof m.files[p] === 'string')),
    );
  if (!ok) throw new Error(`${file}: not the files of the members this engine reads (${MEMBER_FILES.join(', ')}) — rebuild the site`);
  return data;
}

/**
 * Where block `block` (the kit's, rendered) stands in `readme`: `same` (in it whole), `edited` (its
 * first or its last line is in it, not the whole block) or `absent`.
 * @param {string} readme
 * @param {string} block
 * @returns {'same' | 'edited' | 'absent'}
 */
export function blockState(readme, block) {
  const whole = block.trim();
  if (readme.includes(whole)) return 'same';
  const lines = whole.split('\n').map((l) => l.trim()).filter(Boolean);
  const held = new Set(readme.split('\n').map((l) => l.trim()));
  return lines.length && (held.has(lines[0]) || held.has(lines.at(-1))) ? 'edited' : 'absent';
}

/**
 * The notices of the members out of step with the kit (`member-kit`, problems.mjs), member by member
 * in the order given: its signal workflow (when there is a reference: null when the site's
 * repository is unknown, no workflow is checked), the line of the check in its CI (when there is
 * one: `check`, the step of the kit and its line), then the header and the footer blocks of its README.
 * @param {Array<{ slug: string, repo: string, files: Record<string, string | null> }>} members
 * @param {{
 *   header: (slug: string) => { file: string, text: string } | null,
 *   footer: { file: string, text: string },
 *   workflow: { file: string, text: string } | null,
 *   check?: { file: string, line: string } | null,
 * }} kit the kit's files: each its name in the kit and its text
 */
export function memberKitProblems(members, { header, footer, workflow, check = null }) {
  const out = [];
  for (const m of members) {
    const where = `repository ${m.repo}`;
    if (workflow) {
      const text = m.files[SIGNAL_WORKFLOW];
      if (text === null) {
        out.push(
          problem('member-kit', {
            repo: m.repo,
            file: SIGNAL_WORKFLOW,
            message: `${where}: no ${SIGNAL_WORKFLOW} — the site is not signalled when the repository changes; copy ${workflow.file} of the README kit there, as is`,
          }),
        );
      } else if (text !== workflow.text) {
        out.push(
          problem('member-kit', {
            repo: m.repo,
            file: SIGNAL_WORKFLOW,
            message: `${where}: ${SIGNAL_WORKFLOW} differs from ${workflow.file} of the README kit — copy it again, as is`,
          }),
        );
      }
    }
    if (check) {
      const ci = m.files[MEMBER_CI];
      if (ci === null || ci === undefined) {
        out.push(
          problem('member-kit', {
            repo: m.repo,
            file: MEMBER_CI,
            message: `${where}: no ${MEMBER_CI} — the check of the organisation does not run in its CI; paste the line of ${check.file} of the README kit in it, once, as is`,
          }),
        );
      } else if (!holdsCheckLine(ci, check.line)) {
        out.push(
          problem('member-kit', {
            repo: m.repo,
            file: MEMBER_CI,
            message: `${where}: ${MEMBER_CI} does not hold the line of the check of the organisation — paste the line of ${check.file} of the README kit in it, once, as is`,
          }),
        );
      }
    }
    const readme = m.files[README];
    for (const [name, block] of [['header', header(m.slug)], ['footer', footer]]) {
      if (!block) continue;
      const state = readme === null ? 'no-readme' : blockState(readme, block.text);
      if (state === 'same') continue;
      const message =
        state === 'no-readme'
          ? `${where}: no ${README} — its ${name} block (${block.file} of the README kit) is not pasted`
          : state === 'absent'
            ? `${where}, ${README}: no ${name} block — paste ${block.file} of the README kit once, as is`
            : `${where}, ${README}: its ${name} block differs from ${block.file} of the README kit — paste it again, as is`;
      out.push(problem('member-kit', { repo: m.repo, file: README, field: name, message }));
    }
  }
  return out;
}
