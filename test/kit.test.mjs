// The tests of this site's README kit: its coherence with the site (zurp-o-matic/kit-urls.mjs) —
// every URL of the site a file of the kit cites is a file of the built site, read in the kit's
// output, never in a list; a URL added to one of the site's templates is checked, a file gone from
// dist/ is caught —, the guard of zurp-o-matic/readme-kit.mjs on the site's templates (a name a
// template shows that its view does not hold fails the kit).
// The engine's own properties of the kit — its templates, its guide, the signal workflow, the members
// against the kit, the URLs in a text, the guard on any organisation's templates — are proved by
// the engine's own suite (zurp-o-matic/test/, `node --test zurp-o-matic/test/*.test.mjs`); its
// templates neutral, no text of an organisation in them, by the repository of the engine, of which
// zurp-o-matic/ is a copy.
//
// Run with `npm test` (needs `npm ci`). The kit is generated in a temporary site root (a copy of
// zurp-o-matic.yml, content/ and the simulator); its dist/ is written by the test.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { readAndSnapshot } from '../zurp-o-matic/catalog/loader.mjs';
import { KIT_DIR, kitUrlProblems, readKit, siteUrlsIn } from '../zurp-o-matic/kit-urls.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = join(ROOT, 'zurp-o-matic');

/** A temporary dist/: a file at each path. */
function makeDist(dir, paths) {
  for (const p of paths) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), 'x');
  }
  return dir;
}

