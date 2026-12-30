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
// passes), naming the repository, the file or the field, and the reason. Red is what the build
// would not publish, and nothing else (the doctrine « blocking by danger only », adopted for the
// engine on 2026-12-02):
//   - error    what the build would skip the product for (`product-skipped`: its sheet, its slug),
//              word for word the message of the build;
//   - warning  what the build publishes without, or out of the vocabulary (`sheet-field-ignored`,
//              `sheet-field-left-out`, `sheet-field-missing`, `poster-left-out`, `poster-undeclared`,
//              `readme-image-left-out`, `sheet-off-vocabulary`: a field of its sheet unknown or
//              deduced, one ill-formed — an image out of the assets folder or of a refused extension
//              included —, one the organisation expects not written, a poster declared whose
//              file is absent or does not decode, no poster declared, an image of its README header absent or not decoding
//              — none declared is said by nothing —, a section or a status out of the vocabulary,
//              published as written), word
//              for word the notice of the build. REACTIVATE the red for the poster (the human's decision of 2026-12-02
//              turned it into a warning) if a site comes to need a poster to render a product;
//   - warning  a poster, or an image of its README header, whose extension is not the format of its
//              bytes: the build publishes it, its bytes decoded whatever its name. REACTIVATE the red if a site comes to serve the
//              poster under its own name, where a browser would read the extension;
//   - warning  a fault of the declaration of its natures (an unknown nature, one listed twice,
//              `custom` without its label, a label without `custom`), whatever its status;
//   - warning  a requirement of a nature it declares not met, at any status (the human's decision
//              of 2026-12-02, replacing the red of 2026-11-30 at the status published: the build
//              publishes the project whatever its natures). REACTIVATE the red if a requirement of a
//              nature comes to protect what a page or an install would get wrong without it;
//   - warning  no nature declared (`kinds` absent or empty);
//   - warning  what the build would publish without (`manual-left-out`: a file or an image of its
//              manual), and an image of its manual whose extension is not the format of its bytes;
//   - warning  a gap with the README kit of the organisation (`member-kit`: its signal workflow
//              absent or different, the header or the footer block of its README absent or edited,
//              no workflow of it with the line of the check), word for word the notice of the build — never
//              an error: the build only notes it, the product is published all the same;
//   - warning  `kit comparison not run`, once, naming each file of the kit it could not read (no
//              network, the file absent from the kit) and why: the rest is checked, the exit unchanged.
// Its first line says the status the organisation publishes and the project's; a repository without
// the organisation's sheet is no member: one line, and the check passes.
//
// THE KIT IT COMPARES WITH is the kit as published, read where the deployment copies it: the
// repository of the organisation README on GitHub's raw files (kitSource of ../catalog/member-kit.mjs,
// its address drawn from the configuration, the line of CI unchanged), each file at its path in the
// kit — the header block of the product, the footer block and, when the site's repository is known
// (`siteRepo`), the signal workflow; the line of the check is computed, as the kit computes it. The
// comparison is the build's, memberKitProblems, run as is: one text for the build and the check.
// Another kit is given by --kit (or the environment variable ZURP_MEMBER_KIT, which reaches the
// check through the line of CI): an address http(s) of the same layout, or a folder of it — the kit
// as readme-kit.mjs writes it, .zurp-catalog/readme-kit/ of a site. A sheet refused, nothing is
// compared: the build compares only the members it publishes.
//
// WHAT IT DOES NOT READ, being upstream of a release: the releases (none exists when a commit is
// checked: no `release-ignored`, no artifact), and the organisation's interpretation, a module of
// its site (`files.interpretation`), which never leaves a product out. And the build decodes the
// images with sharp, where the check reads their structure (image.mjs): an AVIF or a WebP lossless
// whose data is corrupt inside an intact envelope passes the check, and is left out by the build.
//
// Run, from a member repository (or with --root), after the organisation's configuration:
//   node <the check> --config <zurp-o-matic.yml> [--root <the repository>] [--repo <its name>] [--kit <the kit>]
// <the check> is this module in a site holding the engine (its npm dependencies installed; sharp
// then reads the images, as the build does), or the one file bundle.mjs makes of it, which runs
// with node alone. Exit 0 when nothing is red, 1 when something is, 2 when the configuration is
// absent or refused, or the command is wrong — each said.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readConfig } from '../config.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { evaluateNatures, findingPlace } from '../catalog/natures.mjs';
import { NATURE_KINDS } from '../catalog/problems.mjs';
import { repoTree } from '../catalog/source.mjs';
import { CHECK_STEP, KIT_CHECK, KIT_FOOTER, KIT_SIGNAL, checkLine, checkSource, kitHeader, kitSource, memberKitProblems, readMemberFiles } from '../catalog/member-kit.mjs';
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

