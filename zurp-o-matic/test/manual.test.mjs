// A product's manual, as the engine reads and delivers it (catalog/manual.mjs): the files of its
// folder read in both backends, every file `<name>.<lang>.md` whatever its name, in every language,
// the Markdown as written, the images in their original bytes — or left out and reported —, the
// report of the catalog, and the schema of a product's manual, open to any name. The engine renders
// nothing, chooses no name and no language, and reads no vocabulary of tabs: a site does.
//
// On Acme-Tools' configuration (the data set, support.mjs): its manual is hardware/manual/, its
// tabs intro, build, setup, howto — read by the README kit only. A case its simulator does not hold
// is built in a temporary simulator (makeSim).
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import sharp from 'sharp';
import { z } from 'astro/zod';

import { githubBackend, simulatorBackend } from '../catalog/source.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { manualFileOf, manualPath } from '../catalog/manual.mjs';
import { SNAPSHOT_DIR, SNAPSHOT_FILE, readSnapshot } from '../catalog/loader.mjs';
import { catalogReport } from '../catalog/report.mjs';
import { loadBuiltCatalog } from '../catalog/built.mjs';
import { manualSchema } from '../catalog/manual-schema.mjs';
import { productSchema } from '../catalog/schema.mjs';
import { ACME_SHEET, ENGINE, PNG, acmeConfig, buildSim, engineCode, kindByRepo, makeSim, rel } from './support.mjs';

/** The manual's kind of problem (catalog/problems.mjs). */
const MANUAL_KINDS = ['manual-left-out'];
/** Acme-Tools' configuration: its organisation, folders and vocabulary. */
const config = acmeConfig();
const { org } = config;
const MANUAL_DIR = config.members.manual;
const TABS = config.vocabulary.manualTabs;