// 2 -------------------------------------------------------------------------------------------------
test('2. the kit of the simulator, through the command: every file it writes cites the site and is checked; a file gone from dist/, a URL added to a template — even encoded in another — fail, naming the URL and the file of the kit', async () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'zurp-o-matic.yml'), join(root, 'zurp-o-matic.yml'));
  // The site's interpretation (`files.interpretation`), where the configuration names it: the real one.
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(join(ROOT, 'catalog-simulator'), join(root, 'catalog-simulator'), { recursive: true });
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' } });
  const config = readConfig(root);
  const kitCmd = () => execFileSync(process.execPath, [join(ENGINE, 'readme-kit.mjs'), '--root', root], { stdio: 'pipe' });
  const check = () => spawnSync(process.execPath, [join(ENGINE, 'kit-urls.mjs'), '--root', root], { encoding: 'utf8' });

  // Without the kit, or without dist/: a failure that says what to run.
  let run = check();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no README kit at .* — generate the kit first \(node zurp-o-matic\/readme-kit\.mjs\)/);
  assert.doesNotMatch(run.stderr, /npm run/, 'the engine names no script of the site');
  kitCmd();
  run = check();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no built site at .*\/dist — run the build first/);

  // Every file the kit writes cites the site, but the check of a member (the engine's code,
  // bundled: it names no site); dist/ gets a file at each path cited.
  const kit = readKit(join(root, KIT_DIR));
  const SCRIPT = 'readme-kit/check/member-check.mjs';
  assert.ok(kit.size >= 14 && kit.has('profile/README.md') && kit.has('readme-kit/README.md') && kit.has('readme-kit/footer.md') && kit.has('readme-kit/repos/kraken.md'));
  assert.ok(kit.has(SCRIPT) && kit.has('readme-kit/check/zurp-o-matic.yml') && kit.has('readme-kit/member-check.yml'), 'the check, the configuration and the step of CI');
  const cited = new Set();
  for (const [name, text] of kit) {
    const urls = siteUrlsIn(text, config.site).filter((u) => !u.example);
    if (name === SCRIPT) {
      assert.deepEqual(urls, [], `${name} cites no site`);
      continue;
    }
    assert.ok(urls.length > 0, `${name} cites the site`);
    for (const u of urls) cited.add(u.path);
  }
  // Among them: the site's root, a product page, the status JSON given to shields.io, the guide's avatar.
  for (const path of ['index.html', 'kraken/index.html', 'brand/posters/kraken.webp', 'brand/status/kraken.json', 'brand/badges/kraken/hardware.svg', 'brand/signature.png', 'brand/avatar.png', 'brand/social/kraken.jpg']) {
    assert.ok(cited.has(path), `${path}: cited by the kit`);
  }
  assert.ok(![...cited].some((p) => p === null || p.includes('<')), 'no example is a path');
  const examples = kitUrlProblems(new Map([['g', kit.get('readme-kit/README.md')]]), { site: config.site, distDir: root }).examples;
  assert.ok(examples >= 3, `the guide's examples (<produit>, <slug>) left out: ${examples}`);
  const dist = makeDist(config.files.dist, cited);
  run = check();
  assert.equal(run.status, 0, run.stderr);
  const { checked } = kitUrlProblems(kit, { site: config.site, distDir: dist });
  assert.ok(run.stdout.startsWith(`OK: ${checked} URL(s) of https://zurp-astronomics.github.io cited by ${kit.size - 1} of the ${kit.size} file(s) of the README kit, every one a file of dist`), run.stdout);

  // A file gone from dist/: every file of the kit citing it says so.
  rmSync(join(dist, 'brand', 'signature.png'));
  run = check();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^FAIL: 2 problem\(s\)/);
  for (const name of ['readme-kit/footer.md', 'readme-kit/README.md']) {
    assert.ok(run.stderr.includes(`  - ${name}: https://zurp-astronomics.github.io/brand/signature.png is not a file of the built site (dist/brand/signature.png)\n`), `${name}\n${run.stderr}`);
  }
  writeFileSync(join(dist, 'brand', 'signature.png'), 'x');
  assert.equal(check().status, 0);

  // A URL of the site added to a template, with no file behind it: caught the day it is added.
  const footer = join(root, 'content', 'readme-kit', 'product-footer.md');
  const original = readFileSync(footer, 'utf8');
  assert.ok(original.includes('<!-- {{{footer.end}}} -->'));
  writeFileSync(footer, original.replace('<!-- {{{footer.end}}} -->', '<p><img src="{{{siteUrl}}}/brand/added-by-this-test.svg"></p>\n<!-- {{{footer.end}}} -->'));
  kitCmd();
  run = check();
  assert.equal(run.status, 1);
  assert.equal(
    run.stderr,
    'FAIL: 1 problem(s) of the README kit against the built site\n  - readme-kit/footer.md: https://zurp-astronomics.github.io/brand/added-by-this-test.svg is not a file of the built site (dist/brand/added-by-this-test.svg)\n',
  );
  writeFileSync(footer, original);

  // The same, encoded in another URL (a shields.io endpoint), in every product's header.
  const header = join(root, 'content', 'readme-kit', 'product-header.md');
  writeFileSync(header, readFileSync(header, 'utf8').replace('</div>', '![x](https://img.shields.io/endpoint?url={{#urlencode}}{{{siteUrl}}}/brand/added/{{{slug}}}.json{{/urlencode}})\n</div>'));
  kitCmd();
  run = check();
  assert.equal(run.status, 1);
  const slugs = [...kit.keys()].filter((n) => n.startsWith('readme-kit/repos/')).map((n) => n.slice('readme-kit/repos/'.length, -'.md'.length));
  assert.match(run.stderr, new RegExp(`^FAIL: ${slugs.length} problem\\(s\\)`));
  for (const slug of slugs) {
    assert.ok(run.stderr.includes(`  - readme-kit/repos/${slug}.md: https://zurp-astronomics.github.io/brand/added/${slug}.json is not a file of the built site (dist/brand/added/${slug}.json)\n`), slug);
  }
  rmSync(root, { recursive: true, force: true });
});