/** The environment variable that names the kit, in place of the one the configuration gives (--kit wins). */
export const KIT_VAR = 'ZURP_MEMBER_KIT';
/** How long a file of the kit is waited for, at most, in milliseconds. */
const KIT_TIMEOUT = 30_000;

/**
 * The kit at `address`, as the check reads it: an address http(s) — the root of the repository of the
 * organisation README, or any address of the same layout — or a folder of that layout. `read(path)`
 * gives `{ text }` (UTF-8, as written) or `{ error }`, why it could not be read; it never throws.
 * @param {string} address
 */
export function kitReader(address) {
  if (/^https?:\/\//i.test(address)) {
    const base = address.endsWith('/') ? address : `${address}/`;
    return {
      address: base,
      async read(path) {
        try {
          const r = await fetch(base + path, { signal: AbortSignal.timeout(KIT_TIMEOUT) });
          if (!r.ok) return { error: `HTTP ${r.status}` };
          return { text: Buffer.from(await r.arrayBuffer()).toString('utf8') };
        } catch (e) {
          return { error: String(e?.cause?.code ?? e?.cause?.message ?? e?.message ?? e) };
        }
      },
    };
  }
  const root = resolve(address);
  return {
    address: root,
    async read(path) {
      const file = join(root, path);
      try {
        if (!existsSync(file) || !statSync(file).isFile()) return { error: 'absent' };
        return { text: readFileSync(file, 'utf8') };
      } catch (e) {
        return { error: String(e?.code ?? e?.message ?? e) };
      }
    },
  };
}

/**
 * The gaps of the member with the kit, `product` its product as the engine read it: the build's
 * notices (memberKitProblems), on the files of the repository it reads (readMemberFiles), against
 * the files of the kit `kit` holds; then the files of the kit it could not read, each with why.
 * Returns the messages, in that order.
 * @param {{ backend: ReturnType<typeof memberBackend>, config: any, product: { slug: string, repo: string }, kit: ReturnType<typeof kitReader>, where: string }} options
 */
export async function kitGaps({ backend, config, product, kit, where }) {
  const wanted = [
    ['header', kitHeader(product.slug)],
    ['footer', KIT_FOOTER],
    // The build compares no workflow when the kit writes none: the site's repository is unknown.
    ...(config.siteRepo === null ? [] : [['workflow', KIT_SIGNAL]]),
  ];
  const read = await Promise.all(wanted.map(([, file]) => kit.read(file)));
  const held = {};
  const unread = [];
  wanted.forEach(([name, file], i) => {
    if (typeof read[i].text === 'string') held[name] = { file, text: read[i].text };
    else unread.push(`${file} (${read[i].error})`);
  });
  const { members } = await readMemberFiles(backend, [product], checkLine(checkSource(config.orgReadmeRepo)));
  const notices = memberKitProblems(members, {
    header: () => held.header ?? null,
    footer: held.footer ?? null,
    workflow: held.workflow ?? null,
    check: { file: KIT_CHECK, step: CHECK_STEP },
  });
  const said = notices.map((p) => p.message);
  if (unread.length) {
    said.push(`${where}: kit comparison not run for ${unread.join(', ')} — not read from the README kit at ${kit.address}; the rest is checked`);
  }
  return said;
}

/**
 * The check of the member repository at `root`, with the organisation's configuration `config`
 * (../config.mjs, read and checked). Returns
 *   member    false when the repository holds no sheet of the organisation (nothing else checked);
 *   status    the first line: the status published, the project's;
 *   findings  [{ severity: 'error' | 'warning', message }], in the order they are found;
 *   product   the product as the engine read it, or null when its sheet is refused.
 * @param {{ root: string, config: ReturnType<typeof import('../config.mjs').parseConfig>, repo?: string, kit?: string }} options
 *   `repo`: the repository's name (its slug, in lower case), by default the name of its folder;
 *   `kit`: the address of the kit (kitReader), by default the kit the organisation publishes (kitSource)
 */
