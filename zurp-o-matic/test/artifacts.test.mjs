// The artifacts of a release, as the engine reads them on GitHub (catalog/artifacts.mjs,
// source.mjs): the files of the kinds the configuration downloads are fetched through the API, with
// the token — also when the API redirects to a storage host, which never gets the token —, those of
// the kinds it links are linked at their browser_download_url, never downloaded; and the report of
// the catalog says, per product, the artifacts of its release that the organisation publishes.
//
// And the install tool of the engine (install/), tests 4 to 9, on Acme-Tools given the kinds the
// tool reads: the release it installs from, the ESP Web Tools manifest valid and invalid, a part
// absent, the .hex and .img.xz linked, the bench (one, two, without an install), its problems
// through the organisation's interpretation into the report; the files its routes serve; the guard
// of dist/ and of the page that shows it, on a dist/ written for the occasion; the bench's dialog in
// the browser, on elements imitated; ESP Web Tools pinned, its chip families those of the package.
//
// On Acme-Tools' configuration and interpretation (the data set, support.mjs). The GitHub backend
// is tested without the network: a simulated fetch, and for the redirect two local HTTP servers
// (127.0.0.1, two ports: two origins) behind Node's own fetch — the one that follows the 302 and
// must drop the token.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import { githubBackend, simulatorBackend } from '../catalog/source.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { catalogReport } from '../catalog/report.mjs';
import { problem } from '../catalog/problems.mjs';
import { artifactFile } from '../catalog/loader.mjs';
import {
  BENCH_SUFFIX,
  ESP_CHIP_FAMILIES,
  ESP_MANIFEST,
  ESP_SERIAL_TYPES,
  ESP_WEB_TOOLS_VERSION,
  INSTALL_ARTIFACTS,
  benchPath,
  benchUrlPath,
  espId,
  espManifestProblems,
  espManifestUrlPath,
  espPublishedPaths,
  installArtifactProblems,
  installKitView,
  installPage,
  isBareFileName,
  readInstall,
  usesInstall,
} from '../install/install.mjs';
import { benchPaths, firmwarePaths, installFileResponse } from '../install/routes.mjs';
import { attributesOf, installBlockProblems, installDistProblems, saysTag, textOf } from '../install/check-dist.mjs';
import { openBenchDialogs } from '../install/bench-dialog.mjs';
import { ACME_SHEET, ENGINE, PNG, SITE_LOCKFILE, SITE_MODULES, SITE_PACKAGE, acmeConfig, acmeRepo, buildSim, makeSim, put, rel, walk } from './support.mjs';

/** Acme-Tools' configuration: its organisation, its kinds of artifact, its interpretation. */
const config = acmeConfig();
const { org } = config;
const LEFT_OUT = 'org-left-out';
const sha = (text) => createHash('sha256').update(text).digest('hex');

