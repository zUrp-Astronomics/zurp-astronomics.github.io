// SOURCE: zurp-astronomics-site — the tests of what a product publishes to install (ticket #101): the release selected, the ESP Web Tools manifest's validation, the downloads (GitHub: 200 and 302, the token kept off the storage host), the .hex / .img.xz links, the pinned ESP Web Tools, the report, what the product page and its firmware/ folder show
// AUTHOR: engineer
// DATE: 2026-10-12
// REVISED: 2026-10-12 (ticket #96, review) — test 7: the « Flash » block of a product page and its
//   firmware/ folder, as scripts/check-dist.mjs checks them on every build
// REVISED: 2026-10-12 (ticket #101) — renamed from test/firmware.test.mjs and rewritten: ESP Launchpad
//   and zurp-firmware.json are gone; ESP Web Tools manifest.json, .hex, .img.xz (src/lib/catalog/install.mjs)
// REVISED: 2026-10-13 (ticket #101, review of PR #103) — test 1: the draft carries a `published_at`
//   (the `draft` flag alone must leave it out); test 3b: the catalog report's three cases
// REVISED: 2026-10-16 (ticket #107) — the web bench: tests 9 to 11 (the suffix, the release it is
//   taken from, its problems through the real chain of the report, the page and dist/ checks); test 6
//   publishes Basilisk's bench of v0.1.0, never the one of v0.2.0
// STATUS: active
//
// Run with `npm test` (needs `npm ci`). The contract with the products is external: a product builds
// its release workflow on it, so every rule of it is tested here, on the side where it lives — the
// engine reads the artifacts the configuration declares (zurp-o-matic/catalog/artifacts.mjs, the
// release selected, what is downloaded or linked), the site interprets them (src/lib/install.mjs,
// through src/lib/catalog-interpretation.mjs: the manifest, the bench, the .hex / .img.xz). The
// chip families are compared with the ESP Web Tools package installed (its src/const.ts), and the
// canonical manifest of its README (10.4.0) must pass. The GitHub backend is tested without the
// network: a simulated fetch, and for the redirect two local HTTP servers (127.0.0.1, two ports: two
// origins) behind Node's own fetch — the one that follows the 302 and must drop the token.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { createHash } from 'node:crypto';

import yaml from 'js-yaml';
import { CONFIG_FILE, parseConfig, readConfig } from '../zurp-o-matic/config.mjs';
import { githubBackend, simulatorBackend } from '../zurp-o-matic/catalog/source.mjs';
import { readRepoProducts } from '../zurp-o-matic/catalog/read.mjs';
import { artifactKind } from '../zurp-o-matic/catalog/artifacts.mjs';
import { SNAPSHOT_DIR, SNAPSHOT_FILE, artifactFile, readAndSnapshot, readSnapshot } from '../zurp-o-matic/catalog/loader.mjs';
import { catalogReport } from '../zurp-o-matic/catalog/report.mjs';
import { ORGANISATION_KINDS, problem } from '../zurp-o-matic/catalog/problems.mjs';
import {
  ARTIFACT_KINDS,
  BENCH_SUFFIX,
  ESP_CHIP_FAMILIES,
  ESP_MANIFEST,
  ESP_SERIAL_TYPES,
  ESP_WEB_TOOLS_VERSION,
  benchPath,
  benchUrlPath,
  espId,
  espManifestPath,
  espManifestProblems,
  espManifestUrlPath,
  espPublishedPaths,
  isBareFileName,
} from '../src/lib/install.mjs';
import { interpret, withInterpretation } from '../src/lib/catalog-interpretation.mjs';
import { FAB_ARTIFACTS } from '../src/lib/fab.mjs';
import { fill, siteContent } from '../src/lib/content.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { benchDirProblems, espDirProblems, installBlockProblems, strayBenchProblems } from '../scripts/lib/check-install.mjs';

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
/** The engine's configuration of the site (zurp-o-matic.yml): its organisation, folders and vocabulary. */
const config = readConfig(ROOT);
const { org } = config;
/** The kind of problem the site's interpretation reports for what it leaves out (zurp-o-matic/catalog/problems.mjs). */
const LEFT_OUT = 'org-left-out';

/** The products as the pages read them: each with the site's interpretation (src/data/catalog.ts), the bytes the engine read. */
const asPages = (products) => products.map((p) => withInterpretation(p, (sha256) => p.artifactFiles.get(sha256)));
/** The products of a build, as the pages read them: the bytes beside the snapshot of `root`. */
const builtAsPages = (products, root) => products.map((p) => withInterpretation(p, (sha256) => readFileSync(artifactFile(root, sha256))));
/** The catalog read by `backend` (the engine), its products as the pages read them. */
async function readPages(backend) {
  const { products, problems } = await readRepoProducts(backend, { config });
  return { read: products, products: asPages(products), problems };
}
/** The problems of the site's interpretation of the file `file`, by repository. */
const leftOut = (problems, test) => kindByRepo(problems.filter((p) => p.kind === LEFT_OUT && test(p)), LEFT_OUT);
const ofManifest = (p) => p.file === ESP_MANIFEST;
const ofBench = (p) => p.file?.endsWith(BENCH_SUFFIX);

