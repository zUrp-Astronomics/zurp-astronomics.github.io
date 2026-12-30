// The frontier of the engine: its modules import nothing out of its folder but npm dependencies and
// node:, and the one module its configuration names; they name no format, no file and no language
// of an organisation — but its install tool (install/), the one place that knows the formats of an
// install; the engine renders nothing — its text tool (text-line.mjs) is the one module that encodes
// an image, a line of text, and its reader of links (catalog/manual-links.mjs) the one that imports a
// Markdown parser, to read headings and never to render, both for the site that calls them; and
// Mustache, whose internals the README kit's guard leans on, is pinned.
//
// The code of the engine is its modules, this suite and its data set left out (support.mjs,
// engineCode): they are not the engine's, and their fixtures name what the engine may not.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';

import { SNAPSHOT_DIR, SNAPSHOT_FILE, readAndSnapshot } from '../catalog/loader.mjs';
import { manualText } from '../catalog/manual.mjs';
import { ENGINE, SIMULATOR, SITE_LOCKFILE, SITE_PACKAGE, acmeConfig, acmeRoot, engineCode, inEngine, walk, withoutComments } from './support.mjs';

const codeOf = (dir) => walk(dir).filter((f) => /\.(mjs|js|cjs|ts)$/.test(f));

// 1 -------------------------------------------------------------------------------------------------
/**
 * The one import whose target is not a written string that the engine may make: the module of the
 * site its configuration names (`files.interpretation`, zurp-o-matic/catalog/interpretation.mjs) —
 * that path, and no other expression.
 */
const CONFIGURED_IMPORT = /^pathToFileURL\(\s*config\.files\.interpretation\s*\)\.href$/;

