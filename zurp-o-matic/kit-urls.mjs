#!/usr/bin/env node
// The coherence of the README kit with the site: every URL of the site that a file of the kit
// cites is a file of the built site. The kit (readme-kit.mjs) writes what the organisation README
// and the product READMEs show; their URLs of the site are written in the organisation's
// templates, and nowhere else. This check reads them in the kit's OUTPUT, as the READMEs will show
// them, and fails when one of them has no file behind it in dist/: a template that cites a URL the
// site does not publish, or a site that stopped publishing one the READMEs cite. No list of URLs is
// kept here, nor anywhere else: a URL added to a template is checked the day it is added.
//
// A URL of the site is one that starts with the configuration's `site` (zurp-o-matic.yml), found:
//   - written as is in the text, up to a blank, a quote, a backtick, a bracket or a parenthesis
//     (Markdown and HTML both), a trailing . , ; : ! ? * _ ~ left out (the punctuation of a sentence);
//   - or given to another URL, URL-encoded in its query (shields.io's `endpoint?url=…`), at any depth.
// It is a file of dist/ by its path: a path ending in `/` (the site's root, with or without its
// `/`) is the `index.html` of that folder; a query and a fragment are not part of it. A URL holding a
// placeholder `<name>` (the guide's `<produit>`, `<slug>`) is an example, not a URL: it is left out,
// and counted.
//
// Run after the build and the kit, before anything is published (.github/workflows/deploy.yml, and
// the `## Test` of the site):
//   node zurp-o-matic/kit-urls.mjs [--root <site>] [--kit <dir>] [--dist <dir>]
// `--root`: the site whose zurp-o-matic.yml is read (default: the one holding this engine); `--kit`:
// the kit's output (default: .zurp-catalog/readme-kit/ of the site); `--dist`: the built site
// (default: the configuration's `files.dist`). Exit 1, every problem named — the URL and the file of
// the kit that cites it —, when one is not a file of dist/; when the kit or dist/ is missing; when
// the kit cites no URL of the site at all (its `site` is not the kit's).

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from './config.mjs';
import { SNAPSHOT_DIR } from './catalog/loader.mjs';

/** Where readme-kit.mjs writes the kit, relative to the site's root. */
export const KIT_DIR = join(SNAPSHOT_DIR, 'readme-kit');

