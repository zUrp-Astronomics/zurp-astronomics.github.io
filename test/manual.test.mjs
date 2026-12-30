// The tests of a product's manual (ticket #111): the files read in both backends, the languages, the
// Markdown delivered as written by the engine and rendered by the site (front matter, raw HTML, links),
// the images (delivered in their original bytes and shown in the site's variants, or left out and
// reported), the tabs of the page — the vocabulary of content/site.yml — with the Install block in
// Setup, the report, the simulator's demo manuals, the guard of the pages.
//
// Run with `npm test` (needs `npm ci`). The convention is the agency's (§ 7 of
// content/readme-kit/guide.md): a project builds its manual on it, so every rule of it is tested
// here. A case the simulator does not hold is built in a temporary simulator (makeSim).

import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import yaml from 'js-yaml';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { githubBackend, simulatorBackend } from '../zurp-o-matic/catalog/source.mjs';
import { readRepoProducts } from '../zurp-o-matic/catalog/read.mjs';
import { manualFileOf, manualPath, manualText, markdownImages } from '../zurp-o-matic/catalog/manual.mjs';
import { artifactFile, readAndSnapshot, readSnapshot } from '../zurp-o-matic/catalog/loader.mjs';
import { withInterpretation } from '../src/lib/catalog-interpretation.mjs';
import { catalogReport } from '../zurp-o-matic/catalog/report.mjs';
import { MANUAL_IMAGE_WIDTH, manualFilesShown, manualImageOptions, manualImagesShown, manualProblems, manualSectionIds, manualTabs, manualTexts, manualWords, renderManualText } from '../src/lib/manual.mjs';
import { fill, manualContent, manualContentOf, manualTabIds, siteContent } from '../src/lib/content.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { siteTexts } from '../src/lib/languages.mjs';
import { manualOriginalProblems, manualPageProblems, repoLinkProblems, UNPUBLISHED_MARKER, unpublishedProblems } from '../scripts/lib/check-manual.mjs';
import { manualSchema } from '../zurp-o-matic/catalog/manual-schema.mjs';
import { DEFAULT_NATURES, manualNamesRequired } from '../zurp-o-matic/catalog/natures.mjs';
import { productSchema } from '../zurp-o-matic/catalog/schema.mjs';
import { z } from 'astro/zod';
import MarkdownIt from 'markdown-it';

/** The manual's kind of problem (zurp-o-matic/catalog/problems.mjs). */
const MANUAL_KINDS = ['manual-left-out'];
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
const MANUAL_DIR = config.members.manual;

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
const SMALL = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#05b40e' } }).jpeg().toBuffer();
/** A valid PNG well over the 600 KB ceiling: noise does not compress. */
const HEAVY = await (async () => {
  const w = 1100;
  const h = 800;
  const raw = Buffer.alloc(w * h * 3);
  let seed = 7;
  for (let i = 0; i < raw.length; i++) raw[i] = (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24;
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
})();
const md = (body, front = true) => (front ? `---\nDate: 2026-10-20\nStatus: test\n---\n\n${body}` : body);
const repo = (manual = {}) => ({ '9_Assets/zurp.yml': SHEET, '9_Assets/poster.png': PNG, ...manual });
const rel = (tag, at) => ({ tag_name: tag, published_at: at, draft: false, prerelease: false });

/** A temporary simulator: repos { name: { path: content } }, releases { name: [{ ...release, files }] }. */
function makeSim(repos, releases = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'zurp-manual-'));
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
/**
 * The file of tab `id` of product `p` a reader of `lang` sees (every file of a tab is in the page,
 * src/lib/manual.mjs): its file in `lang`, else its first; with its id — what the page renders.
 * English by default, the site's default language.
 */
const tab = (p, id, lang = 'en') => {
  const files = manualFilesShown(p.manual, id);
  return files.find((f) => f.lang === lang) ?? files[0] ?? null;
};
/** Each tab the engine delivered and the languages of its files: [[id, [lang…]]…]. */
const langsOf = (p) => p.manual.tabs.map((t) => [t.id, t.files.map((f) => f.lang)]);
/** Every file of the manual the engine delivered. */
const filesOf = (p) => p.manual?.tabs.flatMap((t) => t.files) ?? [];
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
/**
 * What the page produces of each image a product's manual delivers (getImage, in the build): here a
 * stand-in URL, at the width of manualImageOptions and the height that keeps the proportions.
 */
const variantsOf = (p) =>
  new Map(
    (p.manual?.images ?? []).map((i) => {
      const { width } = manualImageOptions(i);
      return [i.source, { src: `/_astro/${i.sha256}.webp`, width, height: Math.round((i.height * width) / i.width) }];
    }),
  );
/** The HTML of the text of tab `id` of product `p`, as the site renders it (src/lib/manual.mjs). */
const rendered = (p, id, order) => renderManualText(p, tab(p, id), { variants: variantsOf(p), order });
/** That HTML without the `id` of its titles. */
const withoutIds = (html) => html.replace(/(<h[1-6]) id="[^"]*"/g, '$1');
const TABS = manualTabIds(ROOT);
/** The engine's message for a .md of 9_Assets/manual/ that is not named <name>.<lang>.md (`file`: its name). */
const unknown = (r, file) =>
  `repository ${r}, 9_Assets/manual/${file}: not a file of the manual — its name is not <name>.<lang>.md with <lang> a language tag ` +
  '(a language in lower case, then optionally -Script and -REGION); not published';
/** The site's notice for a file the engine delivered under a name that is no tab of its vocabulary (`file`: its name). */
const notATab = (r, file) =>
  `repository ${r}, 9_Assets/manual/${file}: ${JSON.stringify(file.split('.')[0])} is no tab of the site (overview, assembly, setup, usage) — not shown`;

// 1 -------------------------------------------------------------------------------------------------
test('1. the manual: 9_Assets/manual/ is listed, in both backends; every <name>.<lang>.md is read and delivered by the engine, whatever its name; the site shows the tabs of its vocabulary only and notices the other names; every other .md is reported and never read; images and sub-folders are left alone; no folder, nothing', async () => {
  assert.equal(MANUAL_DIR, `${config.members.assets}/manual`, 'the manual is under 9_Assets/');
  assert.equal(MANUAL_DIR, '9_Assets/manual', 'the site’s configuration: 9_Assets/manual');
  assert.deepEqual(TABS, ['overview', 'assembly', 'setup', 'usage'], 'the four tabs of ticket #111, in their order');
  assert.deepEqual(config.vocabulary.manualTabs, TABS, 'the vocabulary of zurp-o-matic.yml (the README kit\'s) is the site’s (content/site.yml)');
  assert.equal(manualPath(MANUAL_DIR, 'setup', 'fr'), '9_Assets/manual/setup.fr.md');
  assert.deepEqual(manualFileOf('usage.fr.md'), { name: 'usage', lang: 'fr' });
  // Any name and any language, as a language tag: the engine has no list of names nor of languages.
  for (const [file, lang] of [['usage.de.md', 'de'], ['usage.es.md', 'es'], ['setup.pt-BR.md', 'pt-BR'], ['overview.zh-Hant-TW.md', 'zh-Hant-TW'], ['usage.es-419.md', 'es-419'], ['usage.fil.md', 'fil'], ['api.en.md', 'en'], ['notes.en.md', 'en']]) {
    assert.deepEqual(manualFileOf(file), { name: file.split('.')[0], lang }, file);
  }
  // Not <name>.<lang>.md, or a « language » that is no language tag: not a file of the manual, as before.
  for (const file of ['Overview.md', 'setup.md', 'Overview.EN.md', 'usage.EN.md', 'usage.english.md', 'usage.en_US.md', 'usage.pt-br.md', 'usage.e.md', 'usage.en.MD', 'x.usage.en.md']) {
    assert.equal(manualFileOf(file), null, file);
  }
  const files = {
    '9_Assets/manual/overview.en.md': md('Hello.'),
    '9_Assets/manual/usage.fr.md': md('Bonjour.'),
    '9_Assets/manual/api.en.md': md('Not shown.'),
    '9_Assets/manual/Overview.md': md('Never read.'),
    '9_Assets/manual/setup.md': md('Never read.'),
    '9_Assets/manual/notes.en.md': md('Not shown.'),
    '9_Assets/manual/NOTES.MD': md('Never read.'),
    '9_Assets/manual/picture.png': PNG,
    '9_Assets/manual/sub/overview.en.md': md('Never read.'),
    '9_Assets/manual/sub/other.md': md('Never read.'),
  };
  const sim = makeSim({ alpha: repo(files), bravo: repo(), charlie: repo({ '9_Assets/manual/images/a.png': PNG }) });
  const { reads, backend } = spied(sim);
  const { products, problems } = await read(backend);
  const manualProblems = kindByRepo(problems, ...MANUAL_KINDS);
  const manualReads = (r) => reads.filter((p) => p.startsWith(`${r}/${MANUAL_DIR}/`)).map((p) => p.slice(r.length + 1));
  assert.deepEqual(
    manualReads('alpha'),
    ['api.en.md', 'notes.en.md', 'overview.en.md', 'usage.fr.md'].map((f) => `9_Assets/manual/${f}`),
    'every <name>.<lang>.md, each once, in the order of their names, and nothing else of manual/',
  );
  assert.deepEqual(manualReads('bravo'), [], 'a repository without a manual folder: nothing read');
  assert.ok(!reads.some((p) => /README|7_Docs/.test(p)), 'never the README or the docs');
  const by = bySlug(products);
  assert.deepEqual(langsOf(by.alpha), [['api', ['en']], ['notes', ['en']], ['overview', ['en']], ['usage', ['fr']]], 'the engine delivers every name');
  assert.deepEqual(manualTabs(by.alpha).map((t) => [t.id, t.files.map((f) => f.lang)]), [['overview', ['en']], ['usage', ['fr']]], 'the site shows the tabs of its vocabulary only');
  assert.ok(!filesOf(by.alpha).some((t) => /Never read/.test(t.markdown)), 'a file reported is not published');
  assert.equal(by.bravo.manual, null, 'no manual folder: no manual');
  assert.equal(by.charlie.manual, null, 'a folder without a file <name>.<lang>.md: no manual');
  // The names outside the vocabulary: the site's notices, one per file, naming the repository and the file.
  assert.deepEqual(
    problems.filter((p) => p.kind === 'org-notice').map((p) => [p.repo, p.file, p.message]),
    ['api.en.md', 'notes.en.md'].map((f) => ['alpha', `9_Assets/manual/${f}`, notATab('alpha', f)]),
  );
  assert.deepEqual(
    problems.filter((p) => MANUAL_KINDS.includes(p.kind)),
    ['NOTES.MD', 'Overview.md', 'setup.md'].map((f) => ({
      kind: 'manual-left-out',
      severity: 'partial',
      repo: 'alpha',
      release: null,
      file: `9_Assets/manual/${f}`,
      field: null,
      message: unknown('alpha', f),
    })),
    'each .md that is not <name>.<lang>.md, by name, naming the repository and the file; not the image, not the sub-folder; nothing for bravo and charlie',
  );
  assert.deepEqual(manualProblems.map((r) => r.repo), ['alpha']);

  // The simulator's listing: by name, with the type of each entry.
  const sb = simulatorBackend(sim, { org });
  assert.deepEqual((await sb.listDir('alpha', MANUAL_DIR)).filter((e) => e.type !== 'file'), [{ name: 'sub', type: 'dir' }]);
  assert.equal(await sb.listDir('bravo', MANUAL_DIR), null, 'no folder: null');
  assert.equal(await sb.listDir('alpha', '9_Assets/zurp.yml'), null, 'a file is not a folder');
  await assert.rejects(sb.listDir('alpha', '../bravo'), /outside the repository/);

  // The GitHub backend (simulated): the folder listed through the contents endpoint, then every
  // <name>.<lang>.md and the image shown, by their names; the others never asked for.
  const calls = [];
  const gh = { 'Alpha/9_Assets/zurp.yml': SHEET, 'Alpha/9_Assets/poster.png': PNG, ...Object.fromEntries(Object.entries(files).map(([k, v]) => [`Alpha/${k}`, v])), 'Alpha/9_Assets/manual/img.jpg': SMALL };
  gh['Alpha/9_Assets/manual/overview.en.md'] = md('Hello. ![a picture](img.jpg)');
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
    if (path === '/orgs/zUrp-Astronomics/repos') return Response.json([{ name: 'Alpha', html_url: 'https://github.com/zUrp-Astronomics/Alpha', license: null }]);
    if (path === '/repos/zUrp-Astronomics/Alpha/releases') return Response.json([]);
    const m = path.match(/^\/repos\/zUrp-Astronomics\/Alpha\/contents\/(.+)$/);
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
  const manualCalls = calls.map((u) => new URL(u).pathname).filter((p) => p.includes('/contents/9_Assets/manual'));
  assert.deepEqual(
    manualCalls,
    ['', '/api.en.md', '/notes.en.md', '/overview.en.md', '/usage.fr.md', '/img.jpg'].map((p) => `/repos/zUrp-Astronomics/Alpha/contents/9_Assets/manual${p}`),
    'GitHub: the folder, then every <name>.<lang>.md and the image shown',
  );
  assert.deepEqual(langsOf(viaGitHub.products[0]), [['api', ['en']], ['notes', ['en']], ['overview', ['en']], ['usage', ['fr']]]);
  assert.equal(viaGitHub.products[0].manual.images.length, 1);
  assert.deepEqual(kindByRepo(viaGitHub.problems, ...MANUAL_KINDS).flatMap((r) => r.problems), ['NOTES.MD', 'Overview.md', 'setup.md'].map((f) => unknown('Alpha', f)), 'the same report as the simulator');
  assert.deepEqual(kindByRepo(viaGitHub.problems, 'org-notice').flatMap((r) => r.problems), ['api.en.md', 'notes.en.md'].map((f) => notATab('Alpha', f)), 'the same notices as the simulator');
  // No manual folder on GitHub (a 404): no manual, nothing reported, the build goes on.
  const noFolder = async (url, init) => (new URL(url).pathname.endsWith('/contents/9_Assets/manual') ? new Response('{"message":"Not Found"}', { status: 404 }) : fetchImpl(url, init));
  const without = await read(githubBackend({ org, fetchImpl: noFolder }));
  assert.equal(without.products[0].manual, null);
  assert.deepEqual(kindByRepo(without.problems, ...MANUAL_KINDS), []);
  // A failed listing or read of a manual file (not a 404) fails the build, like every other read.
  for (const at of ['/contents/9_Assets/manual?', '/contents/9_Assets/manual/usage.fr.md']) {
    const failing = async (url, init) => (`${new URL(url).pathname}?`.includes(at) ? new Response('boom', { status: 502 }) : fetchImpl(url, init));
    await assert.rejects(read(githubBackend({ org, fetchImpl: failing })), /HTTP 502/, at);
  }
});

