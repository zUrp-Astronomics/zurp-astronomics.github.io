// The check of a member: what the engine's build will make of a member repository, said in that
// repository's own CI, before anything is published (the human's decision of 2026-11-30, the
// upstream check). It runs in the member's repository, given the organisation's configuration
// (zurp-o-matic.yml, not in the member's repository), and READS THE REPOSITORY WITH THE ENGINE'S
// OWN CODE: readRepoProducts (../catalog/read.mjs) on a backend of one repository, its folder on
// disk (memberBackend below, through repoTree of ../catalog/source.mjs, as the simulator reads its
// repositories). What passes the check passes the engine — the check never reads a sheet itself.
// Then it evaluates the natures the sheet declares with the engine's evaluateNatures
// (../catalog/natures.mjs), as it is.
//
// WHAT IT SAYS, each line `error: …` (red: the check fails) or `warning: …` (said, the check
// passes), naming the repository, the file or the field, and the reason:
//   - error    what the build would skip the product for (`product-skipped`: its sheet, its slug,
//              its poster), word for word the message of the build;
//   - error    a poster whose extension is not the format of its bytes;
//   - error    a fault of the declaration of its natures (an unknown nature, one listed twice,
//              `custom` without its label, a label without `custom`), whatever its status;
//   - error    a requirement of a nature it declares not met, when its status is the status the
//              organisation publishes (`readmeKit.releasedStatus`) — a warning at any other status,
//              and always without a status published;
//   - warning  no nature declared (`kinds` absent or empty);
//   - warning  what the build would publish without (`manual-left-out`: a file or an image of its
//              manual), and an image of its manual whose extension is not the format of its bytes.
// Its first line says the status the organisation publishes, the project's, and so whether the
// requirements are blocking; a repository without the organisation's sheet is no member: one line,
// and the check passes.
//
// WHAT IT DOES NOT READ, being upstream of a release: the releases (none exists when a commit is
// checked: no `release-ignored`, no artifact), and the organisation's interpretation, a module of
// its site (`files.interpretation`), which never leaves a product out. And the build decodes the
// images with sharp, where the check reads their structure (image.mjs): an AVIF or a WebP lossless
// whose data is corrupt inside an intact envelope passes the check, and is left out by the build.
//
// Run, from a member repository (or with --root), after the organisation's configuration:
//   node <the check> --config <zurp-o-matic.yml> [--root <the repository>] [--repo <its name>]
// <the check> is this module in a site holding the engine (its npm dependencies installed; sharp
// then reads the images, as the build does), or the one file bundle.mjs makes of it, which runs
// with node alone. Exit 0 when nothing is red, 1 when something is, 2 when the configuration is
// absent or refused, or the command is wrong — each said.

import { existsSync, statSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readConfig } from '../config.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { evaluateNatures } from '../catalog/natures.mjs';
import { repoTree } from '../catalog/source.mjs';
import { extensionProblem } from './image.mjs';

/**
 * A backend of the engine (../catalog/source.mjs) holding one repository, `repo`, its tree the
 * folder `root`: no release, no licence detected. `read` keeps every file read, by its path.
 * @param {string} root
 * @param {{ org: string, repo: string }} options
 */
export function memberBackend(root, { org, repo }) {
  const tree = repoTree(root, { describe: 'member', repo });
  const read = new Map();
  return {
    describe: `member repository (${resolve(root)})`,
    read,
    async listRepos() {
      return [{ name: repo, url: `https://github.com/${org}/${repo}`, license: null }];
    },
    async readFile(_repo, path) {
      const bytes = tree.readFile(path);
      if (bytes !== null) read.set(path, bytes);
      return bytes;
    },
    async listDir(_repo, path) {
      return tree.listDir(path);
    },
    async listReleases() {
      return [];
    },
    async downloadAsset(_repo, release) {
      throw new Error(`member check: no release is read upstream (${JSON.stringify(release?.tag_name)})`);
    },
  };
}

/**
 * Where a requirement of a nature is looked for in the repository: the file of the manual, the
 * sheet (a field), the file of the root — each place of an `anyOf`.
 * @param {any} req
 * @param {{ members: { sheet: string, manual: string } }} config
 */
function requirementPlace(req, config) {
  if ('manual' in req) return `${config.members.manual}/${req.manual}.<lang>.md`;
  if ('field' in req) return config.members.sheet;
  if ('repoFile' in req) return req.repoFile;
  return req.anyOf.map((r) => requirementPlace(r, config)).join(' or ');
}

/**
 * The check of the member repository at `root`, with the organisation's configuration `config`
 * (../config.mjs, read and checked). Returns
 *   member    false when the repository holds no sheet of the organisation (nothing else checked);
 *   status    the first line: the status published, the project's, whether its requirements block;
 *   findings  [{ severity: 'error' | 'warning', message }], in the order they are found;
 *   product   the product as the engine read it, or null when its sheet is refused.
 * @param {{ root: string, config: ReturnType<typeof import('../config.mjs').parseConfig>, repo?: string }} options
 *   `repo`: the repository's name (its slug, in lower case), by default the name of its folder
 */
