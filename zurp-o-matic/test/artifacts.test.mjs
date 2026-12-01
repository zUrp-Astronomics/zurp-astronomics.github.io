// The artifacts of a release, as the engine reads them on GitHub (catalog/artifacts.mjs,
// source.mjs): the files of the kinds the configuration downloads are fetched through the API, with
// the token — also when the API redirects to a storage host, which never gets the token —, those of
// the kinds it links are linked at their browser_download_url, never downloaded; and the report of
// the catalog says, per product, the artifacts of its release that the organisation publishes.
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

import { githubBackend } from '../catalog/source.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { catalogReport } from '../catalog/report.mjs';
import { problem } from '../catalog/problems.mjs';
import { ACME_SHEET, PNG, acmeConfig, rel } from './support.mjs';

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