// 2 -------------------------------------------------------------------------------------------------
test('2. the engine delivers every file of a tab, each in its language, and chooses none; the site puts every one in the page, each marked with its language — the reader sees one (the engine\'s mechanism of languages) —, a tab in one language — the other absent, or unreadable — in that one; an unreadable file is reported, never a skip', async () => {
  const sim = makeSim({
    alpha: repo({
      '9_Assets/manual/overview.en.md': md('English overview.'),
      '9_Assets/manual/overview.fr.md': md('Aperçu en français. ![vue](vue.png)'),
      '9_Assets/manual/vue.png': PNG,
      '9_Assets/manual/setup.fr.md': md('Installation, en français.'),
      '9_Assets/manual/usage.en.md': Buffer.from([0xff, 0xfe, 0x00, 0x41]),
      '9_Assets/manual/usage.fr.md': md('Utilisation.'),
      '9_Assets/manual/assembly.en.md': Buffer.from([0xc3, 0x28]),
    }),
  });
  const { products, problems } = await read(simulatorBackend(sim, { org }));
  const skipped = kindByRepo(problems, 'product-skipped');
  const manualProblems = kindByRepo(problems, ...MANUAL_KINDS);
  assert.deepEqual(skipped, []);
  const [p] = products;
  assert.deepEqual(manualProblems.flatMap((r) => r.problems), [
    'repository alpha, 9_Assets/manual/assembly.en.md: unreadable — not UTF-8 text; not published',
    'repository alpha, 9_Assets/manual/usage.en.md: unreadable — not UTF-8 text; not published',
  ]);
  // The engine: both files of Overview, each with its language, its Markdown and its images.
  assert.deepEqual(
    p.manual.tabs.map((t) => [t.id, t.files.map((f) => [f.lang, f.file])]),
    [
      ['overview', [['en', '9_Assets/manual/overview.en.md'], ['fr', '9_Assets/manual/overview.fr.md']]],
      ['setup', [['fr', '9_Assets/manual/setup.fr.md']]],
      ['usage', [['fr', '9_Assets/manual/usage.fr.md']]],
    ],
    'every file read, in every language; the unreadable ones left out',
  );
  assert.match(p.manual.tabs[0].files[1].markdown, /Aperçu en français/);
  assert.deepEqual(p.manual.tabs[0].files[1].images, [{ src: 'vue.png', target: '9_Assets/manual/vue.png' }]);
  assert.deepEqual(p.manual.images.map((i) => i.source), ['9_Assets/manual/vue.png'], 'the image of the French file delivered too');
  // The site: every file of a tab in the page, in the engine's order, each with its language — the
  // reader sees one, by the engine's mechanism of languages; the sheet changes nothing of it.
  const files = (q) => manualTabs(q).map((t) => [t.id, t.files.map((f) => [f.lang, f.file.replace('9_Assets/manual/', '')])]);
  assert.deepEqual(files(p), [
    ['overview', [['en', 'overview.en.md'], ['fr', 'overview.fr.md']]],
    ['setup', [['fr', 'setup.fr.md']]],
    ['usage', [['fr', 'usage.fr.md']]],
  ], 'en and fr written: both; fr alone (or en unreadable): fr');
  assert.deepEqual(files({ ...p, tagline: { fr: 'Une accroche.', en: 'An English tagline.' } }), files(p), 'a sheet writing English changes nothing of the manual');
  assert.deepEqual(manualTabs(p)[0].files.map((x) => x.markdown.trim()), ['English overview.', 'Aperçu en français. ![vue](vue.png)'], 'each text its file');
  assert.equal(tab(p, 'overview', 'en').file, '9_Assets/manual/overview.en.md');
  assert.equal(tab(p, 'setup', 'en').file, '9_Assets/manual/setup.fr.md', 'a tab without its .en.md: its .fr.md, to every reader');
  assert.deepEqual(manualImagesShown(p, tab(p, 'overview', 'fr')), ['9_Assets/manual/vue.png'], 'the image of the French file is shown');
  assert.deepEqual(manualImagesShown(p, tab(p, 'overview', 'en')), [], 'the English file has none');
  // The site reports nothing of a French file beside an English one.
  assert.deepEqual(problems.filter((x) => x.kind.startsWith('org-')), []);
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the Markdown: delivered as written by the engine, without its front matter; rendered by the site — raw HTML is text, a link to the repository goes to GitHub, one to a manual file to its tab, an absolute link is unchanged; an H1 is rendered, and reported by the site', async () => {
  const overview = md(
    [
      '# Big title',
      '',
      'Some <b>bold</b> and <script>alert(1)</script>.',
      '',
      '<div class="x">block</div>',
      '',
      '[schematics](../../1_Board/Gizmo-v1.0_1-Schematics.pdf) · [root file](/LICENSE) · [beside](notes/a%20b.txt#part)',
      '[usage](usage.en.md) · [usage fr](./usage.fr.md#x) · [assembly](assembly.en.md) · [out](../../../../x)',
      '[site](https://example.com/a?b=c#d) · [mail](mailto:a@b.c) · [here](#setup) · [proto](//example.org/x)',
    ].join('\n'),
  );
  const sim = makeSim({
    alpha: repo({
      '9_Assets/manual/overview.en.md': overview,
      '9_Assets/manual/usage.en.md': '---\ntitle: no blank line after\n---\n## Usage\n',
    }),
  });
  const { products, problems } = await read(simulatorBackend(sim, { org }));
  const manualProblems = kindByRepo(problems, ...MANUAL_KINDS);
  const [p] = products;
  // The engine: the text as written, without its front matter; no HTML.
  assert.equal(tab(p, 'overview').markdown, overview.slice(overview.indexOf('---\n\n') + 4), 'the Markdown as written, without its front matter');
  assert.equal(tab(p, 'usage').markdown, '## Usage\n', 'no front matter, even right before the text');
  assert.ok(filesOf(p).every((t) => !('html' in t)), 'the engine renders no HTML');
  // The site: the rules of zUrp Astronomics.
  const html = rendered(p, 'overview');
  assert.doesNotMatch(html, /Date: 2026|Status: test/, 'no front matter');
  assert.doesNotMatch(rendered(p, 'usage'), /title: no blank line|<hr/, 'no front matter, even right before the text');
  assert.match(rendered(p, 'usage'), /^<h2 id="usage\.en\.usage">Usage<\/h2>/);
  assert.match(html, /<h1 id="overview\.en\.big-title">Big title<\/h1>/, 'the H1 is rendered as written');
  assert.match(html, /Some &lt;b&gt;bold&lt;\/b&gt; and &lt;script&gt;alert\(1\)&lt;\/script&gt;\./, 'raw inline HTML is text');
  assert.match(html, /&lt;div class=&quot;x&quot;&gt;block&lt;\/div&gt;/, 'a raw HTML block is text');
  assert.doesNotMatch(html, /<b>|<script|<div/);
  const repoUrl = 'https://github.com/zUrp-Astronomics/alpha';
  assert.ok(html.includes(`href="${repoUrl}/blob/HEAD/1_Board/Gizmo-v1.0_1-Schematics.pdf"`), 'relative to the .md, on GitHub');
  assert.ok(html.includes(`href="${repoUrl}/blob/HEAD/LICENSE"`), 'a leading / is the repository root');
  assert.ok(html.includes(`href="${repoUrl}/blob/HEAD/9_Assets/manual/notes/a%20b.txt#part"`), 'decoded, re-encoded, fragment kept');
  assert.ok(html.includes('href="#usage">usage<') && html.includes('href="#usage">usage fr<'), 'a manual file → its tab');
  assert.ok(html.includes(`href="${repoUrl}/blob/HEAD/9_Assets/manual/assembly.en.md"`), 'a manual file whose tab is not on the page → the file on GitHub');
  assert.ok(html.includes(`href="${repoUrl}">out<`), 'out of the repository → the repository');
  for (const href of ['https://example.com/a?b=c#d', 'mailto:a@b.c', '#setup', '//example.org/x']) assert.ok(html.includes(`href="${href}"`), `${href} unchanged`);

  const report = catalogReport({ read: 'test', products, problems });
  assert.deepEqual(
    report.warnings,
    ['notice of the organisation — repository alpha, 9_Assets/manual/overview.en.md: a level-1 heading (# Big title) — the sections of a manual start at ##; rendered as written',
      'notice of the organisation — repository alpha, 9_Assets/manual/overview.en.md: a link to "#x" of 9_Assets/manual/usage.fr.md: no section of that file has this anchor, nor does the page — the link leads to no section',
      'notice of the organisation — repository alpha, 9_Assets/manual/overview.en.md: a link to "#setup": no section of this file has this anchor, nor does the page — the link leads to no section'],
    'the norm of the site, reported by its interpretation; the links to a section: usage.fr.md is not written, the product has no Setup tab',
  );
});

// 4 -------------------------------------------------------------------------------------------------
test('4. the images: relative to the .md, under 9_Assets/, PNG / JPEG / WebP / AVIF, delivered in their original bytes — a heavy one too — and shown in the site\'s variants; absent, outside 9_Assets/, of another format or undecodable: not delivered, not shown, reported, the product published', async () => {
  assert.ok(HEAVY.length > 600 * 1024, `the source image weighs ${HEAVY.length} bytes, over 600 KB`);
  const body = [
    '![heavy](images/heavy.png)',
    '![again](./images/heavy.png)',
    '![small](../small.jpg)',
    '![missing](images/missing.png)',
    '![outside](../../1_Board/view.png)',
    '![remote](https://example.com/x.png)',
    '![svg](images/logo.svg)',
    '![broken](images/broken.webp)',
  ].join('\n\n');
  const sim = makeSim({
    alpha: repo({
      '9_Assets/manual/assembly.en.md': md(body),
      '9_Assets/manual/images/heavy.png': HEAVY,
      '9_Assets/small.jpg': SMALL,
      '9_Assets/manual/images/logo.svg': '<svg/>',
      '9_Assets/manual/images/broken.webp': 'not an image',
      '1_Board/view.png': PNG,
    }),
  });
  const { reads, backend } = spied(sim);
  const { products, problems: all } = await read(backend);
  const skipped = kindByRepo(all, 'product-skipped');
  const manualProblems = kindByRepo(all, ...MANUAL_KINDS);
  assert.deepEqual(skipped, []);
  const [p] = products;
  assert.ok(!reads.some((r) => r.includes('1_Board')), 'nothing outside 9_Assets/ is read');
  // The engine: each image delivered once, in its original bytes, named after their SHA-256.
  assert.deepEqual(
    p.manual.images.map((i) => [i.source, i.file, i.size, i.sha256, i.width, i.height]),
    [
      ['9_Assets/manual/images/heavy.png', `${sha(HEAVY)}.png`, HEAVY.length, sha(HEAVY), 1100, 800],
      ['9_Assets/small.jpg', `${sha(SMALL)}.jpg`, SMALL.length, sha(SMALL), 40, 30],
    ],
    'the heavy image (shown twice, delivered once, never re-encoded) and the small one, as read',
  );
  assert.deepEqual([...p.manualFiles.keys()], p.manual.images.map((i) => i.file));
  assert.ok(p.manualFiles.get(`${sha(HEAVY)}.png`).equals(HEAVY) && p.manualFiles.get(`${sha(SMALL)}.jpg`).equals(SMALL), 'the original bytes');
  assert.deepEqual(
    tab(p, 'assembly').images.map((r) => r.src),
    ['images/heavy.png', './images/heavy.png', '../small.jpg', 'images/missing.png', '../../1_Board/view.png', 'https://example.com/x.png', 'images/logo.svg', 'images/broken.webp'],
    'every image the text shows, as written, for the site',
  );
  // The site: the images delivered in its variants (WebP, at most MANUAL_IMAGE_WIDTH, never
  // enlarged), the others not shown, no paragraph left empty.
  const heavy = p.manual.images[0];
  assert.deepEqual(manualImageOptions(heavy), { format: 'webp', quality: 80, width: 1100 }, 'never enlarged');
  assert.equal(manualImageOptions({ width: 4000 }).width, MANUAL_IMAGE_WIDTH);
  assert.equal(MANUAL_IMAGE_WIDTH, 1600, 'the width § 7 of the guide promises');
  assert.deepEqual(manualImagesShown(p, tab(p, 'assembly')), ['9_Assets/manual/images/heavy.png', '9_Assets/small.jpg'], 'the variants the page produces');
  const variant = variantsOf(p).get(heavy.source);
  const html = rendered(p, 'assembly');
  assert.equal((html.match(/<img /g) ?? []).length, 3, 'heavy twice, small once — and none of the others');
  assert.ok(html.includes(`<p><img src="${variant.src}" alt="heavy" width="${variant.width}" height="${variant.height}" loading="lazy" decoding="async"></p>`));
  for (const gone of ['missing', 'outside', 'remote', 'svg', 'broken']) assert.ok(!html.includes(`alt="${gone}"`), `${gone} not shown`);
  assert.doesNotMatch(html, /<p>\s*<\/p>/, 'no empty paragraph where an image was left out');
  // An image the site meets that the engine neither delivered nor reported fails the build, named:
  // never shown and never reported, it would be lost in silence.
  const blind = (drop) => ({ ...p, manual: { ...p.manual, tabs: p.manual.tabs.map((t) => ({ ...t, files: t.files.map((f) => ({ ...f, images: f.images.filter((r) => r.src !== drop) })) })) } });
  for (const drop of ['images/missing.png', 'https://example.com/x.png', '../../1_Board/view.png', '../small.jpg']) {
    const product = blind(drop);
    assert.throws(
      () => renderManualText(product, tab(product, 'assembly'), { variants: variantsOf(p) }),
      (e) => e.message.startsWith(`manual of repository alpha, 9_Assets/manual/assembly.en.md: image ${JSON.stringify(drop)} is in the text, but the engine read it neither as delivered nor as reported`),
      drop,
    );
    assert.throws(() => manualImagesShown(product, tab(product, 'assembly')), /the engine read it neither/, `${drop}: before any variant is produced`);
  }
  assert.throws(() => renderManualText(p, tab(p, 'assembly'), { variants: new Map() }), /no variant of the image 9_Assets\/manual\/images\/heavy\.png/);
  const problems = manualProblems.flatMap((r) => r.problems);
  const at = 'repository alpha, 9_Assets/manual/assembly.en.md: image';
  const expected = [
    `${at} "images/missing.png" (9_Assets/manual/images/missing.png) does not exist in the repository — not shown`,
    `${at} "../../1_Board/view.png" is not under 9_Assets/ of the repository — not shown`,
    `${at} "https://example.com/x.png" is not under 9_Assets/ of the repository — not shown`,
    `${at} "images/logo.svg" (9_Assets/manual/images/logo.svg) is not a PNG, JPEG, WebP or AVIF file — not shown`,
  ];
  assert.deepEqual(problems.slice(0, 4), expected, 'one problem per image left out, in the order of the file');
  assert.match(problems[4], /^repository alpha, 9_Assets\/manual\/assembly\.en\.md: image "images\/broken\.webp" \(9_Assets\/manual\/images\/broken\.webp\) (does not decode|is not a PNG).* — not shown$/);
  assert.equal(problems.length, 5);
});