// 1 -------------------------------------------------------------------------------------------------
test('1. the catalog report says, per product, the artifacts of its release — those the organisation publishes, those it does not —, « no release artifact », or that the organisation left a part out', () => {
  const file = (name, published = true) => ({ kind: 'x', name, size: 1, url: null, sha256: null, published });
  const product = (slug, artifacts) => ({ slug, name: slug, origin: `repository ${slug}`, repo: `https://github.com/${org}/${slug}`, artifacts });
  const products = [
    product('image', { tag: 'v1.0.0', files: [file('image-1.0.0-notes.txt'), file('image-1.0.0.fw')] }),
    product('files', { tag: 'v2.0.0', files: [file('files-2.0.0.tar.gz'), file('files-2.0.0.zip')] }),
    product('both', { tag: 'v3.0.0', files: [file('both-3.0.0.tar.gz'), file('both-3.0.0.bin', false)] }),
    product('none', null),
    product('refused', { tag: 'v1', files: [file('refused.fw', false)] }),
  ];
  const problems = [problem(LEFT_OUT, { repo: 'refused', release: 'v1', file: 'refused.fw', field: 'header', message: 'repository refused, release "v1" (refused.fw): not a firmware image — not published' })];
  const report = catalogReport({ read: 'test', products, problems });
  const line = (slug) => report.lines.find((l) => l.startsWith(`  ${slug} `));

  assert.match(line('image'), /  artifacts v1\.0\.0: published image-1\.0\.0-notes\.txt, image-1\.0\.0\.fw$/, 'the release and the files published');
  assert.match(line('files'), /  artifacts v2\.0\.0: published files-2\.0\.0\.tar\.gz, files-2\.0\.0\.zip$/);
  assert.match(line('both'), /  artifacts v3\.0\.0: published both-3\.0\.0\.tar\.gz; not published both-3\.0\.0\.bin$/, 'a file the organisation does not publish');
  assert.match(line('none'), /  no release artifact$/, 'a product without a release carrying an artifact');
  assert.match(line('refused'), /  artifacts v1: not published refused\.fw; a part LEFT OUT \(problems below\)$/, 'a product whose file was refused');
  assert.match(report.lines[0], /5 product\(s\) published, .* 4 with release artifacts, 3 publishing some, 1 part\(s\) left out and 0 notice\(s\) of the organisation$/);
  assert.deepEqual(report.warnings, ['left out by the organisation (product published) — repository refused, release "v1" (refused.fw): not a firmware image — not published'], 'only the refused file warns');

  // The same in the job summary (GITHUB_STEP_SUMMARY): one row per product, its « Artifacts » cell.
  assert.match(report.markdown, /\| Product \| Slug \| Origin \| Source link \| Artifacts \|/);
  assert.match(report.markdown, /\| `image` \| .* \| artifacts v1\.0\.0: published image-1\.0\.0-notes\.txt, image-1\.0\.0\.fw \|/);
  assert.match(report.markdown, /\| `none` \| .* \| no release artifact \|/);
  assert.match(report.markdown, /\| `refused` \| .* \| artifacts v1: not published refused\.fw; a part LEFT OUT \(problems below\) \|/);
  assert.match(report.markdown, /### Parts left out by the organisation \(the product is published\)\n\n- repository refused, release "v1" \(refused\.fw\): not a firmware image/);
});

// 2 -------------------------------------------------------------------------------------------------
/** A fetch answering like api.github.com for one repository, Gizmo, whose release v1 attaches `assets`; `answer(id)` serves an asset. */
function mockGitHub({ assets, answer, calls }) {
  return async (url, init) => {
    calls.push({ url, accept: init?.headers?.Accept, auth: init?.headers?.Authorization });
    const path = new URL(url).pathname;
    if (path === `/orgs/${org}/repos`) return Response.json([{ name: 'Gizmo', html_url: `https://github.com/${org}/Gizmo`, license: null }]);
    if (path === `/repos/${org}/Gizmo/releases`) return Response.json([rel('v1', '2026-10-01T00:00:00Z', { assets })]);
    const asset = path.match(new RegExp(`^/repos/${org}/Gizmo/releases/assets/(\\d+)$`));
    if (asset) return answer(Number(asset[1]));
    const file = { [`/repos/${org}/Gizmo/contents/hardware/product.yml`]: ACME_SHEET, [`/repos/${org}/Gizmo/contents/hardware/poster.png`]: PNG }[path];
    return file ? new Response(file) : new Response('{"message":"Not Found"}', { status: 404 });
  };
}

test('2. GitHub: the files of the downloaded kinds fetched through the API (200 with the bytes), with the token; a file of a linked kind linked at its browser_download_url, never downloaded, nor a file of no kind; a failed download fails the build', async () => {
  const content = {
    'gizmo-1.2.0.fw': 'FW gizmo 1.2.0',
    'gizmo-1.2.0-notes.txt': 'notes',
    'gizmo-1.2.0.tar.gz': 'archive',
    'other.zip': 'zip',
  };
  const assets = Object.entries(content).map(([name, c], i) => ({
    id: 100 + i,
    name,
    size: Buffer.byteLength(c),
    browser_download_url: `https://github.com/${org}/Gizmo/releases/download/v1/${name}`,
  }));
  const calls = [];
  const answer = (id) => new Response(content[assets.find((a) => a.id === id).name]);
  const read = (a = answer, list = assets) => readRepoProducts(githubBackend({ token: 'T', org, fetchImpl: mockGitHub({ assets: list, answer: a, calls }) }), { config });
  const { products } = await read();
  const url = (name) => `https://github.com/${org}/Gizmo/releases/download/v1/${name}`;
  assert.deepEqual(products[0].artifacts, {
    tag: 'v1',
    publishedAt: '2026-10-01T00:00:00.000Z',
    files: [
      { kind: 'notes', name: 'gizmo-1.2.0-notes.txt', size: 5, url: url('gizmo-1.2.0-notes.txt'), sha256: sha('notes'), published: true },
      { kind: 'firmware', name: 'gizmo-1.2.0.fw', size: 14, url: url('gizmo-1.2.0.fw'), sha256: sha('FW gizmo 1.2.0'), published: true },
      { kind: 'archive', name: 'gizmo-1.2.0.tar.gz', size: 7, url: url('gizmo-1.2.0.tar.gz'), sha256: null, published: true },
    ],
  }, 'by name; the archive linked, without bytes; other.zip of no kind');
  assert.ok(products[0].artifactFiles.get(sha('FW gizmo 1.2.0')).equals(Buffer.from('FW gizmo 1.2.0')), 'the bytes downloaded');
  const downloads = calls.filter((c) => c.url.includes('/releases/assets/'));
  assert.deepEqual(downloads.map((c) => c.url.split('/').pop()).sort(), ['100', '101'], 'the firmware and its notes; never the archive nor other.zip; no request to list the assets');
  for (const d of downloads) {
    assert.ok(d.url.startsWith(`https://api.github.com/repos/${org}/Gizmo/releases/assets/`), 'through the API, never the github.com download URL');
    assert.equal(d.accept, 'application/octet-stream');
    assert.equal(d.auth, 'Bearer T');
  }
  await assert.rejects(read(() => new Response('boom', { status: 502 })), /HTTP 502/, 'a backend error fails the build');
  await assert.rejects(read((id) => new Response(id === 100 ? 'FW' : content['gizmo-1.2.0-notes.txt'])), /gizmo-1\.2\.0\.fw downloaded as 2 bytes, the release lists 14/);
  await assert.rejects(read(answer, assets.map(({ browser_download_url, ...a }) => a)), /lists gizmo-1\.2\.0\.tar\.gz without a browser_download_url/);
});

// 3 -------------------------------------------------------------------------------------------------
test('3. GitHub: an asset answered by a 302 to a storage host is followed, and the token never goes to that host', async () => {
  const bytes = { 'gizmo-1.2.0.fw': 'FW gizmo 1.2.0', 'gizmo-1.2.0-notes.txt': 'notes' };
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
    if (req.url.startsWith('/orgs/')) return send([{ name: 'Gizmo', html_url: `https://github.com/${org}/Gizmo`, license: null }]);
    if (req.url.startsWith(`/repos/${org}/Gizmo/releases?`)) return send([rel('v1', '2026-10-01T00:00:00Z', { assets })]);
    const asset = req.url.match(/\/releases\/assets\/(\d+)$/);
    if (asset) {
      return res.writeHead(302, { location: `http://127.0.0.1:${storage.address().port}/${encodeURIComponent(names[asset[1] - 1])}` }).end();
    }
    const file = { [`/repos/${org}/Gizmo/contents/hardware/product.yml`]: ACME_SHEET, [`/repos/${org}/Gizmo/contents/hardware/poster.png`]: PNG }[req.url];
    if (file) return res.end(file);
    res.writeHead(404).end('{"message":"Not Found"}');
  });
  try {
    const backend = githubBackend({ token: 'SECRET', org, api: `http://127.0.0.1:${api.address().port}` });
    const { products } = await readRepoProducts(backend, { config });
    assert.deepEqual(products[0].artifacts.files.map((f) => [f.name, f.size, f.sha256]), [
      ['gizmo-1.2.0-notes.txt', 5, sha('notes')],
      ['gizmo-1.2.0.fw', 14, sha('FW gizmo 1.2.0')],
    ], 'both files, their bytes those of the storage host');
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

// --- The install tool (install/) ---------------------------------------------------------------------

/** Acme-Tools' configuration with the kinds the install tool reads beside its own, and `interpretation` its module. */
function installConfig(interpretation = config.files.interpretation) {
  const { kinds, select } = config.artifacts;
  return { ...config, artifacts: { kinds: { ...kinds, ...INSTALL_ARTIFACTS.kinds }, select: [...select, ...INSTALL_ARTIFACTS.select] }, files: { ...config.files, interpretation } };
}

/** An interpretation, written for the occasion in a folder of its own, that calls the install tool and returns what it finds. */
function installInterpretation() {
  const file = join(mkdtempSync(join(tmpdir(), 'engine-install-reading-')), 'reading.mjs');
  const tool = pathToFileURL(join(ENGINE, 'install', 'install.mjs')).href;
  writeFileSync(file, `import { readInstall } from ${JSON.stringify(tool)};\nexport function interpret(product, io) {\n  const { install, problems, published } = readInstall(product, io);\n  return { fields: { install }, problems, published };\n}\n`);
  return file;
}

const espBuild = (chipFamily, path, more = {}) => ({ chipFamily, ...more, parts: [{ path, offset: 0 }] });
const espManifest = (builds, more = {}) => JSON.stringify({ name: 'Lathe', version: '1.0.0', ...more, builds });
const BENCH = (v) => `<!doctype html><title>bench ${v}</title>`;

/**
 * Five members of Acme-Tools with something to install, in a simulator:
 *   Lathe   v1.0.0: a valid manifest (two builds of one chip that differ by serialType, a third chip),
 *           its two images, a bench, a .hex and an .img.xz; v0.9.0 before it, its own bench; v1.1.0
 *           after it, a bench alone (it selects no release);
 *   Drill   an invalid manifest — a chip family unknown, a path with a folder, an offset < 0, no
 *           version — beside a .hex and a bench: the .hex and the bench published, no ESP;
 *   Saw     a manifest naming an image not attached, and one of no kind read, and a bench: nothing
 *           to install, the bench not published;
 *   Plane   an .img.xz and two benches: none published;
 *   File    a release carrying nothing of the tool: no install.
 */
function installSim() {
  const lathe = { 'lathe_1.0.0_esp32s3.bin': 'S'.repeat(100), 'lathe_1.0.0_esp32c3.bin': 'C'.repeat(70) };
  return makeSim(
    { Lathe: acmeRepo(), Drill: acmeRepo(), Saw: acmeRepo(), Plane: acmeRepo(), File: acmeRepo() },
    {
      releases: {
        Lathe: [
          { ...rel('v0.9.0', '2026-09-01T00:00:00Z'), files: { 'lathe_0.9.0.hex': ':00', 'lathe_0.9.0_bench.html': BENCH('0.9.0') } },
          {
            ...rel('v1.0.0', '2026-10-01T00:00:00Z'),
            files: {
              [ESP_MANIFEST]: espManifest([
                espBuild('ESP32-S3', 'lathe_1.0.0_esp32s3.bin', { serialType: 'cdc' }),
                espBuild('ESP32-S3', 'lathe_1.0.0_esp32s3.bin'),
                espBuild('ESP32-C3', 'lathe_1.0.0_esp32c3.bin'),
              ], { new_install_prompt_erase: true }),
              ...lathe,
              'lathe_1.0.0_stm32f411.hex': ':1000',
              'lathe_1.0.0_rpi4.img.xz': 'XZ',
              'lathe_1.0.0_bench.html': BENCH('1.0.0'),
            },
          },
          { ...rel('v1.1.0', '2026-11-01T00:00:00Z'), files: { 'lathe_1.1.0_bench.html': BENCH('1.1.0') } },
        ],
        Drill: [
          {
            ...rel('v2.0.0', '2026-10-02T00:00:00Z'),
            files: {
              [ESP_MANIFEST]: JSON.stringify({ name: 'Drill', builds: [espBuild('ESP32-X9', 'drill.bin'), { chipFamily: 'ESP32', parts: [{ path: 'sub/drill.bin', offset: -1 }] }] }),
              'drill.bin': 'D',
              'drill_2.0.0_stm32f103.hex': ':2000',
              'drill_2.0.0_bench.html': BENCH('2.0.0'),
            },
          },
        ],
        Saw: [
          {
            ...rel('v3.0.0', '2026-10-03T00:00:00Z'),
            files: {
              [ESP_MANIFEST]: espManifest([espBuild('ESP32', 'saw_3.0.0_esp32.bin'), espBuild('ESP32-C6', 'saw_3.0.0.elf')], { name: 'Saw', version: '3.0.0' }),
              'saw_3.0.0.elf': 'ELF',
              'saw_3.0.0_bench.html': BENCH('3.0.0'),
            },
          },
        ],
        Plane: [
          {
            ...rel('v4.0.0', '2026-10-04T00:00:00Z'),
            files: { 'plane_4.0.0_rpi4.img.xz': 'XZ4', 'plane_4.0.0_bench.html': BENCH('4.0.0'), 'plane_4.0.0_lab_bench.html': BENCH('4.0.0 lab') },
          },
        ],
        File: [{ ...rel('v5.0.0', '2026-10-05T00:00:00Z'), files: { 'file-5.0.0.fw': 'FW file' } }],
      },
    },
  );
}

/** The products of a build of installSim, as a page reads them: each with its install (readInstall), the bytes beside the snapshot of `root`. */
const withInstall = (products, root) => products.map((p) => ({ ...p, install: readInstall(p, { bytes: (sha256) => readFileSync(artifactFile(root, sha256)) }).install }));

// 4 -------------------------------------------------------------------------------------------------
test('4. the install tool on Acme-Tools: the release read is the latest carrying a manifest.json, a .hex or an .img.xz; a valid manifest published with the images it names, the .hex and .img.xz linked, the bench of that release beside them; an invalid manifest, a part absent, two benches, a bench without an install — each an org-left-out of the interpretation, in the report, naming the release and the file', async () => {
  const cfg = installConfig(installInterpretation());
  const { products, problems } = await readRepoProducts(simulatorBackend(installSim(), { org }), { config: cfg });
  const pages = products.map((p) => ({ ...p, install: readInstall(p, { bytes: (sha256) => p.artifactFiles.get(sha256) }).install }));
  const by = Object.fromEntries(pages.map((p) => [p.slug, p]));
  assert.deepEqual(Object.keys(by).sort(), ['drill', 'file', 'lathe', 'plane', 'saw']);

  // Lathe: v1.0.0, not v1.1.0 (a bench alone) nor v0.9.0 — its ESP, its downloads, its bench.
  const { lathe } = by;
  assert.equal(lathe.install.tag, 'v1.0.0', 'a later release carrying a bench alone takes nothing away');
  assert.deepEqual(lathe.install.esp.builds, [
    { chipFamily: 'ESP32-S3', serialType: 'cdc' },
    { chipFamily: 'ESP32-S3', serialType: null },
    { chipFamily: 'ESP32-C3', serialType: null },
  ], 'a canonical manifest: two builds of one chip that differ by serialType');
  assert.deepEqual(lathe.install.esp.files.map((f) => f.name), ['lathe_1.0.0_esp32s3.bin', 'lathe_1.0.0_esp32c3.bin'], 'the files it names, in the order it first names them');
  assert.equal(lathe.install.esp.id, espId(lathe.install.esp.manifest.sha256, lathe.install.esp.files));
  assert.deepEqual(lathe.install.downloads.map((d) => [d.kind, d.name, d.url]), [
    ['img', 'lathe_1.0.0_rpi4.img.xz', `https://github.com/${org}/Lathe/releases/download/v1.0.0/lathe_1.0.0_rpi4.img.xz`],
    ['hex', 'lathe_1.0.0_stm32f411.hex', `https://github.com/${org}/Lathe/releases/download/v1.0.0/lathe_1.0.0_stm32f411.hex`],
  ], 'linked where GitHub serves them, by name');
  assert.equal(lathe.install.bench.name, 'lathe_1.0.0_bench.html', 'the bench of the release read, never of another');
  assert.ok(lathe.artifactFiles.size === 4 && lathe.artifacts.files.filter((f) => f.kind === 'hex' || f.kind === 'img').every((f) => f.sha256 === null), 'the manifest, the images and the bench downloaded; the .hex and .img.xz never');
  assert.ok(lathe.artifacts.files.every((f) => f.published), 'every file of the release published');

  // Drill: its manifest rejected, each rule named; its .hex and its bench published.
  assert.equal(by.drill.install.esp, null);
  assert.deepEqual(by.drill.install.downloads.map((d) => d.name), ['drill_2.0.0_stm32f103.hex']);
  assert.equal(by.drill.install.bench.name, 'drill_2.0.0_bench.html', 'beside a .hex: published');
  /** What the interpretation left out of `repo`: the problems of the install tool. */
  const of = (repo) => problems.filter((p) => p.repo === repo && p.kind === 'org-left-out');
  assert.deepEqual(of('Drill').map((p) => [p.kind, p.release, p.file, p.field]), [
    ['org-left-out', 'v2.0.0', ESP_MANIFEST, 'version'],
    ['org-left-out', 'v2.0.0', ESP_MANIFEST, 'builds[0].chipFamily'],
    ['org-left-out', 'v2.0.0', ESP_MANIFEST, 'builds[1].parts[0].path'],
    ['org-left-out', 'v2.0.0', ESP_MANIFEST, 'builds[1].parts[0].offset'],
  ]);
  assert.match(of('Drill')[1].message, /^repository Drill, release "v2\.0\.0" \(manifest\.json\): ESP manifest rejected, the ESP install not published — field `builds\[0\]\.chipFamily`: "ESP32-X9" is not a chip family of ESP Web Tools 10\.4\.0/);
  assert.deepEqual(by.drill.artifacts.files.filter((f) => !f.published).map((f) => f.name), ['drill.bin', ESP_MANIFEST], 'the rejected manifest and its image not published');

  // Saw: a part absent, another of no kind read: nothing to install, its bench not published.
  assert.equal(by.saw.install, null);
  assert.deepEqual(of('Saw').map((p) => [p.file, p.field]), [[ESP_MANIFEST, 'builds[0].parts[0].path'], [ESP_MANIFEST, 'builds[1].parts[0].path'], ['saw_3.0.0_bench.html', null]]);
  assert.match(of('Saw')[0].message, /"saw_3\.0\.0_esp32\.bin" is not a file of this release the site downloads/);
  assert.match(of('Saw')[1].message, /"saw_3\.0\.0\.elf" is not a file of this release the site downloads/, 'attached, of no kind the tool downloads');
  assert.match(of('Saw')[2].message, /\(bench\): saw_3\.0\.0_bench\.html not published — the release publishes nothing to install/);

  // Plane: two benches, none published; its .img.xz installs.
  assert.equal(by.plane.install.bench, null);
  assert.deepEqual(by.plane.install.downloads.map((d) => d.kind), ['img']);
  assert.deepEqual(of('Plane').map((p) => p.file), ['plane_4.0.0_bench.html', 'plane_4.0.0_lab_bench.html']);
  assert.match(of('Plane')[0].message, /2 files ending in _bench\.html \(plane_4\.0\.0_bench\.html, plane_4\.0\.0_lab_bench\.html\) — a release carries one bench at most: none is published/);

  // File: nothing of the tool in its release.
  assert.equal(by.file.install, null);
  assert.deepEqual(of('File'), []);
  assert.deepEqual(of('Lathe'), [], 'nothing of Lathe left out');

  // Through the report: a warning per problem, naming the repository, the release and the file.
  const report = catalogReport({ read: 'test', products, problems });
  for (const p of problems.filter((q) => q.kind === 'org-left-out')) assert.ok(report.warnings.some((w) => w.includes(p.message)), p.message);
  assert.match(report.lines.find((l) => l.startsWith('  lathe ')), /artifacts v1\.0\.0: published lathe_1\.0\.0_bench\.html, lathe_1\.0\.0_esp32c3\.bin, lathe_1\.0\.0_esp32s3\.bin, lathe_1\.0\.0_rpi4\.img\.xz, lathe_1\.0\.0_stm32f411\.hex, manifest\.json$/);
});

// 5 -------------------------------------------------------------------------------------------------
test('5. the manifest, rule by rule: the canonical manifests pass (serialType pairs included), every rule refuses, each problem naming its field; the bare names of a part', () => {
  const delivered = [{ name: 'a.bin' }, { name: 'b.bin' }];
  const ok = (m) => assert.deepEqual(espManifestProblems(m, delivered), [], JSON.stringify(m));
  const says = (m, ...texts) => assert.deepEqual(espManifestProblems(m, delivered), texts, JSON.stringify(m));
  const m = (builds, more = {}) => ({ name: 'X', version: '1', ...more, builds });
  ok(m([espBuild('ESP32', 'a.bin')], { improv: false, funding_url: 'https://example.org' }));
  ok(m([espBuild('ESP32-S3', 'a.bin', { serialType: 'cdc' }), espBuild('ESP32-S3', 'b.bin', { serialType: 'uart' }), espBuild('ESP32-S3', 'a.bin')]));
  for (const family of ESP_CHIP_FAMILIES) ok(m([espBuild(family, 'a.bin')]));
  says([], 'the manifest is not a JSON object');
  says({ builds: [espBuild('ESP32', 'a.bin')] }, 'field `name`: missing', 'field `version`: missing');
  says(m([espBuild('ESP32', 'a.bin')], { name: ' ' }), 'field `name`: must be a non-empty text');
  says({ name: 'X', version: '1' }, 'field `builds`: missing');
  says(m([]), 'field `builds`: must be a list of at least one build');
  says(m(['ESP32']), 'field `builds[0]`: must be an object { chipFamily, parts }');
  says(m([{ parts: [{ path: 'a.bin', offset: 0 }] }]), 'field `builds[0].chipFamily`: missing');
  says(m([espBuild('ESP32', 'a.bin', { serialType: 'usb' })]), 'field `builds[0].serialType`: "usb" is not one of: cdc, uart');
  says(m([espBuild('ESP32', 'a.bin'), espBuild('ESP32', 'b.bin')]), 'field `builds[1]`: a second build for ESP32 without serialType (the first is builds[0]) — ESP Web Tools picks a build by chipFamily and serialType');
  says(m([{ chipFamily: 'ESP32', parts: [] }]), 'field `builds[0].parts`: must be a list of at least one part');
  says(m([{ chipFamily: 'ESP32', parts: [7] }]), 'field `builds[0].parts[0]`: must be an object { path, offset }');
  says(m([{ chipFamily: 'ESP32', parts: [{ offset: 0 }] }]), 'field `builds[0].parts[0].path`: missing');
  says(m([{ chipFamily: 'ESP32', parts: [{ path: 'https://example.org/a.bin', offset: 0 }] }]), 'field `builds[0].parts[0].path`: "https://example.org/a.bin" must be the bare name of a file attached to this release (no /, no URL)');
  says(m([{ chipFamily: 'ESP32', parts: [{ path: ESP_MANIFEST, offset: 0 }] }]), `field \`builds[0].parts[0].path\`: "${ESP_MANIFEST}" is not a file of this release the site downloads (attached, of a kind it downloads)`);
  says(m([{ chipFamily: 'ESP32', parts: [{ path: 'a.bin' }] }]), 'field `builds[0].parts[0].offset`: missing');
  says(m([{ chipFamily: 'ESP32', parts: [{ path: 'a.bin', offset: 1.5 }] }]), 'field `builds[0].parts[0].offset`: 1.5 is not an integer ≥ 0');
  for (const name of ['a.bin', 'a b.bin', 'é.bin']) assert.equal(isBareFileName(name), true, name);
  for (const name of ['', '.', '..', 'x/a.bin', 'x\\a.bin', 'a.bin?x=1', 'a.bin#x', '//host/a.bin', 'https://example.org/a.bin', 7]) assert.equal(isBareFileName(name), false, String(name));
});

// 6 -------------------------------------------------------------------------------------------------
test('6. the configuration declares the kinds the tool reads as it reads them, or none of them: each difference named; the paths of an install in dist/ — one folder per ESP publication whose id changes with its content, the bench in a folder of its own; the files its routes serve, byte for byte, with their type', async () => {
  // The kinds of the configuration.
  assert.equal(usesInstall(config.artifacts), false, 'Acme-Tools as written: none of the tool\'s kinds');
  assert.equal(installKitView(config.artifacts), null);
  const declared = installConfig().artifacts;
  assert.deepEqual(installArtifactProblems(declared), []);
  assert.equal(usesInstall(declared), true);
  assert.deepEqual(installKitView(declared).chipFamilies.map((f) => f.id), [...ESP_CHIP_FAMILIES]);
  const off = { kinds: { ...declared.kinds, bench: { match: '*.html', fetch: 'download' }, img: { match: '*.img.xz', fetch: 'download' } }, select: [...declared.select.filter((k) => k !== 'hex'), 'bench'] };
  delete off.kinds['esp-image'];
  assert.deepEqual(installArtifactProblems(off), [
    '`artifacts.kinds.esp-image`: missing — the install tool reads it as { match: "*.bin", fetch: download }',
    '`artifacts.kinds.bench.match`: "*.html", the install tool reads "*_bench.html"',
    '`artifacts.select`: must not hold `bench` — the install tool reads the latest release carrying manifest.json, *.hex, *.img.xz',
    '`artifacts.select`: must hold `hex` — the install tool reads the latest release carrying manifest.json, *.hex, *.img.xz',
    '`artifacts.kinds.img.fetch`: "download", the install tool reads "link"',
  ]);
  assert.throws(() => usesInstall(off), /the install tool's kinds of artifact are declared otherwise than it reads them — `artifacts\.kinds\.esp-image`: missing/);

  // The paths.
  const esp = { id: 'abcdef0123456789', manifest: { name: ESP_MANIFEST, size: 1, sha256: 'm' }, files: [{ name: 'a b.bin', size: 1, sha256: 'x' }] };
  assert.equal(espManifestUrlPath('lathe', esp), '/lathe/firmware/abcdef0123456789/manifest.json');
  assert.deepEqual(espPublishedPaths('lathe', esp), ['lathe/firmware/abcdef0123456789/manifest.json', 'lathe/firmware/abcdef0123456789/a b.bin']);
  const id = espId('m', [{ name: 'b.bin', sha256: '2' }, { name: 'a.bin', sha256: '1' }]);
  assert.match(id, /^[0-9a-f]{16}$/);
  assert.equal(espId('m', [{ name: 'a.bin', sha256: '1' }, { name: 'b.bin', sha256: '2' }]), id, 'the order of the files does not change it');
  assert.notEqual(espId('m2', [{ name: 'a.bin', sha256: '1' }, { name: 'b.bin', sha256: '2' }]), id, 'the manifest changes it');
  assert.notEqual(espId('m', [{ name: 'a.bin', sha256: '1' }, { name: 'b.bin', sha256: '3' }]), id, 'a file changes it');
  const bench = { id: '0123456789abcdef', name: 'lathe 1_bench.html' };
  assert.equal(benchPath('lathe', bench), 'lathe/bench/0123456789abcdef/lathe 1_bench.html');
  assert.equal(benchUrlPath('lathe', bench), '/lathe/bench/0123456789abcdef/lathe%201_bench.html');

  // The routes, on a build of the simulator.
  const { snapshot, root } = await buildSim(installSim(), installConfig(installInterpretation()));
  const pages = withInstall(snapshot.products, root);
  const lathe = pages.find((p) => p.slug === 'lathe');
  const firmware = firmwarePaths(pages);
  assert.deepEqual(firmware.map((r) => `${r.params.slug}/firmware/${r.params.id}/${r.params.file} ${r.props.type}`), [
    `lathe/firmware/${lathe.install.esp.id}/manifest.json application/json`,
    `lathe/firmware/${lathe.install.esp.id}/lathe_1.0.0_esp32s3.bin application/octet-stream`,
    `lathe/firmware/${lathe.install.esp.id}/lathe_1.0.0_esp32c3.bin application/octet-stream`,
  ], 'the ESP folder of the one product that publishes one');
  assert.deepEqual(benchPaths(pages).map((r) => `${r.params.slug}/bench/${r.params.id}/${r.params.file} ${r.props.type}`).sort(), [
    `drill/bench/${pages.find((p) => p.slug === 'drill').install.bench.id}/drill_2.0.0_bench.html text/html`,
    `lathe/bench/${lathe.install.bench.id}/lathe_1.0.0_bench.html text/html`,
  ].sort(), 'a bench per product that publishes one');
  for (const r of [...firmware, ...benchPaths(pages)]) {
    const response = installFileResponse(root, r.props);
    assert.equal(response.headers.get('content-type'), r.props.type);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(readFileSync(artifactFile(root, r.props.sha256))), `${r.params.file}: the bytes of the release`);
  }
  const served = JSON.parse(Buffer.from(await installFileResponse(root, firmware[0].props).arrayBuffer()).toString('utf8'));
  assert.equal(served.new_install_prompt_erase, true, 'the manifest copied as is, its other fields kept');
  rmSync(root, { recursive: true, force: true });
});

/** A dist/ written for the occasion (Acme-Tools keeps its in public_html): every file the routes of the tool serve, as a build writes them. */
async function writeInstallDist(root, pages) {
  const dist = join(root, 'public_html');
  for (const r of [...firmwarePaths(pages), ...benchPaths(pages)]) {
    const kind = r.props.type === 'text/html' ? 'bench' : 'firmware';
    put(join(dist, r.params.slug, kind, r.params.id, r.params.file), Buffer.from(await installFileResponse(root, r.props).arrayBuffer()));
  }
  return dist;
}

/** The problems of the guard, `dist/` (the folder a site builds into) written `<dist>/`: this suite names no folder of a site. */
const fromDist = (problems) => problems.map((t) => t.replace(/\bdist\//g, '<dist>/'));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** The attributes installPage gives an element, as a page spreads them (an empty value: the attribute alone). */
const spread = (attributes) => Object.entries(attributes).map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${esc(v)}"`)).join('');
/** The texts of the page written for the occasion: Acme-Tools' own. */
const TEXTS = { title: 'Get it', version: (tag) => `Version ${tag}`, download: (name) => `Download ${name}`, benchButton: 'Open the bench', benchTab: 'In a new tab' };
const SCRIPT = '/_astro/install.Ab12.js';

/**
 * The page of `product` as a site that shows the install writes it: its own layout, classes and
 * texts, the attributes installPage gives each element spread on it; `edit` changes the HTML.
 */
function pageOf(product, edit = (html) => html) {
  const view = installPage(product);
  const block = view && [
    `<section class="get"${spread(view.block)}><h2 class="band">${esc(TEXTS.title)}</h2><p class="v">${esc(TEXTS.version(view.tag))}</p>`,
    view.esp ? `<div class="esp"><esp-web-install-button${spread(view.esp.element)}><button${spread(view.esp.activate)} class="go">Install</button></esp-web-install-button><script type="module" src="${SCRIPT}"></script></div>` : '',
    ...view.downloads.map((g) => `<ul class="links">${g.files.map((f) => `<li><a class="link"${spread(f.attributes)}><span aria-hidden="true">↓</span><span>${esc(TEXTS.download(f.name))}</span></a></li>`).join('')}</ul><p>${g.kind}</p>`),
    view.bench
      ? `<div class="bench"><button class="open"${spread(view.bench.button)}>${esc(TEXTS.benchButton)}</button><a class="link"${spread(view.bench.tab)}><span aria-hidden="true">↗</span>${esc(TEXTS.benchTab)}</a><dialog${spread(view.bench.dialog)}><form method="dialog"><button>Close</button></form><iframe${spread(view.bench.frame)} title="bench"></iframe></dialog></div>`
      : '',
    '</section>',
  ].join('');
  return edit(`<!DOCTYPE html><html><head><script type="module">/* page */</script></head><body><main><section class="about"><h2>About</h2><p>A tool.</p></section>${block ?? ''}</main></body></html>`);
}

// 7 -------------------------------------------------------------------------------------------------
test('7. the guard of dist/: exactly the ESP folder and the bench of each product, byte for byte, nothing without them, no stray bench — each fault named; a page that places what installPage gives passes it, in its own words, each fault of the block named', async () => {
  const { snapshot, root } = await buildSim(installSim(), installConfig(installInterpretation()));
  const pages = withInstall(snapshot.products, root);
  const by = Object.fromEntries(pages.map((p) => [p.slug, p]));
  const dist = await writeInstallDist(root, pages);
  assert.deepEqual(installDistProblems(dist, pages), [], 'the files the routes serve, as a build writes them');
  const lathe = by.lathe;
  const folder = `lathe/firmware/${lathe.install.esp.id}`;
  const benchFile = benchPath('lathe', lathe.install.bench);

  // dist/ faults, each named.
  const faults = (change) => {
    const copy = mkdtempSync(join(tmpdir(), 'engine-install-dist-'));
    for (const f of walk(dist)) put(join(copy, f.slice(dist.length + 1)), readFileSync(f));
    change(copy);
    const found = fromDist(installDistProblems(copy, pages));
    rmSync(copy, { recursive: true, force: true });
    return found;
  };
  assert.deepEqual(faults((d) => put(join(d, folder, 'stale.bin'), 'x')), [`<dist>/${folder}/stale.bin: not a file of the ESP publication v1.0.0 of the catalog`]);
  assert.deepEqual(faults((d) => rmSync(join(d, folder, 'lathe_1.0.0_esp32c3.bin'))), [`<dist>/${folder}/manifest.json: names "lathe_1.0.0_esp32c3.bin", missing: <dist>/${folder}/lathe_1.0.0_esp32c3.bin`]);
  assert.deepEqual(faults((d) => put(join(d, folder, 'lathe_1.0.0_esp32s3.bin'), 'S')), [`<dist>/${folder}/lathe_1.0.0_esp32s3.bin is 1 bytes, the catalog gives 100`]);
  assert.match(faults((d) => put(join(d, folder, ESP_MANIFEST), '{'.padEnd(lathe.install.esp.manifest.size, ' '))).join('\n'), /manifest\.json: not valid JSON/);
  assert.deepEqual(faults((d) => put(join(d, 'saw', 'firmware', 'x', ESP_MANIFEST), '{}')), ['<dist>/saw/firmware/ exists, the catalog holds no ESP publication for saw']);
  assert.deepEqual(faults((d) => rmSync(join(d, 'lathe', 'firmware'), { recursive: true })), ['<dist>/lathe/firmware/ is missing, the catalog holds an ESP publication (v1.0.0)']);
  assert.deepEqual(faults((d) => put(join(d, benchFile), BENCH('1.0.X'))), [`<dist>/${benchFile} is not the bench of the release byte for byte (its SHA-256 differs from the catalog's)`]);
  assert.deepEqual(faults((d) => rmSync(join(d, benchFile))), [`<dist>/${benchFile} is missing`]);
  assert.deepEqual(faults((d) => put(join(d, 'plane', 'bench', 'x', 'plane_4.0.0_bench.html'), BENCH('4.0.0'))), [
    '<dist>/plane/bench/ exists, the catalog holds no bench for plane',
    '<dist>/plane/bench/x/plane_4.0.0_bench.html: a bench file, not a bench of the built catalog',
  ]);
  assert.deepEqual(faults((d) => put(join(d, 'lathe_0.9.0_bench.html'), BENCH('0.9.0'))), ['<dist>/lathe_0.9.0_bench.html: a bench file, not a bench of the built catalog']);

  // The page that shows the install: what installPage gives, placed by the site, passes.
  put(join(dist, SCRIPT.slice(1)), 'const c=["_astro/dialog.Cd34.js"];customElements.define("esp-web-install-button",B)');
  put(join(dist, '_astro', 'dialog.Cd34.js'), '');
  const check = (product, html = pageOf(product)) => fromDist(installBlockProblems(html, product, { distDir: dist }));
  for (const p of pages) assert.deepEqual(check(p), [], `${p.slug}: ${pageOf(p)}`);
  assert.deepEqual(installPage(by.saw), null, 'nothing to install: nothing to place');
  assert.equal(installPage(lathe).downloads.map((g) => g.kind).join(), 'hex,img', 'grouped by kind: hex, then img');

  // Each fault of the page, named.
  const where = '<dist>/lathe/index.html';
  const says = (edit, ...texts) => assert.deepEqual(check(lathe, pageOf(lathe, edit)), texts.map((t) => `${where}: ${t}`));
  says((h) => h.replace(' id="install"', ''), 'the install block\'s id is null, expected "install" (the stable anchor)');
  says((h) => h.replace('Version v1.0.0', 'Version v0.9.0'), 'no paragraph of the #install block says "v1.0.0" (the version installed)');
  says((h) => h.replace('Version v1.0.0', 'Version v1.0.0.1'), 'no paragraph of the #install block says "v1.0.0" (the version installed)');
  says((h) => h.replace('Version v1.0.0', 'Version'), 'no paragraph of the #install block says "v1.0.0" (the version installed)');
  says((h) => h.replace(/manifest="[^"]+"/, 'manifest="/lathe/firmware/x/manifest.json"'), `the ESP Web Tools button's manifest is "/lathe/firmware/x/manifest.json", expected "${espManifestUrlPath('lathe', lathe.install.esp)}"`);
  says((h) => h.replace(' slot="activate"', ''), 'the ESP Web Tools button holds 0 element(s) of slot "activate", expected 1 — the button that opens it');
  says((h) => h.replace(`<script type="module" src="${SCRIPT}"></script>`, ''), 'no module script of the page defines <esp-web-install-button> — the install button is a dead tag');
  says((h) => h.replace('<esp-web-install-button', '<p>x</p><esp-web-install-button').replace('<section class="about">', '<esp-web-install-button manifest="/x"></esp-web-install-button><section class="about">'), '2 ESP Web Tools button(s), 1 in the #install block — expected exactly 1, in it');
  says((h) => h.replace(' allow="serial"', ''), 'the bench frame\'s allow is null: Web Serial needs allow="serial"');
  says((h) => h.replace(' title="bench"', ' src="/x" title="bench"'), 'the bench frame has a src ("/x"): it is set when the dialog opens, nothing loads before the click');
  says((h) => h.replace(/data-bench="[^"]+"/, 'data-bench="/lathe/bench/x/a_bench.html"'), 'the bench button opens "/lathe/bench/x/a_bench.html", expected "' + benchUrlPath('lathe', lathe.install.bench) + '"');
  says((h) => h.replace(' data-bench-tab', ''), '0 bench « new tab » link(s), 0 in the #install block — expected exactly 1, in it');
  const [hex, img] = installPage(lathe).downloads;
  says((h) => h.replace(/<ul class="links">[\s\S]*?<\/ul><p>hex<\/p>/, '').replace('<p>img</p>', `<p>img</p><ul class="links"><li><a class="link" href="${hex.files[0].attributes.href}" data-download="hex">${esc(TEXTS.download(hex.files[0].name))}</a></li></ul>`),
    `download link 1: kind is "img", expected "hex"`,
    `download link 1: href is "${img.files[0].attributes.href}", expected "${hex.files[0].attributes.href}"`,
    `download link 2: kind is "hex", expected "img"`,
    `download link 2: href is "${hex.files[0].attributes.href}", expected "${img.files[0].attributes.href}"`,
  );
  // The words of the block are the site's: a title, a version said otherwise, a button, a link, a
  // download worded as the site likes, none compared — what installs is checked (the doctrine
  // « blocking by danger only », 2026-12-02).
  const reworded = (h) =>
    h
      .replace('Get it', 'Flash it')
      .replace('Version v1.0.0', 'Firmware (v1.0.0), the latest.')
      .replace('Open the bench', 'Bench')
      .replace('In a new tab', 'Elsewhere')
      .replaceAll('Download lathe_', 'Get lathe_')
      .replace('>Install<', '>Go<');
  assert.notEqual(pageOf(lathe, reworded), pageOf(lathe), 'the case changes the words');
  assert.deepEqual(check(lathe, pageOf(lathe, reworded)), [], 'in the site\'s own words, it passes');
  assert.equal(check(lathe, pageOf(lathe, (h) => h.replace('Get it', ''))).length, 0, 'even without a title');
  for (const [text, said] of [['Version v1.0.0', true], ['v1.0.0', true], ['(v1.0.0).', true], ['Version v1.0.0-rc1', false], ['Version v1.0', false], ['xv1.0.0', false], ['v1.0.0.1', false]]) {
    assert.equal(saysTag(text, 'v1.0.0'), said, text);
  }
  assert.equal(saysTag('Version v1.0.0', 'v1.0'), false, 'a tag is said whole: v1.0 is not said by v1.0.0');
  assert.equal(saysTag('Release 2026.1 (a+b)', '2026.1 (a+b)'), true, 'a tag is matched as written, its signs too');
  assert.deepEqual(check(lathe, pageOf(by.saw)), [`${where}: 0 #install block(s), the catalog holds an install (v1.0.0): expected 1`], 'an install, no block');
  assert.deepEqual(check({ ...by.saw, slug: 'lathe' }, pageOf(lathe)), [
    `${where}: an #install block, the catalog holds nothing to install for lathe`,
    `${where}: an ESP Web Tools button, the catalog holds nothing to install for lathe`,
    `${where}: 1 bench button(s), the catalog holds no bench for lathe (nothing to install)`,
    `${where}: 1 bench « new tab » link(s), the catalog holds no bench for lathe (nothing to install)`,
    `${where}: 1 bench frame(s), the catalog holds no bench for lathe (nothing to install)`,
  ], 'nothing to install, a block');
  assert.deepEqual(check(by.plane, pageOf(lathe).replace(/<esp-web-install-button[\s\S]*?<\/esp-web-install-button>/, '')).filter((t) => /bench/.test(t)), [
    '<dist>/plane/index.html: 1 bench button(s), the catalog holds no bench for plane (v4.0.0)',
    '<dist>/plane/index.html: 1 bench « new tab » link(s), the catalog holds no bench for plane (v4.0.0)',
    '<dist>/plane/index.html: 1 bench frame(s), the catalog holds no bench for plane (v4.0.0)',
  ], 'a bench the catalog does not hold');
  // The helpers of the page: its text and its attributes, as the guard reads them.
  assert.equal(textOf('<b>A&amp;B</b>  &#x41;&nbsp;<i>c</i>'), 'A&B A c');
  assert.deepEqual(attributesOf(' href="/a?b=1&amp;c" data-x hidden=\'y\''), { href: '/a?b=1&c', 'data-x': '', hidden: 'y' });
  rmSync(root, { recursive: true, force: true });
});

// 8 -------------------------------------------------------------------------------------------------
test('8. the bench in the browser: its button opens its dialog and only then gives the frame the bench\'s URL; closed, the frame is emptied; a button without its dialog is left alone', () => {
  /** An element imitated: what openBenchDialogs reads of the DOM (querySelector(All) on `tag[attr]`, parentElement, dataset, events). */
  const element = (tag, attributes = {}, children = []) => {
    const el = { tag, attributes, children, parentElement: null, listeners: {}, src: '', dataset: {}, opened: 0 };
    for (const [k, v] of Object.entries(attributes)) if (k.startsWith('data-')) el.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
    for (const c of children) c.parentElement = el;
    const all = (e) => e.children.flatMap((c) => [c, ...all(c)]);
    const matches = (sel) => (e) => {
      const [, t, a] = sel.match(/^(\w+)\[([\w-]+)\]$/);
      return e.tag === t && a in e.attributes;
    };
    el.querySelectorAll = (sel) => all(el).filter(matches(sel));
    el.querySelector = (sel) => el.querySelectorAll(sel)[0] ?? null;
    el.addEventListener = (type, fn) => (el.listeners[type] ??= []).push(fn);
    el.fire = (type) => (el.listeners[type] ?? []).forEach((fn) => fn());
    el.showModal = () => el.opened++;
    return el;
  };
  const view = installPage({ slug: 'lathe', install: { tag: 'v1', esp: null, downloads: [], bench: { id: '0123456789abcdef', name: 'lathe_bench.html', size: 1, sha256: 'x' } } }).bench;
  const frame = element('iframe', view.frame);
  const dialog = element('dialog', view.dialog, [element('form', {}, [element('button')]), frame]);
  const open = element('button', view.button);
  const page = element('main', {}, [element('section', {}, [element('div', {}, [open, element('a', view.tab)]), dialog])]);
  assert.equal(openBenchDialogs(page), 1, 'its button wired');
  assert.equal(openBenchDialogs(element('main', {}, [element('button', { 'data-bench': '/elsewhere' })])), 0, 'a button without a dialog around it is left alone');
  assert.equal(frame.src, '', 'nothing loads before the click');
  open.fire('click');
  assert.equal(frame.src, benchUrlPath('lathe', { id: '0123456789abcdef', name: 'lathe_bench.html' }));
  assert.equal(dialog.opened, 1, 'the dialog opened, modal');
  dialog.fire('close');
  assert.equal(frame.src, 'about:blank', 'closed: the bench unloads and gives the serial port back');
});

// 9 -------------------------------------------------------------------------------------------------
test('9. ESP Web Tools is pinned exactly at the version the manifests are validated against, in the package.json and the lockfile of the site holding the engine; its chip families and serial types those of the package installed; the module a page loads is its self-contained bundle, its browser message its own', () => {
  const pkg = JSON.parse(readFileSync(SITE_PACKAGE, 'utf8'));
  const lock = JSON.parse(readFileSync(SITE_LOCKFILE, 'utf8'));
  assert.equal(pkg.dependencies['esp-web-tools'], ESP_WEB_TOOLS_VERSION, 'package.json: an exact version, no range');
  assert.equal(lock.packages[''].dependencies['esp-web-tools'], ESP_WEB_TOOLS_VERSION, 'package-lock.json: the root\'s declaration');
  assert.equal(lock.packages['node_modules/esp-web-tools'].version, ESP_WEB_TOOLS_VERSION, 'package-lock.json: the version locked');
  const installed = join(SITE_MODULES, 'esp-web-tools');
  assert.equal(JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8')).version, ESP_WEB_TOOLS_VERSION, 'the version installed by npm ci');
  // Its sources, as the package ships them: Build["chipFamily"] and Build["serialType"] of const.ts.
  const sources = walk(installed).filter((f) => !f.includes(`${sep}node_modules${sep}`, installed.length));
  const source = (name) => readFileSync(sources.find((f) => f.endsWith(`${sep}${name}`) && f.slice(installed.length).split(sep).length === 3), 'utf8');
  const constants = source('const.ts');
  const union = (field) => [...(constants.match(new RegExp(`${field}\\??:\\s*((?:\\|?\\s*"[^"]+"\\s*)+);`))?.[1] ?? '').matchAll(/"([^"]+)"/g)].map(([, v]) => v);
  assert.deepEqual([...ESP_CHIP_FAMILIES].sort(), union('chipFamily').sort(), 'Build["chipFamily"] of const.ts');
  assert.deepEqual([...ESP_SERIAL_TYPES].sort(), union('serialType').sort(), 'Build["serialType"] of const.ts');
  // The browser message is ESP Web Tools' own: its default of the slot `unsupported`, which a page does not fill.
  assert.match(source('install-button.ts'), /<slot name='unsupported'>[^<]+<\/slot>/);
  assert.deepEqual(Object.values(installPage({ slug: 'x', install: { tag: 'v1', esp: { id: '0', manifest: { name: ESP_MANIFEST } }, downloads: [], bench: null } }).esp.activate), ['activate'], 'the one slot a page fills');
  // The module a page loads imports the bundle the package publishes, a file of the package installed.
  const loader = readFileSync(join(ENGINE, 'install', 'esp-web-tools.mjs'), 'utf8');
  const imported = [...loader.matchAll(/^import '([^']+)';$/gm)].map(([, spec]) => spec);
  assert.equal(imported.length, 1, loader);
  const [name, ...path] = imported[0].split('/');
  assert.equal(name, 'esp-web-tools');
  assert.ok(sources.includes(join(installed, ...path)), `${imported[0]}: a file of the package installed`);
  assert.ok(BENCH_SUFFIX.startsWith('_') && INSTALL_ARTIFACTS.kinds.bench.match === `*${BENCH_SUFFIX}`);
});