const SHEET = `name: Gizmo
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
const repo = () => ({ '9_Assets/zurp.yml': SHEET, '9_Assets/poster.png': PNG });
const rel = (tag, at, more = {}) => ({ tag_name: tag, published_at: at, draft: false, prerelease: false, ...more });
const build = (chipFamily, path, more = {}) => ({ chipFamily, ...more, parts: [{ path, offset: 0 }] });
const manifest = (builds, more = {}) => JSON.stringify({ name: 'Gizmo', version: '1.2.0', ...more, builds });
const ESP = [build('ESP32-S3', 'gizmo_1.2.0_esp32s3.bin'), build('ESP32-C3', 'gizmo_1.2.0_esp32c3.bin')];
const FILES = { 'gizmo_1.2.0_esp32s3.bin': 'S'.repeat(100), 'gizmo_1.2.0_esp32c3.bin': 'C'.repeat(70) };

/** The manifest of ESP Web Tools 10.4.0's README, verbatim: two ESP32-S3 builds differing by serialType. */
const CANONICAL = {
  name: 'ESPHome',
  version: '2021.10.3',
  home_assistant_domain: 'esphome',
  funding_url: 'https://esphome.io/guides/supporters.html',
  builds: [
    { chipFamily: 'ESP32', parts: [{ path: 'bootloader_dout_40m.bin', offset: 4096 }, { path: 'partitions.bin', offset: 32768 }, { path: 'boot_app0.bin', offset: 57344 }, { path: 'esp32.bin', offset: 65536 }] },
    { chipFamily: 'ESP32-C3', parts: [{ path: 'bootloader_dout_40m.bin', offset: 0 }, { path: 'partitions.bin', offset: 32768 }, { path: 'boot_app0.bin', offset: 57344 }, { path: 'esp32-c3.bin', offset: 65536 }] },
    { chipFamily: 'ESP32-S2', parts: [{ path: 'bootloader_dout_40m.bin', offset: 4096 }, { path: 'partitions.bin', offset: 32768 }, { path: 'boot_app0.bin', offset: 57344 }, { path: 'esp32-s2.bin', offset: 65536 }] },
    { chipFamily: 'ESP32-S3', serialType: 'uart', parts: [{ path: 'bootloader_dout_40m.bin', offset: 4096 }, { path: 'partitions.bin', offset: 32768 }, { path: 'boot_app0.bin', offset: 57344 }, { path: 'esp32-s3.bin', offset: 65536 }] },
    { chipFamily: 'ESP32-S3', serialType: 'cdc', parts: [{ path: 'bootloader_dout_40m.bin', offset: 4096 }, { path: 'partitions.bin', offset: 32768 }, { path: 'boot_app0.bin', offset: 57344 }, { path: 'esp32-s3-cdc.bin', offset: 65536 }] },
    { chipFamily: 'ESP8266', parts: [{ path: 'esp8266.bin', offset: 0 }] },
  ],
};

/**
 * A temporary simulator: repos { name: files }, releases { name: [{ ...release, files: { name: content } }] }
 * — the files of a release written where the simulator lists them (releases/<name>/<tag>/).
 */
function makeSim(repos, releases = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'zurp-install-'));
  const write = (path, content) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  for (const [name, files] of Object.entries(repos)) for (const [p, c] of Object.entries(files)) write(join(dir, 'repos', name, p), c);
  for (const [name, list] of Object.entries(releases)) {
    write(join(dir, 'releases', `${name}.json`), JSON.stringify(list.map(({ files, ...r }) => r)));
    for (const r of list) for (const [f, c] of Object.entries(r.files ?? {})) write(join(dir, 'releases', name, r.tag_name, f), c);
  }
  return dir;
}

/** The simulator backend of `dir`, every download recorded in `downloads` (`<tag>/<name>`) and in `byRepo` (`<repo>:<tag>/<name>`). */
function spied(dir) {
  const be = simulatorBackend(dir, { org });
  const downloads = [];
  const byRepo = [];
  return {
    downloads,
    byRepo,
    backend: {
      ...be,
      async downloadAsset(r, release, asset) {
        downloads.push(`${release.tag_name}/${asset.name}`);
        byRepo.push(`${r}:${release.tag_name}/${asset.name}`);
        return be.downloadAsset(r, release, asset);
      },
    },
  };
}

// 1 -------------------------------------------------------------------------------------------------
test('1. the install is the latest published release carrying an installable file (manifest.json, .hex, .img.xz); a later release without one takes nothing away; only the files of the downloaded kinds of that release are downloaded (manifest.json, *.bin, *_bench.html)', async () => {
  const sim = makeSim(
    { alpha: repo(), bravo: repo(), charlie: repo(), delta: repo(), echo: repo(), foxtrot: repo() },
    {
      alpha: [
        rel('v1', '2026-09-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest([build('ESP32', 'old.bin')]), 'old.bin': 'old' } }),
        rel('v2-rc1', '2026-09-15T00:00:00Z', {
          prerelease: true,
          files: { [ESP_MANIFEST]: manifest(ESP), ...FILES, 'gizmo_1.2.0_stm32f411.hex': 'H'.repeat(9), 'gizmo_1.2.0_rpi4.img.xz': 'I'.repeat(7), 'notes.txt': 'not named', 'unused.bin': 'not named' },
        }),
        // Published after, its files still being attached: nothing installable yet — the install stays v2-rc1's.
        rel('v3', '2026-10-01T00:00:00Z', { files: { 'gizmo_1.3.0_esp32s3.bin': 'new', 'notes.txt': 'x' } }),
        // A draft is left out by its `draft` flag alone: this one has the latest `published_at`, and
        // an installable release (review of #103, criterion 2(d)).
        rel('v4', '2026-10-05T00:00:00Z', { draft: true, files: { [ESP_MANIFEST]: manifest(ESP), ...FILES, 'gizmo_1.4.0_stm32f411.hex': 'draft' } }),
      ],
      // A newer release with only a .hex is the install: the older ESP is not mixed in.
      bravo: [
        rel('v1', '2026-09-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest(ESP), ...FILES } }),
        rel('v2', '2026-10-01T00:00:00Z', { files: { 'gizmo_2.0.0_stm32f411.hex': 'hex' } }),
      ],
      // Nothing installable anywhere (an upstream firmware: nothing to publish).
      charlie: [rel('v1', '2026-09-01T00:00:00Z', { files: { 'gizmo_1.0.0_esp32.bin': 'b', 'firmware.HEX': 'not lower case', 'image.img': 'not xz' } })],
    },
  );
  const { backend, downloads } = spied(sim);
  const { read, products, problems } = await readPages(backend);
  const installRejected = kindByRepo(problems, LEFT_OUT);
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));

  assert.equal(by.alpha.release.tag, 'v3', 'the version shown is still the latest release');
  assert.equal(by.alpha.install.tag, 'v2-rc1', 'the latest release carrying an installable file, a prerelease counts');
  const esp = by.alpha.install.esp;
  assert.deepEqual([esp.name, esp.version], ['Gizmo', '1.2.0']);
  assert.deepEqual(esp.builds, [{ chipFamily: 'ESP32-S3', serialType: null }, { chipFamily: 'ESP32-C3', serialType: null }]);
  assert.deepEqual(esp.files.map((f) => [f.name, f.size]), [['gizmo_1.2.0_esp32s3.bin', 100], ['gizmo_1.2.0_esp32c3.bin', 70]]);
  assert.equal(esp.manifest.name, ESP_MANIFEST);
  assert.match(esp.id, /^[0-9a-f]{16}$/);
  assert.deepEqual(by.alpha.install.downloads, [
    { kind: 'img', name: 'gizmo_1.2.0_rpi4.img.xz', size: 7, url: 'https://github.com/zUrp-Astronomics/alpha/releases/download/v2-rc1/gizmo_1.2.0_rpi4.img.xz' },
    { kind: 'hex', name: 'gizmo_1.2.0_stm32f411.hex', size: 9, url: 'https://github.com/zUrp-Astronomics/alpha/releases/download/v2-rc1/gizmo_1.2.0_stm32f411.hex' },
  ], 'linked at their browser_download_url, by name');

  assert.equal(by.bravo.install.tag, 'v2');
  assert.equal(by.bravo.install.esp, null, 'no fall back to the ESP of an older release');
  assert.deepEqual(by.bravo.install.downloads.map((d) => d.name), ['gizmo_2.0.0_stm32f411.hex']);
  assert.equal(by.charlie.install, null, 'no installable file: nothing to install, and no error');
  assert.equal(by.delta.install, null, 'no release: nothing to install');
  assert.deepEqual(installRejected, []);
  // The engine reads the files of the kinds zurp-o-matic.yml declares, of ONE release: downloaded
  // (manifest.json, *.bin — unused.bin too, a .bin the manifest does not name), or linked (.hex,
  // .img.xz); notes.txt is of no kind. The site publishes what it makes of them.
  assert.deepEqual(downloads.sort(), ['v2-rc1/gizmo_1.2.0_esp32c3.bin', 'v2-rc1/gizmo_1.2.0_esp32s3.bin', `v2-rc1/${ESP_MANIFEST}`, 'v2-rc1/unused.bin'].sort(),
    'only the files of the downloaded kinds of ONE release: never a .hex, an .img.xz or a file of no kind');
  const alpha = read.find((p) => p.slug === 'alpha').artifacts;
  assert.equal(alpha.tag, 'v2-rc1');
  assert.deepEqual(alpha.files.map((f) => [f.kind, f.name, f.sha256 !== null, f.url !== null, f.published]), [
    ['esp-image', 'gizmo_1.2.0_esp32c3.bin', true, true, true],
    ['esp-image', 'gizmo_1.2.0_esp32s3.bin', true, true, true],
    ['img', 'gizmo_1.2.0_rpi4.img.xz', false, true, true],
    ['hex', 'gizmo_1.2.0_stm32f411.hex', false, true, true],
    ['esp-manifest', ESP_MANIFEST, true, true, true],
    ['esp-image', 'unused.bin', true, true, false],
  ], 'by name; a link has no bytes; unused.bin, which no page shows, is not published');
});

// 2 -------------------------------------------------------------------------------------------------
test('2. the manifest is validated: the canonical manifests pass (serialType pairs included), every rule refuses, each problem naming its field', () => {
  const names = [...new Set([...Object.keys(FILES), ...CANONICAL.builds.flatMap((b) => b.parts.map((p) => p.path))])];
  const assets = names.map((name) => ({ name }));
  const problems = (m) => espManifestProblems(m, assets).join('\n');
  const with1 = (b, more = {}) => ({ name: 'Gizmo', version: '1.2.0', ...more, builds: [b] });
  const part = (p) => with1({ chipFamily: 'ESP32', parts: [p] });

  assert.equal(problems(CANONICAL), '', 'the README example of ESP Web Tools 10.4.0 — two ESP32-S3 builds by serialType, shared files');
  assert.equal(problems(JSON.parse(manifest(ESP))), '', 'the contract: one merged image per chip at offset 0');
  assert.equal(problems({ ...JSON.parse(manifest(ESP)), new_install_prompt_erase: true, improv: false, funding_url: 'x', anything: 1 }), '', 'other fields pass as they are');
  assert.equal(problems(with1({ chipFamily: 'ESP32', parts: [{ path: 'esp32.bin', offset: 0, extra: 'kept' }], extra: 1 })), '', 'other fields of a build or a part too');

  assert.match(problems([]), /the manifest is not a JSON object/);
  assert.match(problems({ version: '1', builds: ESP }), /field `name`: missing/);
  assert.match(problems({ name: ' ', version: '1', builds: ESP }), /field `name`: must be a non-empty text/);
  assert.match(problems({ name: 'G', version: 1, builds: ESP }), /field `version`: must be a non-empty text/);
  assert.match(problems({ name: 'G', version: '1' }), /field `builds`: missing/);
  assert.match(problems({ name: 'G', version: '1', builds: [] }), /field `builds`: must be a list of at least one build/);
  assert.match(problems(with1('ESP32')), /field `builds\[0\]`: must be an object/);
  assert.match(problems(with1({ parts: [{ path: 'esp32.bin', offset: 0 }] })), /field `builds\[0\]\.chipFamily`: missing/);
  assert.match(problems(with1(build('esp32s3', 'esp32.bin'))), /field `builds\[0\]\.chipFamily`: "esp32s3" is not a chip family of ESP Web Tools 10\.4\.0 \(ESP32, .*ESP8266\)/);
  assert.match(problems(with1(build('ESP32-S3', 'esp32.bin', { serialType: 'usb' }))), /field `builds\[0\]\.serialType`: "usb" is not one of: cdc, uart/);
  assert.match(problems(with1(build('ESP32-S3', 'esp32.bin', { serialType: null }))), /field `builds\[0\]\.serialType`: null is not one of/);
  assert.match(problems({ name: 'G', version: '1', builds: [ESP[0], ESP[1], ESP[0]] }),
    /field `builds\[2\]`: a second build for ESP32-S3 without serialType \(the first is builds\[0\]\)/);
  assert.match(problems({ name: 'G', version: '1', builds: [CANONICAL.builds[3], CANONICAL.builds[4], CANONICAL.builds[3]] }),
    /field `builds\[2\]`: a second build for ESP32-S3 with serialType uart \(the first is builds\[0\]\)/);
  assert.equal(problems({ name: 'G', version: '1', builds: [ESP[0], { ...ESP[0], serialType: 'cdc' }] }), '', 'a fallback build and a cdc build of one chip: two pairs');
  assert.match(problems(with1({ chipFamily: 'ESP32' })), /field `builds\[0\]\.parts`: must be a list of at least one part/);
  assert.match(problems(with1({ chipFamily: 'ESP32', parts: [] })), /field `builds\[0\]\.parts`: must be a list of at least one part/);
  assert.match(problems(part('esp32.bin')), /field `builds\[0\]\.parts\[0\]`: must be an object \{ path, offset \}/);
  assert.match(problems(part({ offset: 0 })), /parts\[0\]\.path`: missing/);
  assert.match(problems(part({ path: 'esp32.bin' })), /parts\[0\]\.offset`: missing/);
  for (const offset of ['0x0', -1, 1.5, '0', null]) assert.match(problems(part({ path: 'esp32.bin', offset })), /parts\[0\]\.offset`: .* is not an integer ≥ 0/, JSON.stringify(offset));
  for (const path of ['dir/esp32.bin', '../esp32.bin', 'https://example.com/esp32.bin', 'esp32.bin?x', 'esp32.bin#x', 'a\\b.bin', '..', '']) {
    assert.match(problems(part({ path, offset: 0 })), /parts\[0\]\.path`: .* must be the bare name of a file attached to this release/, JSON.stringify(path));
  }
  assert.match(problems(part({ path: 'gone.bin', offset: 0 })), /parts\[0\]\.path`: "gone\.bin" is not a file of this release the site downloads/);
  assert.match(problems(part({ path: ESP_MANIFEST, offset: 0 })), /parts\[0\]\.path`: "manifest\.json" is not a file of this release the site downloads/, 'the manifest is not an image');

  assert.deepEqual(['esp32.bin', 'gizmo_1.2.0_esp32s3.bin', 'a b.bin', 'é.bin', 'x%20y.bin'].map(isBareFileName), [true, true, true, true, false],
    'a bare name is found under that very name relative to the manifest\'s URL (a % would be decoded)');
});

// 3 -------------------------------------------------------------------------------------------------
test('3. an invalid manifest, or a file it names that is not delivered — not attached, or of no downloaded kind: the ESP is NOT published, never an older one; the release\'s .hex stays; the report says why', async () => {
  const older = rel('v1', '2026-09-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest(ESP), ...FILES } });
  const sim = makeSim(
    { alpha: repo(), bravo: repo(), charlie: repo(), delta: repo(), echo: repo(), foxtrot: repo() },
    {
      alpha: [older, rel('v2', '2026-10-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest([build('ESP32-S9', 'gizmo_1.2.0_esp32s3.bin')]), ...FILES } })],
      bravo: [older, rel('v2', '2026-10-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest(ESP), 'gizmo_1.2.0_esp32s3.bin': FILES['gizmo_1.2.0_esp32s3.bin'] } })],
      charlie: [rel('v2', '2026-10-01T00:00:00Z', { files: { [ESP_MANIFEST]: '{ "builds": ' } })],
      delta: [rel('v2', '2026-10-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest([]), 'gizmo_2.0.0_stm32f411.hex': 'hex' } })],
      // A file attached to the release, named by the manifest, of no kind the engine downloads (the
      // decision of the generic artifacts: the configuration's patterns are the organisation's
      // declaration): not delivered, the manifest is rejected.
      echo: [rel('v2', '2026-10-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest([build('ESP32-S3', 'gizmo_1.2.0_esp32s3.elf')]), 'gizmo_1.2.0_esp32s3.elf': 'elf' } })],
      // A file of a kind the engine only links (a .hex): attached, but not delivered — the manifest is rejected, the .hex still linked.
      foxtrot: [rel('v2', '2026-10-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest([build('ESP32-S3', 'gizmo_2.0.0_stm32f411.hex')]), 'gizmo_2.0.0_stm32f411.hex': 'hex' } })],
    },
  );
  const { backend, byRepo } = spied(sim);
  const { read, products, problems } = await readPages(backend);
  const skipped = kindByRepo(problems, 'product-skipped');
  const installRejected = kindByRepo(problems, LEFT_OUT);
  assert.deepEqual(skipped, [], 'the products are not skipped');
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.deepEqual([by.alpha.install, by.bravo.install, by.charlie.install, by.echo.install], [null, null, null, null], 'no fall back to v1, nothing else installable');
  assert.deepEqual(byRepo.filter((d) => d.startsWith('echo:')), [`echo:v2/${ESP_MANIFEST}`], 'the .elf is of no kind: never downloaded');
  assert.ok(problems.filter((p) => p.kind === LEFT_OUT).every((p) => p.file === ESP_MANIFEST && p.release === 'v2'), 'each problem in the manifest of v2');
  assert.equal(by.delta.install.tag, 'v2');
  assert.equal(by.delta.install.esp, null, 'the manifest is rejected…');
  assert.deepEqual(by.delta.install.downloads.map((d) => d.name), ['gizmo_2.0.0_stm32f411.hex'], '…the .hex of the same release is still linked');
  const rejected = Object.fromEntries(installRejected.map((r) => [r.repo, r.problems.join('\n')]));
  assert.match(rejected.alpha, /^repository alpha, release "v2" \(manifest\.json\): ESP manifest rejected, the ESP install not published — field `builds\[0\]\.chipFamily`: "ESP32-S9" is not a chip family/);
  assert.match(rejected.bravo, /repository bravo, release "v2" .*field `builds\[1\]\.parts\[0\]\.path`: "gizmo_1\.2\.0_esp32c3\.bin" is not a file of this release the site downloads/);
  assert.match(rejected.charlie, /repository charlie, release "v2" .*not valid JSON/);
  assert.match(rejected.delta, /repository delta, release "v2" .*field `builds`: must be a list of at least one build/);
  assert.match(rejected.echo, /repository echo, release "v2" .*field `builds\[0\]\.parts\[0\]\.path`: "gizmo_1\.2\.0_esp32s3\.elf" is not a file of this release the site downloads/);
  assert.match(rejected.foxtrot, /repository foxtrot, release "v2" .*field `builds\[0\]\.parts\[0\]\.path`: "gizmo_2\.0\.0_stm32f411\.hex" is not a file of this release the site downloads/);
  assert.deepEqual([by.foxtrot.install.esp, by.foxtrot.install.downloads.map((d) => d.name)], [null, ['gizmo_2.0.0_stm32f411.hex']], 'no ESP; the .hex linked');
  assert.deepEqual(problems.filter((p) => p.kind === LEFT_OUT).map((p) => [p.repo, p.field]).filter(([r]) => r === 'alpha'), [['alpha', 'builds[0].chipFamily']], 'the field named');

  // The report of the engine: what the site publishes of each release, and its problems.
  const report = catalogReport({ read: 'test', products: read.map((p) => ({ ...p, repo: 'r' })), problems });
  assert.ok(report.warnings.some((w) => /^left out by the organisation \(product published\) — repository alpha, release "v2" \(manifest\.json\): ESP manifest rejected/.test(w)), 'a warning (an annotation on GitHub Actions)');
  assert.match(report.markdown, /### Parts left out by the organisation \(the product is published\)\n\n- repository alpha, release "v2" \(manifest\.json\): ESP manifest rejected/);
  assert.match(report.lines.find((l) => l.includes('repository alpha')), /artifacts v2: not published gizmo_1\.2\.0_esp32c3\.bin, gizmo_1\.2\.0_esp32s3\.bin, manifest\.json; a part LEFT OUT \(problems below\)$/);
  assert.match(report.lines.find((l) => l.includes('repository delta')), /artifacts v2: published gizmo_2\.0\.0_stm32f411\.hex; not published manifest\.json; a part LEFT OUT \(problems below\)$/);
});

// 3c ------------------------------------------------------------------------------------------------
test('3c. the strict mode on an invalid ESP manifest, through the real chain (readAndSnapshot, the configuration of zUrp Astronomics): strict, the build fails naming the repository, the release and manifest.json, nothing written; not strict, the product is published without its ESP', async () => {
  const sim = makeSim(
    { gizmo: repo() },
    { gizmo: [rel('v2', '2026-10-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest([build('ESP32-S9', 'gizmo_1.2.0_esp32s3.bin')]), ...FILES, 'gizmo_2.0.0_stm32f411.hex': 'hex' } })] },
  );
  // zurp-o-matic.yml of the site as it is, but `strict`: its kinds, its interpretation (src/lib/catalog-interpretation.mjs).
  const raw = yaml.load(readFileSync(join(ROOT, CONFIG_FILE), 'utf8'));
  const strict = parseConfig({ ...raw, strict: true }, { root: ROOT });
  assert.equal(strict.files.interpretation, config.files.interpretation, 'the site\'s interpretation');
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  await assert.rejects(
    readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' }, config: strict, backend: simulatorBackend(sim, { org }) }),
    (e) => {
      assert.match(e.message, /^catalog: 1 problem\(s\), and .*zurp-o-matic\.yml is strict \(`strict: true`\): the build fails, nothing is published —\n/);
      assert.match(e.message, /\n {2}\[partial\] repository gizmo, release "v2" \(manifest\.json\): ESP manifest rejected, the ESP install not published — field `builds\[0\]\.chipFamily`: "ESP32-S9" is not a chip family/);
      return true;
    },
  );
  assert.ok(!existsSync(join(root, SNAPSHOT_FILE)) && !existsSync(join(root, SNAPSHOT_DIR)), 'nothing written: no snapshot, no artifact');

  // Not strict (zUrp Astronomics' configuration): published, its .hex linked, its ESP left out, the problem in the list.
  const { snapshot } = await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' }, config, backend: simulatorBackend(sim, { org }) });
  assert.equal(config.strict, false);
  assert.deepEqual(snapshot.products.map((p) => p.slug), ['gizmo'], 'the product is published');
  const [gizmo] = builtAsPages(snapshot.products, root);
  assert.equal(gizmo.install.esp, null, 'without its ESP');
  assert.deepEqual(gizmo.install.downloads.map((d) => d.name), ['gizmo_2.0.0_stm32f411.hex'], 'its .hex still linked');
  assert.deepEqual(snapshot.problems.map((p) => [p.kind, p.severity, p.repo, p.release, p.file, p.field]), [['org-left-out', 'partial', 'gizmo', 'v2', ESP_MANIFEST, 'builds[0].chipFamily']]);
  rmSync(root, { recursive: true, force: true });
});

// 4 -------------------------------------------------------------------------------------------------
/** A fetch answering like api.github.com for one repository, Gizmo, whose release v1 attaches `assets`; `answer(id)` serves an asset. */
function mockGitHub({ assets, answer, calls }) {
  return async (url, init) => {
    calls.push({ url, accept: init?.headers?.Accept, auth: init?.headers?.Authorization });
    const path = new URL(url).pathname;
    if (path === '/orgs/zUrp-Astronomics/repos') return Response.json([{ name: 'Gizmo', html_url: 'https://github.com/zUrp-Astronomics/Gizmo', license: null }]);
    if (path === '/repos/zUrp-Astronomics/Gizmo/releases') return Response.json([rel('v1', '2026-10-01T00:00:00Z', { assets })]);
    const asset = path.match(/^\/repos\/zUrp-Astronomics\/Gizmo\/releases\/assets\/(\d+)$/);
    if (asset) return answer(Number(asset[1]));
    const file = { '/repos/zUrp-Astronomics/Gizmo/contents/9_Assets/zurp.yml': SHEET, '/repos/zUrp-Astronomics/Gizmo/contents/9_Assets/poster.png': PNG }[path];
    return file ? new Response(file) : new Response('{"message":"Not Found"}', { status: 404 });
  };
}

test('4. GitHub: the manifest and its files downloaded through the API (200 with the bytes), with the token; the .hex linked at its browser_download_url, never downloaded; a failed download fails the build', async () => {
  const content = {
    [ESP_MANIFEST]: manifest([ESP[1]]),
    'gizmo_1.2.0_esp32c3.bin': FILES['gizmo_1.2.0_esp32c3.bin'],
    'gizmo_1.2.0_stm32f411.hex': 'hex',
    'other.zip': 'zip',
  };
  const assets = Object.entries(content).map(([name, c], i) => ({
    id: 100 + i,
    name,
    size: Buffer.byteLength(c),
    browser_download_url: `https://github.com/zUrp-Astronomics/Gizmo/releases/download/v1/${name}`,
  }));
  const calls = [];
  const answer = (id) => new Response(content[assets.find((a) => a.id === id).name]);
  const read = (a = answer, list = assets) => readRepoProducts(githubBackend({ token: 'T', org, fetchImpl: mockGitHub({ assets: list, answer: a, calls }) }), { config });
  const products = asPages((await read()).products);
  assert.equal(products[0].install.tag, 'v1');
  assert.deepEqual(products[0].install.esp.files.map((f) => [f.name, f.size]), [['gizmo_1.2.0_esp32c3.bin', 70]]);
  assert.deepEqual(products[0].install.downloads, [
    { kind: 'hex', name: 'gizmo_1.2.0_stm32f411.hex', size: 3, url: 'https://github.com/zUrp-Astronomics/Gizmo/releases/download/v1/gizmo_1.2.0_stm32f411.hex' },
  ]);
  const downloads = calls.filter((c) => c.url.includes('/releases/assets/'));
  assert.deepEqual(downloads.map((c) => c.url.split('/').pop()).sort(), ['100', '101'], 'the manifest and the .bin; never the .hex nor other.zip; no request to list the assets');
  for (const d of downloads) {
    assert.ok(d.url.startsWith('https://api.github.com/repos/zUrp-Astronomics/Gizmo/releases/assets/'), 'through the API, never the github.com download URL');
    assert.equal(d.accept, 'application/octet-stream');
    assert.equal(d.auth, 'Bearer T');
  }
  await assert.rejects(read(() => new Response('boom', { status: 502 })), /HTTP 502/, 'a backend error fails the build');
  await assert.rejects(read((id) => new Response(id === 101 ? 'short' : content[ESP_MANIFEST])), /gizmo_1\.2\.0_esp32c3\.bin downloaded as 5 bytes, the release lists 70/);
  await assert.rejects(read(answer, assets.map(({ browser_download_url, ...a }) => a)), /lists gizmo_1\.2\.0_stm32f411\.hex without a browser_download_url/);
});