// 3 -------------------------------------------------------------------------------------------------
test('3. a template naming a value its view does not have fails the kit, nothing written, naming the template file and every absent name — a variable or a section, in every form, a partial too; a value present but empty (null, \'\', false, an empty list) and the helpers are names of the view', async () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'zurp-o-matic.yml'), join(root, 'zurp-o-matic.yml'));
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(join(ROOT, 'catalog-simulator'), join(root, 'catalog-simulator'), { recursive: true });
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' } });
  const out = join(root, KIT_DIR);
  const kitCmd = () => spawnSync(process.execPath, [join(ENGINE, 'readme-kit.mjs'), '--root', root], { encoding: 'utf8' });
  const templates = join(root, 'content', 'readme-kit');
  /** `from` replaced by `to` in a file of the templates; returns what puts it back. */
  const edit = (file, from, to) => {
    const path = join(templates, file);
    const text = readFileSync(path, 'utf8');
    assert.ok(text.includes(from), `${file}: ${from}`);
    writeFileSync(path, text.replace(from, to));
    return () => writeFileSync(path, text);
  };

  // zUrp Astronomics' templates name only values of their views.
  let run = kitCmd();
  assert.equal(run.status, 0, run.stderr);
  assert.ok(readKit(out).has('readme-kit/repos/kraken.md'));

  // Names the engine's views do not hold — the values of the product header before the routes went to
  // the templates —, in every form: escaped, as is (both ways), a section, an inverted one, a name in a
  // section (not found there nor higher), a dotted name, a partial not given; one also in a partial.
  // `slug`, in the section, is found higher in the context: not absent. Twice the same: named once.
  const backHeader = edit(
    'product-header.md',
    '</div>',
    '{{plateUrl}} {{{pageUrl}}} {{&posterUrl}} {{#statusBadgeUrl}}x{{/statusBadgeUrl}} {{^placeholders}}y{{/placeholders}} {{#header}}{{socialUrl}} {{slug}}{{/header}} {{header.avatarUrl}} {{plateUrl}} {{> placeholderSize}}\n</div>',
  );
  // `homepage`: no field of a product (`url` became one, of the engine's base: zurp-o-matic/catalog/natures.mjs).
  const backTable = edit('projects-table.md', '</tr>', '<td>{{homepage}}</td>\n</tr>');
  run = kitCmd();
  assert.equal(run.status, 1, run.stdout);
  assert.ok(
    run.stderr.includes(
      'readme-kit: the templates name 9 value(s) their view does not have — Mustache would show them empty; nothing is written.\n' +
        '  - content/readme-kit/projects-table.md: homepage\n' +
        '  - content/readme-kit/product-header.md: plateUrl, pageUrl, posterUrl, statusBadgeUrl, placeholders, socialUrl, header.avatarUrl, {{> placeholderSize}}\n',
    ),
    run.stderr,
  );
  rmSync(out, { recursive: true, force: true });
  run = kitCmd();
  assert.equal(run.status, 1);
  assert.equal(existsSync(out), false, 'nothing is written');
  backHeader();
  backTable();

  // Present but empty is not absent: null, '', false, an empty list — named directly, dotted, or in a
  // section of the object that holds them; and the helpers of the view, `badge` and `urlencode`.
  const backValues = edit('kit.yml', '  hardwareAlt: hardware licence\n', "  hardwareAlt: hardware licence\n  nothing: null\n  emptyText: ''\n  shown: false\n  none: []\n");
  edit(
    'product-header.md',
    '</div>',
    '[{{header.nothing}}{{{header.emptyText}}}{{#header.shown}}x{{/header.shown}}{{#header.none}}y{{/header.none}}]' +
      '[{{#header}}{{&nothing}}{{emptyText}}{{^shown}}{{^none}}z{{/none}}{{/shown}}{{/header}}]' +
      '{{#badge}}label|message|blue{{/badge}} {{#urlencode}}{{{siteUrl}}}/{{/urlencode}}\n</div>',
  );
  run = kitCmd();
  assert.equal(run.status, 0, run.stderr);
  assert.ok(
    readFileSync(join(out, 'readme-kit', 'repos', 'kraken.md'), 'utf8').includes('[][z]![label: message](https://img.shields.io/badge/label-message-blue) https%3A%2F%2Fzurp-astronomics.github.io%2F\n</div>'),
  );
  backValues();
  rmSync(root, { recursive: true, force: true });
});