// 4b ------------------------------------------------------------------------------------------------
test('4b. a link that held nothing but images left out goes with them, their emphasis too, and the paragraph left empty; a link that has a text or an image shown stays, and so does one the member wrote empty', async () => {
  const cases = {
    alone: ['[![view](absent.png)](https://example.org/a)', ''],
    several: ['[![view](absent.png) ![view](gone.png)\n![view](absent.png)](https://example.org/a)', ''],
    'emphasis in the link': ['[**![view](absent.png)** *![view](gone.png)*](https://example.org/a)', ''],
    'the link in emphasis': ['***[![view](absent.png)](https://example.org/a)***', ''],
    'two links': ['[![view](absent.png)](https://example.org/a) [![view](gone.png)](https://example.org/b)', ''],
    'an image in emphasis, no link': ['**![view](absent.png)**', ''],
    'beside a text': ['Before [![view](absent.png)](https://example.org/a) after.', '<p>Before  after.</p>'],
    'a text in the link': ['[![view](absent.png) The view](https://example.org/a)', '<p><a href="https://example.org/a"> The view</a></p>'],
    'code in the link': ['[![view](absent.png)`x`](https://example.org/a)', '<p><a href="https://example.org/a"><code>x</code></a></p>'],
    'an image shown in the link': ['[![view](absent.png)![small](../small.jpg)](https://example.org/a)', /^<p><a href="https:\/\/example\.org\/a"><img [^>]*alt="small"[^>]*><\/a><\/p>$/],
    'written empty': ['[](https://example.org/a)', '<p><a href="https://example.org/a"></a></p>'],
    'written empty, beside an image left out': ['[](https://example.org/a)![view](absent.png)', '<p><a href="https://example.org/a"></a></p>'],
  };
  const texts = Object.values(cases).map(([text]) => text);
  const sim = makeSim({ alpha: repo({ '9_Assets/manual/assembly.en.md': md(texts.join('\n\n---\n\n')), '9_Assets/small.jpg': SMALL }) });
  const { products: [p], problems } = await read(simulatorBackend(sim, { org }));
  const parts = rendered(p, 'assembly').split('<hr>').map((x) => x.trim());
  assert.equal(parts.length, texts.length);
  Object.entries(cases).forEach(([name, [, want]], i) => (want instanceof RegExp ? assert.match(parts[i], want, name) : assert.equal(parts[i], want, name)));
  assert.equal(kindByRepo(problems, ...MANUAL_KINDS)[0].problems.length, texts.join().match(/absent\.png|gone\.png/g).length, 'each image left out reported, as before');
});

// 4c ------------------------------------------------------------------------------------------------
test('4c. a block of code and a table, which scroll sideways when they are too wide: each a stop of the keyboard, a group named for screen readers in the reader\'s language, French and English, nothing more to see; the guard of the pages reads the text to its end, and the images after them', async () => {
  const text = [
    'Before.',
    '```sh\nmake <all> && echo "a long line"\n```',
    '    indented code',
    '| Pin | Signal |\n| --- | --- |\n| 1 | `GND` |',
    '- in a list\n\n  ```\n  x\n  ```',
    'After.',
    '![small](../small.jpg)',
    'The end.',
  ].join('\n\n');
  const sim = makeSim({ alpha: repo({ '9_Assets/manual/overview.fr.md': md(text), '9_Assets/small.jpg': SMALL }) });
  const { products: [p] } = await read(simulatorBackend(sim, { org }));
  const html = rendered(p, 'overview');
  const { document: doc } = new JSDOM(html).window;
  const NAMES = { PRE: { en: 'Code block', fr: 'Bloc de code' }, FIGURE: { en: 'Table', fr: 'Tableau' } };
  const frames = [...doc.querySelectorAll('pre, table')].map((el) => (el.tagName === 'TABLE' ? el.parentElement : el));
  assert.deepEqual(frames.map((el) => el.tagName), ['PRE', 'PRE', 'FIGURE', 'PRE']);
  assert.deepEqual([...doc.querySelectorAll('[tabindex]')], frames, 'nothing else is made a stop');
  for (const el of frames) {
    const name = NAMES[el.tagName];
    assert.deepEqual(['tabindex', 'role', 'aria-label', 'lang'].map((a) => el.getAttribute(a)), ['0', 'group', name.en, 'en'], 'without JavaScript, the site\'s default language');
    assert.deepEqual(JSON.parse(el.getAttribute('data-lang-attrs')), { 'aria-label': name, lang: { en: 'en', fr: 'fr' } }, 'the reader\'s, by the mechanism of languages');
    assert.equal(el.children.length, 1);
    assert.equal(el.firstElementChild.lang, 'fr', 'what it holds, in the language of its file');
  }
  assert.equal(doc.querySelector('pre code').className, 'language-sh');
  // Nothing more to see: the words, and the elements but for the frame of the table, are the Markdown's.
  const plain = new JSDOM(manualWords(text)).window.document;
  const words = (d) => d.body.textContent.replace(/\s+/g, ' ').trim();
  assert.equal(words(doc), words(plain));
  assert.deepEqual([...doc.body.querySelectorAll(':not(figure)')].map((el) => el.tagName), [...plain.body.querySelectorAll('*')].map((el) => el.tagName));

  // The guard of dist/ on a page that shows it: its words to the last, its image, which it judges.
  const distDir = mkdtempSync(join(tmpdir(), 'zurp-dist-'));
  try {
    mkdirSync(join(distDir, '_astro'));
    const [{ src }] = variantsOf(p).values();
    writeFileSync(join(distDir, src), 'a variant');
    writeFileSync(join(distDir, '_astro', 'v.png'), 'no variant');
    const styles = 'html:not([data-lang-shown]) .manual-tabs{display:none}html:not([data-lang-shown]) .manual-panel,html:not([data-lang-shown]) .manual-title{display:block}';
    const page = (inner) =>
      `<style>${styles}</style><div data-manual><div class="manual-tabs" role="tablist" ${labelOf(p.name)}><button type="button" role="tab" id="tab-overview" aria-controls="overview" aria-selected="true" tabindex="0">${titleOf('overview')}</button></div>` +
      `<div class="manual-panel" role="tabpanel" id="overview" aria-labelledby="tab-overview" tabindex="0"><h2 class="manual-title" data-manual-title>${titleOf('overview')}</h2>${textsOf(['fr', inner])}</div></div>`;
    const problemsOf = (inner) => manualPageProblems(page(inner), p, { texts: TEXTS, distDir });
    assert.deepEqual(problemsOf(html), []);
    assert.match(problemsOf(html.replace('The end.', 'Another end.')).join('\n'), /does not say what its file says/, 'the text after the frames is read');
    assert.match(problemsOf(html.replace(src, '/_astro/v.png')).join('\n'), /"\/_astro\/v\.png", is not a WebP variant of the site/, 'the image after the frames is judged');
  } finally {
    rmSync(distDir, { recursive: true, force: true });
  }
});

// 5 -------------------------------------------------------------------------------------------------
test('5. the tabs of a page: every file of a tab, in every language, in the order Overview, Assembly, Setup, Usage; a Setup tab whenever there is something to install, holding the Install block; none without a file shown', async () => {
  const install = { tag: 'v1', publishedAt: '2026-10-01T00:00:00Z', esp: null, downloads: [], bench: null };
  /** A manual as the engine delivers it: `files`, each `<id>.<lang>`, grouped by tab in their order. */
  const m = (...files) => {
    const tabs = [];
    for (const name of files) {
      const [id, lang] = name.split('.');
      const file = { lang, file: `9_Assets/manual/${id}.${lang}.md`, markdown: `## ${id} ${lang}`, images: [] };
      const at = tabs.find((x) => x.id === id);
      if (at) at.files.push(file);
      else tabs.push({ id, files: [file] });
    }
    return { tabs, images: [] };
  };
  assert.equal(manualTabs({ manual: null, install }), null, 'no manual: no tabs, the Install block in its place');
  assert.equal(manualTabs({ manual: { tabs: [], images: [] }, install }), null);
  /** Each tab: its id, its files' languages, whether the Install block is in it. */
  const shown = (product, order) => manualTabs(product, order).map((x) => [x.id, x.files.map((f) => f.lang), x.install]);
  assert.deepEqual(shown({ manual: m('usage.en', 'overview.fr'), install: null }), [
    ['overview', ['fr'], false],
    ['usage', ['en'], false],
  ]);
  // Every language of a tab, in the engine's order, whatever the sheet writes: the reader sees one
  // (the engine's mechanism of languages); a tab in a language other than French or English too.
  for (const files of [['overview.fr', 'overview.en'], ['overview.en', 'overview.fr']]) {
    const manual = m(...files, 'usage.fr', 'usage.es');
    assert.deepEqual(manualTabs({ manual, install: null }).map((x) => [x.id, x.files.map((f) => f.markdown)]), [
      ['overview', files.map((f) => `## ${f.replace('.', ' ')}`)],
      ['usage', ['## usage fr', '## usage es']],
    ], `${files}: every file, in its order`);
    assert.deepEqual(shown({ manual, install: null, description: { en: ['An English description.'] } }), shown({ manual, install: null }), `${files}: the sheet changes nothing`);
  }
  assert.deepEqual(shown({ manual: m('overview.es', 'usage.de', 'setup.pt-BR'), install }), [
    ['overview', ['es'], false],
    ['setup', ['pt-BR'], true],
    ['usage', ['de'], false],
  ], 'a manual in other languages: shown, each tab in its language');
  assert.deepEqual(manualFilesShown(m('overview.es', 'overview.fr'), 'overview').map((f) => [f.id, f.lang]), [['overview', 'es'], ['overview', 'fr']]);
  assert.deepEqual(manualFilesShown(m('overview.es'), 'usage'), []);
  assert.deepEqual(manualTabs({ manual: m('usage.en', 'overview.en'), install }).map((x) => [x.id, x.files.map((f) => [f.lang, f.file, f.markdown]), x.install]), [
    ['overview', [['en', '9_Assets/manual/overview.en.md', '## overview en']], false],
    ['setup', [], true],
    ['usage', [['en', '9_Assets/manual/usage.en.md', '## usage en']], false],
  ], 'a manual without setup and an install: a Setup tab with the Install block only');
  assert.deepEqual(manualTabs({ manual: m('setup.fr', 'assembly.en'), install }).map((x) => [x.id, x.install]), [
    ['assembly', false],
    ['setup', true],
  ]);
  const texts = manualTexts(siteContent(ROOT));
  assert.deepEqual(texts.tabs, { overview: 'La bête', assembly: 'Assemblage', setup: 'Installation', usage: 'Utilisation' }, 'the titles are the site’s (content/site.yml)');
  assert.deepEqual(Object.keys(texts.tabs), TABS, 'in the order of the vocabulary');
  assert.throws(() => manualTexts({ product: { manual: { label: 'x', tabs: { overview: 'O' } } } }), /`product\.manual\.tabs` must be a non-empty list/, 'the map of ticket #111 is not a vocabulary');
  assert.throws(() => manualTexts({ product: { manual: { label: 'x', tabs: [{ id: 'setup', holds: 'h' }] } } }), /`product\.manual\.tabs\[0\]\.title` missing/);
  // The order is the vocabulary's: given another one, the tabs follow it.
  assert.deepEqual(manualTabs({ manual: m('usage.en', 'overview.en'), install }, ['usage', 'setup', 'overview']).map((x) => x.id), ['usage', 'setup', 'overview']);
});