/** A URL in a text: a scheme, then anything but a blank, a quote, a backtick, a bracket, a parenthesis or < > — save a placeholder `<name>`. */
const URL_IN_TEXT = /https?:\/\/(?:[^\s"'`()[\]<>]|<[A-Za-z][\w-]*>)+/g;
/** The punctuation of a sentence after a URL, not part of it. */
const TRAILING = /[.,;:!?*_~]+$/;
/** A placeholder of an example URL. */
const PLACEHOLDER = /<[A-Za-z][\w-]*>/;

/**
 * Every URL a text cites, in order: those written in it, and after each one, those given to it in
 * its query (URL-encoded), at any depth.
 * @param {string} text
 * @returns {string[]}
 */
export function urlsIn(text) {
  const out = [];
  for (const [match] of text.matchAll(URL_IN_TEXT)) {
    const url = match.replace(TRAILING, '');
    out.push(url);
    let parsed = null;
    try {
      parsed = new URL(url);
    } catch {
      continue;
    }
    for (const value of parsed.searchParams.values()) out.push(...urlsIn(value));
  }
  return out;
}

/**
 * The URLs of the site `site` (no trailing slash) a text cites, each with the file of dist/ it is —
 * `path`, relative to dist/ (null when it cannot be one: an undecodable path, or one out of dist/) —
 * or marked an example (a placeholder in it).
 * @param {string} text
 * @param {string} site
 * @returns {Array<{ url: string, path: string | null, example: boolean }>}
 */
export function siteUrlsIn(text, site) {
  const out = [];
  for (const url of urlsIn(text)) {
    if (!url.startsWith(site) || (url.length > site.length && !'/?#'.includes(url[site.length]))) continue;
    if (PLACEHOLDER.test(url)) {
      out.push({ url, path: null, example: true });
      continue;
    }
    let path = url.slice(site.length).replace(/[?#].*$/, '');
    if (!path.startsWith('/')) path = `/${path}`;
    if (path.endsWith('/')) path += 'index.html';
    try {
      path = decodeURIComponent(path).slice(1);
    } catch {
      path = null;
    }
    if (path !== null && path.split('/').some((s) => s === '..' || s === '.' || s === '')) path = null;
    out.push({ url, path, example: false });
  }
  return out;
}

/**
 * The problems of a kit against a built site: one per URL of the site a file of the kit cites that
 * is not a file of `distDir`, naming the URL and the file. With what was checked.
 * @param {Map<string, string>} files the kit: its files' names (relative to the kit) → their text
 * @param {{ site: string, distDir: string }} where `site` the configuration's (no trailing slash)
 * @returns {{ problems: string[], checked: number, examples: number, files: number }}
 */
export function kitUrlProblems(files, { site, distDir }) {
  const problems = [];
  let checked = 0;
  let examples = 0;
  let citing = 0;
  for (const [name, text] of files) {
    const seen = new Set();
    let cites = false;
    for (const { url, path, example } of siteUrlsIn(text, site)) {
      if (seen.has(url)) continue;
      seen.add(url);
      if (example) {
        examples++;
        continue;
      }
      cites = true;
      checked++;
      const abs = path === null ? null : join(distDir, ...path.split('/'));
      if (abs === null || !existsSync(abs) || !statSync(abs).isFile()) {
        problems.push(`${name}: ${url} is not a file of the built site (${path === null ? 'not a path of a file' : `dist/${path}`})`);
      }
    }
    if (cites) citing++;
  }
  return { problems, checked, examples, files: citing };
}

/** The files of the kit under `dir`, name (relative, with /) → text, in name order. */
export function readKit(dir) {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.isFile() ? [join(d, e.name)] : []));
  return new Map(
    walk(dir)
      .map((abs) => [relative(dir, abs).split(sep).join('/'), abs])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, abs]) => [name, readFileSync(abs, 'utf8')]),
  );
}

/**
 * The command: reads its arguments, checks the kit against dist/, says it. Returns its exit code.
 * @param {string[]} argv the arguments after the script
 * @param {{ log?: (line: string) => void, error?: (line: string) => void }} [io]
 */
export function main(argv, { log = console.log, error = console.error } = {}) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i > -1 ? argv[i + 1] : undefined;
  };
  const config = readConfig(arg('--root') ? resolve(arg('--root')) : undefined);
  const kitDir = resolve(arg('--kit') ?? join(config.root, KIT_DIR));
  const distDir = resolve(arg('--dist') ?? config.files.dist);
  const fail = (lines) => {
    error(`FAIL: ${lines.length} problem(s) of the README kit against the built site`);
    for (const l of lines) error(`  - ${l}`);
    return 1;
  };
  if (!existsSync(kitDir) || !statSync(kitDir).isDirectory()) return fail([`no README kit at ${kitDir} — generate the kit first (node zurp-o-matic/readme-kit.mjs)`]);
  if (!existsSync(distDir) || !statSync(distDir).isDirectory()) return fail([`no built site at ${distDir} — run the build first`]);
  const kit = readKit(kitDir);
  if (!kit.size) return fail([`the README kit at ${kitDir} holds no file — generate the kit first (node zurp-o-matic/readme-kit.mjs)`]);
  const { problems, checked, examples, files } = kitUrlProblems(kit, { site: config.site, distDir });
  if (!checked) problems.push(`no file of the kit cites a URL of the site ${config.site} — is it the site of this kit (\`site\` of ${relative(config.root, config.file)})?`);
  if (problems.length) return fail(problems);
  log(
    `OK: ${checked} URL(s) of ${config.site} cited by ${files} of the ${kit.size} file(s) of the README kit, every one a file of ${relative(config.root, distDir) || distDir}` +
      (examples ? ` (${examples} example(s) with a placeholder left out)` : ''),
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
