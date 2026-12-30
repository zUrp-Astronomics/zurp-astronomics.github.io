// What the engine's own tests share. The suite (zurp-o-matic/test/*.test.mjs) and its data set
// (zurp-o-matic/test/data/) live in the engine's folder: they go with the engine, and are replaced
// with it. Run from the root of the site that holds the engine, with its npm dependencies installed:
//
//   node --test zurp-o-matic/test/*.test.mjs
//
// The suite reads nothing of that site — no page, no content, no simulator, no configuration of
// its organisation —, and builds no site: what a test needs of a site (a configuration, a
// simulator, a dist/, an interpretation) it makes itself, in a temporary folder. Its organisations
// are fictive: Acme-Tools, the data set's (data/zurp-o-matic.yml, data/sim/, data/lib/reading.mjs);
// Other-Org and Gizmo-Works, written here. Of the site holding the engine, it reads only what the
// engine itself needs to run: the npm dependencies its package.json declares.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import yaml from 'js-yaml';

import { CONFIG_FILE, readConfig } from '../config.mjs';
import { SOURCE_VAR, simulatorBackend } from '../catalog/source.mjs';
import { SNAPSHOT_FILE, readAndSnapshot } from '../catalog/loader.mjs';
import { loadBuiltCatalog } from '../catalog/built.mjs';
import { main as kitMain } from '../readme-kit.mjs';

/** The engine's folder: the one holding this suite. */
export const ENGINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** The suite's folder, its modules and its data set. */
export const SUITE = join(ENGINE, 'test');
/** The data set: the root of Acme-Tools' site, as far as the engine reads one. */
export const DATA = join(SUITE, 'data');
/** The site holding the engine: only its npm dependencies are read (package.json, its lockfile, node_modules). */
const SITE = dirname(ENGINE);
export const SITE_PACKAGE = join(SITE, 'package.json');
export const SITE_LOCKFILE = join(SITE, 'package-lock.json');
export const SITE_MODULES = join(SITE, 'node_modules');

/** The environment of a build that reads the simulator. */
export const SIMULATOR = { [SOURCE_VAR]: 'simulator' };

/** Every file under `dir`, a path each. */
export const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
/** The modules of the engine — this suite and its data set left out: they are not the engine's code. */
export const engineCode = () => walk(ENGINE).filter((f) => /\.(mjs|js|cjs|ts)$/.test(f) && !(f === SUITE || f.startsWith(SUITE + sep)));
/** A path of the engine's folder, relative to it with `/`. */
export const inEngine = (file) => relative(ENGINE, file).split(sep).join('/');
/** The text of a module without its comments (block comments, and `//` comments at a line's start or after a blank). */
export const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

/** A small image, of a colour: what a poster or a picture of a manual needs to decode. */
export const png = (background = '#123456', width = 4, height = 4) => sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();
export const PNG = await png();

/**
 * The problems of `kinds` (catalog/problems.mjs), by repository in their order, the messages of
 * each.
 */
export function kindByRepo(problems, ...kinds) {
  const out = [];
  for (const p of problems) {
    if (!kinds.includes(p.kind)) continue;
    let entry = out.find((e) => e.repo === p.repo);
    if (!entry) out.push((entry = { repo: p.repo, problems: [] }));
    entry.problems.push(p.message);
  }
  return out;
}

/** The place of a problem: [kind, severity, repo, release, file, field]. */
export const place = (p) => [p.kind, p.severity, p.repo, p.release, p.file, p.field];

/** `content` written at `path`, its folders made. */
export function put(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

/**
 * A temporary simulator (catalog/source.mjs): repos { name: { path: content } }, releases
 * { name: [{ ...release, files: { name: content } }] } — the files of a release written where the
 * simulator lists them (releases/<name>/<tag>/) —, licenses { name: license }.
 */
export function makeSim(repos, { releases = {}, licenses = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'engine-sim-'));
  for (const [name, files] of Object.entries(repos)) {
    mkdirSync(join(dir, 'repos', name), { recursive: true });
    for (const [path, content] of Object.entries(files)) put(join(dir, 'repos', name, path), content);
  }
  for (const [name, list] of Object.entries(releases)) {
    put(join(dir, 'releases', `${name}.json`), JSON.stringify(list.map(({ files, ...r }) => r)));
    for (const r of list) for (const [f, c] of Object.entries(r.files ?? {})) put(join(dir, 'releases', name, r.tag_name, f), c);
  }
  for (const [name, license] of Object.entries(licenses)) put(join(dir, 'licenses', `${name}.json`), JSON.stringify(license));
  return dir;
}