test('4b. GitHub: an asset answered by a 302 to a storage host is followed, and the token never goes to that host', async () => {
  const bytes = { [ESP_MANIFEST]: manifest([ESP[1]]), 'gizmo_1.2.0_esp32c3.bin': FILES['gizmo_1.2.0_esp32c3.bin'] };
  const seen = [];
  const listen = (handler) => new Promise((ok) => { const s = createServer(handler); s.listen(0, '127.0.0.1', () => ok(s)); });
  const storage = await listen((req, res) => {
    seen.push({ host: 'storage', auth: req.headers.authorization ?? null });
    res.end(bytes[decodeURIComponent(req.url.slice(1))]);
  });
  const names = Object.keys(bytes);
  const assets = names.map((name, i) => ({ id: i + 1, name, size: Buffer.byteLength(bytes[name]), browser_download_url: `https://github.com/x/${name}` }));
  const api = await listen((req, res) => {
    seen.push({ host: 'api', url: req.url, auth: req.headers.authorization ?? null, accept: req.headers.accept });
    const send = (body) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (req.url.startsWith('/orgs/')) return send([{ name: 'Gizmo', html_url: 'https://github.com/zUrp-Astronomics/Gizmo', license: null }]);
    if (req.url.startsWith('/repos/zUrp-Astronomics/Gizmo/releases?')) return send([rel('v1', '2026-10-01T00:00:00Z', { assets })]);
    const asset = req.url.match(/\/releases\/assets\/(\d+)$/);
    if (asset) {
      return res.writeHead(302, { location: `http://127.0.0.1:${storage.address().port}/${encodeURIComponent(names[asset[1] - 1])}` }).end();
    }
    const file = { '/repos/zUrp-Astronomics/Gizmo/contents/9_Assets/zurp.yml': SHEET, '/repos/zUrp-Astronomics/Gizmo/contents/9_Assets/poster.png': PNG }[req.url];
    if (file) return res.end(file);
    res.writeHead(404).end('{"message":"Not Found"}');
  });
  try {
    const backend = githubBackend({ token: 'SECRET', org, api: `http://127.0.0.1:${api.address().port}` });
    const products = asPages((await readRepoProducts(backend, { config })).products);
    assert.deepEqual(products[0].install.esp.files.map((f) => [f.name, f.size]), [['gizmo_1.2.0_esp32c3.bin', 70]]);
    const toStorage = seen.filter((s) => s.host === 'storage');
    assert.equal(toStorage.length, 2, 'both files fetched from the storage host');
    assert.ok(toStorage.every((s) => s.auth === null), 'no Authorization header to the storage host');
    const assetCalls = seen.filter((s) => s.host === 'api' && s.url.includes('/releases/assets/'));
    assert.ok(assetCalls.length === 2 && assetCalls.every((s) => s.auth === 'Bearer SECRET' && s.accept === 'application/octet-stream'));
  } finally {
    api.close();
    storage.close();
  }
});

