// The tests of the site: the catalog rules we wrote ourselves, and the README kit the organisation
// consumes. One test per rule of the list the human kept, nothing else (ticket #79): the site is a
// showcase the human looks at on every deployment; only what breaks invisibly is tested. What installs
// has its own file, test/install.test.mjs.
//
// Run with `npm test` (needs `npm ci`). A case the simulator does not hold is built in a temporary
// simulator (makeSim); a temporary site root (tempRoot) when the build's snapshot is needed: the
// loader empties .zurp-catalog/ of its root, never the repository's.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import yaml from 'js-yaml';
import Mustache from 'mustache';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { githubBackend, simulatorBackend } from '../zurp-o-matic/catalog/source.mjs';
import { readRepoProducts } from '../zurp-o-matic/catalog/read.mjs';
import { readAndSnapshot } from '../zurp-o-matic/catalog/loader.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { ENGLISH_MARKDOWN, LICENSE_KINDS, catalogContent, englishContent, licenseContent, manualContent, siteContent } from '../src/lib/content.mjs';
import { fixedOf, productLangs, sheetValue, versionsOf } from '../src/lib/languages.mjs';
import { shelfId } from '../src/lib/home.mjs';
import { licenseStamps } from '../src/lib/license-stamp.mjs';
import { readmeKitValues, withInterpretation } from '../src/lib/catalog-interpretation.mjs';
import { CHECK_NODE, CHECK_STEP, CHECK_WORKFLOW, KIT_CHECK, SIGNAL_EVENT, SIGNAL_SECRET, SIGNAL_WORKFLOW, WORKFLOW_DIRS, checkLine, checkSource } from '../zurp-o-matic/catalog/member-kit.mjs';
import { ESP_CHIP_FAMILIES, ESP_WEB_TOOLS_VERSION } from '../src/lib/install.mjs';
import { SIGNATURE_WIDTH, signaturePng, signatureTexts } from '../src/lib/signature-image.mjs';

/**
 * The address where the site publishes the file of `route`, a route of src/pages/ (its `[params]` filled):
 * the route's file makes it, so moving or renaming one is caught by the test that asks for it.
 */
function published(route, params = {}) {
  assert.ok(existsSync(join(ROOT, 'src', 'pages', `${route}.ts`)), `src/pages/${route}.ts: the route of a published address`);
  return `${config.site}/${route.replace(/\[(\w+)\]/g, (_, name) => params[name])}`;
}

/**
 * The problems of `kinds` (zurp-o-matic/catalog/problems.mjs), by repository in their order, the
 * messages of each: what the snapshot listed per kind before its one list of problems.
 */
function kindByRepo(problems, ...kinds) {
  const out = [];
  for (const p of problems) {
    if (!kinds.includes(p.kind)) continue;
    let entry = out.find((e) => e.repo === p.repo);
    if (!entry) out.push((entry = { repo: p.repo, problems: [] }));
    entry.problems.push(p.message);
  }
  return out;
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SIM = join(ROOT, 'catalog-simulator');
/** The engine's configuration of the site (zurp-o-matic.yml): its organisation, folders and vocabulary. */
const config = readConfig(ROOT);
const { org } = config;
const SIMULATOR = { ZURP_CATALOG: 'simulator' };

const VALID_SHEET = `name: Gizmo
tagline: A gizmo.
slogan: Gizmo all the things
category: Gadget
section: gadgets
status: wip
description:
  - First paragraph.
poster: poster.png
posterAlt: Gizmo poster.
accent: '#123456'
`;
const PNG = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } }).png().toBuffer();
const gizmo = (sheet = VALID_SHEET, extra = {}) => ({ '9_Assets/zurp.yml': sheet, '9_Assets/poster.png': PNG, ...extra });

/** A temporary simulator: repos { name: { path: content } }, releases { name: [...] }, licenses { name: license }. */
function makeSim(repos, { releases = {}, licenses = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'zurp-sim-'));
  const write = (path, content) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  for (const [name, files] of Object.entries(repos)) {
    mkdirSync(join(dir, 'repos', name), { recursive: true });
    for (const [path, content] of Object.entries(files)) write(join(dir, 'repos', name, path), content);
  }
  for (const [name, list] of Object.entries(releases)) write(join(dir, 'releases', `${name}.json`), JSON.stringify(list));
  for (const [name, license] of Object.entries(licenses)) write(join(dir, 'licenses', `${name}.json`), JSON.stringify(license));
  return dir;
}
const readSim = (dir) => readRepoProducts(simulatorBackend(dir, { org }), { config });
/** The products read, as the pages read them: with the site's interpretation (src/data/catalog.ts), the bytes those read. */
const asPages = (products) => products.map((p) => withInterpretation(p, (sha256) => p.artifactFiles.get(sha256)));

/** A temporary site root: a copy of zurp-o-matic.yml, of content/ and of the simulator, which `edit(simDir)` may change. */
function tempRoot(edit = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'zurp-o-matic.yml'), join(root, 'zurp-o-matic.yml'));
  // The site's interpretation (`files.interpretation`), where the configuration names it: the real one.
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(SIM, join(root, 'catalog-simulator'), { recursive: true });
  edit(join(root, 'catalog-simulator'));
  return root;
}

/** The build's snapshot of a temporary root, and the catalog the scripts after the build assemble from it. */
async function built(root) {
  await readAndSnapshot({ root, env: SIMULATOR });
  const snapshotFile = join(root, '.zurp-catalog', 'remote.json');
  return { snapshotFile, ...(await loadBuiltCatalog({ snapshotFile, root })) };
}

// 5 -------------------------------------------------------------------------------------------------
test('5. licences: a recognised spdx_id gives its stamp, NOASSERTION the generic one, null none; the hardware licence is the first line of LICENSE-HARDWARE, none without the file', async () => {
  const texts = licenseContent(ROOT);
  const sim = makeSim(
    {
      alpha: gizmo(VALID_SHEET, { 'LICENSE-HARDWARE': '\n  Open Community License (OCL v1.1)\n\nThe text of the licence.\n' }),
      bravo: gizmo(),
      charlie: gizmo(),
    },
    {
      licenses: {
        alpha: { key: 'gpl-3.0', name: 'GNU General Public License v3.0', spdx_id: 'GPL-3.0', url: null, node_id: 'n' },
        bravo: { key: 'other', name: 'Other', spdx_id: 'NOASSERTION', url: null, node_id: 'o' },
        charlie: null,
      },
    },
  );
  const read = (await readSim(sim)).products;
  // The engine delivers the file the configuration declares (`repoFiles`) as written, or null; the site reads its first line.
  assert.deepEqual(read.map((p) => [p.slug, p.repoFiles]), [
    ['alpha', { 'LICENSE-HARDWARE': '\n  Open Community License (OCL v1.1)\n\nThe text of the licence.\n' }],
    ['bravo', { 'LICENSE-HARDWARE': null }],
    ['charlie', { 'LICENSE-HARDWARE': null }],
  ]);
  assert.ok(read.every((p) => !('hardwareLicense' in p)), 'no hardware licence in the engine: the site makes it');
  const products = asPages(read);
  const stamps = Object.fromEntries(products.map((p) => [p.slug, { p, ...licenseStamps(p, texts) }]));
  assert.equal(stamps.alpha.software.text, 'Logiciel · GPL-3.0');
  assert.equal(stamps.bravo.software.label, texts.software.unrecognised);
  assert.equal(stamps.charlie.p.license, null);
  assert.equal(stamps.charlie.software, null);
  assert.deepEqual(stamps.alpha.p.hardwareLicense, { title: 'Open Community License (OCL v1.1)' });
  assert.equal(stamps.alpha.hardware.text, 'Matériel · OCL v1.1');
  assert.equal(stamps.bravo.p.hardwareLicense, null, 'no LICENSE-HARDWARE: no hardware licence');
  assert.equal(stamps.bravo.hardware, null);
});

// 6 -------------------------------------------------------------------------------------------------
/** A fetch answering like api.github.com for `repos` and `files` ({ 'Repo/path': bytes }); 404 elsewhere; `fail` answers `status` to URLs holding `match`. */
function mockGitHub({ repos, files, fail }) {
  return async (url) => {
    if (fail && url.includes(fail.match)) return new Response('boom', { status: fail.status });
    const path = new URL(url).pathname;
    if (path === '/orgs/zUrp-Astronomics/repos') {
      return Response.json(repos.map((name) => ({ name, html_url: `https://github.com/zUrp-Astronomics/${name}`, license: null })));
    }
    const m = path.match(/^\/repos\/zUrp-Astronomics\/([^/]+)\/(contents\/(.+)|releases)$/);
    if (m?.[2] === 'releases') return Response.json([]);
    const key = m && `${decodeURIComponent(m[1])}/${decodeURIComponent(m[3])}`;
    return key in files ? new Response(files[key]) : new Response('{"message":"Not Found"}', { status: 404 });
  };
}

