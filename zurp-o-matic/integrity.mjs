#!/usr/bin/env node
// The integrity of the engine's folder: every file of it, as the version installed delivered it.
// The engine is updated by replacing its folder whole (config.mjs: the organisation's own lives
// outside it). A file of the folder edited in place — a correction made in a site's copy — would be
// lost, silently, at the next update; a file added to it, the same. This check makes that drift
// visible: the folder carries its manifest (MANIFEST, beside this module), the SHA-256 of each of
// its files, its own suite included, and the check refuses a file modified, added or missing.
//
// It guards against a drift, not against malice: it is no signature, and whoever edits a file can
// regenerate the manifest. The manifest is in the format of `sha256sum` (`<sha256>  <path>`, one
// line per file, paths relative to the folder with `/`, sorted by code point), so that
// `sha256sum -c` reads it too — that one does not see a file added.
//
// The bytes are compared as they are, line endings included. The folder's own `.gitattributes` keeps
// git from rewriting them, `core.autocrlf=true` or not, in this repository as in a site's. Without that
// file, or by another tool, they can still be rewritten; the message of a failure says so.
//
// Run from the root of a site, on the engine's folder holding this module, before the site is built
// and deployed (.github/workflows/deploy.yml) and in the CI of the engine's own repository:
//   node zurp-o-matic/integrity.mjs            check: exit 0 when the folder is its manifest,
//                                              exit 1 with each file and its change named
//   node zurp-o-matic/integrity.mjs --write    regenerate the manifest — in the engine's own
//                                              repository, after a change of the engine

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The manifest's name, at the top of the engine's folder. */
export const MANIFEST = 'SHA256SUMS';
/** The engine's folder: the one holding this module. */
export const ENGINE_DIR = dirname(fileURLToPath(import.meta.url));

/** The changes a file of the folder can show against the manifest. */
export const CHANGES = { modified: 'modified', added: 'added', missing: 'missing', notAFile: 'not a regular file' };

const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Every entry of the folder `dir` but its manifest, hidden ones included, as a path relative to it
 * with `/`, sorted: `{ path, file }`, `file` false for an entry that is not a regular file (a link).
 * @param {string} dir
 */
export function entriesOf(dir) {
  const out = [];
  const walk = (d, prefix) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const path = prefix + e.name;
      if (e.isDirectory()) walk(join(d, e.name), `${path}/`);
      else if (path !== MANIFEST) out.push({ path, file: e.isFile() });
    }
  };
  walk(dir, '');
  return out.sort((a, b) => byCodePoint(a.path, b.path));
}

/** The SHA-256 of the bytes of `file`, in hexadecimal. */
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

/**
 * The manifest of the folder `dir`, as written: one line `<sha256>  <path>` per file. Throws on an
 * entry that is not a regular file: it has no bytes to fingerprint.
 * @param {string} dir
 * @returns {string}
 */
export function manifestOf(dir) {
  const lines = [];
  for (const { path, file } of entriesOf(dir)) {
    if (!file) throw new Error(`${path}: not a regular file — the engine's folder holds files and folders only`);
    if (/[\n\\]/.test(path)) throw new Error(`${JSON.stringify(path)}: a name the manifest cannot hold (a newline or a backslash)`);
    lines.push(`${sha256(join(dir, path))}  ${path}`);
  }
  return lines.map((l) => `${l}\n`).join('');
}

/**
 * The manifest `text` read: the SHA-256 of each path. Throws on a line that is not `<sha256>  <path>`.
 * @param {string} text
 * @returns {Map<string, string>}
 */
export function readManifest(text) {
  const out = new Map();
  text.split('\n').forEach((line, i) => {
    if (line === '') return;
    const m = /^([0-9a-f]{64}) [ *](.+)$/.exec(line);
    if (!m) throw new Error(`${MANIFEST}:${i + 1}: not a line \`<sha256>  <path>\``);
    out.set(m[2], m[1]);
  });
  return out;
}

/**
 * What differs between the folder `dir` and its manifest, file by file, sorted by path:
 * `{ path, change }`, `change` one of CHANGES. Empty when the folder is its manifest. Throws when
 * the manifest is absent or malformed.
 * @param {string} dir
 */
export function driftOf(dir) {
  const manifestFile = join(dir, MANIFEST);
  if (!existsSync(manifestFile) || !lstatSync(manifestFile).isFile()) throw new Error(`no manifest: ${MANIFEST} is not in ${dir}`);
  const expected = readManifest(readFileSync(manifestFile, 'utf8'));
  const out = [];
  const seen = new Set();
  for (const { path, file } of entriesOf(dir)) {
    seen.add(path);
    if (!expected.has(path)) out.push({ path, change: CHANGES.added });
    else if (!file) out.push({ path, change: CHANGES.notAFile });
    else if (sha256(join(dir, path)) !== expected.get(path)) out.push({ path, change: CHANGES.modified });
  }
  for (const path of expected.keys()) if (!seen.has(path)) out.push({ path, change: CHANGES.missing });
  return out.sort((a, b) => byCodePoint(a.path, b.path));
}

/**
 * The message of a drift of the folder `dir`: each file and its change, then how to repair.
 * @param {string} dir
 * @param {{ path: string, change: string }[]} drift
 */
export function driftMessage(dir, drift) {
  const name = basename(dir);
  return [
    `engine integrity: FAILED — ${drift.length} file(s) of ${name}/ differ from its manifest ${name}/${MANIFEST}:`,
    ...drift.map((d) => `  ${d.change}: ${name}/${d.path}`),
    '',
    `Repair: replace the folder ${name}/ whole by the folder of the version of the engine you installed. The engine is updated by`,
    'replacing its folder, never edited in place: a change made in it is lost at the next update, and a file added to it too —',
    'what is your own lives outside that folder.',
    `Line endings: ${name}/.gitattributes keeps git from rewriting them, whatever core.autocrlf says. If no file was edited, the`,
    'folder was committed or checked out without that file, or another tool rewrote them: the same repair, that hidden file included.',
    `Changing the engine itself, in its own repository: regenerate its manifest, node ${name}/integrity.mjs --write.`,
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const name = basename(ENGINE_DIR);
  try {
    if (process.argv.includes('--write')) {
      const text = manifestOf(ENGINE_DIR);
      writeFileSync(join(ENGINE_DIR, MANIFEST), text);
      console.log(`engine integrity: ${name}/${MANIFEST} written — ${text.split('\n').length - 1} file(s)`);
    } else {
      const drift = driftOf(ENGINE_DIR);
      if (drift.length) {
        console.error(driftMessage(ENGINE_DIR, drift));
        process.exit(1);
      }
      console.log(`engine integrity: OK — every file of ${name}/ is the one its manifest ${name}/${MANIFEST} names`);
    }
  } catch (e) {
    console.error(`engine integrity: FAILED — ${e.message}`);
    console.error(driftMessage(ENGINE_DIR, []).split('\n').slice(2).join('\n'));
    process.exit(1);
  }
}