// 5 -------------------------------------------------------------------------------------------------
test('5. ESP Web Tools is pinned exactly at 10.4.0, and the chip families and serial types the site accepts are those of its src/const.ts', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies['esp-web-tools'], ESP_WEB_TOOLS_VERSION, 'an exact version, no range');
  const installed = join(ROOT, 'node_modules', 'esp-web-tools');
  assert.equal(JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8')).version, ESP_WEB_TOOLS_VERSION, 'the version installed by npm ci');
  const source = readFileSync(join(installed, 'src', 'const.ts'), 'utf8');
  const union = (field) => [...(source.match(new RegExp(`${field}\\??:\\s*((?:\\|?\\s*"[^"]+"\\s*)+);`))?.[1] ?? '').matchAll(/"([^"]+)"/g)].map(([, v]) => v);
  assert.deepEqual([...ESP_CHIP_FAMILIES].sort(), union('chipFamily').sort(), 'Build["chipFamily"] of src/const.ts');
  assert.deepEqual([...ESP_SERIAL_TYPES].sort(), union('serialType').sort(), 'Build["serialType"] of src/const.ts');
  // The page leaves the browser message to ESP Web Tools (the human's rule): its default is there, and
  // the site's own texts of the block say nothing on browsers.
  assert.match(readFileSync(join(installed, 'src', 'install-button.ts'), 'utf8'), /<slot name='unsupported'>[^<]+<\/slot>/);
  assert.doesNotMatch(JSON.stringify(siteContent(ROOT).product.install), /chrome|edge|firefox|browser/i);
});