test('6. GitHub: a failed request fails the build, except the 404 of a sheet, a poster or LICENSE-HARDWARE — a poster absent publishes its product without one', async () => {
  const repos = ['Alpha', 'Bravo', 'Charlie'];
  const files = { 'Bravo/9_Assets/zurp.yml': VALID_SHEET, 'Charlie/9_Assets/zurp.yml': VALID_SHEET, 'Charlie/9_Assets/poster.png': PNG };
  const read = (fail) => readRepoProducts(githubBackend({ org, fetchImpl: mockGitHub({ repos, files, fail }) }), { config });
  // Alpha: no sheet (404); Bravo: no poster (404), published without one; Charlie: no LICENSE-HARDWARE (404).
  const { products, problems } = await read();
  assert.deepEqual(products.map((p) => [p.slug, p.repoFiles, p.posterPath]), [['bravo', { 'LICENSE-HARDWARE': null }, null], ['charlie', { 'LICENSE-HARDWARE': null }, '9_Assets/poster.png']]);
  assert.deepEqual(asPages(products).map((p) => [p.slug, p.hardwareLicense]), [['bravo', null], ['charlie', null]]);
  assert.deepEqual(kindByRepo(problems, 'product-skipped'), []);
  assert.deepEqual(kindByRepo(problems, 'poster-left-out').map((s) => s.repo), ['Bravo']);
  for (const fail of [
    { match: '/orgs/', status: 502 },
    { match: 'Charlie/contents/9_Assets/zurp.yml', status: 500 },
    { match: 'Charlie/contents/9_Assets/poster.png', status: 403 },
    { match: 'Charlie/contents/LICENSE-HARDWARE', status: 500 },
    { match: 'Charlie/releases', status: 502 },
  ]) {
    await assert.rejects(read(fail), new RegExp(`HTTP ${fail.status}`), fail.match);
  }
  const offline = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(readRepoProducts(githubBackend({ org, fetchImpl: offline }), { config }), /fetch failed/);
});

// The product header of Kraken, exactly as campaign #81 fixed it (ticket #83); the others differ by the slug only.
const KRAKEN_HEADER = `<!-- zurp-readme-header:begin — paste this block once, never again: the poster and the badges update themselves at each build of the site — do not edit it -->
<div align="center">

<a href="https://zurp-astronomics.github.io/kraken/"><img src="9_Assets/kraken.webp" alt="zUrp Astronomics product poster" width="420"></a>

![status](https://img.shields.io/endpoint?url=https%3A%2F%2Fzurp-astronomics.github.io%2Fbrand%2Fstatus%2Fkraken.json)
![software licence](https://zurp-astronomics.github.io/brand/badges/kraken/software.svg)
![hardware licence](https://zurp-astronomics.github.io/brand/badges/kraken/hardware.svg)

</div>

<!-- zurp-readme-header:end -->`;

// The footer block of every product README (ticket #115), byte for byte: the plate (a link to the
// site), the signature, the two links in text — and nothing else, no product name.
const FOOTER = `<!-- zurp-readme-footer:begin — paste this block once, at the end of the README, never again: the plate and the signature update themselves at each build of the site — do not edit it -->
<p align="center"><a href="https://zurp-astronomics.github.io/"><img src="https://zurp-astronomics.github.io/brand/zurp-plate.webp" alt="zUrp Astronomics enamel plate" width="400"></a></p>

<p align="center"><img src="https://zurp-astronomics.github.io/brand/signature.png" alt="zUrp Astronomics signature" width="400"></p>

<p align="center"><a href="https://zurp-astronomics.github.io/">Website</a> · <a href="https://github.com/zUrp-Astronomics">GitHub organisation</a></p>
<!-- zurp-readme-footer:end -->`;