/** The argument of each `import(…)` / `require(…)` of `text` whose argument is not a written string, its parentheses balanced. */
function computedImports(text) {
  const out = [];
  for (const m of text.matchAll(/\b(?:import|require)\(\s*(?=[^'"\s)])/g)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    for (; i < text.length && depth; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth--;
    }
    out.push(text.slice(start, i - 1).trim());
  }
  return out;
}

/**
 * What the modules `files` of the engine folder `engineDir` (by default, every module of it) import
 * that they may not: a relative or absolute path out of `engineDir`, a package that is not a
 * dependency of `packageJson`, an import whose target is not a written string — but the module the
 * configuration names (CONFIGURED_IMPORT). `node:` modules are allowed.
 */
function importProblems(engineDir, packageJson, files = codeOf(engineDir)) {
  const pkg = JSON.parse(readFileSync(packageJson, 'utf8'));
  const deps = new Set(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }));
  const problems = [];
  for (const file of files) {
    const text = withoutComments(readFileSync(file, 'utf8'));
    const where = relative(engineDir, file).split(sep).join('/');
    const specifiers = [
      ...[...text.matchAll(/(?:^|[\s;}])(?:import|export)\s+(?:[^'"`;]*?\s+from\s+)?['"]([^'"]+)['"]/g)].map((m) => m[1]),
      ...[...text.matchAll(/\b(?:import|require)\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]),
    ];
    for (const target of computedImports(text)) if (!CONFIGURED_IMPORT.test(target)) problems.push(`${where}: an import of ${target}, not a written path`);
    for (const spec of specifiers) {
      if (spec.startsWith('node:')) continue;
      if (spec.startsWith('.') || spec.startsWith('/') || isAbsolute(spec) || /^[a-z]+:/i.test(spec)) {
        const target = /^[a-z]+:/i.test(spec) && !spec.startsWith('file:') ? null : resolve(dirname(file), spec.replace(/^file:\/\//, ''));
        if (target === null || !(target === engineDir || target.startsWith(engineDir + sep))) problems.push(`${where}: imports ${spec}, out of the engine's folder`);
        continue;
      }
      const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      if (!deps.has(name)) problems.push(`${where}: imports ${spec}, not a dependency of package.json`);
    }
  }
  return problems;
}

test('1. the engine does not leave its folder: its modules import only each other, npm dependencies of the site holding it and node: — an import of the site is caught', () => {
  const modules = engineCode();
  assert.ok(modules.length >= 10, `${modules.length} modules of the engine read`);
  assert.deepEqual(importProblems(ENGINE, SITE_PACKAGE, modules), [], 'the engine imports out of its folder');
  const named = modules.filter((f) => computedImports(withoutComments(readFileSync(f, 'utf8'))).some((t) => CONFIGURED_IMPORT.test(t)));
  assert.deepEqual(named.map((f) => relative(ENGINE, f).split(sep).join('/')), ['catalog/interpretation.mjs'], 'the one import of the site: the module the configuration names, in one place');

  // The same check on an engine written for the occasion: it catches each way out.
  const root = mkdtempSync(join(tmpdir(), 'engine-frontier-'));
  const engine = join(root, 'zurp-o-matic');
  mkdirSync(join(engine, 'catalog'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { 'js-yaml': '^4' } }));
  writeFileSync(join(engine, 'ok.mjs'), "import yaml from 'js-yaml';\nimport { x } from './catalog/inside.mjs';\nimport { join } from 'node:path';\n// import { y } from '../site/lib/texts.mjs'; (a comment)\nexport { x };\n");
  writeFileSync(join(engine, 'catalog', 'inside.mjs'), "export { load } from 'js-yaml';\nexport const x = 1;\n");
  writeFileSync(join(engine, 'catalog', 'site.mjs'), "import { texts } from '../../site/lib/texts.mjs';\nexport const s = texts;\n");
  writeFileSync(join(engine, 'catalog', 'config.mjs'), "export const c = await import('../../site.config.mjs');\n");
  writeFileSync(join(engine, 'other.mjs'), "import pad from 'left-pad';\nconst m = 'x.mjs';\nexport const z = () => import(m);\nexport * from '/etc/passwd';\n");
  // The module the configuration names is the one exception: that path, and no other file of the configuration.
  writeFileSync(join(engine, 'catalog', 'named.mjs'), "import { pathToFileURL } from 'node:url';\nexport const load = (config) => import(pathToFileURL(config.files.interpretation).href);\n");
  writeFileSync(join(engine, 'catalog', 'unnamed.mjs'), "import { pathToFileURL } from 'node:url';\nexport const load = (config) => import(pathToFileURL(config.files.dist).href);\n");
  assert.deepEqual(importProblems(engine, join(root, 'package.json')).sort(), [
    'catalog/config.mjs: imports ../../site.config.mjs, out of the engine\'s folder',
    'catalog/site.mjs: imports ../../site/lib/texts.mjs, out of the engine\'s folder',
    'catalog/unnamed.mjs: an import of pathToFileURL(config.files.dist).href, not a written path',
    'other.mjs: an import of m, not a written path',
    'other.mjs: imports /etc/passwd, out of the engine\'s folder',
    'other.mjs: imports left-pad, not a dependency of package.json',
  ]);
  rmSync(root, { recursive: true, force: true });
});

// 2 -------------------------------------------------------------------------------------------------
/**
 * The formats and files of an organisation's domain — those of an organisation that makes hardware
 * (ESP Web Tools, the STM32 .hex, the Raspberry Pi .img.xz, a web bench, LICENSE-HARDWARE) —, as the
 * code of an engine may not name them.
 * ESP at the start of a word or of a camelCase segment (`ESP_MANIFEST`, `espId`, `isEspManifest`,
 * 'ESP32'), never inside a word (`withoutCodeSpans`, `response`); the others anywhere, case aside.
 */
const FORMATS = [
  ['ESP', /(?<![A-Za-z])[Ee][Ss][Pp]|Esp|ESP/],
  ['manifest.json', /manifest\.json/i],
  ['bench', /bench/i],
  ['.hex', /\.hex/i],
  ['.img.xz', /\.img\.xz/i],
  ['LICENSE-HARDWARE', /LICENSE-HARDWARE/i],
];

/** Each line of the code of `dir` (comments left out) naming one of FORMATS: `<file>:<line>: <format> in <text>`. */
function formatProblems(dir, files = codeOf(dir)) {
  const found = [];
  for (const file of files) {
    withoutComments(readFileSync(file, 'utf8')).split('\n').forEach((line, i) => {
      for (const [format, re] of FORMATS) if (re.test(line)) found.push(`${relative(dir, file).split(sep).join('/')}:${i + 1}: ${format} in ${line.trim()}`);
    });
  }
  return found;
}

/** Whether a module of the engine is of its install tool (install/), the one place that names the formats of an install. */
const ofInstallTool = (file) => inEngine(file).startsWith('install/');

test('2. the code of the engine names no format nor file of an organisation\'s domain — ESP, manifest.json, a bench, .hex, .img.xz, LICENSE-HARDWARE: the organisation declares its artifacts and files (zurp-o-matic.yml), its site interprets them; the install tool (install/) alone names the formats of an install, and no file of an organisation', () => {
  const code = engineCode();
  assert.deepEqual(formatProblems(ENGINE, code.filter((f) => !ofInstallTool(f))), [], 'a format of an organisation named in the engine, out of its install tool');
  // The install tool: the formats of an install are its own, LICENSE-HARDWARE is not.
  const tool = code.filter(ofInstallTool);
  assert.ok(tool.some((f) => inEngine(f) === 'install/install.mjs'), 'the install tool is read');
  const found = formatProblems(ENGINE, tool).map((f) => f.split(' in ')[0].replace(/^.*: /, ''));
  assert.deepEqual([...new Set(found)].sort(), ['.hex', '.img.xz', 'ESP', 'bench', 'manifest.json'], 'the install tool names the formats of an install, and only those');
  // The same check on an engine written for the occasion: it catches each name, and only those.
  const dir = mkdtempSync(join(tmpdir(), 'engine-formats-'));
  writeFileSync(join(dir, 'caught.mjs'), [
    "export const ESP_MANIFEST = 'x';",
    'export const espId = 1;',
    'export const isEspManifest = () => true;',
    "export const chips = ['ESP32'];",
    "export const name = 'manifest.json';",
    "export const suffix = '_bench.html';",
    "export const BenchId = 2;",
    "export const linked = (n) => n.endsWith('.hex') || n.endsWith('.img.xz');",
    "export const licence = 'LICENSE-HARDWARE';",
  ].join('\n'));
  writeFileSync(join(dir, 'clean.mjs'), [
    '// ESP, manifest.json, a bench, .hex: in a comment, history of the engine',
    '/* ESP Web Tools */',
    'export function withoutCodeSpans(t) { return t; }',
    "export const response = 'respond';",
    "export const digest = (h) => h.digest('hex');",
  ].join('\n'));
  assert.deepEqual(formatProblems(dir).map((f) => f.split(' in ')[0]), [
    'caught.mjs:1: ESP',
    'caught.mjs:2: ESP',
    'caught.mjs:3: ESP',
    'caught.mjs:4: ESP',
    'caught.mjs:5: manifest.json',
    'caught.mjs:6: bench',
    'caught.mjs:7: bench',
    'caught.mjs:8: .hex',
    'caught.mjs:8: .img.xz',
    'caught.mjs:9: LICENSE-HARDWARE',
  ], 'nothing of clean.mjs: comments, and words that hold the letters');
  rmSync(dir, { recursive: true, force: true });
});

// 3 -------------------------------------------------------------------------------------------------
/**
 * The languages looked for in the engine: those a site commonly shows (English, French) and a few
 * more — a language is never named, whichever it is.
 */
const LANGUAGES = ['en', 'fr', 'es', 'de', 'it', 'pt', 'nl', 'ja', 'zh', 'ru'];
/**
 * Each line of the code of `dir` (comments left out) naming a language of a manual — one of
 * LANGUAGES or a tag with its region (`pt-BR`) as a whole string —, or a list of them (`MANUAL_LANGS`,
 * `LANGS`): `<file>:<line>: <text>`. The locale given to `localeCompare` is no language of a manual:
 * the sort of a section's products (catalog/assemble.mjs) is out of this rule.
 */
function languageProblems(dir, files = codeOf(dir)) {
  const found = [];
  for (const file of files) {
    withoutComments(readFileSync(file, 'utf8')).split('\n').forEach((line, i) => {
      const named = [...line.matchAll(/(['"`])([a-z]{2,3}(?:-[A-Z]{2})?)\1/g)].filter(
        (m) => (LANGUAGES.includes(m[2]) || m[2].includes('-')) && !/localeCompare\([^)]*$/.test(line.slice(0, m.index)),
      );
      if (named.length || /\b[A-Z_]*LANGS\b/.test(line)) found.push(`${relative(dir, file).split(sep).join('/')}:${i + 1}: ${line.trim()}`);
    });
  }
  return found;
}

test('3. the code of the engine names no language of a manual and holds no list of them: it delivers every language read, the site chooses the one it shows', () => {
  assert.deepEqual(languageProblems(ENGINE, engineCode()), [], 'a language named in the engine');
  const config = acmeConfig();
  assert.ok(![...Object.keys(config), ...Object.keys(config.vocabulary)].some((k) => /lang/i.test(k)), 'no key of the configuration for the languages');
  // The same check on an engine written for the occasion: it catches a language and a list, and
  // leaves a locale of a sort, a comment and the words of the code alone.
  const dir = mkdtempSync(join(tmpdir(), 'engine-langs-'));
  writeFileSync(join(dir, 'caught.mjs'), ["export const first = 'en';", 'export const MANUAL_LANGS = [];', 'export const shown = (f) => f.lang === "fr";', "export const region = 'pt-BR';"].join('\n'));
  writeFileSync(join(dir, 'clean.mjs'), [
    "// 'en' then 'fr': in a comment, history of the engine",
    "export const sort = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });",
    "export const ext = '.md';",
    "export const KIND = 'manual-left-out';",
    "export const formats = new Set(['png', 'jpeg']), digest = (h) => h.digest('hex');",
  ].join('\n'));
  assert.deepEqual(languageProblems(dir).map((f) => f.split(': ')[0]), ['caught.mjs:1', 'caught.mjs:2', 'caught.mjs:3', 'caught.mjs:4'], 'nothing of clean.mjs');
  rmSync(dir, { recursive: true, force: true });
});

// 4 -------------------------------------------------------------------------------------------------
/** The text tool, the one module of the engine that encodes an image: the site calls it, no other module of the engine does. */
const TEXT_TOOL = 'text-line.mjs';
/**
 * The reader of the links and headings of a manual, the one module of the engine that imports
 * markdown-it, to parse and never to render: the site calls it, no other module of the engine does.
 */
const LINK_READER = 'catalog/manual-links.mjs';
/** A Markdown renderer, imported whole or by one of its files. */
const MARKDOWN = /['"](?:markdown-it|marked|remark[\w-]*|rehype[\w-]*|unified|micromark[\w-]*)(?:\/[^'"]*)?['"]/g;

/** What the module `where` of the engine, of code `source`, does that renders, one line each. */
function renderProblems(where, source) {
  const text = withoutComments(source);
  const found = [];
  const renderers = [...text.matchAll(MARKDOWN)].map(([name]) => name.slice(1, -1));
  if (renderers.some((name) => where !== LINK_READER || name !== 'markdown-it')) found.push(`${where}: a Markdown renderer`);
  // `render`, `renderInline`, `renderer.render`, `renderToken`, `['render']`: none of markdown-it's, in the module that may import it.
  if (where === LINK_READER && /render/i.test(text)) found.push(`${where}: Markdown rendered`);
  if (where !== TEXT_TOOL && /\.(?:webp|avif|jpeg|png|resize|toBuffer|toFile)\s*\(/.test(text)) found.push(`${where}: an image encoded`);
  if (where !== TEXT_TOOL && text.includes(TEXT_TOOL)) found.push(`${where}: the text tool used by the engine`);
  if (where !== LINK_READER && text.includes(posix.basename(LINK_READER))) found.push(`${where}: the reader of links used by the engine`);
  // The catalog's modules write no HTML (the README kit, readme-kit.mjs, renders its own templates: Mustache).
  if (where.startsWith('catalog/') && /\brender(?:er)?\b|<\/?(?:p|img|h[1-6]|a)[\s>]/.test(text)) found.push(`${where}: HTML written`);
  return found;
}

test('4. the engine renders nothing: its code imports no Markdown renderer — but its reader of links (catalog/manual-links.mjs), markdown-it, to parse and never to render — and encodes no image — but its text tool (text-line.mjs) —, no module of the engine uses either of the two, its snapshot holds no HTML and no image but the originals — the site renders', async () => {
  const code = engineCode();
  for (const module of [TEXT_TOOL, LINK_READER, 'catalog/manual.mjs']) assert.ok(code.some((f) => inEngine(f) === module), `${module} is read`);
  assert.deepEqual(code.flatMap((f) => renderProblems(inEngine(f), readFileSync(f, 'utf8'))), [], 'the engine renders');

  // The same check on a module written for the occasion: it catches each of them.
  const other = 'catalog/other.mjs';
  const parser = "import MarkdownIt from 'markdown-it';\nconst md = new MarkdownIt({ html: false });\n";
  assert.deepEqual(renderProblems(other, `${parser}md.parse(text, {});`), [`${other}: a Markdown renderer`], 'markdown-it out of the reader of links, even to parse');
  assert.deepEqual(renderProblems(LINK_READER, `${parser}md.parse(text, {}); md.parseInline(title, {});`), [], 'the reader of links parses');
  for (const call of ['md.render(text)', 'md.renderInline(title)', 'md.renderer.render(tokens, md.options, {})', 'md.renderer.renderToken(tokens, 0, {})', "md['render'](text)", 'const { render } = md']) {
    assert.ok(renderProblems(LINK_READER, `${parser}${call};`).includes(`${LINK_READER}: Markdown rendered`), `${call}, in the reader of links`);
  }
  assert.ok(renderProblems(LINK_READER, "import Renderer from 'markdown-it/lib/renderer.mjs';").includes(`${LINK_READER}: a Markdown renderer`));
  assert.ok(renderProblems(LINK_READER, "import { marked } from 'marked';").includes(`${LINK_READER}: a Markdown renderer`), 'markdown-it, and no other');
  assert.deepEqual(renderProblems(other, "import { manualLink } from './manual-links.mjs';"), [`${other}: the reader of links used by the engine`]);
  assert.deepEqual(renderProblems('member-check/other.mjs', "const m = await import('../catalog/manual-links.mjs');"), ['member-check/other.mjs: the reader of links used by the engine']);
  assert.deepEqual(renderProblems(other, "import { textLine } from '../text-line.mjs';"), [`${other}: the text tool used by the engine`]);
  assert.deepEqual(renderProblems(other, 'await sharp(b).rotate().resize({ width: 9 }).webp({ quality: 8 });'), [`${other}: an image encoded`]);
  assert.deepEqual(renderProblems(other, "// import MarkdownIt from 'markdown-it'; sharp(b).webp()"), [], 'a comment is not code');

  // The snapshot of the data set: the Markdown of each tab, no HTML; beside it, the originals only.
  const root = acmeRoot();
  const sim = join(root, 'sim');
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR });
  /** The folder of a product's repository in the simulator: the last part of its URL. */
  const repoOf = (p) => join(sim, 'repos', p.repo.split('/').pop());
  const tabs = snapshot.products.flatMap((p) => p.manual?.tabs ?? []);
  assert.ok(tabs.length >= 5, `${tabs.length} tabs read`);
  for (const t of tabs) assert.deepEqual(Object.keys(t), ['id', 'files'], `${t.id}: no html`);
  for (const p of snapshot.products) {
    for (const t of p.manual?.tabs.flatMap((x) => x.files) ?? []) {
      assert.deepEqual(Object.keys(t), ['lang', 'file', 'markdown', 'images'], `${t.file}: no html`);
      assert.equal(t.markdown, manualText(readFileSync(join(repoOf(p), t.file))));
    }
  }
  assert.doesNotMatch(readFileSync(join(root, SNAPSHOT_FILE), 'utf8'), /<p>|<img |<h[12]>|<a href/, 'no HTML in the snapshot');
  const kept = readdirSync(join(root, SNAPSHOT_DIR, 'manual'));
  assert.ok(kept.length >= 2, `${kept.length} images of the manuals kept`);
  for (const f of kept) {
    const p = snapshot.products.find((q) => q.manual?.images.some((i) => i.file === f));
    const image = p?.manual.images.find((i) => i.file === f);
    assert.ok(image, `${f}: an image of a manual`);
    assert.equal(f, `${image.sha256}${image.source.slice(image.source.lastIndexOf('.'))}`, `${f}: named after the SHA-256 of its bytes, with the extension of its source (not re-encoded)`);
    assert.ok(readFileSync(join(root, SNAPSHOT_DIR, 'manual', f)).equals(readFileSync(join(repoOf(p), image.source))), `${f}: the original bytes`);
  }
  rmSync(root, { recursive: true, force: true });
});

// 5 -------------------------------------------------------------------------------------------------
test('5. Mustache is pinned to the exact version of the lockfile of the site holding the engine: the guard of the kit leans on its internals (Context.lookup, Writer.renderPartial)', () => {
  const pkg = JSON.parse(readFileSync(SITE_PACKAGE, 'utf8'));
  const lock = JSON.parse(readFileSync(SITE_LOCKFILE, 'utf8'));
  const locked = lock.packages['node_modules/mustache'].version;
  assert.match(locked, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.dependencies.mustache, locked, 'package.json: an exact version, the lockfile’s — no range');
  assert.equal(lock.packages[''].dependencies.mustache, locked, 'package-lock.json: the root’s declaration, the same');
});