// 6 -------------------------------------------------------------------------------------------------
test('6. the offline build: Basilisk installs the ESP and the bench of v0.1.0 (two chip families), not its later v0.2.0 (nor its bench); Maelstrom a .hex, Cyclops an .img.xz, linked on GitHub; the bytes are beside the snapshot, never in it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(join(ROOT, 'catalog-simulator'), join(root, 'catalog-simulator'), { recursive: true });
  const { backend, byRepo } = spied(join(root, 'catalog-simulator'));
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' }, config, backend });
  const snapshotFile = join(root, '.zurp-catalog', 'remote.json');
  const built = await loadBuiltCatalog({ snapshotFile, root, config });
  const { problems } = built;
  const products = builtAsPages(built.products, root);
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.deepEqual(kindByRepo(problems, LEFT_OUT), [], 'nothing left out by the site');
  assert.deepEqual(products.filter((p) => p.install).map((p) => p.slug).sort(), ['basilisk', 'cyclops', 'maelstrom'], 'the others install nothing (Unicorn runs TeenAstro)');

  assert.equal(by.basilisk.release.tag, 'v0.2.0');
  assert.equal(by.basilisk.install.tag, 'v0.1.0');
  assert.deepEqual(by.basilisk.install.esp.builds.map((b) => b.chipFamily), ['ESP32-S3', 'ESP32-C3']);
  assert.deepEqual(by.basilisk.install.downloads, []);
  assert.deepEqual(by.maelstrom.install.downloads.map((d) => [d.kind, d.url]), [['hex', 'https://github.com/zUrp-Astronomics/maelstrom/releases/download/v0.1.0/maelstrom_0.1.0_stm32f411.hex']]);
  assert.deepEqual(by.cyclops.install.downloads.map((d) => [d.kind, d.url]), [['img', 'https://github.com/zUrp-Astronomics/cyclops/releases/download/v0.1.0/cyclops_0.1.0_rpi4.img.xz']]);
  assert.equal(by.maelstrom.install.esp, null);

  const text = readFileSync(snapshotFile, 'utf8');
  assert.ok(!text.includes('artifactFiles') && !text.includes('NOT a firmware'), 'no bytes in the snapshot');
  assert.ok(!text.includes('"install"') && !text.includes('"hardwareLicense"'), 'no interpretation of the site in the snapshot: generic data');
  const esp = by.basilisk.install.esp;
  for (const f of [esp.manifest, ...esp.files]) {
    const file = join(root, '.zurp-catalog', 'artifacts', f.sha256);
    assert.ok(existsSync(file) && readFileSync(file).length === f.size, `${f.name} written beside the snapshot`);
  }
  assert.deepEqual(readFileSync(join(root, '.zurp-catalog', 'artifacts', esp.manifest.sha256)),
    readFileSync(join(ROOT, 'catalog-simulator', 'releases', 'basilisk', 'v0.1.0', ESP_MANIFEST)), 'the manifest as is, byte for byte');

  // The bench (ticket #107): v0.1.0's, the release installed; v0.2.0's, of a release with nothing
  // installable, is neither downloaded nor kept.
  const bench = by.basilisk.install.bench;
  assert.equal(bench.name, 'basilisk_0.1.0_bench.html');
  const source = readFileSync(join(ROOT, 'catalog-simulator', 'releases', 'basilisk', 'v0.1.0', bench.name));
  assert.equal(bench.size, source.length);
  assert.deepEqual(readFileSync(join(root, '.zurp-catalog', 'artifacts', bench.sha256)), source, 'the bench as is, byte for byte');
  assert.match(bench.id, /^[0-9a-f]{16}$/);
  assert.ok(!text.includes('simulator stand-in'), 'no bench bytes in the snapshot');
  const later = readFileSync(join(ROOT, 'catalog-simulator', 'releases', 'basilisk', 'v0.2.0', 'basilisk_0.2.0_bench.html'));
  assert.notDeepEqual(later, source, 'the two benches differ: the one kept proves the release');
  assert.ok(readdirSync(join(root, '.zurp-catalog', 'artifacts')).every((f) => !readFileSync(join(root, '.zurp-catalog', 'artifacts', f)).equals(later)), 'v0.2.0\'s bench kept nowhere');
  assert.deepEqual(byRepo.filter((d) => d.startsWith('basilisk:')).sort(),
    ['basilisk:v0.1.0/basilisk_0.1.0_bench.html', 'basilisk:v0.1.0/basilisk_0.1.0_esp32c3.bin', 'basilisk:v0.1.0/basilisk_0.1.0_esp32s3.bin', `basilisk:v0.1.0/${ESP_MANIFEST}`].sort(),
    'the manifest, its files and the bench of v0.1.0: nothing of v0.2.0');
  for (const slug of ['maelstrom', 'cyclops', 'unicorn']) assert.equal(by[slug].install?.bench ?? null, null, `${slug}: no bench`);

  // One function on both sides: the site's interpretation of the snapshot's products, the bytes read
  // beside it, says what the engine recorded while reading — the same problems, the same files published.
  for (const p of built.products) {
    const again = interpret(p, { bytes: (sha256) => readFileSync(artifactFile(root, sha256)) });
    assert.deepEqual(again.problems.map((q) => ({ ...q, repo: p.slug })), problems.filter((q) => ORGANISATION_KINDS.includes(q.kind) && q.repo === p.slug).map(({ severity, ...q }) => q), p.slug);
    assert.deepEqual([...again.published].sort(), (p.artifacts?.files ?? []).filter((f) => f.published).map((f) => f.name).sort(), `${p.slug}: published`);
  }
  assert.deepEqual(built.products.find((p) => p.slug === 'basilisk').artifacts.files.map((f) => [f.name, f.published]), [
    ['basilisk_0.1.0_bench.html', true],
    ['basilisk_0.1.0_esp32c3.bin', true],
    ['basilisk_0.1.0_esp32s3.bin', true],
    [ESP_MANIFEST, true],
  ]);
});

// 7 -------------------------------------------------------------------------------------------------
test('7. the published paths: one folder per ESP publication, whose id changes as soon as the manifest or a file it names does', () => {
  const files = [{ name: 'a.bin', sha256: '1'.repeat(64) }, { name: 'b.bin', sha256: '2'.repeat(64) }];
  const id = espId('0'.repeat(64), files);
  assert.match(id, /^[0-9a-f]{16}$/);
  assert.equal(espId('0'.repeat(64), [...files].reverse()), id, 'the order of the files does not matter');
  assert.notEqual(espId('9'.repeat(64), files), id, 'the manifest changes');
  assert.notEqual(espId('0'.repeat(64), [files[0], { ...files[1], sha256: '3'.repeat(64) }]), id, 'a file changes');
  assert.notEqual(espId('0'.repeat(64), [files[0], { ...files[1], name: 'c.bin' }]), id, 'a file is renamed');
  const esp = { id: 'abcdef0123456789', manifest: { name: ESP_MANIFEST }, files: [{ name: 'gizmo_1.2.0_esp32s3.bin' }] };
  assert.equal(espManifestPath('gizmo', esp), 'gizmo/firmware/abcdef0123456789/manifest.json');
  assert.equal(espManifestUrlPath('gizmo', esp), '/gizmo/firmware/abcdef0123456789/manifest.json');
  assert.deepEqual(espPublishedPaths('gizmo', esp), ['gizmo/firmware/abcdef0123456789/manifest.json', 'gizmo/firmware/abcdef0123456789/gizmo_1.2.0_esp32s3.bin'],
    'the files beside the manifest: ESP Web Tools resolves `path` relative to its URL');
});

// 8 -------------------------------------------------------------------------------------------------
// The page is the one src/pages/[slug]/index.astro renders, as Astro writes it (compressed, scoped
// `data-astro-cid-*` attributes, text escaped): what the check reads on dist/<slug>/index.html.
const TEXTS = siteContent(ROOT).product.install;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const CID = 'data-astro-cid-7a3f2k1q';
const SCRIPT = '/_astro/EspInstallButton.astro_astro_type_script_index_0_lang.Ab12Cd34.js';
const espPart = (manifestUrl) =>
  `<div class="install-esp" ${CID}><p ${CID}>${esc(TEXTS.esp.intro)}</p><esp-web-install-button manifest="${esc(manifestUrl)}" data-astro-cid-jj5qd7wt="true"><button slot="activate" class="esp-install" data-astro-cid-jj5qd7wt>${esc(TEXTS.esp.button)}</button></esp-web-install-button><script type="module" src="${SCRIPT}"></script></div>`;
const downloadPart = (kind, links) =>
  `<div class="install-download" ${CID}><ul class="install-links" ${CID}>${links
    .map((l) => `<li ${CID}><a class="repo-link" href="${esc(l.href)}" data-download="${kind}" ${CID}><span class="repo-icon" aria-hidden="true" ${CID}>⟶</span><span class="repo-url" ${CID}>${esc(l.text)}</span></a></li>`)
    .join('')}</ul><p ${CID}>${esc(TEXTS[kind])}</p></div>`;
const installBlock = ({ tag, inner, id = 'install', version = fill(TEXTS.version, { tag }) }) =>
  `<section class="install" id="${id}" data-install ${CID}><h2 class="z2-band" ${CID}>${esc(TEXTS.title)}</h2><p class="install-version" ${CID}>${esc(version)}</p>${inner}</section>`;
const productPage = (block = '') =>
  `<!DOCTYPE html><html lang="fr"><head><script type="module">/* site */</script></head><body><main class="z2-container" ${CID}><div class="sheet z2-plate" ${CID}><section class="lead" ${CID}><p class="pitch" ${CID}>A gizmo.</p></section><section class="description" ${CID}><h2 class="z2-band" ${CID}>La bête</h2><p ${CID}>First paragraph.</p></section>${block}<section class="repo" ${CID}><h2 class="z2-band" ${CID}>Source</h2><a class="repo-link" href="https://github.com/zUrp-Astronomics/Gizmo" ${CID}><span class="repo-icon" aria-hidden="true" ${CID}>⟶</span><span class="repo-url" ${CID}>github.com/zUrp-Astronomics/Gizmo</span></a></section></div></main></body></html>`;