export async function checkMember({ root, config, repo = basename(resolve(root)) }) {
  const backend = memberBackend(root, { org: config.org, repo });
  const sheet = config.members.sheet;
  const released = config.readmeKit?.releasedStatus ?? null;
  const where = `repository ${repo}`;
  if ((await backend.readFile(repo, sheet)) === null) {
    return { member: false, status: `${where}: no ${sheet} — not a member of ${config.org}, nothing checked`, findings: [], product: null };
  }
  // The organisation's interpretation is its site's: never run upstream.
  const reading = { ...config, files: { ...config.files, interpretation: null } };
  const { products, problems } = await readRepoProducts(backend, { config: reading });
  const product = products[0] ?? null;
  const findings = [];
  const say = (severity, message) => findings.push({ severity, message });

  for (const p of problems) {
    // The same faults of the declaration of its natures are said below, by evaluateNatures, red.
    if (p.kind === 'nature-notice') continue;
    say(p.kind === 'product-skipped' ? 'error' : 'warning', p.message);
  }

  // The poster: its path in the product read — or, its sheet refused, the one file read beside the
  // sheet (read.mjs reads the poster a sheet names well before it skips the product, and nothing more).
  const posterPath = product ? product.posterPath : ([...backend.read.keys()].find((p) => p !== sheet) ?? null);
  if (posterPath !== null) {
    const bad = extensionProblem(posterPath, backend.read.get(posterPath));
    if (bad) say('error', `${where} (${sheet}): field \`poster\`: ${posterPath} ${bad}`);
  }
  for (const image of product?.manual?.images ?? []) {
    const bad = extensionProblem(image.source, product.manualFiles.get(image.file));
    if (bad) say('warning', `${where}, ${image.source}: ${bad} — published by the build all the same`);
  }

  let status;
  const publishes = released === null ? `${config.org} publishes no status (no \`readmeKit.releasedStatus\`)` : `${config.org} publishes at status \`${released}\``;
  if (!product) {
    status = `${where}: ${publishes}; its sheet is refused (below), its natures are not evaluated`;
  } else {
    if (released === null) status = `${where}: ${publishes}: no requirement of a nature is blocking`;
    else if (product.status === released) status = `${where}: ${publishes}, and this project is \`${product.status}\`: every requirement of its natures is blocking`;
    else status = `${where}: ${publishes}, and this project is \`${product.status}\`: the requirements of its natures are warnings (blocking at \`${released}\`)`;
    for (const f of evaluateNatures(product, config.natures, released)) {
      const place = f.reason === 'requirement' ? requirementPlace(f.requirement, config) : sheet;
      say(f.severity, `${where} (${place}): ${f.message}`);
    }
  }
  return { member: true, status, findings, product };
}

/** The lines of a check: its first line, each finding, the verdict. */
export function checkLines({ member, status, findings }) {
  if (!member) return [status];
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.length - errors;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return [
    status,
    ...findings.map((f) => `${f.severity}: ${f.message}`),
    `${plural(errors, 'error')}, ${plural(warnings, 'warning')}: ${errors ? 'the check fails' : 'the check passes'}`,
  ];
}

const USAGE = 'usage: node <the check> --config <the organisation\'s zurp-o-matic.yml> [--root <the member repository, by default the current folder>] [--repo <its name, by default the name of its folder>]';

/**
 * The command: reads its arguments, the configuration, checks, prints. Returns its exit code.
 * @param {string[]} argv the arguments after the script
 * @param {{ log?: (line: string) => void, error?: (line: string) => void }} [io]
 */
export async function main(argv, { log = console.log, error = console.error } = {}) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: { config: { type: 'string' }, root: { type: 'string' }, repo: { type: 'string' } }, strict: true, allowPositionals: false }));
  } catch (e) {
    error(`member check: ${e.message}\n${USAGE}`);
    return 2;
  }
  if (!values.config) {
    error(`member check: no configuration given — the organisation's configuration is not in a member repository: give it by --config\n${USAGE}`);
    return 2;
  }
  const file = resolve(values.config);
  if (!existsSync(file) || !statSync(file).isFile()) {
    error(`member check: no configuration at ${file} (--config)`);
    return 2;
  }
  let config;
  try {
    config = readConfig(dirname(file), file);
  } catch (e) {
    error(`member check: the configuration is refused — ${e.message}`);
    return 2;
  }
  const root = resolve(values.root ?? '.');
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    error(`member check: no repository at ${root} (--root)`);
    return 2;
  }
  const result = await checkMember({ root, config, repo: values.repo ?? basename(root) });
  for (const line of checkLines(result)) log(line);
  return result.findings.some((f) => f.severity === 'error') ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