export async function checkMember({ root, config, repo = basename(resolve(root)), kit = kitSource(config.orgReadmeRepo) }) {
  const backend = memberBackend(root, { org: config.org, repo });
  const sheet = config.members.sheet;
  const released = config.readmeKit?.releasedStatus ?? null;
  const where = `repository ${repo}`;
  if ((await backend.readFile(repo, sheet)) === null) {
    return { member: false, status: `${where}: no ${sheet} — not a member of ${config.org}, nothing checked`, findings: [], product: null };
  }
  // The organisation's interpretation is its site's: never run upstream.
  const reading = { ...config, files: { ...config.files, interpretation: null } };
  const { products, problems, images } = await readRepoProducts(backend, { config: reading });
  const product = products[0] ?? null;
  const findings = [];
  const say = (severity, message) => findings.push({ severity, message });

  for (const p of problems) {
    // What the build notes of its natures (a fault of their declaration, a requirement not met) is
    // said below, by evaluateNatures: the same words, once.
    if (NATURE_KINDS.includes(p.kind)) continue;
    // Red only for what the build leaves unpublished; the rest, published, a warning.
    say(p.kind === 'product-skipped' ? 'error' : 'warning', p.message);
  }

  // The images its sheet names, the poster and the image of its README header, each by its field: those
  // read that decode, its sheet refused or not (read.mjs reads them before it skips the product). One
  // absent or that does not decode is said above, of a product published.
  for (const { field, path, bytes } of images) {
    const bad = extensionProblem(path, bytes);
    if (bad) say('warning', `${where} (${sheet}): field \`${field}\`: ${path} ${bad}${product ? ' — published by the build all the same' : ''}`);
  }
  for (const image of product?.manual?.images ?? []) {
    const bad = extensionProblem(image.source, product.manualFiles.get(image.file));
    if (bad) say('warning', `${where}, ${image.source}: ${bad} — published by the build all the same`);
  }

  let status;
  const publishes = released === null ? `${config.org} publishes no status (no \`readmeKit.releasedStatus\`)` : `${config.org} publishes at status \`${released}\``;
  if (!product) {
    status = `${where}: ${publishes}; its sheet is refused (below), its natures are not evaluated, nor is it compared with the README kit`;
  } else {
    const project = released === null ? `${where}: ${publishes}` : `${where}: ${publishes}, and this project is \`${product.status}\``;
    status = `${project}: what its natures get wrong or lack is said in warnings, none fails the check`;
    // Each finding a warning, whatever its severity (natures.mjs) and the project's status: the
    // build publishes the project whatever its natures say.
    for (const f of evaluateNatures(product, config.natures, released)) {
      say('warning', `${where} (${findingPlace(f, config.members)}): ${f.message}`);
    }
    // The gaps with the kit: notices of the build, warnings here, never an error.
    for (const message of await kitGaps({ backend, config, product, kit: kitReader(kit), where })) say('warning', message);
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

const USAGE = `usage: node <the check> --config <the organisation's zurp-o-matic.yml> [--root <the member repository, by default the current folder>] [--repo <its name, by default the name of its folder>] [--kit <the README kit compared with: an address http(s) or a folder, by default ${KIT_VAR}, else the kit the organisation publishes>]`;

/**
 * The command: reads its arguments, the configuration, checks, prints. Returns its exit code.
 * @param {string[]} argv the arguments after the script
 * @param {{ log?: (line: string) => void, error?: (line: string) => void, env?: Record<string, string | undefined> }} [io]
 */
export async function main(argv, { log = console.log, error = console.error, env = process.env } = {}) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: { config: { type: 'string' }, root: { type: 'string' }, repo: { type: 'string' }, kit: { type: 'string' } }, strict: true, allowPositionals: false }));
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
  const kit = values.kit || env[KIT_VAR] || kitSource(config.orgReadmeRepo);
  const result = await checkMember({ root, config, repo: values.repo ?? basename(root), kit });
  for (const line of checkLines(result)) log(line);
  return result.findings.some((f) => f.severity === 'error') ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