// 7 -------------------------------------------------------------------------------------------------
test('7. the README kit is generated from the built catalog: one header per product, no Mustache marker left empty; a product without a poster (Berserker) shows none, in its header or in the organisation README', async () => {
  const root = tempRoot();
  const { snapshotFile, products } = await built(root);
  const out = join(root, 'kit');
  execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--catalog', snapshotFile, '--out', out], { stdio: 'pipe' });
  const headers = readdirSync(join(out, 'readme-kit', 'repos')).sort();
  assert.deepEqual(headers, products.map((p) => `${p.slug}.md`).sort(), 'one header per product of the built catalog');
  const files = ['profile/README.md', 'readme-kit/README.md', 'readme-kit/footer.md', ...headers.map((h) => `readme-kit/repos/${h}`)];
  for (const f of files) {
    // A GitHub Actions expression `${{ … }}` of a workflow extract is text, not a marker (guide, § 6).
    const text = readFileSync(join(out, f), 'utf8').replace(/\$\{\{ [^{}]+ \}\}/g, '');
    assert.doesNotMatch(text, /\{\{|\}\}|<%|%>/, `${f}: a marker left as is`);
    assert.doesNotMatch(text, /="\s*"|\]\(\s*\)|!\[\s*\]|<a href="[^"]+">\s*<\/a>|<!--\s*—/, `${f}: a marker filled with nothing`);
  }
  assert.ok(products.some((p) => p.slug === 'kraken'), 'Kraken is in the built catalog (its header is checked as written)');
  // Kraken's block, byte for byte the one its README carries (campaign #81): its sheet names kraken.webp.
  assert.equal(readFileSync(join(out, 'readme-kit', 'repos', 'kraken.md'), 'utf8').trim(), KRAKEN_HEADER);
  // The poster each sheet names (`poster:`), by its path in the product repository: Basilisk's
  // poster.png and Unicorn's unicorn.png, not a <slug>.webp they do not have. Berserker names none:
  // the engine publishes it without a poster (`posterPath` null).
  const posterOf = (p) => {
    const named = yaml.load(readFileSync(join(SIM, 'repos', p.slug, '9_Assets', 'zurp.yml'), 'utf8')).poster;
    return named === undefined ? null : `9_Assets/${named}`;
  };
  assert.deepEqual(
    ['basilisk', 'unicorn', 'kraken', 'berserker'].map((slug) => products.find((p) => p.slug === slug).posterPath),
    ['9_Assets/poster.png', '9_Assets/unicorn.png', '9_Assets/kraken.webp', null],
  );
  for (const p of products) {
    const header = readFileSync(join(out, 'readme-kit', 'repos', `${p.slug}.md`), 'utf8');
    assert.equal(p.posterPath, posterOf(p), `${p.slug}: the poster its sheet names`);
    assert.ok(header.includes(`/brand/badges/${p.slug}/hardware.svg`), p.slug);
    assert.ok(!header.includes('/brand/posters/'), `${p.slug}: no poster URL in the product header`);
    if (p.posterPath === null) {
      // Without a poster: the block of the human's decision without its poster line, no image of a file that is not there.
      assert.ok(!header.includes('<img'), `${p.slug}: no poster in its header\n${header}`);
      assert.equal(header.trim(), KRAKEN_HEADER.replaceAll('kraken', p.slug).replace(/<a href="[^"]*"><img src="9_Assets\/[^"]*"[^\n]*<\/a>\n/, ''), p.slug);
      continue;
    }
    // Ticket #83: the poster by its relative path in the product repository; the badges stay absolute.
    assert.ok(header.includes(`<img src="${posterOf(p)}"`), p.slug);
    assert.ok(existsSync(join(SIM, 'repos', p.slug, posterOf(p))), `${p.slug}: the header's poster is a file of its repository`);
    // Byte for byte, the block of the human's decision (campaign #81), its product's slug and poster in it.
    assert.equal(header.trim(), KRAKEN_HEADER.replaceAll('kraken', p.slug).replace(`9_Assets/${p.slug}.webp`, posterOf(p)), p.slug);
    // The badge addresses of the kit are those the site publishes them at (its routes; every URL of
    // the site the kit cites is checked in dist/ by zurp-o-matic/kit-urls.mjs).
    const status = published('brand/status/[slug].json', { slug: p.slug });
    assert.ok(header.includes(`(https://img.shields.io/endpoint?url=${encodeURIComponent(status)})`), `${p.slug}: the status JSON where the site publishes it`);
    for (const kind of LICENSE_KINDS) assert.ok(header.includes(`(${published('brand/badges/[slug]/[kind].svg', { slug: p.slug, kind })})`), `${p.slug}: the ${kind} badge where the site publishes it`);
  }
  assert.ok(FOOTER.includes(`"${published('brand/signature.png')}"`), 'the signature where the site publishes it');
  // Ticket #115: one footer block for every product, byte for byte, out of repos/ (it names no product).
  assert.equal(readFileSync(join(out, 'readme-kit', 'footer.md'), 'utf8').trim(), FOOTER);
  // The guide's § 6 (tickets #96, #101): the workflow extract keeps its expression, the dispatch names the site's repository.
  const guide = readFileSync(join(out, 'readme-kit', 'README.md'), 'utf8');
  // Ticket #115: § 2 names the footer block, where it is published, its markers, its two images, and
  // its skeleton closes on it in place of the hand-written signature.
  assert.ok(guide.includes('[`zUrp-Astronomics/.github` → `readme-kit/footer.md`](https://github.com/zUrp-Astronomics/.github/blob/main/readme-kit/footer.md)'));
  assert.ok(guide.includes('<!-- zurp-readme-footer:begin … -->') && guide.includes('<!-- zurp-readme-footer:end -->'));
  assert.ok(guide.includes('https://zurp-astronomics.github.io/brand/zurp-plate.webp') && guide.includes('https://zurp-astronomics.github.io/brand/signature.png'));
  assert.ok(!guide.includes('… la signature …'), 'the skeleton shows the footer block, not a hand-written signature');
  // Ticket #98: the org's real secret, no placeholder left.
  assert.ok(guide.includes('GH_TOKEN: ${{ secrets.ZURP_SITE_DISPATCH }}'), 'the GitHub expression of the workflow extract, as written');
  assert.ok(!guide.includes('<SECRET>'), 'no <SECRET> placeholder left in the guide');
  assert.ok(guide.includes('gh api repos/zUrp-Astronomics/zurp-astronomics.github.io/dispatches -f event_type=zurp-catalog'));
  // Ticket #101: the README sentence of the contract (the human's, 2026-10-12), word for word — with
  // the browsers for an ESP, without them for an STM32 or an RPi — and no ESP Launchpad left.
  // Ticket #102: the ESP sentence names the browsers of ESP Web Tools (the human's, 2026-10-12), not ESP Launchpad's.
  assert.ok(guide.includes('Install it from your browser on the [product page](https://zurp-astronomics.github.io/<slug>/) (Firefox, Chrome or Edge).\n'));
  assert.ok(!guide.includes('(Chrome or Edge)'), 'no ESP Launchpad browser list left in the guide');
  assert.ok(guide.includes('Install it from your browser on the [product page](https://zurp-astronomics.github.io/<slug>/).\n'));
  assert.ok(guide.includes('## 6. Publier un logiciel'));
  // The values of the site's domain in § 6 come from the site's interpretation (`readmeKitValues`), never the engine.
  assert.ok(guide.includes("**qui porte au moins un fichier lu** — un fichier\ninstallable, `manifest.json`, un `*.hex` ou un `*.img.xz`, ou un fichier de fabrication (§ 5,"), 'the manifest\'s exact name; the release read, the fabrication files of § 5 included (ticket #156)');
  // Ticket #156: § 5 says the name of the zip of fabrication, from the site's value, that it is
  // attached to the release, that the files of § 5 may be attached one by one, and that one release
  // is read — it carries all the product publishes, a release of the fabrication alone takes the install away.
  assert.ok(guide.includes('### Les fichiers de fabrication dans la release'));
  assert.ok(guide.includes(`\`<Produit>-v<version>${readmeKitValues.fabZip}\``) && guide.includes(`\`<Produit>-<Carte>-v<version>${readmeKitValues.fabZip}\``), 'the name of the zip, one per board');
  assert.ok(guide.includes('- **On l\'attache à la release**') && guide.includes('- **On peut aussi attacher les fichiers du tableau un par un**'));
  assert.ok(guide.includes('- **Une seule release est lue par produit**') && guide.includes('une release qui ne porterait que la fabrication ferait disparaître l\'install de la page'));
  assert.doesNotMatch(guide, /sans fichier installable laisse publiée/, 'no rule of the release read by its installable files alone');
  // Ticket #158: § 5 names the mechanical files of 2_Hardware/ and 3_3D-Models/ like the boards, `-v`
  // and the version required, the part in lower case with dashes; `.bgcode` and `.gcode` alike, free after the part.
  const s5 = guide.slice(guide.indexOf('## 5. '), guide.indexOf('## 6. '));
  assert.ok(s5.includes('### Fichiers mécaniques (`2_Hardware/`, `3_3D-Models/`)') && s5.includes('`<Produit>-v<version>_<pièce>.<ext>`'), 'the rule of the mechanical files, in § 5');
  assert.ok(s5.includes('**`-v<version>`** est obligatoire') && s5.includes('en minuscules, avec des tirets entre les mots'));
  assert.ok(s5.includes('**Les fichiers d\'impression, `.bgcode` et `.gcode`**') && s5.includes('Les nouveaux fichiers\nsont en `.bgcode` ; les `.gcode` sont d\'anciens fichiers.'));
  const mechanical = [...s5.slice(s5.indexOf('### Fichiers mécaniques')).matchAll(/\| `([23]_[^`]+\/)` \| [^|]+ \| `([^`]+)`/g)];
  assert.ok(mechanical.length >= 3 && mechanical.some(([, dir]) => dir === '2_Hardware/') && mechanical.some(([, , name]) => name.endsWith('.bgcode')), 'examples, one of 2_Hardware/, one in .bgcode');
  for (const [, dir, name] of mechanical) {
    const m = /^([A-Z][A-Za-z]*)-v(\d+(?:\.\d+)*)_([a-z0-9]+(?:-[a-z0-9]+)*)(_.+)?\.(step|f3d|3mf|stl|bgcode|gcode)$/.exec(name);
    assert.ok(m, `${name}: <Produit>-v<version>_<pièce>.<ext>`);
    assert.ok(m[4] === undefined || ['bgcode', 'gcode'].includes(m[5]), `${name}: free after the part only for a print file`);
    assert.equal(dir === '2_Hardware/', ['step', 'f3d'].includes(m[5]), `${name}: in ${dir}`);
  }
  assert.ok(guide.includes(`  ${ESP_WEB_TOOLS_VERSION}, la version que charge le site : ${ESP_CHIP_FAMILIES.map((f) => `\`${f}\``).join(', ')}.\n`), 'the ESP Web Tools version and its chip families');
  assert.doesNotMatch(guide, /launchpad|zurp-firmware|flashConfigURL/i);
  // Ticket #119: § 7's table of the tabs and their anchors come from the vocabulary of
  // content/site.yml, in its order; the template lists no tab by hand; asking for a tab is said.
  const { tabs } = manualContent(ROOT);
  const rows = tabs.map((t) => `| ${t.title} | \`${t.id}.fr.md\`, \`${t.id}.en.md\` | ${t.holds} |`).join('\n');
  assert.ok(guide.includes(`| onglet | fichier | ce qu'il porte |\n|---|---|---|\n${rows}\n\n`), 'the table of § 7, row by row from the vocabulary');
  assert.ok(guide.includes(`: ${tabs.map((t) => `\`https://zurp-astronomics.github.io/<slug>/#${t.id}\``).join(', ')}.\n`), 'the anchors of § 7');
  assert.ok(guide.includes('### Demander un onglet') && guide.includes("à l'architecte du site"), 'how to ask for a tab');
  // Every language of a tab is shown (the engine's mechanism of languages): the site names no list of them.
  assert.equal(readmeKitValues.manualLangs, undefined, 'no list of the languages a manual is shown in');
  assert.ok(guide.includes("  onglets de ce vocabulaire, dans chaque langue où il est écrit. "), 'every language of a tab, § 7');
  // Every file is delivered by the engine; the site shows its tabs only, and reports the others.
  assert.ok(guide.includes('**Tout fichier est livré, seuls ces onglets sont affichés.**'), 'every file delivered, the tabs shown');
  assert.ok(guide.includes("de `9_Assets/manual/` est lu et livré au site, quel que soit son nom ; la page n'en montre que les\n"), 'whatever its name');
  assert.ok(guide.includes("n'est affiché nulle part, et il est **signalé au build**"), 'a name outside the vocabulary is shown nowhere, and reported');
  assert.ok(!guide.includes("Aucun autre nom n'est publié"), 'no file of another name is said to be left out by the engine');
  assert.ok(guide.includes("son fichier est livré mais signalé au build, et la page ne\nl'affiche pas"), 'asking for a tab: the file of a tab that does not exist, delivered, reported, not shown');
  const template = readFileSync(join(ROOT, 'content', 'readme-kit', 'guide.md'), 'utf8');
  for (const t of tabs) assert.ok(!template.includes(`\`${t.id}.en.md\``) && !template.includes(`#${t.id}\``), `${t.id}: not written by hand in the template`);
  const org = readFileSync(join(out, 'profile', 'README.md'), 'utf8');
  for (const p of products) assert.ok(org.includes(`>${p.name}</a>`), `${p.name} in the organisation README`);
  // Ticket #323: in a product's row, the thumbnail and the name lead to its repository; the badge after
  // the tagline, and it alone, to its page on the site, and says so in English.
  for (const p of products) {
    const row = org.split('<tr>').find((r) => r.includes(`>${p.name}</a></b>`)).split('</tr>')[0];
    const links = [...row.matchAll(/<a href="([^"]*)">(.*?)<\/a>/g)].map(([, href, shown]) => [href, shown]);
    assert.equal(links.length, row.split('<a ').length - 1, `${p.slug}: every link of its row is read`);
    const badge = links.pop();
    assert.deepEqual(links, [
      ...(p.posterPath === null ? [] : [[p.repo, `<img src="${config.site}/brand/posters/${p.slug}.webp" alt="${p.name} poster" width="100">`]]),
      [p.repo, p.name],
    ], `${p.slug}: its thumbnail, with a poster only, and its name lead to its repository`);
    assert.equal(badge[0], `${config.site}/${p.slug}/`, `${p.slug}: its badge leads to its page on the site`);
    assert.match(badge[1], /^<img src="https:\/\/img\.shields\.io\/badge\/-Website-[0-9a-f]{6}" alt="Website">$/, `${p.slug}: its badge names the site`);
  }
  // The org README lives in another repository: its posters keep their absolute URLs (ticket #83) —
  // none for a product without a poster, whose URL the site does not serve.
  assert.ok(products.some((p) => p.posterPath === null), 'a product without a poster in the built catalog (Berserker)');
  for (const p of products) assert.equal(org.includes(`/brand/posters/${p.slug}.webp`), p.posterPath !== null, `${p.slug}: poster URL in the organisation README, only with a poster`);
});