/** A release as GitHub lists it; `files`, what is attached to it (makeSim). */
export const rel = (tag, at, more = {}) => ({ tag_name: tag, published_at: at, draft: false, prerelease: false, ...more });

// --- The commands of the engine, called in this process ----------------------------------------------
//
// A process of node costs a start and the load of the engine's dependencies, many times what the
// command itself does. A command is therefore run as a process where the process is what is tested,
// at least once for each exit code it has, and called here, by its `main`, everywhere else: the same
// code, on the same arguments.

/**
 * A command of the engine, its `main`, called with the arguments `args` in the environment `env`:
 * its exit code, its output and its errors, as a run of it gives them. What it throws is an exit 1,
 * the error in its errors, as node says it. `--root` is asked for: without it, a command reads the
 * site holding the engine.
 */
export async function call(main, args, env = process.env) {
  if (!args.includes('--root')) throw new Error(`a command called without --root reads the site holding the engine: ${args.join(' ')}`);
  const said = { stdout: '', stderr: '' };
  let status;
  try {
    status = await main(args, { log: (line) => (said.stdout += `${line}\n`), error: (line) => (said.stderr += `${line}\n`), env });
  } catch (e) {
    status = 1;
    said.stderr += `${e.stack}\n`;
  }
  return { status, ...said };
}
/** What a process gave, as `call` gives it: to compare the two. */
export const outcome = ({ status, stdout, stderr }) => ({ status, stdout, stderr });

/** The README kit of the site root `root`, written by its command (readme-kit.mjs), called. */
export const kitOf = (root, env) => call(kitMain, ['--root', root], env);

/**
 * The command of the check of a member bundled in `file` (member-check/bundle.mjs), to call: the
 * bundle's own bytes but its last line, which runs the command, and here gives it.
 */
export async function bundledMain(file) {
  const RUNS = 'process.exitCode = await main(process.argv.slice(2));\n';
  const text = readFileSync(file, 'utf8');
  if (!text.endsWith(`\n${RUNS}`)) throw new Error(`${file}: its last line does not run the check`);
  const box = mkdtempSync(join(tmpdir(), 'engine-check-'));
  try {
    const module = join(box, 'check.mjs');
    writeFileSync(module, `${text.slice(0, -RUNS.length)}export { main };\n`);
    return (await import(pathToFileURL(module).href)).main;
  } finally {
    rmSync(box, { recursive: true, force: true });
  }
}

// --- Acme-Tools, the data set ----------------------------------------------------------------------

/** The data set's configuration, as written (data/zurp-o-matic.yml). */
export const ACME = yaml.load(readFileSync(join(DATA, CONFIG_FILE), 'utf8'));

/**
 * A temporary site root of Acme-Tools: a copy of the data set, its configuration edited by
 * `edit(raw)` and its simulator by `editSim(dir)`. The loader empties the snapshot's folder of ITS
 * root (SNAPSHOT_DIR): the data set is never written.
 */
export function acmeRoot(edit = () => {}, editSim = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'engine-acme-'));
  cpSync(DATA, root, { recursive: true });
  const raw = structuredClone(ACME);
  edit(raw);
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(raw));
  editSim(join(root, 'sim'));
  return root;
}
/** Acme-Tools' configuration, read from the data set (its paths in the data set). */
export const acmeConfig = () => readConfig(DATA);

/** A valid sheet of Acme-Tools: Gizmo, of its fields — none of another organisation. */
export const ACME_SHEET = `name: Gizmo
tagline: A gizmo.
section: tools
status: draft
description:
  - First paragraph.
poster: poster.png
accent: '#123456'
`;
/** A member repository of Acme-Tools: its sheet (`sheet`, by default ACME_SHEET), its poster, and `extra` files. */
export const acmeRepo = (sheet = ACME_SHEET, extra = {}) => ({ 'hardware/product.yml': sheet, 'hardware/poster.png': PNG, ...extra });

/**
 * A build of the simulator `sim` with Acme-Tools' configuration `config` (by default the data
 * set's), in a temporary root: its snapshot, as readAndSnapshot returns it, and the root.
 */
export async function buildSim(sim, config = acmeConfig()) {
  const root = mkdtempSync(join(tmpdir(), 'engine-root-'));
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR, config, backend: simulatorBackend(sim, { org: config.org }) });
  return { snapshot, root };
}