// 6 -------------------------------------------------------------------------------------------------
test('6. the report, through the real chain (readAndSnapshot, loadBuiltCatalog, catalogReport): per product the tabs the engine read and their languages — not the page —, each manual problem a warning of its own naming the repository and the file, no file left out for its language; the original image bytes beside the snapshot, never in it', async () => {
  const sim = makeSim(
    {
      echo: repo({
        '9_Assets/manual/overview.en.md': md('# Title\n\n![x](gone.png)\n\n![y](img.jpg)'),
        '9_Assets/manual/usage.fr.md': md('## Utilisation'),
        '9_Assets/manual/img.jpg': SMALL,
      }),
      foxtrot: repo({ '9_Assets/manual/usage.en.md': md('## Usage'), '9_Assets/manual/usage.fr.md': md('## Utilisation') }),
      golf: repo(),
      hotel: repo({ '9_Assets/manual/overview.es.md': md('## Visión general') }),
    },
    { foxtrot: [{ ...rel('v1', '2026-09-01T00:00:00Z'), files: { 'gizmo_1.0.0_stm32f411.hex': 'hex' } }] },
  );
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' }, config, backend: simulatorBackend(sim, { org }) });
  const snapshotFile = join(root, '.zurp-catalog', 'remote.json');
  const report = catalogReport(await loadBuiltCatalog({ snapshotFile, root, config }));
  const line = (slug) => report.lines.find((l) => l.startsWith(`  ${slug} `));
  assert.match(line('echo'), /  manual overview en, usage fr  no release artifact$/);
  // What the engine read: both languages of Usage, and no Setup tab — the Install block is the page's.
  assert.match(line('foxtrot'), /  manual usage en\/fr  artifacts v1: published gizmo_1\.0\.0_stm32f411\.hex$/, 'the artifacts end the line, after the manual');
  assert.match(line('golf'), /  no manual  no release artifact$/);
  // A file in a language other than French or English: shown like any other (the mechanism of languages), nothing left out.
  assert.match(line('hotel'), /  manual overview es  no release artifact$/);
  assert.match(report.lines[0], / 3 with a manual, 1 manual problem\(s\), 1 with release artifacts, 1 publishing some/);
  assert.match(report.lines[0], / 0 part\(s\) left out /);
  assert.deepEqual(report.warnings, [
    'notice of the organisation — repository echo, 9_Assets/manual/overview.en.md: a level-1 heading (# Title) — the sections of a manual start at ##; rendered as written',
    'manual problem (product published) — repository echo, 9_Assets/manual/overview.en.md: image "gone.png" (9_Assets/manual/gone.png) does not exist in the repository — not shown',
  ]);
  assert.match(report.markdown, /\| Product \| Slug \| Origin \| Source link \| Artifacts \| Manual \|/);
  assert.match(report.markdown, /\| `foxtrot` \| .* \| artifacts v1: published gizmo_1\.0\.0_stm32f411\.hex \| manual usage en\/fr \|/);
  assert.match(report.markdown, /\| `hotel` \| .* \| no release artifact \| manual overview es \|/);
  assert.match(report.markdown, /### Notices of the organisation\n\n- repository echo, 9_Assets\/manual\/overview\.en\.md: a level-1 heading/);
  assert.doesNotMatch(report.markdown, /install only|pageTabs/, 'no tab of the page in the report');

  const snapshot = JSON.parse(readFileSync(snapshotFile, 'utf8'));
  assert.equal(kindByRepo(snapshot.problems, ...MANUAL_KINDS).length, 1);
  const { problems: _, ...rest } = snapshot;
  const old = join(root, 'old.json');
  writeFileSync(old, JSON.stringify(rest));
  assert.throws(() => readSnapshot(old), /not a catalog snapshot .*problems.* — rebuild/);
  const echo = snapshot.products.find((p) => p.slug === 'echo');
  assert.equal(echo.manual.images.length, 1);
  assert.ok(!('manualFiles' in echo), 'no image bytes in the snapshot');
  const kept = readdirSync(join(root, '.zurp-catalog', 'manual'));
  assert.deepEqual(kept, [`${sha(SMALL)}.jpg`], 'the original bytes, named after their SHA-256, beside the snapshot');
  assert.equal(echo.manual.images[0].file, kept[0]);
  assert.ok(readFileSync(join(root, '.zurp-catalog', 'manual', kept[0])).equals(SMALL), 'byte for byte the repository’s');
  assert.equal(statSync(join(root, '.zurp-catalog', 'manual', kept[0])).size, echo.manual.images[0].size);
  rmSync(root, { recursive: true, force: true });
});

// 7 -------------------------------------------------------------------------------------------------
/**
 * The HTML of the simulator's demo manuals as the engine of contract 2 rendered it (main at 0e37918,
 * printed by a run of that engine on this simulator): what the page showed before the site rendered
 * its manuals. Its one image was served at BEFORE_IMAGE; the site's variant stands in its place.
 */
const BEFORE_IMAGE = '/basilisk/manual/390659d8b8f6b9f8.webp';
const BEFORE = {
  basilisk: {
    overview: "<p>Basilisk puts a Sony E lens on your astro camera and drives its focus and aperture from the warm\nroom. The glass bends to your will; the cold stays outside.</p>\n<p><img src=\"/basilisk/manual/390659d8b8f6b9f8.webp\" alt=\"Basilisk on the bench, under a green moon\" width=\"840\" height=\"560\" loading=\"lazy\" decoding=\"async\"></p>\n<h2>What is in the box</h2>\n<ul>\n<li>one adapter board, bare: you solder it, then check it (see <a href=\"#usage\">Usage</a>);</li>\n<li>the <a href=\"https://github.com/zUrp-Astronomics/basilisk/blob/HEAD/1_Board/Basilisk-v1.0b_1-Schematics.pdf\">schematics</a>, straight from the repository;</li>\n<li>a firmware, installed from the Setup tab.</li>\n</ul>\n<h2>Upstream</h2>\n<p>Based on the <a href=\"https://www.pinefeat.co.uk/\">Pinefeat</a> project. Raw HTML stays text here:\n&lt;b&gt;this is not bold&lt;/b&gt;.</p>\n",
    setup: "<h2>Avant d'installer</h2>\n<p>Branchez la carte en USB, puis installez le firmware avec le bouton ci-dessous. Ce texte n'existe\nqu'en français : la page l'affiche à la place de l'anglais, marqué <code>lang=&quot;fr&quot;</code>.</p>\n",
    usage: "<h1>Usage</h1>\n<p>This file opens with a level-1 heading: the catalog report flags it, and the page shows it as\nwritten.</p>\n<h2>Assembly check</h2>\n<p>Look at the board from above:</p>\n<p>Neither image above is shown: the first does not exist, the second is not under <code>9_Assets/</code>.</p>\n<h2>Focus</h2>\n<p>Back to the <a href=\"#overview\">Overview</a>, or on to the <a href=\"#setup\">Setup</a>.</p>\n",
  },
  cyclops: {
    overview: "<p>Cyclops has a manual without a Setup file. It has something to install all the same (an\n<code>.img.xz</code>), so its page has a Setup tab, holding only the Install block.</p>\n<h2>One eye</h2>\n<p>It sees everything, one star at a time.</p>\n",
    usage: "<h2>Power it</h2>\n<p>Write the image from the <a href=\"#setup\">Setup tab</a>, put the card in, power it.</p>\n",
  },
};

test('7. the simulator: Basilisk’s demo manual (an absent tab, a tab in .fr and .en, a tab in .fr only, an image over 600 KB shown by both files of its tab, a missing image, an H1), Cyclops’s without setup but with an install, Kraken’s overview in .fr and .en; Kaiju and Maelstrom without a manual', async () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'zurp-o-matic.yml'), join(root, 'zurp-o-matic.yml'));
  // The site's interpretation (`files.interpretation`), where the configuration names it: the real one.
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(SIM, join(root, 'catalog-simulator'), { recursive: true });
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' } });
  const catalog = await loadBuiltCatalog({ snapshotFile: join(root, '.zurp-catalog', 'remote.json'), root });
  // The products as the pages read them: with the site's interpretation (src/data/catalog.ts) — what it installs.
  const by = bySlug(catalog.products.map((p) => withInterpretation(p, (sha256) => readFileSync(artifactFile(root, sha256)))));
  assert.deepEqual(manualTabs(by.basilisk).map((t) => [t.id, t.files.map((x) => x.lang), t.install]), [
    ['overview', ['en', 'fr'], false],
    ['setup', ['fr'], true],
    ['usage', ['en'], false],
  ], 'no Assembly; Overview in .en and .fr, both in the page; Setup in .fr only, with the Install block; Usage in .en only');
  assert.deepEqual(langsOf(by.basilisk), [['api', ['en']], ['notes', ['en']], ['overview', ['en', 'fr']], ['setup', ['fr']], ['usage', ['en']]], 'the engine delivers every name, both files of Overview; the page shows both, and no API nor notes tab');
  assert.deepEqual(langsOf(by.kraken), [['overview', ['en', 'fr']]]);
  assert.deepEqual(manualTabs(by.kraken).map((t) => [t.id, t.files.map((x) => x.lang)]), [
    ['overview', ['en', 'fr']],
    ['assembly', []],
  ], 'Kraken: both files of its Overview, as Basilisk; its Assembly tab the block of the fabrication files only');
  // Its image, over 600 KB: delivered in its original bytes, identical to the repository's — once,
  // though both files of Overview show it: the page makes one variant of it.
  assert.deepEqual(by.basilisk.manual.images.map((i) => i.source), ['9_Assets/manual/images/basilisk-on-the-bench.png']);
  assert.deepEqual(manualTabs(by.basilisk)[0].files.map((x) => manualImagesShown(by.basilisk, x)), [['9_Assets/manual/images/basilisk-on-the-bench.png'], ['9_Assets/manual/images/basilisk-on-the-bench.png']]);
  const [image] = by.basilisk.manual.images;
  const original = readFileSync(join(SIM, 'repos', 'basilisk', image.source));
  assert.ok(original.length > 600 * 1024, `Basilisk’s image source weighs ${original.length} bytes, over 600 KB`);
  assert.deepEqual([image.source, image.file, image.size, image.sha256], ['9_Assets/manual/images/basilisk-on-the-bench.png', `${sha(original)}.png`, original.length, sha(original)]);
  assert.ok(readFileSync(join(root, '.zurp-catalog', 'manual', image.file)).equals(original), 'the bytes delivered are the repository’s');
  assert.deepEqual(readdirSync(join(root, '.zurp-catalog', 'manual')), [image.file], 'and nothing else');
  // Each tab's Markdown: its file as written, without its front matter.
  for (const p of [by.basilisk, by.cyclops]) {
    for (const t of filesOf(p)) {
      const written = readFileSync(join(SIM, 'repos', p.slug, t.file), 'utf8');
      assert.equal(t.markdown, written.slice(written.indexOf('\n---\n', 4) + 5), `${t.file}: as written`);
      assert.ok(!written.startsWith(t.markdown) && t.markdown.length < written.length && !t.markdown.includes('Status: '), `${t.file}: its front matter left out`);
    }
  }
  // The page shows the same texts as before the engine stopped rendering: the HTML its tabs had then
  // (BEFORE, rendered by the engine of contract 2 on this simulator), its image in the site's variant.
  const variant = variantsOf(by.basilisk).get(image.source);
  assert.deepEqual([variant.width, variant.height], [840, 560], 'the width of the image, as before: under 1600 px, never enlarged');
  for (const [slug, tabs] of Object.entries(BEFORE)) {
    assert.deepEqual(manualTabs(by[slug]).filter((t) => t.files.length).map((t) => t.id), Object.keys(tabs), `${slug}: the same tabs with a text`);
    for (const [id, html] of Object.entries(tabs)) {
      assert.equal(withoutIds(rendered(by[slug], id)), html.replace(BEFORE_IMAGE, variant.src), `${slug} ${id}: the same text, but for the id of its titles`);
    }
  }
  const warnings = kindByRepo(catalog.problems, ...MANUAL_KINDS).flatMap((r) => r.problems);
  // The H1 of usage.en.md: the site's norm, its notice; the engine reports none. api.en.md and
  // notes.en.md, names outside the vocabulary: delivered by the engine, the site's notices.
  assert.deepEqual(
    // (The notices of the manuals: Unicorn's of its release, a file of none of § 5, is test/fab.test.mjs's.)
    catalog.problems.filter((p) => p.kind === 'org-notice' && p.file?.startsWith('9_Assets/manual/')).map((p) => [p.repo, p.file, p.message]),
    [
      ['basilisk', '9_Assets/manual/api.en.md', notATab('basilisk', 'api.en.md')],
      ['basilisk', '9_Assets/manual/notes.en.md', notATab('basilisk', 'notes.en.md')],
      ['basilisk', '9_Assets/manual/usage.en.md', 'repository basilisk, 9_Assets/manual/usage.en.md: a level-1 heading (# Usage) — the sections of a manual start at ##; rendered as written'],
    ],
  );
  assert.ok(!warnings.some((w) => /level-1 heading/.test(w)), 'no H1 among the engine\'s problems');
  assert.ok(!catalog.problems.some((p) => p.kind === 'org-left-out' && p.file?.startsWith('9_Assets/manual/')), 'no file of the simulator left out for its language');
  assert.ok(warnings.some((w) => /^repository basilisk, 9_Assets\/manual\/usage\.en\.md: image "images\/missing-top-view\.png" .* does not exist/.test(w)));
  assert.ok(warnings.some((w) => /^repository basilisk, 9_Assets\/manual\/usage\.en\.md: image ".*" is not under 9_Assets\//.test(w)));
  // Ticket #119, through the real simulator: api.en.md, Overview.md and notes.en.md, outside the
  // vocabulary — one line of the report each, naming the repository and the file: Overview.md, not
  // named <name>.<lang>.md, the engine's; api.en.md and notes.en.md, delivered, the site's notices;
  // the image at the root of manual/ and the sub-folder drafts/ — nothing; none of them shown.
  assert.deepEqual(warnings.filter((w) => w.includes(': not a file of the manual')), [unknown('basilisk', 'Overview.md')], 'one problem of the engine per .md not named <name>.<lang>.md, and no other');
  const report = catalogReport(catalog);
  for (const [f, line] of [
    ['Overview.md', /^  manual problem \(product published\) — repository basilisk, .* not a file of the manual — .*; not published$/],
    ['api.en.md', /^  notice of the organisation — repository basilisk, 9_Assets\/manual\/api\.en\.md: "api" is no tab of the site .* — not shown$/],
    ['notes.en.md', /^  notice of the organisation — repository basilisk, 9_Assets\/manual\/notes\.en\.md: "notes" is no tab of the site .* — not shown$/],
  ]) {
    const lines = report.lines.filter((l) => l.includes(`9_Assets/manual/${f}:`));
    assert.equal(lines.length, 1, `${f}: one line of the report`);
    assert.match(lines[0], line, f);
    assert.doesNotMatch(lines[0], /§ 7|architect/, `${f}: no process of an organisation in the message`);
  }
  assert.ok(!report.lines.some((l) => /wiring-diagram|drafts/.test(l)), 'the image and the sub-folder are not reported');
  for (const f of ['api.en.md', 'Overview.md', 'notes.en.md', 'drafts/assembly.en.md']) {
    assert.ok(readFileSync(join(SIM, 'repos', 'basilisk', '9_Assets', 'manual', f), 'utf8').includes(UNPUBLISHED_MARKER), `${f} carries the marker of a file that must not be published`);
  }
  assert.ok(existsSync(join(SIM, 'repos', 'basilisk', '9_Assets', 'manual', 'wiring-diagram.png')));
  // What the site publishes of a manual is its tabs' HTML and their images: none of them is in it,
  // though the engine delivers api.en.md and notes.en.md.
  assert.ok(filesOf(by.basilisk).some((t) => t.markdown.includes(UNPUBLISHED_MARKER)), 'api.en.md and notes.en.md delivered by the engine');
  for (const t of manualTabs(by.basilisk)) {
    for (const x of t.files) {
      const html = renderManualText(by.basilisk, x, { variants: variantsOf(by.basilisk) });
      assert.ok(!x.markdown.includes(UNPUBLISHED_MARKER) && !html.includes(UNPUBLISHED_MARKER), `${x.file}: none of them shown`);
    }
  }
  assert.ok(!by.basilisk.manual.images.some((i) => /wiring-diagram/.test(i.source)), 'the image no file shows is not delivered');
  assert.ok(by.basilisk.install, 'Basilisk installs something');
  assert.deepEqual(manualTabs(by.cyclops).map((t) => [t.id, t.files.map((x) => x.lang), t.install]), [
    ['overview', ['en'], false],
    ['setup', [], true],
    ['usage', ['en'], false],
  ], 'a Setup tab with the Install block only');
  assert.ok(by.cyclops.install);
  for (const slug of ['kaiju', 'maelstrom']) assert.equal(by[slug].manual, null, `${slug}: no manual, its page unchanged`);
  assert.ok(by.maelstrom.install, 'Maelstrom: no manual, something to install');
  rmSync(root, { recursive: true, force: true });
});

// 8 -------------------------------------------------------------------------------------------------
/** The site's texts in each of its languages (src/lib/languages.mjs): what the guard of the pages compares. */
const TEXTS = siteTexts(ROOT);
const attr = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
/** A text of the site as Lang.astro writes it: the group of the mechanism, English then French, the English shown without JavaScript. */
const versions = (fr, en) => (fr === en ? fr : `<span data-lang-group="en fr"><span lang="en">${en}</span><span lang="fr" data-lang-off>${fr}</span></span>`);
/** The title of tab `id`, in both languages. */
const titleOf = (id) => versions(TEXTS.fr.tabs[id], TEXTS.en.tabs[id]);
/** The tab list's name, as attributesOf writes it (`aria-label` in English, its languages in `data-lang-attrs`). */
const labelOf = (product) => {
  const [fr, en] = ['fr', 'en'].map((l) => fill(TEXTS[l].site.product.manual.label, { product }));
  return `aria-label="${attr(en)}" data-lang-attrs="${attr(JSON.stringify({ 'aria-label': { en, fr } }))}"`;
};
/** The texts of a panel: one group of the mechanism, one text per file, all but the one shown without JavaScript `data-lang-off`. */
const textsOf = (...files) => {
  const langs = files.map(([lang]) => lang);
  const shown = langs.includes('en') ? 'en' : langs[0];
  return `<div class="manual-texts" data-lang-group="${langs.join(' ')}">${files.map(([lang, html]) => `<div class="manual-text" lang="${lang}"${lang === shown ? '' : ' data-lang-off'} data-manual-text>${html}</div>`).join('')}</div>`;
};

