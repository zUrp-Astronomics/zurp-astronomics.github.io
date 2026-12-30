#!/usr/bin/env node
// seedfault, the homologation project of zurp-o-matic: a complete member repository — a sheet, a
// poster, a manual in two languages with an image, the protocol of its measurements — that serves to
// check that the engine has been deployed properly. This command writes it whole for the
// organisation whose zurp-o-matic.yml it reads. An organisation that has no project yet pushes it as
// it is to an empty public repository named `seedfault` (setup/README.md, § 8.1), or writes it in its
// site's simulator.
//
// Usage, from the root of the site:
//   node zurp-o-matic/seedfault.mjs --out <dir> [--root <site>]
// `--out`: the folder written, absent or empty — anything in it, and the command refuses, nothing
// touched. `--root`: the site whose zurp-o-matic.yml is read (default: the one holding this engine).
// Nothing built is needed, no network, no token. It writes files and stops there: no git, no push.
// Exit 0 when the repository is written, 1 when it is refused, 2 when the command is wrong.
//
// WHERE IT COMES FROM. The original is the seedfault repository, at the commit
// 0fc6d407a34b91a023be31d730320a07965dcb7e; the folder seedfault/ beside this module is a copy of it,
// replaced whole by decision and never edited here:
//   seedfault/assets/             its assets folder, written under `members.assets`: `sheet.yml` as
//                                 `members.sheet`, `manual/` as `members.manual`, the rest by its name
//   seedfault/root/               the files of its root
//   seedfault/README.template.md  its README, where the two blocks of the kit and the addresses of the
//                                 organisation go (Mustache)
// Every file but the README is written byte for byte. THE SHEET IS NEVER ADAPTED, even to an
// organisation that knows neither its section, nor its status, nor its fields: it is a witness, and
// the engine must publish it as it is written, saying what it ignores.
//
// WHAT IS THE ORGANISATION'S — the header and the footer blocks of the README, the signal workflow —
// is rendered by kit-render.mjs, as the README kit renders it, the organisation's templates included:
// the build finds no gap between them and the kit (catalog/member-kit.mjs). No CI is written: the
// build says the line of the check is absent, a notice.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readConfig } from './config.mjs';
import { kitRenderer } from './kit-render.mjs';
import { README, SIGNAL_WORKFLOW } from './catalog/member-kit.mjs';
import { notInstalled } from './packages.mjs';

const { default: yaml } = await import('js-yaml').catch(notInstalled('js-yaml'));
const { default: Mustache } = await import('mustache').catch(notInstalled('mustache'));

/** The name of the repository: the slug of the project, the URL of its page and the links of its README follow from it. */
const NAME = 'seedfault';
const SOURCE = join(dirname(fileURLToPath(import.meta.url)), NAME);

/** Every file under `dir`, by its path relative to it, with `/`. */
const filesOf = (dir, prefix = '') =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesOf(join(dir, e.name), `${prefix}${e.name}/`) : [prefix + e.name]));

/** Where a member of the organisation keeps the file `path` of seedfault/assets/ (`members` of the configuration). */
function memberPath(path, members) {
  if (path === 'sheet.yml') return members.sheet;
  if (path.startsWith('manual/')) return `${members.manual}/${path.slice('manual/'.length)}`;
  return `${members.assets}/${path}`;
}

/**
 * The files of the seedfault repository for the organisation of `config` (config.mjs), by their path
 * in it; `noSignal`, why it holds no signal workflow, or null when it holds one.
 * @param {ReturnType<typeof import('./config.mjs').parseConfig>} config
 * @returns {{ files: Map<string, Buffer | string>, noSignal: string | null }}
 */
export function seedfaultFiles(config) {
  const kit = kitRenderer(config);
  const files = new Map();
  for (const path of filesOf(join(SOURCE, 'root'))) files.set(path, readFileSync(join(SOURCE, 'root', path)));
  for (const path of filesOf(join(SOURCE, 'assets'))) files.set(memberPath(path, config.members), readFileSync(join(SOURCE, 'assets', path)));

  const { poster, readmeImage } = yaml.load(readFileSync(join(SOURCE, 'assets', 'sheet.yml'), 'utf8'));
  const repo = `${kit.common.orgUrl}/${NAME}`;
  const header = kit.header({
    slug: NAME,
    repo,
    posterPath: memberPath(poster, config.members),
    readmeImagePath: readmeImage === undefined ? null : memberPath(readmeImage, config.members),
  });
  const footer = kit.footer();
  const workflow = kit.signalWorkflow();
  const absent = kit.absentNames();
  if (absent !== null) throw new Error(absent);

  const template = readFileSync(join(SOURCE, 'README.template.md'), 'utf8');
  files.set(README, Mustache.render(template, { header: header.trim(), footer: footer.trim(), siteUrl: config.site, orgUrl: kit.common.orgUrl, repo }));
  if (workflow !== null) files.set(SIGNAL_WORKFLOW, workflow);
  return { files, noSignal: kit.noSignal };
}

const USAGE = 'usage: node zurp-o-matic/seedfault.mjs --out <the folder to write, absent or empty> [--root <the site whose zurp-o-matic.yml is read, by default the one holding this engine>]';

/**
 * The command: reads its arguments and the configuration, writes the repository, says what it wrote.
 * Returns its exit code.
 * @param {string[]} argv the arguments after the script
 * @param {{ log?: (line: string) => void, error?: (line: string) => void }} [io]
 */
export function main(argv, { log = console.log, error = console.error } = {}) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: { out: { type: 'string' }, root: { type: 'string' } } }));
    if (!values.out) throw new Error('no folder to write given (--out)');
  } catch (e) {
    error(`${NAME}: ${e.message}\n${USAGE}`);
    return 2;
  }
  const out = resolve(values.out);
  try {
    if (existsSync(out) && !(statSync(out).isDirectory() && readdirSync(out).length === 0)) {
      throw new Error(`${out} is not an empty folder — nothing is written; give a folder that does not exist yet, or an empty one`);
    }
    const config = readConfig(values.root ? resolve(values.root) : undefined);
    const { files, noSignal } = seedfaultFiles(config);
    for (const [path, content] of files) {
      mkdirSync(dirname(join(out, path)), { recursive: true });
      writeFileSync(join(out, path), content);
    }
    log(`${NAME}: the repository of ${config.org} written to ${out} (${files.size} files): ${[...files.keys()].join(', ')}`);
    if (noSignal !== null) log(`${NAME}: ${noSignal}`);
    return 0;
  } catch (e) {
    error(`${NAME}: ${e.message}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