/** The build's snapshot of the site root `root`, and the catalog the scripts after the build assemble from it. */
export async function built(root) {
  await readAndSnapshot({ root, env: SIMULATOR });
  const snapshotFile = join(root, SNAPSHOT_FILE);
  return { snapshotFile, ...(await loadBuiltCatalog({ snapshotFile, root })) };
}

// --- Other-Org and Gizmo-Works ---------------------------------------------------------------------

/** Other-Org: its name, its folders, its sheet, its vocabulary — none of Acme-Tools'. */
export const OTHER = {
  org: 'Other-Org',
  site: 'https://other-org.github.io/',
  // Its reserved slugs, none of Acme-Tools'.
  reservedSlugs: ['shop'],
  orgReadmeRepo: '.github',
  members: { assets: 'Assets', sheet: 'card.yml', manual: 'docs' },
  vocabulary: { sections: ['tools'], statuses: ['draft', 'done'], manualTabs: ['intro', 'howto'] },
  readmeKit: { releasedStatus: 'done', futureSection: 'tools' },
  // Its own fields, none of Acme-Tools': a number, an optional list of texts, a text of a pattern.
  sheetFields: {
    pages: { type: 'number' },
    tags: { type: 'list', items: { type: 'text' }, optional: true },
    caseNumber: { type: 'text', pattern: '^ZE-[0-9]{4}$', means: 'a case number ZE-nnnn' },
  },
  files: {
    simulator: 'sim',
    readmeKitTemplates: 'texts/kit',
    readmeKitSiteTexts: 'texts/site.yml',
    readmeKitSections: 'texts/catalog.yml',
    readmeKitPitch: 'texts/pitch.md',
    dist: 'public_html',
  },
};

/**
 * Gizmo-Works: an organisation without a kit of its own — no `readmeKit`, no `files.readmeKit*`.
 * Its members keep a card in Assets/, their manual in Assets/docs/.
 */
export const GIZMO = {
  org: 'Gizmo-Works',
  site: 'https://gizmo-works.example.org',
  reservedSlugs: [],
  orgReadmeRepo: '.github',
  members: { assets: 'Assets', sheet: 'card.yml', manual: 'docs' },
  vocabulary: { sections: ['tools', 'toys'], statuses: ['draft', 'done'], manualTabs: ['intro', 'howto'] },
  sheetFields: {
    pages: { type: 'number' },
    tags: { type: 'list', items: { type: 'text' }, optional: true },
    code: { type: 'text', pattern: '^GW-[0-9]{4}$', means: 'a part number GW-nnnn' },
  },
  files: { simulator: 'sim', dist: 'public_html' },
};

/** A sheet of Other-Org: the engine's fields and its own — none of another organisation's. */
export const sheetOf = (fields = {}) =>
  yaml.dump(
    Object.fromEntries(
      Object.entries({ name: 'Widget', section: 'tools', status: 'draft', poster: 'pic.png', pages: 12, caseNumber: 'ZE-0042', ...fields }).filter(([, v]) => v !== undefined),
    ),
  );
/** A file of a manual: `body` after a front matter. */
export const md = (body) => `---\nDate: 2026-11-28\n---\n\n${body}`;

/** A site root of Other-Org: its configuration and its simulator, the sheets placed as it says. */
export function otherRoot() {
  const root = mkdtempSync(join(tmpdir(), 'engine-other-'));
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(OTHER));
  const write = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  // Widget: its sheet, poster and manual where the other organisation keeps them.
  write('sim/repos/Widget/Assets/card.yml', sheetOf());
  write('sim/repos/Widget/Assets/pic.png', PNG);
  write('sim/repos/Widget/Assets/docs/intro.en.md', md('## Intro\n\nSee [how to](howto.en.md).\n\n![The widget](../pic.png)'));
  write('sim/repos/Widget/Assets/docs/overview.en.md', md('## A tab of another organisation, not of this one'));
  // Its how-to in Spanish only, opening on an H1: a language and a heading like any other to the engine.
  write('sim/repos/Widget/Assets/docs/howto.es.md', md('# Cómo\n\n## Paso 1'));
  // Gadget: a sheet with a status of another organisation's vocabulary, not of this one's.
  write('sim/repos/Gadget/Assets/card.yml', sheetOf({ name: 'Gadget', status: 'wip' }));
  write('sim/repos/Gadget/Assets/pic.png', PNG);
  // Decoy: a valid sheet where Acme-Tools keeps its sheets (hardware/product.yml), none where this organisation does.
  write('sim/repos/Decoy/hardware/product.yml', sheetOf({ name: 'Decoy' }));
  write('sim/repos/Decoy/hardware/pic.png', PNG);
  return root;
}