test('8. the product page shows an #install block — the version, the ESP Web Tools button on the copied manifest with its script, the download links — only when the catalog holds an install; the firmware/ folder holds exactly the manifest and its files', () => {
  const dist = mkdtempSync(join(tmpdir(), 'zurp-dist-'));
  const put = (rel, content = 'x') => { mkdirSync(dirname(join(dist, rel)), { recursive: true }); writeFileSync(join(dist, rel), content); };
  put(SCRIPT.slice(1), 'const m=["_astro/install-dialog-x.js"];customElements.define(`esp-web-install-button`,o)');
  put('_astro/install-dialog-x.js');
  const opts = { distDir: dist };

  const esp = {
    id: 'abcdef0123456789',
    builds: [{ chipFamily: 'ESP32-S3', serialType: null }],
    manifest: { name: ESP_MANIFEST, size: 0, sha256: '0'.repeat(64) },
    files: [{ name: 'gizmo_1.2.0_esp32s3.bin', size: 5, sha256: '1'.repeat(64) }],
  };
  const hex = { kind: 'hex', name: 'gizmo_1.2.0_stm32f411.hex', size: 3, url: 'https://github.com/zUrp-Astronomics/Gizmo/releases/download/v1.2.0/gizmo_1.2.0_stm32f411.hex' };
  const img = { kind: 'img', name: 'gizmo_1.2.0_rpi4.img.xz', size: 3, url: 'https://github.com/zUrp-Astronomics/Gizmo/releases/download/v1.2.0/gizmo_1.2.0_rpi4.img.xz' };
  const withEsp = { slug: 'gizmo', install: { tag: 'v1.2.0', esp, downloads: [] } };
  const withFiles = { slug: 'gizmo', install: { tag: 'v1.2.0', esp: null, downloads: [img, hex] } };
  const bare = { slug: 'gizmo', install: null };
  const manifestUrl = '/gizmo/firmware/abcdef0123456789/manifest.json';
  const link = (d) => ({ href: d.url, text: fill(TEXTS.download, { file: d.name }) });
  const filesInner = downloadPart('hex', [link(hex)]) + downloadPart('img', [link(img)]);
  const check = (product, block) => installBlockProblems(productPage(block), product, opts).join('\n');

  // The pages as the site writes them.
  assert.equal(check(withEsp, installBlock({ tag: 'v1.2.0', inner: espPart(manifestUrl) })), '', 'an ESP publication');
  assert.equal(check(withFiles, installBlock({ tag: 'v1.2.0', inner: filesInner })), '', 'downloads, hex first then img');
  assert.equal(check(bare), '', 'nothing to install: no block');

  // A product WITH an install.
  assert.match(check(withEsp), /dist\/gizmo\/index\.html: 0 #install block\(s\), the catalog holds an install \(v1\.2\.0\): expected 1/);
  assert.match(check(withEsp, installBlock({ tag: 'v1.2.0', inner: espPart(manifestUrl) }).replace(' data-install', '')), /0 #install block\(s\)/, 'found by data-install, a styled section is not one');
  assert.match(check(withEsp, installBlock({ tag: 'v1.2.0', id: 'flash', inner: espPart(manifestUrl) })), /the install block's id is "flash", expected "install" \(the stable anchor\)/);
  assert.match(check(withEsp, installBlock({ tag: 'v1.2.0', version: 'Version v1.1.0', inner: espPart(manifestUrl) })), /no paragraph of the #install block says "v1\.2\.0" \(the version installed\)/);
  // The words of the block are the site's: the engine's guard compares none of them (the doctrine « blocking by danger only »).
  assert.equal(check(withEsp, installBlock({ tag: 'v1.2.0', version: 'Firmware v1.2.0', inner: espPart(manifestUrl) })), '', 'the version said in other words');
  assert.match(check(withEsp, installBlock({ tag: 'v1.2.0', inner: '' })), /0 ESP Web Tools button\(s\), 0 in the #install block — expected exactly 1, in it/);
  assert.match(check(withEsp, installBlock({ tag: 'v1.2.0', inner: espPart('/gizmo/firmware/0000000000000000/manifest.json') })),
    /the ESP Web Tools button's manifest is "\/gizmo\/firmware\/0000000000000000\/manifest\.json", expected "\/gizmo\/firmware\/abcdef0123456789\/manifest\.json"/);
  assert.match(check(withEsp, installBlock({ tag: 'v1.2.0', inner: espPart(manifestUrl).replace(/<script[^>]*><\/script>/, '') })),
    /no module script of the page defines <esp-web-install-button> — the install button is a dead tag/);
  assert.match(check(withFiles, installBlock({ tag: 'v1.2.0', inner: downloadPart('hex', [link(hex)]) })), /1 download link\(s\) in the #install block, the catalog has 2/);
  assert.match(check(withFiles, installBlock({ tag: 'v1.2.0', inner: downloadPart('hex', [{ ...link(hex), href: 'https://zurp-astronomics.github.io/gizmo/x.hex' }]) + downloadPart('img', [link(img)]) })),
    /download link 1: href is "https:\/\/zurp-astronomics\.github\.io\/gizmo\/x\.hex", expected "https:\/\/github\.com\/.*\.hex"/, 'linked where GitHub serves it');
  assert.match(check(withFiles, installBlock({ tag: 'v1.2.0', inner: filesInner + espPart(manifestUrl) })), /an ESP Web Tools button, the catalog holds no ESP publication for gizmo/);

  // A product WITHOUT an install.
  assert.match(check(bare, installBlock({ tag: 'v1.2.0', inner: filesInner })), /an #install block, the catalog holds nothing to install for gizmo/);
  assert.match(check(bare, `<p>${espPart(manifestUrl)}</p>`), /an ESP Web Tools button, the catalog holds nothing to install for gizmo/);

  // The firmware/ folder.
  assert.equal(espDirProblems(dist, bare).join('\n'), '', 'no ESP, no folder');
  assert.equal(espDirProblems(dist, withFiles).join('\n'), '', 'downloads only: no folder either');
  assert.match(espDirProblems(dist, withEsp).join('\n'), /^dist\/gizmo\/firmware\/ is missing, the catalog holds an ESP publication \(v1\.2\.0\)$/);
  const json = manifest([build('ESP32-S3', 'gizmo_1.2.0_esp32s3.bin')]);
  const sized = { ...withEsp, install: { ...withEsp.install, esp: { ...esp, manifest: { ...esp.manifest, size: Buffer.byteLength(json) } } } };
  put('gizmo/firmware/abcdef0123456789/manifest.json', json);
  put('gizmo/firmware/abcdef0123456789/gizmo_1.2.0_esp32s3.bin', 'SSSSS');
  assert.equal(espDirProblems(dist, sized).join('\n'), '', 'exactly the manifest and its files, at their sizes');
  assert.match(espDirProblems(dist, withEsp).join('\n'), /manifest\.json is \d+ bytes, the catalog gives 0/);
  assert.match(espDirProblems(dist, bare).join('\n'), /^dist\/gizmo\/firmware\/ exists, the catalog holds no ESP publication for gizmo$/);
  put('gizmo/firmware/abcdef0123456789/gizmo_1.2.0_esp32s3.bin', 'SSS');
  assert.match(espDirProblems(dist, sized).join('\n'), /^dist\/gizmo\/firmware\/abcdef0123456789\/gizmo_1\.2\.0_esp32s3\.bin is 3 bytes, the catalog gives 5$/);
  put('gizmo/firmware/abcdef0123456789/gizmo_1.2.0_esp32s3.bin', 'SSSSS');
  put('gizmo/firmware/9999999999999999/manifest.json');
  assert.match(espDirProblems(dist, sized).join('\n'), /^dist\/gizmo\/firmware\/9999999999999999\/manifest\.json: not a file of the ESP publication v1\.2\.0 of the catalog$/);
});

// 9 -------------------------------------------------------------------------------------------------
const BENCH = (v) => `<!doctype html><title>Gizmo bench ${v}</title>`;

test('9. the kinds of zurp-o-matic.yml are the ones the site interprets: the web bench recognised by the exact suffix _bench.html after a non-empty prefix, never installable; the manifest by its exact name; the .hex and .img.xz linked', () => {
  const { kinds, select } = config.artifacts;
  const kindOf = (name) => artifactKind(name, kinds);
  for (const name of ['basilisk_0.1.0_bench.html', 'x_bench.html', 'Gizmo_1.2.0_bench.html']) assert.equal(kindOf(name), ARTIFACT_KINDS.bench, name);
  for (const name of ['_bench.html', 'bench.html', 'x-bench.html', 'x_bench.htm', 'x_bench.HTML', 'x_BENCH.html', 'x_bench.html.bak', 'x_bench.html/', null, undefined]) {
    assert.equal(kindOf(name), null, String(name));
  }
  assert.equal(kinds[ARTIFACT_KINDS.bench].match, `*${BENCH_SUFFIX}`);
  assert.ok(!select.includes(ARTIFACT_KINDS.bench), 'a bench does not make a release installable');
  // Ticket #156: beside the kinds of the install, the fabrication files of the boards (src/lib/fab.mjs,
  // FAB_ARTIFACTS: test/fab.test.mjs), which select the release too — each kind of the install as it
  // was, the same pattern, the same fetch, the same part in `select`.
  const fab = Object.keys(FAB_ARTIFACTS.kinds);
  assert.deepEqual([...select].filter((k) => !fab.includes(k)).sort(), [ARTIFACT_KINDS.manifest, ARTIFACT_KINDS.hex, ARTIFACT_KINDS.img].sort(), 'of the install, manifest.json, a .hex or an .img.xz select the release');
  assert.deepEqual(Object.keys(kinds).filter((k) => !fab.includes(k)).sort(), Object.values(ARTIFACT_KINDS).sort(), 'the kinds of the install the site interprets, and no other but the fabrication files');
  assert.deepEqual(kinds[ARTIFACT_KINDS.manifest], { match: ESP_MANIFEST, fetch: 'download' });
  assert.deepEqual(kinds[ARTIFACT_KINDS.image], { match: '*.bin', fetch: 'download' });
  assert.deepEqual(kinds[ARTIFACT_KINDS.bench].fetch, 'download', 'served by the site: Web Serial needs its origin');
  assert.deepEqual([kinds.hex, kinds.img], [{ match: '*.hex', fetch: 'link' }, { match: '*.img.xz', fetch: 'link' }], 'linked where GitHub serves them, never downloaded');
  for (const [name, kind] of [[ESP_MANIFEST, 'esp-manifest'], ['xmanifest.json', null], ['a.hex', 'hex'], ['.hex', null], ['firmware.HEX', null], ['a.img.xz', 'img'], ['image.img', null], ['a.bin', 'esp-image']]) {
    assert.equal(kindOf(name), kind, name);
  }
});

test('9b. the bench is taken from the release selected and from no other; a bench alone selects no release; two benches, or an install not published: no bench, a problem per bench naming its file', async () => {
  const sim = makeSim(
    { alpha: repo(), bravo: repo(), charlie: repo(), delta: repo(), echo: repo(), foxtrot: repo(), golf: repo() },
    {
      // The bench of the release selected; a later release with only an image and a bench is not selected.
      alpha: [
        rel('v1', '2026-09-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest(ESP), ...FILES, 'gizmo_1.2.0_bench.html': BENCH('v1') } }),
        rel('v2', '2026-10-01T00:00:00Z', { files: { 'gizmo_1.3.0_esp32s3.bin': 'new', 'gizmo_1.3.0_bench.html': BENCH('v2') } }),
      ],
      // A later release with only a bench is not selected: the install stays v1's, which has no bench.
      bravo: [
        rel('v1', '2026-09-01T00:00:00Z', { files: { 'gizmo_1.0.0_stm32f411.hex': 'hex' } }),
        rel('v2', '2026-10-01T00:00:00Z', { files: { 'gizmo_2.0.0_bench.html': BENCH('v2') } }),
      ],
      // Only a bench, anywhere: nothing to install, and nothing to report.
      charlie: [rel('v1', '2026-09-01T00:00:00Z', { files: { 'gizmo_1.0.0_bench.html': BENCH('v1') } })],
      // The release selected has no bench: no fall back to the bench of an older release.
      delta: [
        rel('v1', '2026-09-01T00:00:00Z', { files: { 'gizmo_1.0.0_stm32f411.hex': 'hex', 'gizmo_1.0.0_bench.html': BENCH('v1') } }),
        rel('v2', '2026-10-01T00:00:00Z', { files: { 'gizmo_2.0.0_stm32f411.hex': 'hex2' } }),
      ],
      // Two benches: the ESP is published, no bench, a bench problem.
      echo: [rel('v1', '2026-09-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest(ESP), ...FILES, 'gizmo_1.2.0_bench.html': BENCH('a'), 'gizmo_1.2.0-alt_bench.html': BENCH('b') } })],
      // An invalid manifest as the only installable file, plus a bench: nothing published, reported.
      foxtrot: [rel('v1', '2026-09-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest([]), ...FILES, 'gizmo_1.2.0_bench.html': BENCH('f') } })],
      // A bench beside a .hex only (no ESP publication): published.
      golf: [rel('v1', '2026-09-01T00:00:00Z', { files: { 'gizmo_1.0.0_stm32f411.hex': 'hex', 'gizmo_1.0.0_bench.html': BENCH('g') } })],
    },
  );
  const { backend, byRepo } = spied(sim);
  const { products, problems: all } = await readPages(backend);
  const installRejected = leftOut(all, ofManifest);
  const benchProblems = leftOut(all, ofBench);
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  const of = (slug) => byRepo.filter((d) => d.startsWith(`${slug}:`)).map((d) => d.slice(slug.length + 1)).sort();

  assert.equal(by.alpha.install.tag, 'v1');
  assert.deepEqual([by.alpha.install.bench.name, by.alpha.install.bench.size], ['gizmo_1.2.0_bench.html', Buffer.byteLength(BENCH('v1'))]);
  assert.match(by.alpha.install.bench.id, /^[0-9a-f]{16}$/);
  assert.equal(by.alpha.install.bench.id, by.alpha.install.bench.sha256.slice(0, 16), 'versioned by its content');
  assert.equal(by.bravo.install.tag, 'v1', 'a bench alone does not select a release');
  assert.equal(by.bravo.install.bench, null);
  assert.equal(by.charlie.install, null, 'a bench alone publishes nothing');
  assert.equal(by.delta.install.tag, 'v2');
  assert.equal(by.delta.install.bench, null, 'no fall back to the bench of an older release');
  assert.ok(by.echo.install.esp, 'two benches: the ESP is published all the same');
  assert.equal(by.echo.install.bench, null, 'two benches: none is published');
  assert.equal(by.foxtrot.install, null, 'an invalid manifest and a bench: nothing published');
  assert.equal(by.golf.install.bench.name, 'gizmo_1.0.0_bench.html', 'a bench beside a .hex only');
  assert.equal(by.golf.install.esp, null);

  const problems = Object.fromEntries(benchProblems.map((r) => [r.repo, r.problems.join('\n')]));
  assert.deepEqual(Object.keys(problems).sort(), ['echo', 'foxtrot'], 'only the two cases are bench problems');
  assert.match(problems.echo, /^repository echo, release "v1" \(bench\): gizmo_1\.2\.0-alt_bench\.html not published — 2 files ending in _bench\.html \(gizmo_1\.2\.0-alt_bench\.html, gizmo_1\.2\.0_bench\.html\) — a release carries one bench at most: none is published\nrepository echo, release "v1" \(bench\): gizmo_1\.2\.0_bench\.html not published — 2 files/);
  assert.match(problems.foxtrot, /^repository foxtrot, release "v1" \(bench\): gizmo_1\.2\.0_bench\.html not published — the release publishes nothing to install/);
  // Each bench problem names its release and its file: two benches, two problems.
  assert.deepEqual(all.filter((p) => p.kind === LEFT_OUT && ofBench(p)).map((p) => [p.repo, p.release, p.file, p.field]), [
    ['echo', 'v1', 'gizmo_1.2.0-alt_bench.html', null],
    ['echo', 'v1', 'gizmo_1.2.0_bench.html', null],
    ['foxtrot', 'v1', 'gizmo_1.2.0_bench.html', null],
  ]);
  assert.deepEqual(installRejected.map((r) => r.repo), ['foxtrot'], 'the manifest is rejected as before; a bench problem is never in the manifest');
  assert.ok(installRejected.every((r) => r.problems.every((p) => !p.includes('bench'))));

  // Downloaded: every file of a downloaded kind of the release selected (the decision of the generic
  // artifacts), the benches of echo and foxtrot too — but published only as the rules say (above).
  assert.deepEqual(of('alpha'), ['v1/gizmo_1.2.0_bench.html', 'v1/gizmo_1.2.0_esp32c3.bin', 'v1/gizmo_1.2.0_esp32s3.bin', `v1/${ESP_MANIFEST}`].sort(), 'never the bench of v2');
  assert.deepEqual(of('bravo'), [], 'a .hex is linked, never downloaded; a bench of a release not selected neither');
  assert.deepEqual(of('charlie'), []);
  assert.deepEqual(of('delta'), []);
  assert.deepEqual(of('echo'), ['v1/gizmo_1.2.0-alt_bench.html', 'v1/gizmo_1.2.0_bench.html', 'v1/gizmo_1.2.0_esp32c3.bin', 'v1/gizmo_1.2.0_esp32s3.bin', `v1/${ESP_MANIFEST}`].sort());
  assert.deepEqual(of('foxtrot'), ['v1/gizmo_1.2.0_bench.html', 'v1/gizmo_1.2.0_esp32c3.bin', 'v1/gizmo_1.2.0_esp32s3.bin', `v1/${ESP_MANIFEST}`].sort());
  assert.deepEqual(of('golf'), ['v1/gizmo_1.0.0_bench.html']);
});

// 10 ------------------------------------------------------------------------------------------------
test('10. a bench problem goes through the real chain of the report — readAndSnapshot, loadBuiltCatalog, catalogReport — a warning per bench naming its file, the ESP of the same product reported as published', async () => {
  const sim = makeSim(
    { echo: repo(), foxtrot: repo(), golf: repo() },
    {
      echo: [rel('v1', '2026-09-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest(ESP), ...FILES, 'gizmo_1.2.0_bench.html': BENCH('a'), 'gizmo_1.2.0-alt_bench.html': BENCH('b') } })],
      foxtrot: [rel('v1', '2026-09-01T00:00:00Z', { files: { [ESP_MANIFEST]: manifest([]), ...FILES, 'gizmo_1.2.0_bench.html': BENCH('f') } })],
      golf: [rel('v1', '2026-09-01T00:00:00Z', { files: { 'gizmo_1.0.0_stm32f411.hex': 'hex', 'gizmo_1.0.0_bench.html': BENCH('g') } })],
    },
  );
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' }, config, backend: simulatorBackend(sim, { org }) });
  const snapshotFile = join(root, '.zurp-catalog', 'remote.json');
  const catalog = await loadBuiltCatalog({ snapshotFile, root, config });
  const report = catalogReport(catalog);
  const line = (slug) => report.lines.find((l) => l.startsWith(`  ${slug} `));
  const label = 'left out by the organisation (product published) — ';

  assert.deepEqual(report.warnings.filter((w) => w.startsWith(label) && w.includes('(bench)')).map((w) => w.slice(label.length).split(' not published')[0]), [
    'repository echo, release "v1" (bench): gizmo_1.2.0-alt_bench.html',
    'repository echo, release "v1" (bench): gizmo_1.2.0_bench.html',
    'repository foxtrot, release "v1" (bench): gizmo_1.2.0_bench.html',
  ], 'one warning per bench not published, naming it');
  assert.match(line('echo'), /  artifacts v1: published gizmo_1\.2\.0_esp32c3\.bin, gizmo_1\.2\.0_esp32s3\.bin, manifest\.json; not published gizmo_1\.2\.0-alt_bench\.html, gizmo_1\.2\.0_bench\.html; a part LEFT OUT \(problems below\)$/, 'the ESP of the same product published');
  assert.match(line('foxtrot'), /  artifacts v1: not published gizmo_1\.2\.0_bench\.html, gizmo_1\.2\.0_esp32c3\.bin, gizmo_1\.2\.0_esp32s3\.bin, manifest\.json; a part LEFT OUT \(problems below\)$/);
  assert.match(line('golf'), /  artifacts v1: published gizmo_1\.0\.0_bench\.html, gizmo_1\.0\.0_stm32f411\.hex$/);
  assert.match(report.lines[0], /, 3 with release artifacts, 2 publishing some, 4 part\(s\) left out and 0 notice\(s\) of the organisation$/);
  assert.ok(report.warnings.some((w) => w.startsWith(`${label}repository foxtrot, release "v1" (manifest.json): ESP manifest rejected`)), 'the manifest of foxtrot rejected');
  assert.ok(!report.warnings.some((w) => w.startsWith(`${label}repository echo, release "v1" (manifest.json)`)), 'two benches are no ESP problem');
  assert.match(report.markdown, /### Parts left out by the organisation \(the product is published\)\n\n- repository echo, release "v1" \(bench\): gizmo_1\.2\.0-alt_bench\.html not published — 2 files ending in _bench\.html/);
  assert.match(report.markdown, /\| `echo` \| .* \| artifacts v1: published gizmo_1\.2\.0_esp32c3\.bin, gizmo_1\.2\.0_esp32s3\.bin, manifest\.json; not published .* \|/);
  assert.match(report.markdown, /- repository foxtrot, release "v1" \(manifest\.json\): ESP manifest rejected/);

  // The snapshot keeps the list; a snapshot without it is refused (rebuild), never read as « no problem ».
  const snapshot = JSON.parse(readFileSync(snapshotFile, 'utf8'));
  assert.equal(snapshot.problems.filter((p) => p.kind === LEFT_OUT && ofBench(p)).length, 3);
  const old = join(root, 'old.json');
  const { problems: _, ...rest } = snapshot;
  writeFileSync(old, JSON.stringify(rest));
  assert.throws(() => readSnapshot(old), /not a catalog snapshot .*problems.* — rebuild/);
  // Every bench of a release selected is downloaded beside the snapshot (a downloaded kind), and the
  // site publishes only golf's.
  const kept = readdirSync(join(root, '.zurp-catalog', 'artifacts')).map((f) => readFileSync(join(root, '.zurp-catalog', 'artifacts', f), 'utf8'));
  for (const b of ['a', 'b', 'f', 'g']) assert.ok(kept.includes(BENCH(b)), `bench ${b} beside the snapshot`);
  const pages = builtAsPages(catalog.products, root);
  assert.deepEqual(pages.filter((p) => p.install?.bench).map((p) => [p.slug, p.install.bench.name]), [['golf', 'gizmo_1.0.0_bench.html']], 'only the bench beside an install, alone in its release, is published');
  // The site's interpretation of the snapshot, the bytes beside it: the very problems the engine recorded while reading.
  for (const p of catalog.products) {
    const again = interpret(p, { bytes: (sha256) => readFileSync(artifactFile(root, sha256)) });
    assert.deepEqual(again.problems.map((q) => ({ ...q, repo: p.slug })), catalog.problems.filter((q) => ORGANISATION_KINDS.includes(q.kind) && q.repo === p.slug).map(({ severity, ...q }) => q), p.slug);
  }
  assert.equal(catalog.problems.filter((q) => q.kind === LEFT_OUT).length, 4, 'the four of echo and foxtrot');
  rmSync(root, { recursive: true, force: true });
});

// 11 ------------------------------------------------------------------------------------------------
const benchPart = (url, { tab = url, frame = 'allow="serial"', button = TEXTS.bench.button } = {}) =>
  `<div class="install-bench" ${CID}><p ${CID}>${esc(TEXTS.bench.intro)}</p><div class="bench-actions" ${CID}><button type="button" class="bench-open" data-bench="${esc(url)}" aria-haspopup="dialog" ${CID}>${esc(button)}</button><a class="repo-link" href="${esc(tab)}" target="_blank" rel="noopener" data-bench-tab ${CID}><span class="repo-icon" aria-hidden="true" ${CID}>⟶</span><span class="repo-url" ${CID}>${esc(TEXTS.bench.tab)}</span></a></div><dialog class="bench-dialog" data-bench-dialog aria-label="Gizmo bench" ${CID}><form method="dialog" class="bench-bar" ${CID}><button class="bench-close" ${CID}>${esc(TEXTS.bench.close)}</button></form><iframe ${frame} title="Gizmo bench" data-bench-frame ${CID}></iframe></dialog></div>`;

test('11. the product page shows the bench — one button on the bench\'s file in dist/, one « new tab » link to the same URL, one frame allow="serial" without src — only when the catalog holds one; dist/<slug>/bench/ holds exactly that file, byte for byte', () => {
  const dist = mkdtempSync(join(tmpdir(), 'zurp-dist-'));
  const put = (rel, content = 'x') => { mkdirSync(dirname(join(dist, rel)), { recursive: true }); writeFileSync(join(dist, rel), content); };
  const opts = { distDir: dist };
  const bytes = BENCH('v1.0.0');
  const sha = createHash('sha256').update(bytes).digest('hex');
  const bench = { id: sha.slice(0, 16), name: 'gizmo_1.0.0_bench.html', size: Buffer.byteLength(bytes), sha256: sha };
  const hex = { kind: 'hex', name: 'gizmo_1.0.0_stm32f411.hex', size: 3, url: 'https://github.com/zUrp-Astronomics/Gizmo/releases/download/v1.0.0/gizmo_1.0.0_stm32f411.hex' };
  const link = { href: hex.url, text: fill(TEXTS.download, { file: hex.name }) };
  const withBench = { slug: 'gizmo', install: { tag: 'v1.0.0', esp: null, downloads: [hex], bench } };
  const without = { slug: 'gizmo', install: { tag: 'v1.0.0', esp: null, downloads: [hex], bench: null } };
  const bare = { slug: 'gizmo', install: null };
  const url = benchUrlPath('gizmo', bench);
  assert.equal(url, `/gizmo/bench/${bench.id}/gizmo_1.0.0_bench.html`);
  assert.equal(benchPath('gizmo', bench), `gizmo/bench/${bench.id}/gizmo_1.0.0_bench.html`, 'a folder of its own: it works without an ESP publication');
  const block = (inner) => installBlock({ tag: 'v1.0.0', inner: downloadPart('hex', [link]) + inner });
  const check = (product, html) => installBlockProblems(productPage(html), product, opts).join('\n');

  put(benchPath('gizmo', bench), bytes);
  assert.equal(check(withBench, block(benchPart(url))), '', 'the page as the site writes it');
  assert.equal(check(without, block('')), '', 'no bench: nothing of it');
  assert.match(check(withBench, block('')), /0 bench button\(s\), 0 in the #install block — expected exactly 1, in it/);
  assert.match(check(withBench, block(benchPart(url)) + benchPart(url)), /2 bench button\(s\), 1 in the #install block/);
  assert.match(check(withBench, block(benchPart('/gizmo/bench/0000000000000000/gizmo_1.0.0_bench.html'))), /the bench button opens "\/gizmo\/bench\/0000000000000000\/gizmo_1\.0\.0_bench\.html", expected/);
  assert.match(check(withBench, block(benchPart(url, { tab: 'https://github.com/zUrp-Astronomics/Gizmo/releases/download/v1.0.0/gizmo_1.0.0_bench.html' }))),
    /the bench « new tab » link goes to "https:\/\/github\.com\/.*", expected "\/gizmo\/bench\/.*" \(the bench button's URL\)/, 'never linked from the release');
  assert.match(check(withBench, block(benchPart(url, { frame: '' }))), /the bench frame's allow is null: Web Serial needs allow="serial"/);
  assert.match(check(withBench, block(benchPart(url, { frame: `allow="serial" src="${url}"` }))), /the bench frame has a src .*: it is set when the dialog opens/);
  assert.equal(check(withBench, block(benchPart(url, { button: 'Open' }))), '', 'the bench button\'s words are the site\'s: never compared');
  assert.match(check(withBench, block(benchPart(url).replace(' data-bench-tab', ''))), /0 bench « new tab » link\(s\)/);
  assert.match(check(without, block(benchPart(url))), /1 bench button\(s\), the catalog holds no bench for gizmo \(v1\.0\.0\)/);
  assert.match(check(without, block(benchPart(url))), /1 bench frame\(s\), the catalog holds no bench/);
  assert.match(check(bare, `<p>${benchPart(url)}</p>`), /1 bench button\(s\), the catalog holds no bench for gizmo \(nothing to install\)/);

  // The bench/ folder.
  assert.equal(benchDirProblems(dist, withBench).join('\n'), '', 'exactly the bench, byte for byte');
  assert.match(benchDirProblems(dist, without).join('\n'), /^dist\/gizmo\/bench\/ exists, the catalog holds no bench for gizmo$/);
  put(benchPath('gizmo', bench), bytes.replace('v1.0.0', 'v9.9.9'));
  assert.match(benchDirProblems(dist, withBench).join('\n'), /is not the bench of the release byte for byte/, 'same size, other bytes');
  put(benchPath('gizmo', bench), 'short');
  assert.match(benchDirProblems(dist, withBench).join('\n'), /is 5 bytes, the catalog gives \d+/);
  assert.match(check(withBench, block(benchPart(url))), /the bench button opens .*, 5 bytes, the catalog gives \d+/);
  put(benchPath('gizmo', bench), bytes);
  put('gizmo/bench/9999999999999999/gizmo_0.9.0_bench.html');
  assert.match(benchDirProblems(dist, withBench).join('\n'), /^dist\/gizmo\/bench\/9999999999999999\/gizmo_0\.9\.0_bench\.html: not the bench gizmo_1\.0\.0_bench\.html of the catalog/);
  rmSync(join(dist, 'gizmo', 'bench'), { recursive: true });
  assert.match(benchDirProblems(dist, withBench).join('\n'), /^dist\/gizmo\/bench\/ is missing, the catalog holds a bench \(v1\.0\.0\)$/);
  assert.match(check(withBench, block(benchPart(url))), /the bench button opens .*, missing: dist\/gizmo\/bench\//);
  assert.equal(benchDirProblems(dist, without).join('\n'), '');

  // No bench file anywhere else in dist/.
  put(benchPath('gizmo', bench), bytes);
  assert.deepEqual(strayBenchProblems(dist, [withBench]), []);
  assert.deepEqual(strayBenchProblems(dist, [without]), [`dist/${benchPath('gizmo', bench)}: a bench file, not a bench of the built catalog`]);
  put('gizmo/firmware/abcdef0123456789/gizmo_1.0.0_bench.html');
  assert.deepEqual(strayBenchProblems(dist, [withBench]), ['dist/gizmo/firmware/abcdef0123456789/gizmo_1.0.0_bench.html: a bench file, not a bench of the built catalog']);
});