test('8. the guard of the pages (scripts/lib/check-manual.mjs): tabs as the catalog says, titled in every language of the site, the #install block in Setup, the texts in their language, their images the site\'s WebP variants, never an original in dist/; nothing of a manual without one', () => {
  const texts = TEXTS;
  const distDir = mkdtempSync(join(tmpdir(), 'zurp-dist-'));
  const original = Buffer.from('the original bytes');
  const image = { source: '9_Assets/manual/a.png', file: `${sha(original)}.png`, size: original.length, sha256: sha(original), width: 2400, height: 1200 };
  mkdirSync(join(distDir, '_astro'), { recursive: true });
  writeFileSync(join(distDir, '_astro', 'v.webp'), 'a variant');
  writeFileSync(join(distDir, '_astro', 'v.png'), 'a variant');
  const install = { tag: 'v1', publishedAt: 'x', esp: null, downloads: [], bench: null };
  const product = {
    slug: 'gizmo',
    name: 'Gizmo',
    install,
    manual: { tabs: [{ id: 'overview', files: [{ lang: 'en', file: 'o', markdown: '', images: [] }] }, { id: 'usage', files: [{ lang: 'fr', file: 'u', markdown: 'x', images: [] }] }], images: [image] },
  };
  const tabBtn = (id, i) => `<button type="button" class="manual-tab" role="tab" id="tab-${id}" aria-controls="${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${id}">${titleOf(id)}</button>`;
  const panel = (id, i, inner) => `<div class="manual-panel" role="tabpanel" id="${id}" aria-labelledby="tab-${id}" tabindex="0"${i ? ' hidden' : ''} data-tab-panel="${id}"><h2 class="manual-title" data-manual-title>${titleOf(id)}</h2>${inner}</div>`;
  // What shows the manual without JavaScript (ManualTabs.astro), as the build writes it.
  const bare = 'html:not([data-lang-shown]) ';
  const styles = `.manual-title{display:none}${bare}.manual-tabs{display:none}${bare}.manual-panel,${bare}.manual-title{display:block}`;
  const installBlock = '<section class="install" id="install" data-install><h2>Installer</h2></section>';
  const img = '<img src="/_astro/v.webp" alt="a" width="1600" height="800" loading="lazy" decoding="async">';
  const page = (setupInner = installBlock, after = '') =>
    `<style>${styles}</style><main><section class="lead"></section><div class="manual" data-manual><div class="manual-tabs" role="tablist" ${labelOf('Gizmo')}>${['overview', 'setup', 'usage'].map(tabBtn).join('')}</div>` +
    panel('overview', 0, textsOf(['en', `<p>${img}</p>`])) +
    panel('setup', 1, setupInner) +
    panel('usage', 2, textsOf(['fr', '<p>x</p>'])) +
    `</div>${after}<section class="repo"></section></main>`;
  assert.deepEqual(manualPageProblems(page(), product, { texts, distDir }), []);
  assert.match(manualPageProblems(page('', installBlock), product, { texts, distDir }).join('\n'), /the #install block is not in the Setup tab/);
  // Without JavaScript, every panel in reach, under its title, and no dead tab.
  const problemsOf = (html) => manualPageProblems(html, product, { texts, distDir }).map((p) => p.replace('dist/gizmo/index.html: ', ''));
  const outOfReach = (...ids) => ids.map((id) => `the ${id} panel is out of reach without JavaScript: no style of the page shows it (html:not([data-lang-shown]))`);
  const withStyles = (css) => page().replace(styles, css);
  const before283 = withStyles('').replace(/<h2 class="manual-title".*?<\/h2>/g, '');
  assert.deepEqual(problemsOf(before283), [
    'the overview panel has 0 title(s) [data-manual-title], expected 1: without JavaScript nothing else says which tab it is',
    ...['setup', 'usage'].flatMap((id) => [...outOfReach(id), `the ${id} panel has 0 title(s) [data-manual-title], expected 1: without JavaScript nothing else says which tab it is`]),
    'the tabs are shown without JavaScript, where they do nothing',
  ], 'the page as it was before ticket #283');
  assert.deepEqual(problemsOf(withStyles(styles.replace(`${bare}.manual-panel,`, ''))), outOfReach('setup', 'usage'), '`hidden`, and no style against it');
  assert.deepEqual(problemsOf(withStyles(styles.replace(`${bare}.manual-panel,`, '') + `@media (width<720px){${bare}.manual-panel{display:block}}`)), outOfReach('setup', 'usage'), 'shown on phones only');
  assert.deepEqual(problemsOf(withStyles(`${styles}@media (width<720px){${bare}.manual-panel{display:none}}`)), outOfReach('overview', 'setup', 'usage'), 'hidden on phones');
  assert.deepEqual(problemsOf(withStyles(`${styles}${bare}.manual-panel[data-tab-panel=usage]{display:none}`)), outOfReach('usage'), 'one of them hidden');
  assert.deepEqual(problemsOf(withStyles(styles.replace(`,${bare}.manual-title`, ''))), ['overview', 'setup', 'usage'].map((id) => `the ${id} panel's title is not shown without JavaScript`));
  assert.deepEqual(problemsOf(withStyles(styles.replace(`${bare}.manual-tabs{display:none}`, ''))), ['the tabs are shown without JavaScript, where they do nothing']);
  assert.deepEqual(problemsOf(page().replace(`data-manual-title>${titleOf('setup')}`, `data-manual-title>${titleOf('usage')}`)), ['the setup panel\'s title: says "Usage" in en, expected "Setup"', 'the setup panel\'s title: says "Utilisation" in fr, expected "Installation"']);
  // The same styles in a stylesheet of dist/ the page loads.
  writeFileSync(join(distDir, '_astro', 'm.css'), styles);
  assert.deepEqual(problemsOf(page().replace(`<style>${styles}</style>`, '<link rel="stylesheet" href="/_astro/m.css">')), []);
  assert.deepEqual(problemsOf(page().replace(`<style>${styles}</style>`, '')).filter((p) => /out of reach/.test(p)), outOfReach('setup', 'usage'), 'a stylesheet the page does not load');
  assert.match(manualPageProblems(page().replace('class="manual-text" lang="fr"', 'class="manual-text" lang="en"'), product, { texts, distDir }).join('\n'), /the usage text \(u\)'s lang is "en", expected "fr"/);
  // The words of each text are its file's: a text missing, or saying another file's words, fails.
  assert.match(manualPageProblems(page().replace('<p>x</p>', '<p>y</p>'), product, { texts, distDir }).join('\n'), /the usage text \(u\) does not say what its file says: "y"/);
  assert.match(manualPageProblems(page().replace('<div class="manual-text" lang="fr" data-manual-text><p>x</p></div>', ''), product, { texts, distDir }).join('\n'), /the usage panel has 0 text\(s\), expected 1 \(u\)/);
  // Every file of a tab is in the page (the mechanism of languages): an English Usage beside the French
  // one wants both, in one group, the English shown without JavaScript, the French `data-lang-off`.
  const both = { ...product, manual: { ...product.manual, tabs: [product.manual.tabs[0], { id: 'usage', files: [{ lang: 'en', file: 'ue', markdown: 'y', images: [] }, ...product.manual.tabs[1].files] }] } };
  const twoTexts = (inner = textsOf(['en', '<p>y</p>'], ['fr', '<p>x</p>'])) => page().replace(textsOf(['fr', '<p>x</p>']), inner);
  assert.deepEqual(manualPageProblems(twoTexts(), both, { texts, distDir }), []);
  assert.match(manualPageProblems(page(), both, { texts, distDir }).join('\n'), /the usage panel's texts are not one group of the mechanism of languages \[data-lang-group="en fr"\] \("fr"\)/);
  assert.match(manualPageProblems(page(), both, { texts, distDir }).join('\n'), /the usage panel has 1 text\(s\), expected 2 \(ue, u\)/);
  assert.match(manualPageProblems(twoTexts().replace('class="manual-text" lang="fr" data-lang-off', 'class="manual-text" lang="fr"'), both, { texts, distDir }).join('\n'), /the usage text 2 \(u\) is shown without JavaScript, expected hidden \(the tab shows en\)/);
  assert.match(manualPageProblems(twoTexts().replace('<div class="manual-text" lang="en" data-manual-text><p>y</p>', '<div class="manual-text" lang="en" data-lang-off data-manual-text><p>y</p>'), both, { texts, distDir }).join('\n'), /the usage text 1 \(ue\) is hidden without JavaScript, expected shown/);
  assert.match(manualPageProblems(twoTexts().replace('<p>y</p>', '<p>x</p>'), both, { texts, distDir }).join('\n'), /the usage text 1 \(ue\) does not say what its file says: "x"/, 'the French words in the English text');
  assert.match(manualPageProblems(page().replace('<section class="lead"></section>', '<section class="description"></section>'), product, { texts, distDir }).join('\n'), /« About » section beside the La bête tab/);
  assert.match(manualPageProblems(page().replace('/_astro/v.webp', '/gizmo/manual/nope.webp'), product, { texts, distDir }).join('\n'), /is not a file of dist\//);
  assert.match(manualPageProblems(page().replace('/_astro/v.webp', '/_astro/v.png'), product, { texts, distDir }).join('\n'), /"\/_astro\/v\.png", is not a WebP variant of the site/);
  assert.match(manualPageProblems(page().replace('width="1600"', 'width="2400"'), product, { texts, distDir }).join('\n'), /is "2400" px wide, expected at most 1600/);
  // The titles, in every language of the site: the French and the English of content/.
  assert.match(manualPageProblems(page().replace('>Utilisation<', '>Utiliser<'), product, { texts, distDir }).join('\n'), /the usage tab's title: says "Utiliser" in fr, expected "Utilisation"/);
  assert.match(manualPageProblems(page().replace('>Usage<', '>Use<'), product, { texts, distDir }).join('\n'), /the usage tab's title: says "Use" in en, expected "Usage"/);
  assert.match(manualPageProblems(page().replace(titleOf('usage'), 'Utilisation'), product, { texts, distDir }).join('\n'), /the usage tab's title: not one group of the mechanism of languages/, 'the French title alone');
  assert.match(manualPageProblems(page().replace(/ data-lang-attrs="[^"]*"/, ''), product, { texts, distDir }).join('\n'), /the tab list's aria-label by language null/, 'the tab list named in English only');
  // The titles: each with the id of its section, and no id twice on the page.
  const titled = { ...product, manual: { ...product.manual, tabs: [product.manual.tabs[0], { id: 'usage', files: [{ lang: 'fr', file: 'u', markdown: '## Été', images: [] }] }] } };
  const withTitle = (id) => manualPageProblems(page().replace('<p>x</p>', `<h2${id}>Été</h2>`), titled, { texts, distDir }).map((x) => x.replace('dist/gizmo/index.html: ', ''));
  assert.deepEqual(withTitle(' id="usage.fr.été"'), []);
  assert.deepEqual(withTitle(''), ['the usage text (u)\'s titles have the ids [], expected ["usage.fr.été"]']);
  assert.deepEqual(withTitle(' id="install"'), ['the usage text (u)\'s titles have the ids ["install"], expected ["usage.fr.été"]', 'the id "install" is on several elements']);
  // The originals: never in dist/, byte for byte; no dist/<slug>/manual/ any more.
  const files = () => readdirSync(join(distDir, '_astro')).map((f) => ({ rel: `_astro/${f}`, abs: join(distDir, '_astro', f) }));
  assert.deepEqual(manualOriginalProblems(files(), product, distDir), []);
  writeFileSync(join(distDir, '_astro', 'a.png'), original);
  assert.deepEqual(manualOriginalProblems(files(), product, distDir), [
    'dist/_astro/a.png is the original of 9_Assets/manual/a.png (manual of gizmo), served as is: the site serves its own variants only',
  ]);
  writeFileSync(join(distDir, '_astro', 'a.png'), Buffer.from('the original byteZ'));
  assert.deepEqual(manualOriginalProblems(files(), product, distDir), [], 'the same size, other bytes: not the original');
  mkdirSync(join(distDir, 'gizmo', 'manual'), { recursive: true });
  assert.match(manualOriginalProblems(files(), product, distDir).join('\n'), /dist\/gizmo\/manual\/ exists/);
  // Without a manual: nothing of one, and « About » in its place.
  const plain = { slug: 'gizmo', install, manual: null };
  const before = '<main><section class="lead"></section><section class="description"></section>' + installBlock + '<section class="repo"></section></main>';
  assert.deepEqual(manualPageProblems(before, plain, { texts, distDir }), []);
  assert.match(manualPageProblems(page(), plain, { texts, distDir }).join('\n'), /manual block \[data-manual\]\(s\), the catalog holds no manual/);
  // Ticket #119: the marker of the simulator's files that must not be published, in no file of dist/.
  const page1 = join(distDir, 'gizmo', 'index.html');
  writeFileSync(page1, '<p>clean</p>');
  const listed = [{ rel: 'gizmo/index.html', abs: page1 }, { rel: '_astro/v.webp', abs: join(distDir, '_astro', 'v.webp') }];
  assert.deepEqual(unpublishedProblems(listed), []);
  writeFileSync(page1, `<p>${UNPUBLISHED_MARKER}</p>`);
  assert.deepEqual(unpublishedProblems(listed), [`dist/gizmo/index.html holds ${UNPUBLISHED_MARKER}: a file of a manual outside the vocabulary, or in a sub-folder of manual/, is published`]);
  rmSync(distDir, { recursive: true, force: true });
});

test('8c. scripts/check-dist.mjs on the dist/ the build wrote: it passes as built; a title of a tab without its English, a text of Basilisk\'s Overview missing or both shown without JavaScript, the mechanism of languages or its button gone, an attribute of the FR/EN button of ticket #154 fail it, the page named', { skip: !existsSync(join(ROOT, 'dist', 'basilisk', 'index.html')) && 'no dist/: run the build first' }, () => {
  const dist = join(ROOT, 'dist');
  const copy = mkdtempSync(join(tmpdir(), 'zurp-dist-'));
  try {
    cpSync(dist, copy, { recursive: true });
    const run = () => spawnSync(process.execPath, [join(ROOT, 'scripts', 'check-dist.mjs'), copy], { cwd: ROOT, encoding: 'utf8' });
    const whole = run();
    assert.equal(whole.status, 0, `the copy of dist/ passes as it is:\n${whole.stderr}`);
    assert.match(whole.stdout, /Languages: the mechanism on the home page \(en, fr\) and on 11 product page\(s\), each with its button of the languages/);
    const basilisk = join(copy, 'basilisk', 'index.html');
    const kaiju = join(copy, 'kaiju', 'index.html');
    const home = join(copy, 'index.html');
    const [b, k, h] = [readFileSync(basilisk, 'utf8'), readFileSync(kaiju, 'utf8'), readFileSync(home, 'utf8')];
    const fails = (file, html, message) => {
      writeFileSync(file, html);
      const r = run();
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, message);
    };
    fails(basilisk, b.replace(/<span lang="en"[^>]*>Setup<\/span>/, ''), /dist\/basilisk\/index\.html: the setup tab's title: no version in en/);
    // Overview's two texts, the English one shown without JavaScript, the French one `data-lang-off`.
    // Each block as Astro writes it, its scope attribute after its own (a text of the manual holds no <div>).
    const frBlock = /<div class="manual-text" lang="fr" data-lang-off[^>]*>[\s\S]*?<\/div>/;
    assert.match(b, frBlock, 'Basilisk\'s page holds the French text of Overview, hidden without JavaScript');
    fails(basilisk, b.replace(frBlock, ''), /dist\/basilisk\/index\.html: the overview panel has 1 text\(s\), expected 2/);
    fails(basilisk, b.replace(/(<div class="manual-text" lang="fr") data-lang-off/, '$1'), /dist\/basilisk\/index\.html: the overview text 2 \(9_Assets\/manual\/overview\.fr\.md\) is shown without JavaScript, expected hidden \(the tab shows en\)/);
    fails(basilisk, b.replace(/ data-lang-switch/, ''), /dist\/basilisk\/index\.html: 0 button\(s\) of the languages \[data-lang-switch\], expected 1/);
    fails(basilisk, b.replace(/<script>\(function \(win, cfg\)[\s\S]*?<\/script>/, '<script></script>'), /dist\/basilisk\/index\.html: 0 inline <script> of the mechanism of languages/);
    writeFileSync(basilisk, b);
    // The built page without what shows its manual without JavaScript: `hidden` alone, as before ticket #283.
    const styled = readdirSync(join(copy, '_astro')).map((f) => join(copy, '_astro', f)).filter((f) => f.endsWith('.css') && readFileSync(f, 'utf8').includes('.manual-panel'));
    const reach = /html:not\(\[data-lang-shown\]\) \.manual-[^{}]*\{[^}]*\}/g;
    const strip = (file) => {
      const css = readFileSync(file, 'utf8');
      writeFileSync(file, css.replace(reach, ''));
      return () => writeFileSync(file, css);
    };
    const back = [...styled, basilisk].map(strip);
    fails(basilisk, readFileSync(basilisk, 'utf8'), /dist\/basilisk\/index\.html: the setup panel is out of reach without JavaScript/);
    back.forEach((restore) => restore());
    fails(kaiju, k.replace('<p class="pitch"', '<p class="pitch" data-en="Hello"'), /dist\/kaiju\/index\.html: 1 element\(s\) carry an attribute of the FR\/EN button of ticket #154/);
    writeFileSync(kaiju, k);
    fails(home, h.replace(/(<div class="lang-switch lang-switch-full"[^>]*) role="group"/, '$1'), /dist\/index\.html: a button of the languages has role null, expected "group"/);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

test('9. the guard of the GitHub link (scripts/lib/check-manual.mjs, ticket #117): one link to the repository, « GitHub ↗ » in a new tab, on the row of the tabs beside the tab list — without a manual, alone under the pitch', () => {
  const texts = TEXTS;
  const product0 = texts.fr.site.product;
  const repo = 'https://github.com/zUrp-Astronomics/gizmo';
  const link = (attrs = '') => `<a class="repo-tab" href="${repo}" target="_blank" rel="noopener" data-repo-link${attrs}>${versions(product0.repoLink, texts.en.site.product.repoLink)} <span aria-hidden="true">${product0.newTabArrow}</span></a>`;
  const tab = '<button type="button" role="tab" id="tab-overview" aria-controls="overview" aria-selected="true" tabindex="0">La bête</button>';
  const withManual = (row = `<div role="tablist">${tab}</div>${link()}`) =>
    `<main><section class="lead"></section><div class="manual" data-manual><div class="z2-tabrow">${row}</div><div role="tabpanel" id="overview"></div></div></main>`;
  const product = { slug: 'gizmo', repo, manual: { tabs: [{ id: 'overview', files: [{ lang: 'en', file: 'o', markdown: '', images: [] }] }], images: [] } };
  assert.deepEqual(repoLinkProblems(withManual(), product, { texts }), []);
  assert.match(repoLinkProblems(withManual(`<div role="tablist">${tab}${link()}</div>`), product, { texts }).join('\n'), /not on the row of the tabs/);
  assert.match(repoLinkProblems(withManual().replace('</div></main>', `${link()}</div></main>`), product, { texts }).join('\n'), /2 GitHub link\(s\)/);
  assert.match(repoLinkProblems(withManual(`<div role="tablist">${tab}</div>${link(' role="tab"')}`), product, { texts }).join('\n'), /role="tab", it is a link/);
  assert.match(repoLinkProblems(withManual().replace(' target="_blank"', ''), product, { texts }).join('\n'), /does not open a new tab/);
  assert.match(repoLinkProblems(withManual().replace(product0.newTabArrow, '⟶'), product, { texts }).join('\n'), /says "GitHub ⟶"/);
  assert.match(repoLinkProblems(withManual().replace(`href="${repo}"`, 'href="https://github.com/x"'), product, { texts }).join('\n'), /the product's repository is/);
  // Without a manual: the same row, the link alone, under the pitch and before « About » / #install —
  // and the guard of a page without a manual still finds nothing of one on it.
  const plain = { slug: 'gizmo', repo, manual: null, install: null };
  const install = '<section class="install" id="install" data-install></section>';
  const page = (row = `<div class="z2-tabrow">${link()}</div>`) => `<main><section class="lead"></section>${row}<section class="description"></section>${install}</main>`;
  assert.deepEqual(repoLinkProblems(page(), plain, { texts }), []);
  assert.deepEqual(manualPageProblems(page(), plain, { texts, distDir: tmpdir() }), []);
  assert.match(repoLinkProblems(page('') + link(), plain, { texts }).join('\n'), /not under the pitch/);
  assert.match(repoLinkProblems(page(''), plain, { texts }).join('\n'), /0 GitHub link\(s\)/);
});

// 10 ------------------------------------------------------------------------------------------------
/**
 * A root holding content/ and zurp-o-matic.yml, with `edit` applied to the parsed content/site.yml and
 * `editConfig` to the parsed zurp-o-matic.yml (comments dropped: a test copy).
 */
function rootWithSite(edit, editConfig = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  const file = join(root, 'content', 'site.yml');
  const site = yaml.load(readFileSync(file, 'utf8'));
  edit(site);
  writeFileSync(file, yaml.dump(site));
  const engine = yaml.load(readFileSync(join(ROOT, 'zurp-o-matic.yml'), 'utf8'));
  editConfig(engine);
  writeFileSync(join(root, 'zurp-o-matic.yml'), yaml.dump(engine));
  // The site's interpretation (`files.interpretation`), where the configuration names it: the real one.
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  return root;
}

test('10. the vocabulary is data (ticket #119) — its ids in zurp-o-matic.yml for the README kit, its titles in content/site.yml: the four tabs of ticket #111 unchanged; a tab added or the order changed there is shown, ordered and titled with no code change', async () => {
  const { tabs } = manualContent(ROOT);
  assert.deepEqual(tabs.map((t) => [t.id, t.title]), [['overview', 'La bête'], ['assembly', 'Assemblage'], ['setup', 'Installation'], ['usage', 'Utilisation']], 'ids as before, the titles of the French site (ticket #125), the order as before');
  for (const t of tabs) assert.ok(t.holds.length > 0, `${t.id}: what it holds, for the guide`);
  assert.equal(manualContent(ROOT).aboutTab, 'overview', 'Overview replaces « About », as since ticket #111 — said by the vocabulary');
  assert.equal(manualTexts(siteContent(ROOT)).aboutTab, 'overview');

  const files = {
    '9_Assets/manual/overview.en.md': md('## Overview'),
    '9_Assets/manual/api.en.md': md('## API\n\nSee the [usage](usage.en.md).'),
    '9_Assets/manual/usage.en.md': md('## Usage'),
  };
  const sim = makeSim({ alpha: repo(files) });
  // The vocabulary of the site: api.en.md is delivered by the engine, shown nowhere, noticed by the site.
  const before = await read(simulatorBackend(sim, { org }));
  assert.deepEqual(before.products[0].manual.tabs.map((t) => t.id), ['api', 'overview', 'usage'], 'the engine delivers every name');
  assert.deepEqual(manualTabs(before.products[0]).map((t) => t.id), ['overview', 'usage'], 'the site shows its tabs');
  assert.deepEqual(kindByRepo(before.problems, ...MANUAL_KINDS), [], 'nothing reported by the engine');
  assert.deepEqual(kindByRepo(before.problems, 'org-notice').flatMap((r) => r.problems), [notATab('alpha', 'api.en.md')], 'the site\'s notice');

  // The agency adds `api` (between setup and usage) and moves usage first: an edit of the vocabulary
  // only — its ids in zurp-o-matic.yml (the README kit reads them), its title in site.yml (the site's).
  const reorder = (list, added) => {
    const usage = list.pop();
    list.push(added);
    list.unshift(usage);
  };
  const root = rootWithSite(
    (site) => reorder(site.product.manual.tabs, { id: 'api', title: 'API', holds: 'l’interface de programmation' }),
    (engine) => reorder(engine.vocabulary.manualTabs, 'api'),
  );
  const ids = manualTabIds(root);
  assert.deepEqual(ids, ['usage', 'overview', 'assembly', 'setup', 'api']);
  assert.deepEqual(readConfig(root).vocabulary.manualTabs, ids, 'the same vocabulary on both sides');
  const { snapshot } = await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' }, backend: simulatorBackend(sim, { org }) });
  const [p] = snapshot.products;
  assert.deepEqual(p.manual.tabs.map((t) => t.id), ['api', 'overview', 'usage'], 'the engine delivers the same names, in the order of their files');
  assert.deepEqual(kindByRepo(snapshot.problems, ...MANUAL_KINDS), [], 'nothing reported by the engine');
  assert.deepEqual(manualProblems(p, ids), [], 'nothing noticed by the site any more: api is a tab of its vocabulary');
  assert.ok(rendered(p, 'api', ids).includes('href="#usage"'), 'a link to a manual file goes to its tab');
  assert.deepEqual(manualTabs(p, ids).map((t) => t.id), ['usage', 'overview', 'api']);
  assert.equal(manualTexts(yaml.load(readFileSync(join(root, 'content', 'site.yml'), 'utf8'))).tabs.api, 'API', 'its title, from the vocabulary');
  rmSync(root, { recursive: true, force: true });
});

// 11 ------------------------------------------------------------------------------------------------
test('11. a malformed vocabulary is the site’s fault: it fails the build, naming the key — content/site.yml for the site, zurp-o-matic.yml for the engine', async () => {
  const site = (tabs, label = 'x') => ({ product: { manual: { label, tabs } } });
  const ok = (id) => ({ id, title: id.toUpperCase(), holds: 'h' });
  // Two tabs the code knows by name: setup (the Install block) and, since ticket #156, assembly (the
  // block of the fabrication files).
  assert.deepEqual(manualContentOf(site([ok('setup'), ok('assembly')])).tabs, [{ id: 'setup', title: 'SETUP', holds: 'h' }, { id: 'assembly', title: 'ASSEMBLY', holds: 'h' }], 'setup and assembly are enough');
  for (const [tabs, error] of [
    [[{ id: 'setup', holds: 'h' }, ok('usage')], /`product\.manual\.tabs\[0\]\.title` missing/],
    [[ok('setup'), { id: 'usage', title: '  ', holds: 'h' }], /`product\.manual\.tabs\[1\]\.title` missing/],
    [[ok('setup'), { id: 'usage', title: 'U' }], /`product\.manual\.tabs\[1\]\.holds` missing/],
    [[ok('setup'), ok('setup')], /`product\.manual\.tabs\[1\]\.id` "setup" is listed twice/],
    [[ok('setup'), ok('Usage')], /`product\.manual\.tabs\[1\]\.id` "Usage" is not an id/],
    [[ok('setup'), ok('a.b')], /is not an id/],
    [[ok('setup'), { title: 'T', holds: 'h' }], /`product\.manual\.tabs\[1\]\.id` null is not an id/],
    [[ok('setup'), ok('install')], /"install" is reserved/],
    [[ok('overview'), ok('usage')], /has no `setup` tab: the Install block is in it/],
    [[ok('setup'), ok('usage')], /has no `assembly` tab: the block of the fabrication files is in it/],
    [[ok('setup'), ok('assembly'), ok('fab')], /"fab" is reserved/],
    [[], /must be a non-empty list/],
    [{ setup: 'Setup' }, /must be a non-empty list/],
    [['setup'], /`product\.manual\.tabs\[0\]` is not \{ id, title, holds \}/],
    [[ok('setup'), { ...ok('usage'), replacesAbout: 'yes' }], /`product\.manual\.tabs\[1\]\.replacesAbout` is not true or false/],
    [[{ ...ok('setup'), replacesAbout: true }, { ...ok('usage'), replacesAbout: true }], /`replacesAbout` on more than one tab/],
  ]) {
    assert.throws(() => manualContentOf(site(tabs)), error, JSON.stringify(tabs));
  }
  assert.throws(() => manualContentOf(site([ok('setup')], '')), /`product\.manual\.label` missing/);
  assert.equal(manualContentOf(site([ok('setup'), ok('assembly')])).aboutTab, null, 'no tab replaces « About »: it stays');
  assert.equal(manualContentOf(site([ok('setup'), ok('assembly'), { ...ok('usage'), replacesAbout: true }])).aboutTab, 'usage');
  // Through the files of a site: a malformed content/site.yml written in a root is refused by every
  // read of it by file — the vocabulary (manualContent, manualTabIds) and the texts of the product
  // page and of scripts/check-dist.mjs (manualTexts(siteContent(root))) —, the file and the key named.
  for (const [edit, error] of [
    [(s) => delete s.product.manual.tabs[1].title, /content\/site\.yml: `product\.manual\.tabs\[1\]\.title` missing/],
    [(s) => (s.product.manual.tabs = s.product.manual.tabs.filter((t) => t.id !== 'setup')), /content\/site\.yml: `product\.manual\.tabs` has no `setup` tab/],
    [(s) => delete s.product.manual.label, /content\/site\.yml: `product\.manual\.label` missing/],
  ]) {
    const root = rootWithSite(edit);
    assert.throws(() => manualContent(root), error, String(edit));
    assert.throws(() => manualTabIds(root), error, String(edit));
    assert.throws(() => manualTexts(siteContent(root)), error, String(edit));
    rmSync(root, { recursive: true, force: true });
  }
  assert.doesNotThrow(() => manualTexts(siteContent(ROOT)), 'the repository’s own content/site.yml is well formed');
  // Through the chain of the build: the read of the catalog fails on the engine's vocabulary
  // (zurp-o-matic.yml), its key named — an Install tab, which is the site's rule and no key of the
  // engine any more, a tab listed twice.
  const sim = makeSim({ alpha: repo() });
  for (const [editConfig, error] of [
    [(c) => (c.vocabulary.installTab = 'setup'), /zurp-o-matic\.yml: `vocabulary\.installTab`: unknown key \(expected one of: sections, statuses, manualTabs\)/],
    [(c) => c.vocabulary.manualTabs.push('usage'), /zurp-o-matic\.yml: `vocabulary\.manualTabs\[4\]`: "usage" is listed twice/],
  ]) {
    const root = rootWithSite(() => {}, editConfig);
    await assert.rejects(readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' }, backend: simulatorBackend(sim, { org }) }), error);
    rmSync(root, { recursive: true, force: true });
  }
});

// 12 ------------------------------------------------------------------------------------------------
test('12. the schema of the collection (src/content.config.ts → zurp-o-matic/catalog/schema.mjs → manual-schema.mjs) is the engine\'s, open to any name of a file of the manual: the vocabulary of the site is its own, never the schema\'s', () => {
  const source = readFileSync(join(ROOT, 'src', 'content.config.ts'), 'utf8');
  assert.match(source, /import \{ collectionSchema \} from '\.\.\/zurp-o-matic\/catalog\/schema\.mjs';/);
  assert.match(source, /\n {2}schema: \(\{ image \}\) => collectionSchema\(zurpConfig, image\(\)\),\n/, 'the collection’s schema is the engine’s');
  assert.doesNotMatch(source, /manualTabIds|catalogContent|from '\.\/lib\/content\.mjs'/, 'no vocabulary of content/ in the schema');
  const manual = (id, lang = 'en') => ({ tabs: [{ id, files: [{ lang, file: `9_Assets/manual/${id}.${lang}.md`, markdown: 'x', images: [] }] }], images: [] });
  const product = productSchema(config).shape.manual;
  for (const schema of [manualSchema(z), product]) {
    for (const id of [...TABS, 'api', 'notes', 'Overview', 'install']) assert.ok(schema.safeParse(manual(id)).success, `${id}: accepted, a tab of the site or not`);
    assert.ok(schema.safeParse(null).success, 'no manual');
    for (const id of ['', 'usage.en', 'a/b']) assert.equal(schema.safeParse(manual(id)).success, false, `${JSON.stringify(id)}: refused, no <name> of <name>.<lang>.md`);
    for (const lang of ['de', 'es', 'pt-BR', 'zh-Hant-TW', 'es-419']) assert.ok(schema.safeParse(manual('usage', lang)).success, `${lang}: accepted, any language tag`);
    for (const lang of ['EN', 'english', 'en_US', 'pt-br', '', 'e']) assert.equal(schema.safeParse(manual('usage', lang)).success, false, `${JSON.stringify(lang)}: refused, not a language tag`);
    assert.equal(schema.safeParse({ tabs: [{ id: 'usage', files: [] }], images: [] }).success, false, 'a name without a file: refused');
    assert.equal(schema.safeParse({ tabs: [{ id: 'usage', lang: 'en', file: 'f', markdown: 'x', images: [] }], images: [] }).success, false, 'the shape of contract 5: refused');
  }
});

// 13 ------------------------------------------------------------------------------------------------
test('13. no tab of the vocabulary is named in the code (src/, scripts/, zurp-o-matic/) but the Install tab, MANUAL_INSTALL_TAB, and the tab of the fabrication files, MANUAL_FAB_TAB (ticket #156): the tabs are data', () => {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  // The engine's own suite and its data set (zurp-o-matic/test/) are not its code: their fixtures name tabs.
  const engineSuite = join(ROOT, 'zurp-o-matic', 'test') + sep;
  const code = [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'scripts')), ...walk(join(ROOT, 'zurp-o-matic')).filter((f) => !f.startsWith(engineSuite))].filter((f) => /\.(mjs|js|ts|astro)$/.test(f));
  assert.ok(code.some((f) => f.endsWith(join('zurp-o-matic', 'catalog', 'manual.mjs'))), 'the engine is read too');
  assert.ok(code.length > 20, `${code.length} files of code read`);
  // The engine's own natures require nothing (zurp-o-matic/catalog/natures.mjs): they name no tab,
  // and no module of the engine is let off — what a nature requires is the site's (`natures` of its
  // zurp-o-matic.yml).
  assert.deepEqual(manualNamesRequired(DEFAULT_NATURES), [], 'the engine\'s natures name no file of a manual');
  const found = [];
  for (const file of code) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      for (const id of TABS) {
        if (!new RegExp(`(['"])${id}\\1`).test(line)) continue;
        if (file.endsWith(join('src', 'lib', 'content.mjs')) && [`export const MANUAL_INSTALL_TAB = '${id}';`, `export const MANUAL_FAB_TAB = '${id}';`].includes(line)) continue;
        found.push(`${file.slice(ROOT.length + 1)}:${i + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(found, [], 'a tab named in the code');
  assert.ok(TABS.includes('setup'), 'the Install tab is in the vocabulary');
  assert.ok(TABS.includes('assembly'), 'the tab of the fabrication files is in the vocabulary');
});

// 15 ------------------------------------------------------------------------------------------------
test('15. the engine’s reader (markdownImages) sees every image markdown-it sees, and the site reports every H1 markdown-it sees (manualProblems), on the simulator’s manuals and on a corpus of the cases that differ — code, references, escapes, containers', () => {
  const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
  const seenBy = (text) => {
    const images = [];
    const h1s = [];
    const tokens = md.parse(text, {});
    tokens.forEach((t, i) => {
      if (t.type === 'heading_open' && t.tag === 'h1') h1s.push(tokens[i + 1].content);
      for (const c of t.children ?? []) if (c.type === 'image') images.push(c.attrGet('src'));
    });
    return { images, h1s };
  };
  const corpus = [
    '![a](x.png) ![b](<my pic.png> "t") ![c](a(b).png) ![d]( spaced.png )\n![e](images/%C3%A9%20b.png) ![f](images/é.png)',
    '![ref][r] ![Short] ![collapsed][]\n\n[r]: images/r.png "Title"\n[short]: <s s.png>\n[COLLAPSED]: c.png',
    '`![code](c.png)` and ``![code2](d.png)`` \\![escaped](e.png) but ![kept](k.png)',
    '```\n![fenced](f.png)\n# not a heading\n```\n\n~~~md\n![tilde](t.png)\n~~~\n\n- step\n\n  ```sh\n  # a shell comment\n  ```\n',
    '# Title\n\n# Closed #\n\n#\n\n> # Quoted\n\n- # Listed\n\n1. # Numbered\n\nPara\ngraph\n===\n\n#not\n\n## two\n',
    '[![badge](images/b.png)](https://example.com) ![remote](https://Example.com/A.png) ![js](javascript:alert(1)) ![proto](//cdn.example.org/x.png)',
    '![nested [brackets] alt](n.png) ![broken](x.png\n\n![a&amp;b](a&amp;b.png) ![q](q.png?v=1#frag)',
    '![a\nb](x.png) ![c](\ny.png) ![t](z.png\n"title") ![](empty-alt.png) *![em](em.png)* | ![cell](cell.png) |\n\n<div>![h](h.png)</div> <!-- ![c](c.png) --> \\\\![bs](bs.png)',
    '[multi]:\n  multi.png\n\n![multi] ![a][ r  1 ]\n\n[R 1]: <r 1.png> "t"\n\n> ![q](q.png)',
    '- a\n===\n\n* * *\n===\n\n- b\n  ===\n\n> c\n> ===\n\n    # indented\n   # three\n\n1. # x\n   ```\n   # y\n   ```',
  ];
  /** The titles of the H1s the site reports of `text`, the text of a file it shows. */
  const h1sReported = (text) => {
    const at = 'repository x, 9_Assets/manual/overview.en.md: a level-1 heading (# ';
    const end = ') — the sections of a manual start at ##; rendered as written';
    const product = { origin: 'repository x', repo: 'https://github.com/o/x', manual: { tabs: [{ id: 'overview', files: [{ lang: 'en', file: '9_Assets/manual/overview.en.md', markdown: text, images: [] }] }], images: [] } };
    return manualProblems(product).filter((p) => !p.message.includes(': a link to ')).map((p) => {
      assert.ok(p.kind === 'org-notice' && p.file === '9_Assets/manual/overview.en.md' && p.message.startsWith(at) && p.message.endsWith(end), p.message);
      return p.message.slice(at.length, -end.length);
    });
  };
  // Where the engine sees MORE than markdown-it — the safe side: an image read and reported, or
  // delivered, that the page simply never shows (an indented code block, a definition that cannot
  // interrupt a paragraph, an image in the text of another).
  const wider = [
    ['    ![ind](i.png)', ['i.png']],
    ['para\n[x]: y.png\n\n![x]', ['y.png']],
    ['![![in](in.png)](out.png)', ['out.png', 'in.png']],
  ];
  for (const [text, images] of wider) {
    assert.deepEqual(markdownImages(text), images, text);
    assert.ok(seenBy(text).images.every((src) => images.includes(src)), `${text}: markdown-it sees no image the engine does not`);
  }
  const simulator = ['basilisk', 'cyclops'].flatMap((slug) => {
    const dir = join(SIM, 'repos', slug, '9_Assets', 'manual');
    return readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => manualText(readFileSync(join(dir, f))));
  });
  for (const text of [...corpus, ...simulator]) {
    const want = seenBy(text);
    const images = markdownImages(text);
    for (const src of want.images) assert.ok(images.includes(src), `${JSON.stringify(src)} is an image to markdown-it, not to the engine — in ${JSON.stringify(text)}`);
    assert.deepEqual(h1sReported(text), want.h1s, `the H1s of ${JSON.stringify(text)}`);
  }
  // On this corpus the engine sees no more than markdown-it either: the same images, in the same order.
  for (const text of [...corpus, ...simulator]) assert.deepEqual(markdownImages(text), seenBy(text).images, JSON.stringify(text));
});

// 16 ------------------------------------------------------------------------------------------------
test('16. the rules of zUrp Astronomics are its site\'s: a manual in Spanish only is delivered by the engine and shown by the site in Spanish, nothing left out for its language (the mechanism of languages); an H1 of every file the site shows is its notice (`org-notice`), the product published; without the site\'s interpretation, the engine reports none', async () => {
  const sim = makeSim({
    // A manual in Spanish only, one file opening on an H1.
    india: repo({ '9_Assets/manual/overview.es.md': md('# Visión general\n\n![foto](foto.png)'), '9_Assets/manual/usage.es.md': md('## Uso'), '9_Assets/manual/foto.png': PNG }),
    // An H1 in each file of a tab written in two languages: both in the page, both reported.
    juliet: repo({ '9_Assets/manual/usage.en.md': md('# Usage\n\n## Step'), '9_Assets/manual/usage.fr.md': md('# Utilisation') }),
  });
  const backend = simulatorBackend(sim, { org });
  const withSite = await read(backend);
  const by = bySlug(withSite.products);
  // The engine: the Spanish manual delivered, its image too.
  assert.deepEqual(withSite.products.map((p) => p.slug), ['india', 'juliet'], 'both published');
  assert.deepEqual(langsOf(by.india), [['overview', ['es']], ['usage', ['es']]]);
  assert.equal(by.india.manual.tabs[0].files[0].markdown, '\n# Visión general\n\n![foto](foto.png)');
  assert.deepEqual(by.india.manual.images.map((i) => i.source), ['9_Assets/manual/foto.png']);
  assert.deepEqual(langsOf(by.juliet), [['usage', ['en', 'fr']]]);
  // The site: India's tabs in Spanish, Juliet's usage in both.
  assert.deepEqual(manualTabs(by.india).map((t) => [t.id, t.files.map((f) => f.lang)]), [['overview', ['es']], ['usage', ['es']]]);
  assert.deepEqual(manualTabs(by.juliet).map((t) => [t.id, t.files.map((f) => f.lang)]), [['usage', ['en', 'fr']]]);
  // What the site reports, of the kinds the engine gives an organisation, the severity the table's.
  const h1 = (r, f, title) => ['org-notice', 'notice', r, `9_Assets/manual/${f}`, `repository ${r}, 9_Assets/manual/${f}: a level-1 heading (# ${title}) — the sections of a manual start at ##; rendered as written`];
  assert.deepEqual(
    withSite.problems.map((p) => [p.kind, p.severity, p.repo, p.file, p.message]),
    [h1('india', 'overview.es.md', 'Visión general'), h1('juliet', 'usage.en.md', 'Usage'), h1('juliet', 'usage.fr.md', 'Utilisation')],
    'an H1 of every file shown, whatever its language; nothing left out for a language',
  );
  assert.ok(!withSite.problems.some((p) => p.kind === 'org-left-out'), 'no file left out for its language');
  assert.deepEqual(manualProblems(by.juliet).map((p) => p.kind), ['org-notice', 'org-notice'], 'the same function, on the product');
  // Without the site's interpretation: the engine delivers the same manuals and reports nothing of them.
  const bare = await readRepoProducts(backend, { config: { ...config, files: { ...config.files, interpretation: null } } });
  assert.deepEqual(bare.products.map((p) => [p.slug, langsOf(p)]), withSite.products.map((p) => [p.slug, langsOf(p)]), 'the same delivery');
  assert.deepEqual(bare.problems, [], 'no H1 reported by the engine');
});

test('16b. an H1 is reported in every file the page shows: both files of a tab written in .fr.md and .en.md, whatever the sheet writes', () => {
  const file = (lang) => ({ lang, file: `9_Assets/manual/overview.${lang}.md`, markdown: `# Titre ${lang}\n\nTexte.\n`, images: [] });
  const plain = { origin: 'repository x', manual: { tabs: [{ id: 'overview', files: [file('en'), file('fr')] }], images: [] } };
  const h1s = (p) => manualProblems(p).map((x) => [x.kind, x.file, x.message.replace(/^.*\(# /, '').replace(/\).*$/, '')]);
  const both = [
    ['org-notice', '9_Assets/manual/overview.en.md', 'Titre en'],
    ['org-notice', '9_Assets/manual/overview.fr.md', 'Titre fr'],
  ];
  assert.deepEqual(h1s(plain), both, 'both files in the page, both reported');
  assert.deepEqual(h1s({ ...plain, tagline: { fr: 'Un bidule.', en: 'A gizmo.' } }), both, 'whatever the sheet writes');
});

test('17. a file the engine delivers under a name that is no tab of the site (`flash.en.md`, `api.de.md`) is shown nowhere and noticed by the site (`org-notice`), naming the repository and the file, the product published; its H1, its language and its images are none of the site\'s business; a link to it goes to GitHub', async () => {
  const sim = makeSim({
    kilo: repo({
      '9_Assets/manual/overview.en.md': md('## Overview\n\nFlash it as the [flash page](flash.en.md) says.'),
      '9_Assets/manual/flash.en.md': md('# Flash\n\n![board](board.png)'),
      '9_Assets/manual/api.de.md': md('## API'),
      '9_Assets/manual/board.png': PNG,
    }),
  });
  const { products, problems } = await read(simulatorBackend(sim, { org }));
  const [p] = products;
  assert.deepEqual(products.map((x) => x.slug), ['kilo'], 'published');
  assert.deepEqual(langsOf(p), [['api', ['de']], ['flash', ['en']], ['overview', ['en']]], 'the engine delivers every name');
  assert.deepEqual(p.manual.images.map((i) => i.source), ['9_Assets/manual/board.png'], 'the image of flash.en.md delivered by the engine');
  // The site: its tabs only.
  assert.deepEqual(manualTabs(p).map((t) => [t.id, t.files.map((f) => f.lang)]), [['overview', ['en']]]);
  assert.deepEqual(manualImagesShown(p, manualTabs(p)[0].files[0]), [], 'no image of flash.en.md shown');
  // One notice per file of a name outside the vocabulary — not its language (`org-left-out`), not its H1.
  assert.deepEqual(
    problems.map((x) => [x.kind, x.severity, x.repo, x.file, x.message]),
    [
      ['org-notice', 'notice', 'kilo', '9_Assets/manual/api.de.md', notATab('kilo', 'api.de.md')],
      ['org-notice', 'notice', 'kilo', '9_Assets/manual/flash.en.md', notATab('kilo', 'flash.en.md')],
    ],
  );
  assert.deepEqual(manualProblems(p).map((x) => x.file), ['9_Assets/manual/api.de.md', '9_Assets/manual/flash.en.md'], 'the same function, on the product');
  // Once a vocabulary has the tab, its file is the site's: no notice of its name any more, but its H1.
  assert.deepEqual(
    manualProblems(p, [...TABS, 'flash']).map((x) => [x.kind, x.file, x.message.replace(/^.*?\.md: /, '')]),
    [
      ['org-notice', '9_Assets/manual/api.de.md', '"api" is no tab of the site (overview, assembly, setup, usage, flash) — not shown'],
      ['org-notice', '9_Assets/manual/flash.en.md', 'a level-1 heading (# Flash) — the sections of a manual start at ##; rendered as written'],
    ],
  );
  // A link to it: the file on GitHub, not a tab.
  assert.equal(p.repo, 'https://github.com/zUrp-Astronomics/kilo');
  assert.ok(rendered(p, 'overview').includes(`href="${p.repo}/blob/HEAD/9_Assets/manual/flash.en.md"`), rendered(p, 'overview'));
});

test('18. scripts/check-dist.mjs, on any dist/, built or not: every text file of it holding the marker of the simulator\'s manual files the site must not show (UNPUBLISHED_MARKER) is named, and the check fails; none named without it', () => {
  const distDir = mkdtempSync(join(tmpdir(), 'zurp-dist-marker-'));
  const run = () => spawnSync(process.execPath, [join(ROOT, 'scripts', 'check-dist.mjs'), distDir], { cwd: ROOT, encoding: 'utf8' });
  const named = (out, rel) => out.includes(`dist/${rel} holds ${UNPUBLISHED_MARKER}`);
  mkdirSync(join(distDir, 'gizmo'), { recursive: true });
  mkdirSync(join(distDir, '_astro'), { recursive: true });
  writeFileSync(join(distDir, 'index.html'), '<p>clean</p>');
  writeFileSync(join(distDir, 'gizmo', 'index.html'), `<p>${UNPUBLISHED_MARKER}</p>`);
  writeFileSync(join(distDir, '_astro', 'page.js'), `const t = "## API ${UNPUBLISHED_MARKER}";`);
  const marked = run();
  assert.equal(marked.status, 1, marked.stdout + marked.stderr);
  assert.ok(named(marked.stderr, 'gizmo/index.html'), marked.stderr);
  assert.ok(named(marked.stderr, '_astro/page.js'), marked.stderr);
  assert.ok(!named(marked.stderr, 'index.html'), 'a clean file is not named');
  // The same dist/ without the marker: nothing of it named (the script may still fail for the rest of dist/).
  writeFileSync(join(distDir, 'gizmo', 'index.html'), '<p>clean</p>');
  writeFileSync(join(distDir, '_astro', 'page.js'), 'const t = "## API";');
  const clean = run();
  assert.ok(!clean.stderr.includes(UNPUBLISHED_MARKER), clean.stderr);
  assert.match(clean.stdout, new RegExp(`Manual files not published: no file of dist/ hold ${UNPUBLISHED_MARKER}`), clean.stdout);
  rmSync(distDir, { recursive: true, force: true });
});

// 19 ------------------------------------------------------------------------------------------------
test('19. a link to a section, written with the anchor GitHub gives its title: accents, punctuation, code, raw HTML, titles that say the same; in the same file, in another tab, in another language; an anchor of the page keeps its meaning where the file has no such title; one that is neither is reported — repository, file, anchor —, the manual published', () => {
  /** A product whose manual is `files`: { '<tab>.<lang>': Markdown }. */
  const gizmo = (files, more = {}) => {
    const tabs = [];
    for (const [name, markdown] of Object.entries(files)) {
      const [id, lang] = name.split('.');
      if (!tabs.some((t) => t.id === id)) tabs.push({ id, files: [] });
      tabs.find((t) => t.id === id).files.push({ lang, file: `9_Assets/manual/${name}.md`, markdown, images: [] });
    }
    return { origin: 'repository x', repo: 'https://github.com/o/x', manual: { tabs, images: [] }, ...more };
  };
  const html = (p, name) => renderManualText(p, tab(p, ...name.split('.')), { variants: new Map() });
  /** The links of a text, by their words: the `href`, decoded, then the section the script gives it, if any. */
  const links = (p, name) => Object.fromEntries([...html(p, name).matchAll(/<a href="([^"]*)"(?: data-manual-section="([^"]*)")?>(.*?)<\/a>/g)].map(([, href, section, words]) => [words, [href, section].filter(Boolean).map(decodeURIComponent).join(' then ')]));
  const reported = (p) => manualProblems(p).map((x) => [x.kind, x.file.replace('9_Assets/manual/', ''), x.message]);

  // GitHub's anchors.
  const titles = [
    ['## Calibration', 'calibration'],
    ['## Dans la boîte', 'dans-la-boîte'],
    ["### L'étalonnage : mise à zéro (1/2)", 'létalonnage--mise-à-zéro-12'],
    ['## `idf.py flash` & *co*', 'idfpy-flash--co'],
    ['## A <b>bold</b> [link](https://example.com) &amp; `<b>`', 'a-bold-link--b'],
    ['## 🚀 Launch', '-launch'],
    ['## snake_case\\_too', 'snake_case_too'],
    ['> ## Quoted', 'quoted'],
    ['## Calibration', 'calibration-1'],
    ['# CALIBRATION', 'calibration-2'],
    ['## !!!', null],
  ];
  const all = gizmo({ 'usage.fr': `${titles.map(([t]) => t).join('\n\n')}\n\n${titles.map(([, a], i) => `[l${i}](#${a ?? 'usage'})`).join(' ')}` });
  const ids = titles.flatMap(([, a]) => (a ? [`usage.fr.${a}`] : []));
  assert.deepEqual(manualSectionIds(tab(all, 'usage')), ids);
  assert.deepEqual([...html(all, 'usage.fr').matchAll(/<h[1-6](?: id="([^"]*)")?>/g)].map((m) => m[1] ?? null), titles.map(([, a]) => a && `usage.fr.${a}`), 'each title its id, none for one that leaves no anchor');
  const { link, ...toTitles } = links(all, 'usage.fr');
  assert.equal(link, 'https://example.com', 'the link of a title, its own');
  assert.deepEqual(Object.values(toTitles), titles.map(([, a]) => (a ? `#usage.fr.${a}` : '#usage')), 'each link leads to its title');
  assert.deepEqual(reported(all).filter(([, , m]) => m.includes('a link to')), []);

  // Two languages, two tabs. Without JavaScript a tab shows its English, else its first language.
  const both = gizmo({
    'overview.en': '## Box\n\n[own](#box) [fr](overview.fr.md#boîte) [setup](setup.fr.md#calibration)',
    'overview.fr': '## Boîte\n\n## Box\n\n[own](#box) [self](overview.fr.md#boîte) [en](overview.en.md#box) [setup](./setup.fr.md?plain=1#calibration) [encoded](#bo%C3%AEte)',
    'setup.fr': '## Calibration\n\n[fr](overview.fr.md#boîte) [en](overview.en.md#box) [tab](overview.fr.md) [empty](overview.fr.md#)',
  });
  assert.deepEqual(links(both, 'overview.en'), { own: '#overview.en.box', fr: '#overview then #overview.fr.boîte', setup: '#setup.fr.calibration' }, 'to a text not shown without JavaScript: its tab, then the section');
  assert.deepEqual(links(both, 'overview.fr'), { own: '#overview.fr.box', self: '#overview.fr.boîte', en: '#overview.en.box', setup: '#setup.fr.calibration', encoded: '#overview.fr.boîte' }, 'the French text to the French titles');
  assert.deepEqual(links(both, 'setup.fr'), { fr: '#overview then #overview.fr.boîte', en: '#overview.en.box', tab: '#overview', empty: '#overview' });
  assert.deepEqual(reported(both), []);

  // The anchors of the page: a title of the file wins, for the links of its own file only.
  const page = { install: {}, fab: {} };
  const anchors = '[s](#setup) [u](#usage) [i](#install) [f](#fab) [a](#assembly) [t](#top) [si](setup.en.md#install) [ui](usage.en.md#install)';
  const plain = { s: '#setup', u: '#usage', i: '#install', f: '#fab', a: '#assembly', t: '#top', si: '#install', ui: '#usage' };
  const without = gizmo({ 'setup.en': 'x', 'usage.en': anchors }, page);
  assert.deepEqual(links(without, 'usage.en'), plain);
  assert.deepEqual(reported(without), []);
  const named = gizmo({ 'setup.en': '## Install\n\n## Setup\n\n## Usage\n\n## Fab', 'usage.en': anchors }, page);
  assert.deepEqual(links(named, 'usage.en'), { ...plain, si: '#setup.en.install' });
  const own = gizmo({ 'setup.en': 'x', 'usage.en': `## Install\n\n## Setup\n\n## Usage\n\n## Fab\n\n${anchors}` }, page);
  assert.deepEqual(links(own, 'usage.en'), { ...plain, s: '#usage.en.setup', u: '#usage.en.usage', i: '#usage.en.install', f: '#usage.en.fab', ui: '#usage.en.install' });

  // Neither: reported once per anchor and file named, the rest of the manual as it is.
  const dead = gizmo({
    'overview.en': '[a](#gone) [again](#gone) [b](setup.fr.md#boîte) [c](setup.en.md#calibration) [i](#install) [f](#fab) [case](#Here) [out](../../README.md#x) [api](api.en.md#x) [web](https://example.com/#x)\n\n## Here',
    'setup.fr': '## Calibration',
    'api.en': '[x](#nowhere)',
  });
  assert.deepEqual(links(dead, 'overview.en'), {
    a: '#gone', again: '#gone', b: '#setup', c: '#setup', i: '#install', f: '#fab', case: '#Here',
    out: 'https://github.com/o/x/blob/HEAD/README.md#x', api: 'https://github.com/o/x/blob/HEAD/9_Assets/manual/api.en.md#x', web: 'https://example.com/#x',
  }, 'as written, or to the tab of the file named; a file that is no tab, on GitHub');
  const why = (anchor, of) => ['org-notice', 'overview.en.md', `repository x, 9_Assets/manual/overview.en.md: a link to "#${anchor}"${of ? ` of 9_Assets/manual/${of}: no section of that file` : ': no section of this file'} has this anchor, nor does the page — the link leads to no section`];
  assert.deepEqual(reported(dead).filter(([, file]) => file !== 'api.en.md'), [why('gone'), why('boîte', 'setup.fr.md'), why('calibration', 'setup.en.md'), why('install'), why('fab'), why('Here')], 'without an Install block nor fabrication files, #install and #fab are no anchors of the page');
  assert.deepEqual(reported(dead).filter(([, file]) => file === 'api.en.md').length, 1, 'a file not shown: its name only');
});

test('19a. a link with a query: kept, its fragment too, in the address on GitHub of a file of the repository or of a file of the manual that is no tab; to a tab, the link leads to its section on the page; a link that names no file — empty, `#`, `#top`, a query — stays as written; a file absent under the name of a tab shown leads to the tab, a path out of the repository to the repository', () => {
  const file = (name, markdown) => ({ lang: name.split('.')[1], file: `9_Assets/manual/${name}.md`, markdown, images: [] });
  const repoUrl = 'https://github.com/o/x';
  /** [the link as the Markdown writes it, the `href` of the page]. */
  const cases = [
    // To GitHub: the query and the fragment kept.
    ['../../README.md?plain=1#L3', `${repoUrl}/blob/HEAD/README.md?plain=1#L3`],
    ['/README.md?plain=1', `${repoUrl}/blob/HEAD/README.md?plain=1`],
    ['../../7_Docs?a=1&b=2#x', `${repoUrl}/blob/HEAD/7_Docs?a=1&b=2#x`],
    ['api.en.md?plain=1#x', `${repoUrl}/blob/HEAD/9_Assets/manual/api.en.md?plain=1#x`],
    ['notes.en.md?plain=1#x', `${repoUrl}/blob/HEAD/9_Assets/manual/notes.en.md?plain=1#x`],
    // To a tab: its section on the page, whatever the query.
    ['setup.en.md?plain=1#calibration', '#setup.en.calibration'],
    ['setup.en.md?plain=1', '#setup'],
    // No file named: as written, a section after a query too.
    ['', ''],
    ['#', '#'],
    ['#top', '#top'],
    ['?plain=1', '?plain=1'],
    ['?plain=1#here', '?plain=1#here'],
    // setup.fr.md is not written, the Setup tab is shown; out of the repository.
    ['setup.fr.md', '#setup'],
    ['setup.fr.md?plain=1#install', '#setup'],
    ['../../../../x?plain=1#L3', repoUrl],
  ];
  const product = {
    origin: 'repository x',
    repo: repoUrl,
    manual: {
      tabs: [
        { id: 'api', files: [file('api.en', '## X')] },
        { id: 'overview', files: [file('overview.en', `## Here\n\n${cases.map(([href], i) => `[l${i}](${href})`).join(' ')}`)] },
        { id: 'setup', files: [file('setup.en', '## Calibration')] },
      ],
      images: [],
    },
  };
  const html = renderManualText(product, tab(product, 'overview'), { variants: new Map() });
  const hrefs = [...html.matchAll(/<a href="([^"]*)">l\d+<\/a>/g)].map((m) => m[1].replaceAll('&amp;', '&'));
  assert.deepEqual(hrefs.map((href, i) => [cases[i][0], href]), cases);
  // Only a section named and absent is reported.
  assert.deepEqual(manualProblems(product).map((x) => x.message.replace(/^.*?\.md: /, '')), [
    '"api" is no tab of the site (overview, assembly, setup, usage) — not shown',
    'a link to "#install" of 9_Assets/manual/setup.fr.md: no section of that file has this anchor, nor does the page — the link leads to no section',
  ]);
});

test('19b. a link to an absent section, through the real chain: a notice of the report, the product published with its manual, the build not failed; a link to #install is reported only where the product installs nothing', async () => {
  const usage = md('## Focus\n\n[gone](#gone) [install](#install)');
  const sim = makeSim(
    { lima: repo({ '9_Assets/manual/usage.en.md': usage }), mike: repo({ '9_Assets/manual/usage.en.md': usage }) },
    { mike: [{ ...rel('v1', '2026-09-01T00:00:00Z'), files: { 'gizmo_1.0.0_stm32f411.hex': 'hex' } }] },
  );
  const { products, problems } = await read(simulatorBackend(sim, { org }));
  assert.deepEqual(products.map((p) => [p.slug, langsOf(p)]).sort(), [['lima', [['usage', ['en']]]], ['mike', [['usage', ['en']]]]]);
  const line = (r, anchor) => ['org-notice', 'notice', r, '9_Assets/manual/usage.en.md', `repository ${r}, 9_Assets/manual/usage.en.md: a link to "#${anchor}": no section of this file has this anchor, nor does the page — the link leads to no section`];
  assert.deepEqual(problems.map((p) => [p.kind, p.severity, p.repo, p.file, p.message]).sort(), [line('lima', 'gone'), line('lima', 'install'), line('mike', 'gone')]);
});