const SHEET = ACME_SHEET;
const SMALL = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#05b40e' } }).jpeg().toBuffer();
/** A valid PNG well over 600 KB: noise does not compress. */
const HEAVY = await (async () => {
  const w = 1100;
  const h = 800;
  const raw = Buffer.alloc(w * h * 3);
  let seed = 7;
  for (let i = 0; i < raw.length; i++) raw[i] = (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24;
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
})();
const md = (body, front = true) => (front ? `---\nDate: 2026-10-20\nStatus: test\n---\n\n${body}` : body);
const repo = (manual = {}) => ({ 'hardware/product.yml': SHEET, 'hardware/poster.png': PNG, ...manual });

/** The simulator backend of `dir`, every readFile recorded in `reads` (`<repo>/<path>`). */
function spied(dir) {
  const be = simulatorBackend(dir, { org });
  const reads = [];
  return {
    reads,
    backend: {
      ...be,
      async readFile(r, path) {
        reads.push(`${r}/${path}`);
        return be.readFile(r, path);
      },
    },
  };
}
const read = (backend) => readRepoProducts(backend, { config });
const bySlug = (products) => Object.fromEntries(products.map((p) => [p.slug, p]));
/** Each tab the engine delivered and the languages of its files: [[id, [lang…]]…]. */
const langsOf = (p) => p.manual.tabs.map((t) => [t.id, t.files.map((f) => f.lang)]);
/** Every file of the manual the engine delivered. */
const filesOf = (p) => p.manual?.tabs.flatMap((t) => t.files) ?? [];
/** The file of tab `id` of product `p` in the language `lang`, as the engine delivered it. */
const fileOf = (p, id, lang = 'en') => p.manual.tabs.find((t) => t.id === id)?.files.find((f) => f.lang === lang);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** The message of a .md of hardware/manual/ that is not a file of the manual (`file`: its name). */
const unknown = (r, file) =>
  `repository ${r}, hardware/manual/${file}: not a file of the manual — its name is not <name>.<lang>.md with <lang> a language tag ` +
  '(a language in lower case, then optionally -Script and -REGION); not published';

// 1 -------------------------------------------------------------------------------------------------
test('1. the manual: its folder is listed, in both backends; every <name>.<lang>.md is read and delivered, whatever its name — in the vocabulary or not —, every other .md is reported and never read; images and sub-folders are left alone; no folder, nothing', async () => {
  assert.equal(MANUAL_DIR, `${config.members.assets}/manual`, 'the manual is under the assets folder');
  assert.equal(manualPath(MANUAL_DIR, 'setup', 'fr'), 'hardware/manual/setup.fr.md');
  assert.deepEqual(manualFileOf('howto.fr.md'), { name: 'howto', lang: 'fr' });
  // Any name: the engine has no list of them, the vocabulary of the configuration included.
  for (const [file, name] of [['api.en.md', 'api'], ['notes.en.md', 'notes'], ['flash.en.md', 'flash'], ['docs.fr.md', 'docs'], ['Intro.en.md', 'Intro'], ['assembly.en.md', 'assembly']]) {
    assert.deepEqual(manualFileOf(file), { name, lang: file.split('.')[1] }, file);
  }
  // Any language, as a language tag: the engine has no list of languages.
  for (const [file, lang] of [['howto.de.md', 'de'], ['howto.es.md', 'es'], ['setup.pt-BR.md', 'pt-BR'], ['intro.zh-Hant-TW.md', 'zh-Hant-TW'], ['howto.es-419.md', 'es-419'], ['howto.fil.md', 'fil']]) {
    assert.deepEqual(manualFileOf(file), { name: file.split('.')[0], lang }, file);
  }
  // Not <name>.<lang>.md, or a « language » that is no language tag: not a file of the manual.
  for (const file of ['Intro.md', 'setup.md', 'Intro.EN.md', 'howto.EN.md', 'howto.english.md', 'howto.en_US.md', 'howto.pt-br.md', 'howto.e.md', 'howto.en.MD', 'x.howto.en.md', '.en.md']) {
    assert.equal(manualFileOf(file), null, file);
  }
  const files = {
    'hardware/manual/intro.en.md': md('Hello.'),
    'hardware/manual/howto.fr.md': md('Bonjour.'),
    'hardware/manual/api.en.md': md('An API.'),
    'hardware/manual/Intro.md': md('Never read.'),
    'hardware/manual/setup.md': md('Never read.'),
    'hardware/manual/notes.en.md': md('Notes.'),
    'hardware/manual/NOTES.MD': md('Never read.'),
    'hardware/manual/picture.png': PNG,
    'hardware/manual/sub/intro.en.md': md('Never read.'),
    'hardware/manual/sub/other.md': md('Never read.'),
  };
  const sim = makeSim({ alpha: repo(files), bravo: repo(), charlie: repo({ 'hardware/manual/images/a.png': PNG }) });
  const { reads, backend } = spied(sim);
  const { products, problems } = await read(backend);
  const manualProblems = kindByRepo(problems, ...MANUAL_KINDS);
  const manualReads = (r) => reads.filter((p) => p.startsWith(`${r}/${MANUAL_DIR}/`)).map((p) => p.slice(r.length + 1));
  assert.deepEqual(
    manualReads('alpha'),
    ['api.en.md', 'howto.fr.md', 'intro.en.md', 'notes.en.md'].map((f) => `hardware/manual/${f}`),
    'every <name>.<lang>.md, each once, in the order of their names, and nothing else of manual/',
  );
  assert.deepEqual(manualReads('bravo'), [], 'a repository without a manual folder: nothing read');
  assert.ok(!reads.some((p) => /README|7_Docs/.test(p)), 'never the README or the docs');
  const by = bySlug(products);
  assert.deepEqual(langsOf(by.alpha), [['api', ['en']], ['howto', ['fr']], ['intro', ['en']], ['notes', ['en']]], 'every name delivered, api and notes too');
  assert.equal(fileOf(by.alpha, 'api').markdown, '\nAn API.', 'a name outside the vocabulary: delivered as written');
  assert.ok(!filesOf(by.alpha).some((t) => /Never read/.test(t.markdown)), 'a file reported is not published');
  assert.equal(by.bravo.manual, null, 'no manual folder: no manual');
  assert.equal(by.charlie.manual, null, 'a folder without a file <name>.<lang>.md: no manual');
  assert.deepEqual(
    problems.filter((p) => MANUAL_KINDS.includes(p.kind)),
    ['Intro.md', 'NOTES.MD', 'setup.md'].map((f) => ({
      kind: 'manual-left-out',
      severity: 'partial',
      repo: 'alpha',
      release: null,
      file: `hardware/manual/${f}`,
      field: null,
      message: unknown('alpha', f),
    })),
    'each .md that is not <name>.<lang>.md, by name, naming the repository and the file; not api.en.md nor notes.en.md, not the image, not the sub-folder; nothing for bravo and charlie',
  );
  assert.deepEqual(manualProblems.map((r) => r.repo), ['alpha']);

  // The simulator's listing: by name, with the type of each entry.
  const sb = simulatorBackend(sim, { org });
  assert.deepEqual((await sb.listDir('alpha', MANUAL_DIR)).filter((e) => e.type !== 'file'), [{ name: 'sub', type: 'dir' }]);
  assert.equal(await sb.listDir('bravo', MANUAL_DIR), null, 'no folder: null');
  assert.equal(await sb.listDir('alpha', 'hardware/product.yml'), null, 'a file is not a folder');
  await assert.rejects(sb.listDir('alpha', '../bravo'), /outside the repository/);

  // The GitHub backend (simulated): the folder listed through the contents endpoint, then every
  // <name>.<lang>.md and the image shown, by their names; the others never asked for.
  const calls = [];
  const gh = { 'Alpha/hardware/product.yml': SHEET, 'Alpha/hardware/poster.png': PNG, ...Object.fromEntries(Object.entries(files).map(([k, v]) => [`Alpha/${k}`, v])), 'Alpha/hardware/manual/img.jpg': SMALL };
  gh['Alpha/hardware/manual/intro.en.md'] = md('Hello. ![a picture](img.jpg)');
  /** A folder of `gh` as the contents endpoint lists it (GitHub's order is not relied on: reversed). */
  const listing = (dir) => {
    const names = new Map();
    for (const k of Object.keys(gh)) {
      if (!k.startsWith(`${dir}/`)) continue;
      const [first, ...rest] = k.slice(dir.length + 1).split('/');
      names.set(first, rest.length ? 'dir' : 'file');
    }
    return names.size ? [...names].reverse().map(([name, type]) => ({ name, path: `${dir}/${name}`.replace(/^Alpha\//, ''), type, sha: 'x', size: 1 })) : null;
  };
  const fetchImpl = async (url, init) => {
    calls.push(url);
    const path = new URL(url).pathname;
    if (path === `/orgs/${org}/repos`) return Response.json([{ name: 'Alpha', html_url: `https://github.com/${org}/Alpha`, license: null }]);
    if (path === `/repos/${org}/Alpha/releases`) return Response.json([]);
    const m = path.match(new RegExp(`^/repos/${org}/Alpha/contents/(.+)$`));
    const key = m && `Alpha/${decodeURIComponent(m[1])}`;
    if (key in gh) return new Response(gh[key]);
    const dir = key && listing(key);
    if (dir) {
      assert.equal(init?.headers?.Accept, 'application/vnd.github+json', 'a folder is listed as JSON');
      return Response.json(dir);
    }
    return new Response('{"message":"Not Found"}', { status: 404 });
  };
  const viaGitHub = await read(githubBackend({ org, fetchImpl }));
  const manualCalls = calls.map((u) => new URL(u).pathname).filter((p) => p.includes('/contents/hardware/manual'));
  assert.deepEqual(
    manualCalls,
    ['', '/api.en.md', '/howto.fr.md', '/intro.en.md', '/notes.en.md', '/img.jpg'].map((p) => `/repos/${org}/Alpha/contents/hardware/manual${p}`),
    'GitHub: the folder, then every <name>.<lang>.md and the image shown',
  );
  assert.deepEqual(langsOf(viaGitHub.products[0]), [['api', ['en']], ['howto', ['fr']], ['intro', ['en']], ['notes', ['en']]]);
  assert.equal(viaGitHub.products[0].manual.images.length, 1);
  assert.deepEqual(kindByRepo(viaGitHub.problems, ...MANUAL_KINDS).flatMap((r) => r.problems), ['Intro.md', 'NOTES.MD', 'setup.md'].map((f) => unknown('Alpha', f)), 'the same report as the simulator');
  // No manual folder on GitHub (a 404): no manual, nothing reported, the build goes on.
  const noFolder = async (url, init) => (new URL(url).pathname.endsWith('/contents/hardware/manual') ? new Response('{"message":"Not Found"}', { status: 404 }) : fetchImpl(url, init));
  const without = await read(githubBackend({ org, fetchImpl: noFolder }));
  assert.equal(without.products[0].manual, null);
  assert.deepEqual(kindByRepo(without.problems, ...MANUAL_KINDS), []);
  // A failed listing or read of a manual file (not a 404) fails the build, like every other read.
  for (const at of ['/contents/hardware/manual?', '/contents/hardware/manual/howto.fr.md']) {
    const failing = async (url, init) => (`${new URL(url).pathname}?`.includes(at) ? new Response('boom', { status: 502 }) : fetchImpl(url, init));
    await assert.rejects(read(githubBackend({ org, fetchImpl: failing })), /HTTP 502/, at);
  }
});

// 2 -------------------------------------------------------------------------------------------------
test('2. the engine delivers every file of a tab, each in its language, and chooses none; an unreadable file is reported and left out, never a skip', async () => {
  const sim = makeSim({
    alpha: repo({
      'hardware/manual/intro.en.md': md('English intro.'),
      'hardware/manual/intro.fr.md': md('Introduction en français. ![vue](vue.png)'),
      'hardware/manual/vue.png': PNG,
      'hardware/manual/setup.fr.md': md('Installation, en français.'),
      'hardware/manual/howto.en.md': Buffer.from([0xff, 0xfe, 0x00, 0x41]),
      'hardware/manual/howto.fr.md': md('Utilisation.'),
      'hardware/manual/build.en.md': Buffer.from([0xc3, 0x28]),
    }),
  });
  const { products, problems } = await read(simulatorBackend(sim, { org }));
  const skipped = kindByRepo(problems, 'product-skipped');
  const manualProblems = kindByRepo(problems, ...MANUAL_KINDS);
  assert.deepEqual(skipped, []);
  const [p] = products;
  assert.deepEqual(manualProblems.flatMap((r) => r.problems), [
    'repository alpha, hardware/manual/build.en.md: unreadable — not UTF-8 text; not published',
    'repository alpha, hardware/manual/howto.en.md: unreadable — not UTF-8 text; not published',
  ]);
  // Both files of Intro, each with its language, its Markdown and its images.
  assert.deepEqual(
    p.manual.tabs.map((t) => [t.id, t.files.map((f) => [f.lang, f.file])]),
    [
      ['howto', [['fr', 'hardware/manual/howto.fr.md']]],
      ['intro', [['en', 'hardware/manual/intro.en.md'], ['fr', 'hardware/manual/intro.fr.md']]],
      ['setup', [['fr', 'hardware/manual/setup.fr.md']]],
    ],
    'every file read, in every language, in the order of their names; the unreadable ones left out',
  );
  assert.match(fileOf(p, 'intro', 'en').markdown, /English intro/);
  assert.match(fileOf(p, 'intro', 'fr').markdown, /Introduction en français/);
  assert.deepEqual(fileOf(p, 'intro', 'fr').images, [{ src: 'vue.png', target: 'hardware/manual/vue.png' }]);
  assert.deepEqual(p.manual.images.map((i) => i.source), ['hardware/manual/vue.png'], 'the image of the French file delivered too');
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the Markdown: delivered as written by the engine, without its front matter, an H1 and raw HTML included; the engine renders no HTML', async () => {
  const intro = md(
    [
      '# Big title',
      '',
      'Some <b>bold</b> and <script>alert(1)</script>.',
      '',
      '<div class="x">block</div>',
      '',
      '[schematics](../../board/Gizmo-v1.0_1-Schematics.pdf) · [root file](/LICENSE) · [beside](notes/a%20b.txt#part)',
      '[howto](howto.en.md) · [howto fr](./howto.fr.md#x) · [build](build.en.md) · [out](../../../../x)',
      '[site](https://example.com/a?b=c#d) · [mail](mailto:a@b.c) · [here](#setup) · [proto](//example.org/x)',
    ].join('\n'),
  );
  const sim = makeSim({
    alpha: repo({
      'hardware/manual/intro.en.md': intro,
      'hardware/manual/howto.en.md': '---\ntitle: no blank line after\n---\n## Howto\n',
    }),
  });
  const { products } = await read(simulatorBackend(sim, { org }));
  const [p] = products;
  assert.equal(fileOf(p, 'intro').markdown, intro.slice(intro.indexOf('---\n\n') + 4), 'the Markdown as written, without its front matter');
  assert.equal(fileOf(p, 'howto').markdown, '## Howto\n', 'no front matter, even right before the text');
  assert.ok(filesOf(p).every((t) => !('html' in t)), 'the engine renders no HTML');
});

// 4 -------------------------------------------------------------------------------------------------
test('4. the images: relative to the .md, under the assets folder, PNG / JPEG / WebP / AVIF, delivered in their original bytes — a heavy one too —; absent, outside the assets folder, of another format or undecodable: not delivered, reported, the product published', async () => {
  assert.ok(HEAVY.length > 600 * 1024, `the source image weighs ${HEAVY.length} bytes, over 600 KB`);
  const body = [
    '![heavy](images/heavy.png)',
    '![again](./images/heavy.png)',
    '![small](../small.jpg)',
    '![missing](images/missing.png)',
    '![outside](../../board/view.png)',
    '![remote](https://example.com/x.png)',
    '![svg](images/logo.svg)',
    '![broken](images/broken.webp)',
  ].join('\n\n');
  const sim = makeSim({
    alpha: repo({
      'hardware/manual/build.en.md': md(body),
      'hardware/manual/images/heavy.png': HEAVY,
      'hardware/small.jpg': SMALL,
      'hardware/manual/images/logo.svg': '<svg/>',
      'hardware/manual/images/broken.webp': 'not an image',
      'board/view.png': PNG,
    }),
  });
  const { reads, backend } = spied(sim);
  const { products, problems: all } = await read(backend);
  const skipped = kindByRepo(all, 'product-skipped');
  const manualProblems = kindByRepo(all, ...MANUAL_KINDS);
  assert.deepEqual(skipped, []);
  const [p] = products;
  assert.ok(!reads.some((r) => r.includes('board/')), 'nothing outside the assets folder is read');
  // Each image delivered once, in its original bytes, named after their SHA-256.
  assert.deepEqual(
    p.manual.images.map((i) => [i.source, i.file, i.size, i.sha256, i.width, i.height]),
    [
      ['hardware/manual/images/heavy.png', `${sha(HEAVY)}.png`, HEAVY.length, sha(HEAVY), 1100, 800],
      ['hardware/small.jpg', `${sha(SMALL)}.jpg`, SMALL.length, sha(SMALL), 40, 30],
    ],
    'the heavy image (shown twice, delivered once, never re-encoded) and the small one, as read',
  );
  assert.deepEqual([...p.manualFiles.keys()], p.manual.images.map((i) => i.file));
  assert.ok(p.manualFiles.get(`${sha(HEAVY)}.png`).equals(HEAVY) && p.manualFiles.get(`${sha(SMALL)}.jpg`).equals(SMALL), 'the original bytes');
  assert.deepEqual(
    fileOf(p, 'build').images.map((r) => r.src),
    ['images/heavy.png', './images/heavy.png', '../small.jpg', 'images/missing.png', '../../board/view.png', 'https://example.com/x.png', 'images/logo.svg', 'images/broken.webp'],
    'every image the text shows, as written, for the site',
  );
  const problems = manualProblems.flatMap((r) => r.problems);
  const at = 'repository alpha, hardware/manual/build.en.md: image';
  const expected = [
    `${at} "images/missing.png" (hardware/manual/images/missing.png) does not exist in the repository — not shown`,
    `${at} "../../board/view.png" is not under hardware/ of the repository — not shown`,
    `${at} "https://example.com/x.png" is not under hardware/ of the repository — not shown`,
    `${at} "images/logo.svg" (hardware/manual/images/logo.svg) is not a PNG, JPEG, WebP or AVIF file — not shown`,
  ];
  assert.deepEqual(problems.slice(0, 4), expected, 'one problem per image left out, in the order of the file');
  assert.match(problems[4], /^repository alpha, hardware\/manual\/build\.en\.md: image "images\/broken\.webp" \(hardware\/manual\/images\/broken\.webp\) (does not decode|is not a PNG).* — not shown$/);
  assert.equal(problems.length, 5);
});

// 5 -------------------------------------------------------------------------------------------------
test('5. the report, through the real chain (readAndSnapshot, loadBuiltCatalog, catalogReport): per product the tabs the engine read and their languages, each manual problem a warning of its own naming the repository and the file, a file the organisation leaves out noted in the manual; the original image bytes beside the snapshot, never in it', async () => {
  const sim = makeSim(
    {
      echo: repo({
        'hardware/manual/intro.en.md': md('# Title\n\n![x](gone.png)\n\n![y](img.jpg)'),
        'hardware/manual/howto.fr.md': md('## Utilisation'),
        'hardware/manual/img.jpg': SMALL,
      }),
      foxtrot: repo({ 'hardware/manual/howto.en.md': md('## Usage'), 'hardware/manual/howto.fr.md': md('## Utilisation') }),
      golf: repo(),
      // A draft, which Acme-Tools' interpretation leaves out (data/lib/reading.mjs).
      hotel: repo({ 'hardware/manual/intro.es.md': md('<!-- draft -->\n\n## Visión general') }),
    },
    { releases: { foxtrot: [rel('v1', '2026-09-01T00:00:00Z', { files: { 'foxtrot-1.0.0.tar.gz': 'archive' } })] } },
  );
  const { root } = await buildSim(sim);
  const snapshotFile = join(root, SNAPSHOT_FILE);
  const report = catalogReport(await loadBuiltCatalog({ snapshotFile, root, config }));
  const line = (slug) => report.lines.find((l) => l.startsWith(`  ${slug} `));
  assert.match(line('echo'), /  manual howto fr, intro en  no release artifact$/, 'the names in the order the engine delivered them: their files\'');
  // What the engine read: both languages of Howto.
  assert.match(line('foxtrot'), /  manual howto en\/fr  artifacts v1: published foxtrot-1\.0\.0\.tar\.gz$/, 'the artifacts end the line, after the manual');
  assert.match(line('golf'), /  no manual  no release artifact$/);
  // A file the organisation leaves out: noted in the manual, not in the artifacts.
  assert.match(line('hotel'), /  manual intro es; a part LEFT OUT \(problems below\)  no release artifact$/);
  assert.match(report.lines[0], / 3 with a manual, 1 manual problem\(s\), 1 with release artifacts, 1 publishing some, 1 part\(s\) left out and 1 notice\(s\) of the organisation$/);
  assert.deepEqual(report.warnings, [
    'left out by the organisation (product published) — repository hotel, hardware/manual/intro.es.md: a draft — not published',
    'notice of the organisation — repository echo, hardware/manual/intro.en.md: a level-1 heading (# Title) — rendered as written',
    'manual problem (product published) — repository echo, hardware/manual/intro.en.md: image "gone.png" (hardware/manual/gone.png) does not exist in the repository — not shown',
  ]);
  assert.match(report.markdown, /\| Product \| Slug \| Origin \| Source link \| Artifacts \| Manual \|/);
  assert.match(report.markdown, /\| `foxtrot` \| .* \| artifacts v1: published foxtrot-1\.0\.0\.tar\.gz \| manual howto en\/fr \|/);
  assert.match(report.markdown, /\| `hotel` \| .* \| no release artifact \| manual intro es; a part LEFT OUT \(problems below\) \|/);
  assert.match(report.markdown, /### Notices of the organisation\n\n- repository echo, hardware\/manual\/intro\.en\.md: a level-1 heading/);

  const snapshot = JSON.parse(readFileSync(snapshotFile, 'utf8'));
  assert.equal(kindByRepo(snapshot.problems, ...MANUAL_KINDS).length, 1);
  const { problems: _, ...rest } = snapshot;
  const old = join(root, 'old.json');
  writeFileSync(old, JSON.stringify(rest));
  assert.throws(() => readSnapshot(old, config), /not a catalog snapshot .*problems.* — rebuild/);
  const echo = snapshot.products.find((p) => p.slug === 'echo');
  assert.equal(echo.manual.images.length, 1);
  assert.ok(!('manualFiles' in echo), 'no image bytes in the snapshot');
  const kept = readdirSync(join(root, SNAPSHOT_DIR, 'manual'));
  assert.deepEqual(kept, [`${sha(SMALL)}.jpg`], 'the original bytes, named after their SHA-256, beside the snapshot');
  assert.equal(echo.manual.images[0].file, kept[0]);
  assert.ok(readFileSync(join(root, SNAPSHOT_DIR, 'manual', kept[0])).equals(SMALL), 'byte for byte the repository’s');
  assert.equal(statSync(join(root, SNAPSHOT_DIR, 'manual', kept[0])).size, echo.manual.images[0].size);
  rmSync(root, { recursive: true, force: true });
});

// 6 -------------------------------------------------------------------------------------------------
test('6. the schema of a product\'s manual is open: a name is any name of a file of the manual — in the vocabulary of the configuration or not —, never one with a `.` or a `/`; any language tag; the vocabulary changes nothing of it', () => {
  const manual = (id, lang = 'en') => ({ tabs: [{ id, files: [{ lang, file: `hardware/manual/${id}.${lang}.md`, markdown: 'x', images: [] }] }], images: [] });
  // The product's `manual`, in the schema of a product, is this one.
  const product = productSchema(config).shape.manual;
  for (const schema of [manualSchema(z), product]) {
    for (const id of [...TABS, 'api', 'notes', 'flash', 'docs', 'Intro', 'install']) assert.ok(schema.safeParse(manual(id)).success, `${id}: accepted, a name of the vocabulary or not`);
    assert.ok(schema.safeParse(null).success, 'no manual');
    for (const id of ['', 'intro.en', 'a/b', 'x.howto']) assert.equal(schema.safeParse(manual(id)).success, false, `${JSON.stringify(id)}: refused, not a <name> of <name>.<lang>.md`);
    for (const lang of ['de', 'es', 'pt-BR', 'zh-Hant-TW', 'es-419']) assert.ok(schema.safeParse(manual('howto', lang)).success, `${lang}: accepted, any language tag`);
    for (const lang of ['EN', 'english', 'en_US', 'pt-br', '', 'e']) assert.equal(schema.safeParse(manual('howto', lang)).success, false, `${JSON.stringify(lang)}: refused, not a language tag`);
    assert.equal(schema.safeParse({ tabs: [{ id: 'howto', files: [] }], images: [] }).success, false, 'a name without a file: refused');
    assert.equal(schema.safeParse({ tabs: [{ id: 'howto', lang: 'en', file: 'f', markdown: 'x', images: [] }], images: [] }).success, false, 'the shape of contract 5: refused');
  }
  // The vocabulary of the configuration is not read: another one, or none, gives the same schema.
  for (const manualTabs of [[...TABS, 'api'], []]) {
    const other = productSchema({ ...config, vocabulary: { ...config.vocabulary, manualTabs } }).shape.manual;
    for (const id of ['api', 'notes', TABS[0]]) assert.ok(other.safeParse(manual(id)).success, `${JSON.stringify(manualTabs)}: ${id} accepted`);
  }
});

// 7 -------------------------------------------------------------------------------------------------
test('7. the engine does not read `vocabulary.manualTabs`: the same manual is delivered whatever the vocabulary — another one, or none —, a name absent from it included', async () => {
  const sim = makeSim({
    alpha: repo({
      'hardware/manual/intro.en.md': md('## Intro'),
      'hardware/manual/flash.en.md': md('## Flash it\n\n![board](board.png)'),
      'hardware/manual/docs.fr.md': md('## Documentation'),
      'hardware/manual/assembly.en.md': md('## Assembly'),
      'hardware/manual/board.png': PNG,
    }),
  });
  const delivered = async (vocabulary) => {
    const { products, problems } = await readRepoProducts(simulatorBackend(sim, { org }), { config: { ...config, vocabulary } });
    return { manual: products[0].manual, problems: problems.filter((p) => MANUAL_KINDS.includes(p.kind)) };
  };
  const base = await delivered(config.vocabulary);
  assert.ok(!['flash', 'docs', 'assembly'].some((n) => TABS.includes(n)), 'flash, docs and assembly are no tabs of the vocabulary');
  assert.deepEqual(langsOf({ manual: base.manual }), [['assembly', ['en']], ['docs', ['fr']], ['flash', ['en']], ['intro', ['en']]], 'every name delivered, those absent from the vocabulary too');
  assert.deepEqual(fileOf({ manual: base.manual }, 'flash').images, [{ src: 'board.png', target: 'hardware/manual/board.png' }]);
  assert.deepEqual(base.manual.images.map((i) => i.source), ['hardware/manual/board.png'], 'the image of a name absent from the vocabulary delivered');
  assert.deepEqual(base.problems, [], 'nothing reported');
  for (const manualTabs of [['flash'], [], ['howto', 'intro', 'build', 'setup']]) {
    const other = await delivered({ ...config.vocabulary, manualTabs });
    assert.deepEqual(other, base, `the vocabulary ${JSON.stringify(manualTabs)}: the same manual, the same problems`);
  }
  // Without the key at all.
  const { manualTabs: _, ...without } = config.vocabulary;
  assert.deepEqual(await delivered(without), base, 'no vocabulary of tabs: the same manual');
  // And the code of the engine names the key only where the README kit reads it, and where the build
  // says a requirement of a nature that names none of the tabs (catalog/natures.mjs vocabularyNotices,
  // said by catalog/loader.mjs) — never where a manual is read.
  const users = engineCode()
    .filter((f) => readFileSync(f, 'utf8').split('\n').some((l) => /manualTabs/.test(l) && !/^\s*(\/\/|\*)/.test(l)))
    .map((f) => relative(ENGINE, f).split(sep).join('/'));
  assert.deepEqual(users.sort(), ['catalog/loader.mjs', 'catalog/natures.mjs', 'config.mjs', 'readme-kit.mjs'], 'read by the configuration (its check), the README kit and the notice of the natures only');
});
