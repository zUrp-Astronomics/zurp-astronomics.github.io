// A command of the engine run where its npm packages are not installed (packages.mjs): it says which
// one is missing and to run `npm install`, exit 1, without a stack; an import that fails for another
// reason keeps its own message. Each case runs the command as a process, on a copy of the engine in a
// temporary folder, with the packages of the case beside it and none above.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { spawnSync } from 'node:child_process';

import { CONFIG_FILE } from '../config.mjs';
import { ENGINE, SITE_MODULES, SUITE, put } from './support.mjs';

/** The packages the commands of the engine import. */
const PACKAGES = ['astro', 'esbuild', 'js-yaml', 'mustache', 'sharp'];
/** The commands of the engine that import a package, each with arguments it accepts. */
const COMMANDS = [
  ['config.mjs', 'org'],
  ['readme-kit.mjs'],
  ['seedfault.mjs', '--out', 'seedfault'],
  ['kit-urls.mjs'],
  ['publish-gate.mjs'],
  ['member-check/check.mjs', '--config', CONFIG_FILE],
  ['member-check/bundle.mjs'],
];

const roots = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

/** A temporary root holding the engine, its suite left out, and the installed packages `packages`. */
function rootWith(packages = []) {
  const root = mkdtempSync(join(tmpdir(), 'engine-packages-'));
  roots.push(root);
  cpSync(ENGINE, join(root, basename(ENGINE)), { recursive: true, filter: (from) => from !== SUITE });
  mkdirSync(join(root, 'node_modules'));
  for (const name of packages) symlinkSync(join(SITE_MODULES, name), join(root, 'node_modules', name), 'junction');
  return root;
}
/** A command of the engine under `root`, run from there. */
const run = (root, [script, ...args]) => spawnSync(process.execPath, [join(root, basename(ENGINE), script), ...args], { cwd: root, encoding: 'utf8' });
/** What a command says of the package `name` absent, whole. */
const said = (name) => `zurp-o-matic: the npm package ${name} is not installed. Run \`npm install\` at the root of the site, then this command again.\nThe packages to declare in its package.json: zurp-o-matic/setup/README.md, § 2.\n`;

test('1. without any npm package, each command names a missing one and says to run npm install: exit 1, that message alone, no stack', () => {
  const root = rootWith();
  for (const command of COMMANDS) {
    const { status, stdout, stderr } = run(root, command);
    assert.equal(status, 1, `${command[0]}: ${stdout}${stderr}`);
    assert.equal(stdout, '', command[0]);
    assert.ok(PACKAGES.some((name) => stderr === said(name)), `${command[0]}: ${stderr}`);
  }
});

test('2. with one package missing, the message names that one', () => {
  for (const missing of PACKAGES) {
    const root = rootWith(PACKAGES.filter((name) => name !== missing));
    // esbuild is imported by the bundle of the check only.
    const { status, stderr } = run(root, [missing === 'esbuild' ? 'member-check/bundle.mjs' : 'readme-kit.mjs']);
    assert.equal(status, 1, missing);
    assert.equal(stderr, said(missing));
  }
});

test('3. an import that fails for another reason keeps its message: a package that throws, a dependency of a package missing', () => {
  for (const [what, source, message] of [
    ['a package that throws', "throw new Error('js-yaml: broken here');\n", /Error: js-yaml: broken here/],
    ['a dependency of the package missing', "import 'not-there';\nexport default {};\n", /Cannot find package 'not-there' imported from .*js-yaml/],
  ]) {
    const root = rootWith(PACKAGES.filter((name) => name !== 'js-yaml'));
    put(join(root, 'node_modules', 'js-yaml', 'package.json'), JSON.stringify({ name: 'js-yaml', type: 'module', exports: './index.mjs' }));
    put(join(root, 'node_modules', 'js-yaml', 'index.mjs'), source);
    const { status, stderr } = run(root, ['config.mjs', 'org']);
    assert.equal(status, 1, what);
    assert.match(stderr, message, what);
    assert.doesNotMatch(stderr, /is not installed|npm install/, what);
  }
});

test('4. a script of the site that imports the engine is not ended by it: it gets an error of the same message, Node\'s own as its cause', () => {
  const root = rootWith();
  const script = join(root, 'site.mjs');
  put(script, `import { pathToFileURL } from 'node:url';\ntry {\n  await import(pathToFileURL(process.argv[2]).href);\n} catch (e) {\n  console.log(JSON.stringify([e.message, e.cause?.code]));\n}\n`);
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, join(root, basename(ENGINE), 'config.mjs')], { cwd: root, encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  const [message, code] = JSON.parse(stdout);
  assert.ok(PACKAGES.some((name) => `${message}\n` === said(name)), message);
  assert.equal(code, 'ERR_MODULE_NOT_FOUND');
});

test('5. every command of the engine that imports a package is tried here', () => {
  const scripts = ['', 'member-check/'].flatMap((dir) => readdirSync(join(ENGINE, dir)).filter((f) => f.endsWith('.mjs')).map((f) => dir + f));
  const commands = scripts.filter((f) => /process\.argv\[1\]/.test(readFileSync(join(ENGINE, f), 'utf8')) && !['integrity.mjs', 'packages.mjs'].includes(f));
  assert.deepEqual(commands.sort(), COMMANDS.map(([script]) => script).sort());
});