// 8 -------------------------------------------------------------------------------------------------
test('8. the offline build publishes every product of the simulator — the eleven of the organisation, Cyclops and Wraith included, and the three out of its baseline: Chimera (a section out of the vocabulary), Golem (a status out of it), Hydra (no field of the organisation) — each with its repository as « Source » link', async () => {
  const orgUrl = siteContent(ROOT).org.url.replace(/\/+$/, '');
  const { products, problems } = await built(tempRoot());
  const skipped = kindByRepo(problems, 'product-skipped');
  assert.deepEqual(skipped, [], 'no sheet of the simulator is skipped');
  const repos = readdirSync(join(SIM, 'repos'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  assert.deepEqual(products.map((p) => p.slug).sort(), repos.map((r) => r.toLowerCase()).sort(), 'one product per repository of the simulator');
  assert.equal(products.length, 11, 'the eleven products of the organisation');
  for (const slug of ['cyclops', 'wraith', 'chimera', 'golem', 'hydra']) assert.ok(products.some((p) => p.slug === slug), `${slug} is published`);
  // Out of the baseline, published as written, each said by its notice (the human's principle of 2026-12-03).
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.deepEqual([by.chimera.section, by.golem.status], ['observatories', 'retired']);
  assert.deepEqual(problems.filter((p) => p.kind === 'sheet-off-vocabulary').map((p) => [p.repo, p.field]), [['chimera', 'section'], ['golem', 'status']]);
  assert.deepEqual(problems.filter((p) => p.kind === 'sheet-field-missing').map((p) => [p.repo, p.field]), ['tagline', 'slogan', 'category', 'description', 'posterAlt', 'accent'].map((f) => ['hydra', f]));
  assert.deepEqual(Object.keys(by.hydra).filter((k) => ['tagline', 'slogan', 'category', 'description', 'posterAlt', 'accent'].includes(k)), [], 'Hydra carries none of them');
  for (const p of products) assert.equal(p.repo, `${orgUrl}/${p.slug}`, `${p.slug}: its « Source » link is its repository`);
});

// 9 -------------------------------------------------------------------------------------------------
test('9. the signature image of the README footer is drawn from content/site.yml — `signature` (name, affiliation) and `header.subtitle`: change one, the image changes; an opaque PNG, 800 px wide', async () => {
  const fontFile = join(ROOT, 'src', 'assets', 'fonts', 'BlackOpsOne-Regular.ttf');
  const image = (root) => signaturePng(signatureTexts(siteContent(root)), { fontFile });
  /** A temporary root whose content/site.yml has `from` replaced by `to`. */
  const editedSite = (from, to) => {
    const root = tempRoot();
    const file = join(root, 'content', 'site.yml');
    const yml = readFileSync(file, 'utf8');
    assert.ok(yml.includes(from), `site.yml holds ${from}`);
    writeFileSync(file, yml.replace(from, to));
    return root;
  };
  const site = siteContent(ROOT);
  assert.deepEqual(signatureTexts(site), { signature: 'zUrp Astronomics — une filiale de zUrp Industries.', subtitle: 'Parce qu’acheter, c’est tricher.' });
  const original = await image(ROOT);
  assert.ok(original.equals(await image(tempRoot())), 'the same texts draw the same bytes');
  const meta = await sharp(original).metadata();
  assert.equal(meta.format, 'png');
  assert.equal(meta.width, SIGNATURE_WIDTH);
  // Opaque: its own soot background carries the contrast on GitHub's light and dark backgrounds.
  assert.equal(meta.hasAlpha, false, 'no transparency');
  for (const [from, to] of [
    ['affiliation: une filiale de zUrp Industries', 'affiliation: une filiale de zUrp Holdings'],
    ['name: zUrp Astronomics', 'name: zUrp Optics'],
    ['subtitle: Parce qu’acheter, c’est tricher.', 'subtitle: Parce qu’acheter, c’est pour les lâcheurs.'],
  ]) {
    assert.ok(!original.equals(await image(editedSite(from, to))), `${to}: the image changes`);
  }
});

// 11 ------------------------------------------------------------------------------------------------
test('11. a field absent from a product is empty in the README kit: never the value of a key of the same name higher in the context — the site’s tagline in the organisation README', async () => {
  // A site whose `tagline` is optional, and a Kraken without one: the org README's table shows
  // `{{tagline}}` for each product, inside a view that holds the site's `tagline`.
  const root = tempRoot((sim) => {
    const sheet = join(sim, 'repos', 'kraken', '9_Assets', 'zurp.yml');
    const text = readFileSync(sheet, 'utf8');
    assert.match(text, /\ntagline: [^\n]+\n/);
    writeFileSync(sheet, text.replace(/\ntagline: [^\n]+\n/, '\n'));
  });
  const configFile = join(root, 'zurp-o-matic.yml');
  const yml = readFileSync(configFile, 'utf8');
  assert.ok(yml.includes('  tagline: { type: text }\n'));
  writeFileSync(configFile, yml.replace('  tagline: { type: text }\n', '  tagline: { type: text, optional: true }\n'));
  const { products, problems } = await built(root);
  const skipped = kindByRepo(problems, 'product-skipped');
  assert.deepEqual(skipped, []);
  const kraken = products.find((p) => p.slug === 'kraken');
  assert.ok(kraken && !('tagline' in kraken), 'Kraken has no tagline');
  execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--root', root], { stdio: 'pipe' });
  const org = readFileSync(join(root, '.zurp-catalog', 'readme-kit', 'profile', 'README.md'), 'utf8');
  // The tagline the engine puts in the view is the site's, in French; the README shows its English at its top.
  const siteTagline = siteContent(ROOT).tagline.trim();
  const shownTagline = englishContent(ROOT).tagline.trim();
  assert.ok(org.includes(`*${shownTagline}*`), 'the site’s tagline, in English, at the top of the org README');
  const row = (p) => org.split('<tr>').find((r) => r.includes(`>${p.name}</a></b>`));
  assert.ok(row(kraken).includes(`>Kraken</a></b> —  <a href="${config.site}/kraken/">`), 'Kraken’s tagline: empty');
  for (const t of [siteTagline, shownTagline]) assert.ok(!row(kraken).includes(t), 'not the site’s');
  const html = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Hydra writes no tagline either (the simulator's product without the fields of the site): empty too.
  // A tagline written by language (the simulator's Wraith) is shown in English, alone.
  const written = (t) => (t !== null && typeof t === 'object' ? t.en : t);
  assert.ok(products.some((p) => p.tagline !== null && typeof p.tagline === 'object'), 'a tagline written by language among them');
  for (const p of products.filter((q) => q !== kraken)) assert.ok(row(p).includes(`</a></b> — ${p.tagline === undefined ? '' : html(written(p.tagline))} <a href=`), `${p.slug}: its own tagline`);
});

// 12 ------------------------------------------------------------------------------------------------
test('12. the guide of the kit says to copy the signal workflow as is, once, what sends it, to which repository and with which secret — each value from the view of its template —, what the build compares in each member: a notice, never a failure, as is —, and the check of a member: what it does, how to put it in place, where the build looks for its line, never edited', async () => {
  const root = tempRoot();
  const { snapshotFile } = await built(root);
  const out = join(root, 'kit');
  execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--catalog', snapshotFile, '--out', out], { stdio: 'pipe' });
  const guide = readFileSync(join(out, 'readme-kit', 'README.md'), 'utf8');
  /** The guide's § 8, to the next section (§ 9, the sheet) or the end: the passage on the signal workflow and the comparison. */
  const TITLE = '## 8. Le workflow de signal, et ce que le build compare\n';
  const passage = (text) => {
    assert.equal(text.split(TITLE).length, 2, 'one § 8');
    const from = text.indexOf(TITLE);
    const next = text.indexOf('\n## ', from + TITLE.length);
    return text.slice(from, next === -1 ? undefined : next + 1);
  };
  const s8 = passage(guide);
  const has = (text, part, what) => assert.ok(text.includes(part), `${what}: ${part}\n---\n${text}`);

  // The values of the engine and of the configuration, as the kit writes the workflow.
  const file = basename(SIGNAL_WORKFLOW);
  assert.equal(config.siteRepo, 'zUrp-Astronomics/zurp-astronomics.github.io', 'deduced from the site: the kit writes the workflow');
  const workflow = readFileSync(join(out, 'readme-kit', file), 'utf8');
  const { on } = yaml.load(workflow);

  // Criterion 1: copy it as is, once, where; what sends it; its target; its secret.
  has(s8, `[\`${file}\`](${file})`, 'the file of the kit, linked');
  has(s8, `**Copie-le tel quel** dans le dépôt du produit, vers \`${SIGNAL_WORKFLOW}\`, **une seule fois**, et ne le\nretouche pas`, 'copied as is, once, where');
  has(s8, `Il envoie l'évènement \`${SIGNAL_EVENT}\` au dépôt du site, [${config.siteRepo}](https://github.com/${config.siteRepo}),\n`, 'its target');
  has(s8, `avec le secret de l'organisation \`${SIGNAL_SECRET}\``, 'its secret');
  // What sends it: what the workflow written listens to, every case of it.
  assert.deepEqual(on.release.types, ['published', 'unpublished', 'deleted']);
  has(s8, '- une release du dépôt **publiée, dépubliée ou supprimée** ;\n', 'a release');
  // A push to main: every path the workflow written watches, as it lists them, in its order — read
  // in the workflow, never a list of this test's.
  const pushed = on.push.paths;
  for (const path of ['9_Assets/**', 'LICENSE-HARDWARE', SIGNAL_WORKFLOW]) assert.ok(pushed.includes(path), `the workflow watches ${path}: ${pushed}`);
  for (const path of pushed) has(s8, `\`${path}\``, 'a path the workflow watches');
  has(s8, `- un push sur \`main\` qui touche un fichier que le site lit du dépôt, l'un de ces chemins (motifs\n  \`paths\` de GitHub Actions) : ${pushed.map((p) => `\`${p}\``).join(', ')} ;\n`, 'a push to main, every path it watches');
  assert.ok('workflow_dispatch' in on);
  has(s8, '- à la main : onglet **Actions** du dépôt du produit, le workflow, **Run workflow**.\n', 'by hand');

  // Criterion 2: what the build compares, a notice and never a failure, as is.
  has(s8, `- un \`README.md\` absent ;\n`, 'no README');
  has(s8, '- un bloc d\'en-tête (`repos/<produit>.md`, § 2) absent du `README.md`, ou retouché ;\n', 'the header block');
  has(s8, '- un bloc de pied de page (`footer.md`, § 2) absent du `README.md`, ou retouché ;\n', 'the footer block');
  has(s8, `- un \`${SIGNAL_WORKFLOW}\` absent, ou différent de [\`${file}\`](${file}) ;\n`, 'the workflow');
  const folders = (list, or) => list.map((d) => `\`${d}/\``).join(or);
  has(s8, `- la ligne du contrôle absente : aucun fichier \`.yml\` ou \`.yaml\` de ${folders(WORKFLOW_DIRS, ' ou de ')} ne la porte.\n`, 'the line of the check');
  has(s8, "**C'est un avis, jamais un échec** : le produit est publié quand même, et le build ne s'arrête pas,\nmême en mode strict.", 'a notice');
  has(s8, "**La comparaison est faite à l'identique** : un écart est un écart, même dans un commentaire, même\ndans une fin de ligne.", 'as is');
  // The check of a member: when it fails and when it passes; the workflow to copy or the step to paste,
  // each a file of the kit that holds the line; the folders the build looks for it in; never edited.
  const checkFile = basename(KIT_CHECK);
  const stepFile = basename(CHECK_STEP);
  has(s8, '- **Il échoue** quand le build retirerait le produit du site (§ 9,', 'the check fails');
  has(s8, "- **Il passe** quand il ne trouve que d'autres écarts", 'the check passes');
  has(s8, `copie [\`${checkFile}\`](${checkFile}) vers \`${CHECK_WORKFLOW}\` dans le dépôt`, 'the workflow to copy, where');
  has(s8, `pose l'étape de [\`${stepFile}\`](${stepFile}) dans un de ses workflows`, 'the step, for a project that has a CI');
  has(s8, '**Sa ligne ne se retouche pas.**', 'the line is never edited');
  has(s8, `posés directement dans ${folders(WORKFLOW_DIRS, ' ou ')}, pas dans\nleurs sous-dossiers`, 'the folders');
  const line = checkLine(checkSource(config.orgReadmeRepo));
  assert.ok(line.startsWith('node --input-type=module ') && s8.includes('`node --input-type=module`'), 'the line, by its first words');
  for (const name of [checkFile, stepFile]) assert.ok(readFileSync(join(out, 'readme-kit', name), 'utf8').includes(line), `${name}: holds the line`);
  // A push of that workflow alone does not signal the site: no path the signal watches takes it.
  has(s8, `Un push qui n'ajoute que \`${CHECK_WORKFLOW}\` n'envoie pas le signal`, 'no signal');
  assert.ok(!pushed.some((p) => p === CHECK_WORKFLOW || (p.startsWith('.github/') && p.includes('*'))), `the signal does not watch ${CHECK_WORKFLOW}: ${pushed}`);
  // The earlier passages on the signal point to § 8.
  has(guide, '`9_Assets/` modifié… : son workflow de signal, § 8)', 'the introduction');
  has(guide, "le workflow de signal du dépôt (`zurp-site.yml`, § 8)", '§ 6');

  // Each value comes from the view, none is written in the template: the template rendered with the
  // view of the kit gives the § 8 the kit wrote; a value of `signal` changed, the passage changes,
  // the new value where the kit put the old one; all four changed, none of them is left in it.
  const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
  const template = readFileSync(join(ROOT, 'content', 'readme-kit', 'guide.md'), 'utf8').replace(FRONT_MATTER, '').replace(/^(?:[ \t]*\r?\n)+/, '');
  const signal = { workflow: SIGNAL_WORKFLOW, file, siteRepo: config.siteRepo, event: SIGNAL_EVENT, secret: SIGNAL_SECRET };
  // The paths it watches: the workflow's, the workflow itself among them — the view's `workflow`.
  const watched = (workflow) => pushed.map((p) => (p === SIGNAL_WORKFLOW ? workflow : p)).map((path, i, all) => ({ path, last: i === all.length - 1 }));
  const check = {
    file: stepFile,
    source: checkSource(config.orgReadmeRepo),
    workflow: { workflow: CHECK_WORKFLOW, file: checkFile, nodeVersion: CHECK_NODE },
    folders: WORKFLOW_DIRS.map((path, i, all) => ({ path, last: i === all.length - 1 })),
  };
  const view = (changed = {}, checkChanged = {}) => ({
    siteUrl: config.site,
    orgUrl: `https://github.com/${config.org}`,
    signal: { ...signal, ...changed, watched: watched(changed.workflow ?? signal.workflow) },
    check: { ...check, ...checkChanged },
  });
  const render = (changed, checkChanged) => passage(Mustache.render(template, view(changed, checkChanged)));
  assert.equal(render(), s8, 'the view of the test is the kit\'s, for § 8');
  const CHANGED = { file: 'signal-of-test.yaml', workflow: '.forge/ci/signal-of-test.yaml', siteRepo: 'Other-Org/other-site', secret: 'OTHER_DISPATCH_SECRET' };
  const where = {
    file: (v) => `[\`${v}\`](${v})`,
    workflow: (v) => `vers \`${v}\`, **une seule fois**`,
    siteRepo: (v) => `au dépôt du site, [${v}](https://github.com/${v}),`,
    secret: (v) => `avec le secret de l'organisation \`${v}\``,
  };
  for (const [key, value] of Object.entries(CHANGED)) {
    const changed = render({ [key]: value });
    assert.notEqual(changed, s8, `${key}: the passage changes`);
    has(s8, where[key](signal[key]), `${key}: the kit's value, where it is said`);
    has(changed, where[key](value), `${key}: the changed value, at the same place`);
    assert.ok(!changed.includes(where[key](signal[key])), `${key}: the kit's value is no longer said there`);
  }
  const allChanged = render(CHANGED);
  for (const key of Object.keys(CHANGED)) assert.ok(!allChanged.includes(signal[key]), `${key}: ${signal[key]} written in the template`);
  // So are those of the check.
  const otherCheck = render(undefined, {
    file: 'step-of-test.yaml',
    source: 'https://raw.test/check/',
    workflow: { workflow: '.forge/ci/check-of-test.yaml', file: 'check-of-test.yaml', nodeVersion: '99' },
    folders: [{ path: '.forge/ci', last: true }],
  });
  for (const value of ['`step-of-test.yaml`', '<https://raw.test/check/>', '`.forge/ci/check-of-test.yaml`', '`check-of-test.yaml`', '\n  99 ou plus récent', '`.forge/ci/`']) has(otherCheck, value, 'a value of the check, from the view');
  for (const value of [stepFile, check.source, CHECK_WORKFLOW, checkFile, ...WORKFLOW_DIRS.map((d) => `\`${d}/\``)]) assert.ok(!otherCheck.includes(value), `${value} written in the template`);

  // `siteRepo` from the configuration too: declared, the guide names it.
  const declared = tempRoot();
  const configFile = join(declared, 'zurp-o-matic.yml');
  writeFileSync(configFile, `${readFileSync(configFile, 'utf8')}\nsiteRepo: zUrp-Astronomics/www\n`);
  await built(declared);
  execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--root', declared], { stdio: 'pipe' });
  const declaredGuide = readFileSync(join(declared, '.zurp-catalog', 'readme-kit', 'readme-kit', 'README.md'), 'utf8');
  has(passage(declaredGuide), 'au dépôt du site, [zUrp-Astronomics/www](https://github.com/zUrp-Astronomics/www),', 'the declared siteRepo');
  assert.ok(!passage(declaredGuide).includes(config.siteRepo), 'the deduced one no longer');
});

// 13 ------------------------------------------------------------------------------------------------
const DIST = join(ROOT, 'dist');
test('13. a product without a poster (the simulator\'s Berserker), in the dist/ the build wrote: no tile image, no poster on its page, its name shown, its own social card as og:image, no poster URL — and scripts/check-dist.mjs fails when a page shows an image that is not a file of dist/, when its social card is gone, or when a poster URL is served in its name', { skip: !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first' }, () => {
  const home = readFileSync(join(DIST, 'index.html'), 'utf8');
  const tile = home.match(/<a class="tile"[^>]*href="\/berserker\/"[^>]*>([\s\S]*?)<\/a>/)?.[1];
  assert.ok(tile, 'Berserker has its tile');
  assert.doesNotMatch(tile, /<img\b/, 'no image on its tile');
  const page = readFileSync(join(DIST, 'berserker', 'index.html'), 'utf8');
  assert.doesNotMatch(page, /class="poster"/, 'no poster on its page');
  assert.match(page, /<h1(?![^>]*z2-sr-only)[^>]*>Berserker<\/h1>/, 'its name shown, the title of its page');
  assert.equal(page.match(/<meta property="og:image" content="([^"]*)"/)[1], 'https://zurp-astronomics.github.io/brand/social/berserker.jpg', 'its own social card');
  assert.ok(existsSync(join(DIST, 'brand', 'social', 'berserker.jpg')) && !existsSync(join(DIST, 'brand', 'posters', 'berserker.webp')));
  const copy = mkdtempSync(join(tmpdir(), 'zurp-dist-'));
  try {
    cpSync(DIST, copy, { recursive: true });
    const run = () => spawnSync(process.execPath, [join(ROOT, 'scripts', 'check-dist.mjs'), copy], { cwd: ROOT, encoding: 'utf8' });
    const whole = run();
    assert.equal(whole.status, 0, `the copy of dist/ passes as it is:\n${whole.stderr}`);
    // A broken image on its tile: the poster URL it does not have.
    const index = join(copy, 'index.html');
    writeFileSync(index, home.replace(/(<a class="tile"[^>]*href="\/berserker\/"[^>]*>)/, '$1<img src="/brand/posters/berserker.webp" alt="">'));
    let r = run();
    assert.equal(r.status, 1, r.stdout);
    assert.ok(r.stderr.includes('dist/index.html: its image /brand/posters/berserker.webp is not a file of dist/'), r.stderr);
    writeFileSync(index, home);
    // Its social card gone: its og:image names a file that is not there.
    rmSync(join(copy, 'brand', 'social', 'berserker.jpg'));
    r = run();
    assert.equal(r.status, 1, r.stdout);
    assert.ok(r.stderr.includes('dist/berserker/index.html: its image https://zurp-astronomics.github.io/brand/social/berserker.jpg is not a file of dist/'), r.stderr);
    assert.ok(r.stderr.includes('missing file: dist/brand/social/berserker.jpg'), r.stderr);
    cpSync(join(DIST, 'brand', 'social', 'berserker.jpg'), join(copy, 'brand', 'social', 'berserker.jpg'));
    // A poster URL served in its name.
    cpSync(join(DIST, 'brand', 'social', 'berserker.jpg'), join(copy, 'brand', 'posters', 'berserker.webp'));
    r = run();
    assert.equal(r.status, 1, r.stdout);
    assert.ok(r.stderr.includes('dist/brand/posters/berserker.webp is served: berserker has no poster'), r.stderr);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

// 14 ------------------------------------------------------------------------------------------------
test('14. the products out of the baseline (the simulator\'s Chimera, Golem and Hydra), in the dist/ the build wrote: each has its page; Chimera\'s section, none of content/catalog.yml, has its shelf on the home page after the known ones, titled by its identifier; Golem\'s status, none of content/catalog.yml, is shown by its identifier, on its page and in its status badge; Hydra, without a field of the site, has its page all the same', { skip: !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first' }, () => {
  for (const slug of ['chimera', 'golem', 'hydra']) assert.ok(existsSync(join(DIST, slug, 'index.html')), `${slug}: its page`);
  const home = readFileSync(join(DIST, 'index.html'), 'utf8');
  const shelves = [...home.matchAll(/<section class="shelf"[^>]*aria-labelledby="([^"]+)"/g)].map((m) => m[1]);
  const known = catalogContent(ROOT).sections.map((s) => shelfId(s.id));
  const last = shelfId('observatories');
  assert.equal(shelves.at(-1), last, `the section out of the vocabulary, last: ${shelves.join(', ')}`);
  assert.deepEqual(shelves.slice(0, -1), known.filter((id) => shelves.includes(id)), 'the known sections before it, in their order');
  const shelf = home.slice(home.indexOf(`aria-labelledby="${last}"`));
  assert.match(shelf, new RegExp(`<h3 id="${last}"[^>]*>\\s*<span[^>]*>observatories</span>`), 'titled by its identifier');
  assert.match(shelf, /href="\/chimera\/"/, 'Chimera on its shelf');
  const golem = readFileSync(join(DIST, 'golem', 'index.html'), 'utf8');
  assert.match(golem, /class="badge badge-status badge-retired"[^>]*>retired<\/span>/, 'Golem\'s status, by its identifier');
  assert.deepEqual(JSON.parse(readFileSync(join(DIST, 'brand', 'status', 'golem.json'), 'utf8')), { schemaVersion: 1, label: catalogContent(ROOT).statusBadge.label, message: 'retired', color: 'lightgrey' });
  const hydra = readFileSync(join(DIST, 'hydra', 'index.html'), 'utf8');
  assert.match(hydra, /<h1[^>]*>Hydra<\/h1>/, 'Hydra, its name');
  assert.doesNotMatch(hydra, /undefined/, 'no field absent written as « undefined »');
});

// 15 ------------------------------------------------------------------------------------------------
test('15. a poster without the `posterAlt` of its sheet (the simulator\'s Hydra) has the product\'s name for alternative text, on its tile and on its page; a poster with one (every other product with a poster) has its `posterAlt`, unchanged', { skip: !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first' }, async () => {
  const { products } = await built(tempRoot());
  const hydra = products.find((p) => p.slug === 'hydra');
  assert.ok(hydra.posterPath && hydra.posterAlt === undefined, 'Hydra: a poster, no posterAlt — the case is exercised');
  const withPoster = products.filter((p) => p.posterPath);
  assert.ok(withPoster.length > 1 && withPoster.filter((p) => p.posterAlt !== undefined).length === withPoster.length - 1, 'every other product with a poster writes its posterAlt');
  const unescape = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  // An empty alt is written bare (`alt`), as the DOM allows: it reads as the empty text.
  const alt = (img) => unescape((img.match(/\salt(?:="([^"]*)")?(?=[\s/>])/) ?? assert.fail(`no alt: ${img}`))[1] ?? '');
  const home = readFileSync(join(DIST, 'index.html'), 'utf8');
  for (const p of withPoster) {
    // Without JavaScript, the alt in the site's default language (English): its table's English,
    // else as written (src/lib/languages.mjs).
    const expected = fixedOf(sheetValue(p, 'posterAlt') ?? p.name);
    const tile = home.match(new RegExp(`<a class="tile"[^>]*href="/${p.slug}/"[^>]*>([\\s\\S]*?)</a>`))?.[1];
    const tileImg = tile?.match(/<img\b[^>]*data-catalog-tile[^>]*>/)?.[0];
    assert.ok(tileImg, `${p.slug}: its tile shows its poster`);
    assert.equal(alt(tileImg), expected, `${p.slug}: the alt of its tile`);
    const page = readFileSync(join(DIST, p.slug, 'index.html'), 'utf8');
    const heroImg = page.match(/<div class="mount"[^>]*>[\s\S]*?(<img\b[^>]*>)/)?.[1];
    assert.ok(heroImg, `${p.slug}: its page shows its poster`);
    assert.equal(alt(heroImg), expected, `${p.slug}: the alt of its page's poster`);
  }
});

// 16 ------------------------------------------------------------------------------------------------
test('16. a field of a sheet written by language (zurp-o-matic 7ec8e70): the engine delivers the table as written, a value written once as it is; a table off its rules is left out, said; an English field of the transition of ticket #154, retired, is a field like any other the organisation does not declare: ignored, said, the field written once shown as written in every language; the English of the interface is content/en.yml, every key of it required', async () => {
  // The English fields of the transition (ticket #154) are retired: none is declared, each unknown.
  // Their names are written from their field (`<field>En`): the four of the transition.
  const SHOWN = ['tagline', 'category', 'description', 'posterAlt'];
  const en = (field) => `${field}En`;
  for (const field of SHOWN.map(en)) assert.equal(Object.hasOwn(config.sheetFields, field), false, `${field}: not declared`);
  // bravo: `tagline` once and its English field; foxtrot: the same with a field no one ever declared.
  const bravoSheet = `${VALID_SHEET}${en('tagline')}: A gizmo, in English.\n`;
  const foxtrotSheet = `${VALID_SHEET}taglineXx: A gizmo, in English.\n`;
  const byLang = VALID_SHEET.replace('tagline: A gizmo.\n', 'tagline:\n  fr: Un bidule.\n  en: A gizmo.\n').replace('description:\n  - First paragraph.\n', 'description:\n  en:\n    - First paragraph.\n    - Second one.\n  fr:\n    - Premier paragraphe.\n');
  const offRules = VALID_SHEET.replace('tagline: A gizmo.\n', 'tagline:\n  French: Un bidule.\n');
  const sim = makeSim({ alpha: gizmo(), bravo: gizmo(bravoSheet), delta: gizmo(byLang), echo: gizmo(offRules), foxtrot: gizmo(foxtrotSheet) });
  const { products: read, problems } = await readSim(sim);
  rmSync(sim, { recursive: true, force: true });
  const bySlug = Object.fromEntries(asPages(read).map((p) => [p.slug, p]));
  assert.deepEqual(problems.filter((p) => !['bravo', 'echo', 'foxtrot'].includes(p.repo)), [], 'no problem for a sheet written once, none for one written by language');
  assert.deepEqual(problems.map((p) => [p.repo, p.kind, p.field]), [['bravo', 'sheet-field-ignored', en('tagline')], ['echo', 'sheet-field-left-out', 'tagline'], ['foxtrot', 'sheet-field-ignored', 'taglineXx']], 'the English field ignored, said; a table whose key is no language: left out, said');
  // The English field said exactly as a field no one declared: the same problem, its name aside.
  const said = (repo, field) => {
    const { message, ...rest } = problems.find((p) => p.repo === repo);
    return { ...rest, repo: '<repo>', field: rest.field.replace(field, '<field>'), message: message.replaceAll(repo, '<repo>').replaceAll(field, '<field>') };
  };
  assert.deepEqual(said('bravo', en('tagline')), said('foxtrot', 'taglineXx'), 'the English field said like any unknown field');
  assert.equal(problems.find((p) => p.repo === 'bravo').severity, 'notice', 'a notice, never an error');
  const { alpha, bravo, delta, echo } = bySlug;
  assert.ok(bravo, 'bravo published');
  assert.deepEqual(delta.tagline, { fr: 'Un bidule.', en: 'A gizmo.' }, 'a table delivered as written');
  assert.deepEqual(Object.keys(delta.description), ['en', 'fr'], 'in the order the sheet writes it');
  assert.equal(echo.tagline, undefined, 'a table off its rules: left out');

  // What the page shows of a field (sheetValue): as the sheet writes it, once or by language.
  assert.equal(sheetValue(alpha, 'tagline'), 'A gizmo.', 'written once: as it is');
  assert.deepEqual(sheetValue(delta, 'tagline'), { fr: 'Un bidule.', en: 'A gizmo.' }, 'by language: its table');
  assert.deepEqual(sheetValue(delta, 'description'), { en: ['First paragraph.', 'Second one.'], fr: ['Premier paragraphe.'] });
  assert.equal(sheetValue({ slug: 'x' }, 'tagline'), undefined, 'not written: nothing');
  assert.equal(sheetValue({ name: 'Gizmo', nameEn: 'Other' }, 'name'), 'Gizmo', 'no English field for a field of the engine');
  // bravo's `tagline`, written once, is its tagline in every language: no table of languages for the
  // page (versionsOf null: the same text for every reader, src/components/v2/Lang.astro), the same
  // text without JavaScript (fixedOf: the meta description), no language added to the page.
  assert.equal(bravo[en('tagline')], undefined, 'the field ignored is not delivered');
  assert.equal(sheetValue(bravo, 'tagline'), 'A gizmo.', '`tagline`, written once, as written');
  assert.equal(versionsOf(sheetValue(bravo, 'tagline')), null, 'shown as written to every reader, French or English');
  assert.equal(fixedOf(sheetValue(bravo, 'tagline')), 'A gizmo.', 'and without JavaScript');
  for (const f of SHOWN) assert.deepEqual(sheetValue(bravo, f), sheetValue(alpha, f), `bravo's ${f}: alpha's`);
  assert.deepEqual(productLangs(bravo), productLangs(alpha), 'the languages of its page: those of a sheet without the English field');
  // The retired fields read on any product: nothing of them reaches a page.
  for (const f of SHOWN) {
    assert.equal(sheetValue({ [en(f)]: 'English.' }, f), undefined, `${en(f)} alone: no ${f}`);
    assert.equal(sheetValue({ [f]: 'Texte.', [en(f)]: 'Text.' }, f), 'Texte.', `${f} once and ${en(f)}: ${f} as written`);
    assert.deepEqual(sheetValue({ [f]: { fr: 'Texte.' }, [en(f)]: 'Text.' }, f), { fr: 'Texte.' }, `${f} by language and ${en(f)}: its table alone`);
  }

  // Every key of content/en.yml is required: one missing fails, the key named.
  const root = mkdtempSync(join(tmpdir(), 'zurp-en-'));
  try {
    cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
    cpSync(join(ROOT, 'zurp-o-matic.yml'), join(root, 'zurp-o-matic.yml'));
    const file = join(root, 'content', 'en.yml');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/^ {6}setup: Setup\n/m, '').replace(/^ {6}close: Close\n/m, '').replace(/^ {2}wip: WIP\n/m, '').replace(/^ {2}label: Page language\n/m, ''));
    assert.throws(() => englishContent(root), (e) => ['`product.manual.tabs.setup` missing', '`product.install.bench.close` missing', '`statuses.wip` missing', '`language.label` missing'].every((k) => e.message.includes(k)) || assert.fail(e.message));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// 17 ------------------------------------------------------------------------------------------------
/**
 * Where the English of each French text of the site lives (ticket #166), file by file of content/:
 * for each text — every leaf of site.yml, catalog.yml and licences.yml, by its path — the first rule
 * whose pattern matches its path gives the key of content/en.yml that holds its English, or null when
 * it has none, on purpose: a name, an identifier, a colour, or a text only the README kit reads. A
 * text that no rule matches is reported: a new text of these files says where its English is, or why
 * it has none. A text without a letter outside its markers (an arrow, the signature) is the same in
 * both languages.
 */
const ENGLISH_OF = {
  'site.yml': [
    // Names, the same in both languages: the site's, the organisation's, the page's <title> (a
    // product's name and the site's), the name of each language on the button of the languages.
    [/^(name|org\.url|org\.handle|product\.title|language\.names\.[\w-]+)$/, null],
    // The vocabulary of the manual: an id, a flag, and what each tab holds (in French, for the README
    // kit's guide only); the title of a tab has its English by the tab's id.
    [/^product\.manual\.tabs\.\d+\.(id|holds|replacesAbout)$/, null],
    [/^product\.manual\.tabs\.(\d+)\.title$/, (m, doc) => `product.manual.tabs.${doc.product.manual.tabs[m[1]].id}`],
    // Every other text, out of a list: the same path.
    [/^[a-zA-Z][\w-]*(?:\.[a-zA-Z][\w-]*)*$/, (m) => m[0]],
  ],
  'catalog.yml': [
    [/^sections\.\d+\.id$/, null],
    [/^sections\.(\d+)\.title$/, (m, doc) => `sections.${doc.sections[m[1]].id}`],
    [/^statuses\.([a-z-]+)\.label$/, (m) => `statuses.${m[1]}`],
    // A colour, and the status badge of the product READMEs (the README kit).
    [/^statuses\.[a-z-]+\.badgeColor$|^statusBadge\./, null],
  ],
  'licences.yml': [
    [/^(software|hardware)\.(stamp|unrecognised)$/, (m) => `licences.${m[1]}.${m[2]}`],
    // The licence badges of the product READMEs (the README kit), the titles of the hardware licences (names).
    [/^(software|hardware)\.badge\.|^badge\.|^hardware\.titles\./, null],
  ],
};

/** The leaves of a parsed YAML document: [dotted path, value]. */
const leavesOf = (value, path = []) =>
  Array.isArray(value) ? value.flatMap((v, i) => leavesOf(v, [...path, i]))
  : value && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => leavesOf(v, [...path, k]))
  : [[path.join('.'), value]];

const markersOf = (text) => [...new Set(String(text).match(/\{\{\{?[^}]*\}?\}\}/g) ?? [])].sort();

/**
 * What content/ under `root` lacks of its English: `missing`, each French text without it (the file,
 * its path, the key or the file of its English); `unruled`, a text no rule of ENGLISH_OF places;
 * `markers`, an English whose markers are not its French's; `orphans`, a key of en.yml that is the
 * English of no French text; `prose`, the French prose of content/ (every `.md` but the README kit's
 * templates and content/README.md) with its English file.
 */
function englishGaps(root) {
  const dir = join(root, 'content');
  const en = yaml.load(readFileSync(join(dir, 'en.yml'), 'utf8'));
  const at = (path) => path.split('.').reduce((v, k) => (v && typeof v === 'object' ? v[k] : undefined), en);
  const missing = [];
  const unruled = [];
  const markers = [];
  const targets = new Set();
  for (const [file, rules] of Object.entries(ENGLISH_OF)) {
    const doc = yaml.load(readFileSync(join(dir, file), 'utf8'));
    for (const [path, french] of leavesOf(doc)) {
      const rule = rules.find(([pattern]) => pattern.test(path));
      if (!rule) {
        unruled.push(`${file} ${path}`);
        continue;
      }
      if (rule[1] === null || typeof french !== 'string') continue;
      const key = rule[1](path.match(rule[0]), doc);
      targets.add(key);
      if (!/\p{L}/u.test(french.replace(/\{\{\{?[^}]*\}?\}\}/g, ''))) continue;
      const english = at(key);
      if (typeof english !== 'string' || !english.trim()) missing.push(`${file} ${path} → en.yml ${key}`);
      else if (markersOf(english).join() !== markersOf(french).join()) markers.push(`en.yml ${key}: ${markersOf(english).join(' ')} for ${markersOf(french).join(' ')}`);
    }
  }
  const orphans = leavesOf(en).map(([path]) => path).filter((path) => !targets.has(path));
  const proseOf = (sub = '') =>
    readdirSync(join(dir, sub), { withFileTypes: true }).flatMap((e) => {
      const rel = sub ? `${sub}/${e.name}` : e.name;
      if (e.isDirectory()) return rel === 'readme-kit' ? [] : proseOf(rel);
      return e.name.endsWith('.md') && !e.name.endsWith('.en.md') && rel !== 'README.md' ? [rel] : [];
    });
  const prose = proseOf().sort();
  for (const rel of prose) {
    const english = join(dir, rel.replace(/\.md$/, '.en.md'));
    const body = existsSync(english) ? readFileSync(english, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '').trim() : '';
    if (!body) missing.push(`${rel} → ${rel.replace(/\.md$/, '.en.md')}`);
  }
  return { missing, unruled, markers, orphans, prose };
}

test('17. every French text of the site has its English (ticket #166): each text of content/site.yml, catalog.yml and licences.yml a page shows — the home page\'s, the sections\' titles, the statuses\' labels, the alternative texts, the product page\'s — its key in content/en.yml, with the same markers, and each French prose of content/ (the pitch, the manifesto) its `.en.md`; removing one is caught, here and by the build', () => {
  const gaps = englishGaps(ROOT);
  assert.deepEqual(gaps.unruled, [], 'every text of content/ says where its English is, or why it has none');
  assert.deepEqual(gaps.missing, [], 'every French text has its English');
  assert.deepEqual(gaps.markers, [], 'each English has the markers of its French');
  assert.deepEqual(gaps.orphans, [], 'every key of en.yml is the English of a French text');
  assert.deepEqual(gaps.prose, [...ENGLISH_MARKDOWN].sort(), 'the French prose of content/: the files englishContent requires the English of');
  // What criterion 1 names is among what the rules ask for (not left out by a rule that says « none »).
  const en = englishContent(ROOT);
  for (const key of ['tagline', 'home.taglineLines', 'home.posterAlt', 'home.chalkLine', 'home.catalogTitle', 'home.manifestoTitle', 'header.plateAlt']) {
    assert.ok(key.split('.').reduce((v, k) => v[k], en), key);
  }
  const site = siteContent(ROOT);
  assert.ok(site.tagline !== en.tagline && catalogContent(ROOT).sections.every((s) => en.sections[s.id] && en.sections[s.id] !== s.title), 'the home page\'s texts: translated');

  // A translation removed, a French text added without one: both caught, each named — by this test
  // and, for what a page reads, by the build (englishContent).
  const root = mkdtempSync(join(tmpdir(), 'zurp-en-gaps-'));
  try {
    cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
    cpSync(join(ROOT, 'zurp-o-matic.yml'), join(root, 'zurp-o-matic.yml'));
    const enFile = join(root, 'content', 'en.yml');
    writeFileSync(enFile, readFileSync(enFile, 'utf8').replace(/^ {2}catalogTitle: .*\n/m, '').replace(/^ {2}cameras: .*\n/m, '').replace(/^tagline: .*\n/m, ''));
    rmSync(join(root, 'content', 'home', 'manifesto.en.md'));
    const siteFile = join(root, 'content', 'site.yml');
    writeFileSync(siteFile, readFileSync(siteFile, 'utf8').replace(/^home:\n/m, 'home:\n  welcome: Bienvenue\n'));
    const caught = englishGaps(root);
    assert.deepEqual(caught.missing, [
      'site.yml tagline → en.yml tagline',
      'site.yml home.welcome → en.yml home.welcome',
      'site.yml home.catalogTitle → en.yml home.catalogTitle',
      'catalog.yml sections.1.title → en.yml sections.cameras',
      'home/manifesto.md → home/manifesto.en.md',
    ]);
    assert.throws(() => englishContent(root), (e) => ['`tagline` missing', '`home.catalogTitle` missing', '`sections.cameras` missing'].every((k) => e.message.includes(k)) || assert.fail(e.message));
    writeFileSync(enFile, readFileSync(join(ROOT, 'content', 'en.yml'), 'utf8'));
    assert.throws(() => englishContent(root), /content\/home\/manifesto\.en\.md: missing or empty/);
    // A text of a new kind (a list the rules do not know): said, not passed over.
    writeFileSync(siteFile, `${readFileSync(siteFile, 'utf8')}\nextras:\n  - Un texte\n`);
    assert.deepEqual(englishGaps(root).unruled, ['site.yml extras.0']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// 18 ------------------------------------------------------------------------------------------------
test('18. a status added passes whole or not at all: each status zurp-o-matic.yml declares, and each one content/catalog.yml writes, has its label, its badge colour and its English; one missing fails, the key named', () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-status-'));
  try {
    cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
    /** The site with `declared` added to the statuses of the configuration and `written` to those of catalog.yml; its catalog.yml read. */
    const read = (declared, written) => {
      const engine = yaml.load(readFileSync(join(ROOT, 'zurp-o-matic.yml'), 'utf8'));
      engine.vocabulary.statuses.push(...declared);
      writeFileSync(join(root, 'zurp-o-matic.yml'), yaml.dump(engine));
      const catalog = yaml.load(readFileSync(join(ROOT, 'content', 'catalog.yml'), 'utf8'));
      Object.assign(catalog.statuses, written);
      writeFileSync(join(root, 'content', 'catalog.yml'), yaml.dump(catalog));
      return catalogContent(root);
    };
    /** The keys the check says missing. */
    const missing = (...status) => {
      try {
        read(...status);
      } catch (e) {
        assert.match(e.message, /^content: content\/catalog\.yml: /);
        return [...e.message.matchAll(/`([^`]+)` missing/g)].map((m) => m[1]);
      }
      return [];
    };
    const paused = { label: 'En pause', badgeColor: 'yellow' };
    assert.deepEqual(missing([], {}), [], 'the site as it is');
    assert.deepEqual(missing(['paused'], {}), ['statuses.paused.label', 'statuses.paused.badgeColor'], 'declared, without its texts');
    assert.deepEqual(missing(['paused'], { paused: { badgeColor: 'yellow' } }), ['statuses.paused.label']);
    assert.deepEqual(missing(['paused'], { paused: { ...paused, label: ' ' } }), ['statuses.paused.label'], 'an empty label is none');
    assert.deepEqual(missing([], { paused: { label: 'En pause' } }), ['statuses.paused.badgeColor'], 'in catalog.yml alone');
    assert.deepEqual(missing([], { paused: null }), ['statuses.paused.label', 'statuses.paused.badgeColor']);
    assert.deepEqual(missing([], { wip: null }), ['statuses.wip.label', 'statuses.wip.badgeColor'], 'a status of today, its texts gone');
    assert.deepEqual(read(['paused'], { paused }).statuses.paused, paused, 'whole');
    assert.throws(() => englishContent(root), /content\/en\.yml: `statuses\.paused` missing$/, 'its English, asked for too');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
