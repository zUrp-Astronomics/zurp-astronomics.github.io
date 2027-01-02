// The image the organisation README shows for a project, the field `icon` of its sheet
// (src/lib/project-icon.mjs, src/pages/brand/icons/[slug].webp.ts,
// content/readme-kit/projects-table.md): what the README shows and what the site serves for each
// image a sheet may name — the poster's own file, an icon, one too heavy, one that cannot be shown,
// none —, nothing else of the site nor of the kit changed by the field, a failed read of GitHub
// failing the build, and what the guide of the projects says of it.
//
// Every picture is made by this file. Test 1 builds, in temporary roots, a site from a catalog of such
// projects, and the same without their `icon`; no test reads dist/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import sharp from 'sharp';

import { withProjectIcons } from '../src/lib/project-icon.mjs';
import { SNAPSHOT_DIR, SNAPSHOT_FILE, repoProductsLoader } from '../zurp-o-matic/catalog/loader.mjs';
import { readConfig } from '../zurp-o-matic/config.mjs';

const ROOT = join(import.meta.dirname, '..');
const { org: ORG, site: SITE } = readConfig(ROOT);
const MAX_BYTES = 614_400; // scripts/check-dist.mjs

const plain = (width, height, background) => sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();
/** A picture of `w` × `h` px: its left half red, its right half blue, or, `clear`, nothing. */
const halves = (w, h, clear = false) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w / 2}" height="${h}" fill="#ff0000"/>${clear ? '' : `<rect x="${w / 2}" width="${w / 2}" height="${h}" fill="#0000ff"/>`}</svg>`));
/** A noise of fixed seed: what an encoder cannot make light. */
function noise(width, height) {
  const data = Buffer.alloc(width * height * 3);
  for (let i = 0, state = 320; i < data.length; i++) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    data[i] = (state >>> 16) & 255;
  }
  return sharp(data, { raw: { width, height, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer();
}

const POSTER = await halves(600, 900).png().toBuffer();
/** The projects, by the name of their repository: what their sheet writes, the files of their 9_Assets/ beside the poster. */
const PROJECTS = {
  // Images that can be shown.
  Same: { icon: 'poster.png', poster: true },
  Own: { icon: 'pictures/own.png', poster: true, files: { 'pictures/own.png': await halves(500, 500, true).png().toBuffer() } },
  Alone: { icon: 'alone.WEBP', files: { 'alone.WEBP': await halves(64, 32).webp({ lossless: true }).toBuffer() } },
  Turned: { icon: 'turned.jpg', files: { 'turned.jpg': await halves(600, 300).withMetadata({ orientation: 6 }).jpeg().toBuffer() } },
  Avif: { icon: 'small.avif', files: { 'small.avif': await halves(64, 64).avif().toBuffer() } },
  // Too heavy at the width served, and higher than a WebP can be.
  Heavy: { icon: 'heavy.png', files: { 'heavy.png': await noise(400, 24000) } },
  Thread: { icon: 'thread.png', files: { 'thread.png': await plain(2, 40000, '#00ff00') } },
  Ribbon: { icon: 'ribbon.png', files: { 'ribbon.png': await plain(40000, 2, '#00ff00') } },
  // Images that cannot: each with its cause.
  Absent: { icon: 'gone.png', poster: true, why: '9_Assets/gone.png does not exist in the repository' },
  'Absent-bare': { icon: 'gone.png', why: '9_Assets/gone.png does not exist in the repository' },
  Text: { icon: 'text.png', poster: true, files: { 'text.png': 'not an image' }, why: '9_Assets/text.png does not decode as an image (' },
  Cut: { icon: 'cut.png', poster: true, files: { 'cut.png': POSTER.subarray(0, Math.floor(POSTER.length / 2)) }, why: '9_Assets/cut.png does not decode as an image (' },
  Vector: { icon: 'vector.png', poster: true, files: { 'vector.png': '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' }, why: '9_Assets/vector.png is not a PNG, JPEG, WebP or AVIF image' },
  Out: { icon: '../poster.png', poster: true, why: '"../poster.png" must be a path inside 9_Assets/' },
  Rooted: { icon: '/poster.png', poster: true, why: '"/poster.png" must be a path inside 9_Assets/' },
  Gif: { icon: 'poster.gif', poster: true, files: { 'poster.gif': POSTER }, why: '"poster.gif" is not a PNG, JPEG, WebP or AVIF file' },
  Tongues: { icon: { fr: 'poster.png', en: 'poster.png' }, poster: true, why: 'is written by language' },
  Number: { icon: 12, poster: true, why: 'must be a non-empty text' },
  // No field.
  Plain: { poster: true },
  Bare: {},
};
const slugOf = (name) => name.toLowerCase();
const SHOWN = ['Same', 'Own', 'Alone', 'Turned', 'Avif', 'Heavy', 'Thread', 'Ribbon'];
const LEFT_OUT = Object.keys(PROJECTS).filter((name) => PROJECTS[name].why);

const sheetOf = (name, { icon, poster }) =>
  JSON.stringify({ name, section: 'gadgets', status: 'wip', tagline: `${name} & co.`, slogan: 'Any', category: 'Any', description: ['Any.'], posterAlt: 'Any.', accent: '#123456', ...(poster && { poster: 'poster.png' }), ...(icon !== undefined && { icon }) }); // JSON is YAML

/** A site of its own under a temporary root: this site's code and texts, a simulator of PROJECTS, with their `icon` or without. */
function siteOf(icons) {
  const root = mkdtempSync(join(tmpdir(), 'zurp-icon-'));
  for (const name of ['src', 'public', 'content', 'scripts', 'zurp-o-matic', 'astro.config.mjs', 'package.json', 'zurp-o-matic.yml']) cpSync(join(ROOT, name), join(root, name), { recursive: true });
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'));
  for (const [name, project] of Object.entries(PROJECTS)) {
    const assets = join(root, 'catalog-simulator', 'repos', name, '9_Assets');
    mkdirSync(join(assets, 'pictures'), { recursive: true });
    writeFileSync(join(assets, 'zurp.yml'), sheetOf(name, icons ? project : { ...project, icon: undefined }));
    if (project.poster) writeFileSync(join(assets, 'poster.png'), POSTER);
    for (const [path, bytes] of Object.entries(project.files ?? {})) writeFileSync(join(assets, path), bytes);
  }
  return root;
}

/** The build, check-dist, the kit and kit-urls, as the deployment runs them: the first that fails rejects. */
async function publish(root) {
  const env = { ...process.env, ZURP_CATALOG: 'simulator', ASTRO_TELEMETRY_DISABLED: '1', GITHUB_SHA: 'a'.repeat(40), GITHUB_STEP_SUMMARY: '' };
  const run = async (...args) => {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, args, { cwd: root, maxBuffer: 1e8, env });
    return stdout + stderr;
  };
  const log = await run(join('node_modules', 'astro', 'bin', 'astro.mjs'), 'build');
  await run(join('scripts', 'check-dist.mjs'));
  await run(join('zurp-o-matic', 'readme-kit.mjs'));
  await run(join('zurp-o-matic', 'kit-urls.mjs'));
  return log;
}

/** Every file under `dir`, by its path there. */
const filesOf = (dir) => new Map(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort().map((f) => [relative(dir, f), readFileSync(f)]));

let site;
let without;
let log;
before(async () => {
  site = siteOf(true);
  without = siteOf(false);
  [log] = await Promise.all([publish(site), publish(without)]);
});
after(() => {
  for (const root of [site, without]) if (root) rmSync(root, { recursive: true, force: true });
});

const kitFile = (root, path) => readFileSync(join(root, SNAPSHOT_DIR, 'readme-kit', path), 'utf8');
/** The cell of the image of a project, in the organisation README. */
const cellOf = (root, name) => {
  const row = kitFile(root, 'profile/README.md').split('<tr>\n').find((r) => r.includes(`">${name}</a></b>`));
  assert.ok(row, `${name}: its row`);
  return row.split('\n')[0];
};
const cell = (name, src, alt) => `<td width="112"><a href="https://github.com/${ORG}/${name}"><img src="${SITE}/brand/${src}" alt="${alt}" width="100"></a></td>`;
const posterCell = (name) => (PROJECTS[name].poster ? cell(name, `posters/${slugOf(name)}.webp`, `${name} poster`) : '<td width="112"></td>');
const servedFile = (name) => join(site, 'dist', 'brand', 'icons', `${slugOf(name)}.webp`);
const snapshotOf = (root) => JSON.parse(readFileSync(join(root, SNAPSHOT_FILE), 'utf8'));

// 1 -------------------------------------------------------------------------------------------------
test('1. an image that can be shown is the one of the project’s row, 100 px wide, a link to its repository, its alt text the name of the project, with a poster or without', () => {
  for (const name of SHOWN) assert.equal(cellOf(site, name), cell(name, `icons/${slugOf(name)}.webp`, name), name);
});

// 2 -------------------------------------------------------------------------------------------------
test('2. `icon` and `poster` naming the same file: nothing is said, and the row shows the whole poster, in its proportions', async () => {
  assert.deepEqual(snapshotOf(site).problems.filter((p) => p.repo === 'Same'), []);
  const seen = async (file) => {
    const { data, info } = await sharp(file).resize({ width: 100 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return { info, data };
  };
  const [icon, poster] = await Promise.all([servedFile('Same'), join(site, 'dist', 'brand', 'posters', 'same.webp')].map(seen));
  assert.deepEqual([icon.info.width, icon.info.height], [100, 150]);
  assert.deepEqual([icon.info.width, icon.info.height], [poster.info.width, poster.info.height], 'as high as the poster at the width shown');
  const mean = icon.data.reduce((sum, v, i) => sum + Math.abs(v - poster.data[i]), 0) / icon.data.length;
  assert.ok(mean < 4, `the same picture: ${mean} of 255 apart`);
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the image served is the file the sheet names, a WebP at an address without a hash, upright, never enlarged, what is transparent still transparent', async () => {
  assert.deepEqual(readdirSync(join(site, 'dist', 'brand', 'icons')).sort(), SHOWN.map((name) => `${slugOf(name)}.webp`).sort(), 'one per image shown, no other');
  const size = async (name) => {
    const { format, width, height } = await sharp(servedFile(name)).metadata();
    return [format, width, height];
  };
  assert.deepEqual(await size('Own'), ['webp', 300, 300]);
  assert.deepEqual(await size('Alone'), ['webp', 64, 32], 'a small one as it is');
  const pixel = async (name, x, y) => {
    const { data, info } = await sharp(servedFile(name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const [r, g, b, a] = data.subarray((y * info.width + x) * 4);
    return a < 8 ? 'clear' : r > 200 && b < 60 && g < 60 ? 'red' : b > 200 && r < 60 && g < 60 ? 'blue' : `${r}, ${g}, ${b}, ${a}`;
  };
  assert.deepEqual([await pixel('Own', 75, 150), await pixel('Own', 225, 150)], ['red', 'clear']);
  assert.deepEqual([await pixel('Alone', 16, 16), await pixel('Alone', 48, 16)], ['red', 'blue']);
  // Stored lying, red on its left: its file says a quarter turn, which puts the red at the top.
  assert.deepEqual(await size('Turned'), ['webp', 300, 600]);
  assert.deepEqual([await pixel('Turned', 150, 150), await pixel('Turned', 150, 450)], ['red', 'blue']);
});

// 4 -------------------------------------------------------------------------------------------------
test('4. an image too heavy, or longer than a WebP can be, is served lighter, whole: the build and check-dist pass', async () => {
  // What it is here for: over the ceiling as this site encodes an icon, were nothing done.
  const asked = await sharp(PROJECTS.Heavy.files['heavy.png']).resize({ width: 300, height: 16383, fit: 'inside' }).webp({ quality: 80 }).toBuffer();
  assert.ok(asked.length > MAX_BYTES, `${asked.length} bytes`);
  for (const [name, w, h] of [['Heavy', 400, 24000], ['Thread', 2, 40000], ['Ribbon', 40000, 2]]) {
    const bytes = statSync(servedFile(name)).size;
    assert.ok(bytes <= MAX_BYTES, `${name}: ${bytes} bytes`);
    const { width, height } = await sharp(servedFile(name)).metadata();
    assert.ok(Math.abs(width - (height * w) / h) <= 1 || Math.abs(height - (width * h) / w) <= 1, `${name}: ${width} × ${height}, the proportions of ${w} × ${h}`);
  }
});

// 5 -------------------------------------------------------------------------------------------------
test('5. without `icon`, the row is the one of the poster, or without an image for a project without a poster', () => {
  for (const name of ['Plain', 'Bare']) assert.equal(cellOf(site, name), posterCell(name), name);
  for (const name of Object.keys(PROJECTS)) assert.equal(cellOf(without, name), posterCell(name), `${name}, no icon in its sheet`);
  assert.ok(!existsSync(join(without, 'dist', 'brand', 'icons')), 'no image served');
});

// 6 -------------------------------------------------------------------------------------------------
test('6. an image that cannot be shown — absent, no image, cut short, its path or its extension refused, written by language, no text — leaves the poster, or nothing without one; the project is published, and the build says the project, the field and the cause', () => {
  const { products, problems } = snapshotOf(site);
  const report = readFileSync(join(site, SNAPSHOT_DIR, 'report.md'), 'utf8');
  for (const name of LEFT_OUT) {
    assert.equal(cellOf(site, name), posterCell(name), name);
    assert.ok(existsSync(join(site, 'dist', slugOf(name), 'index.html')), `${name}: its page`);
    assert.ok(!('icon' in products.find((p) => p.slug === slugOf(name))), `${name}: no icon in the catalog`);
    const said = problems.filter((p) => p.repo === name && p.field === 'icon');
    assert.equal(said.length, 1, `${name}: said once`);
    const start = `repository ${name} (9_Assets/zurp.yml): field \`icon\`: ${PROJECTS[name].why}`;
    assert.ok(said[0].message.startsWith(start), `${name}: ${said[0].message}`);
    assert.ok(log.includes(start), `${name}: in the build’s log`);
    assert.ok(report.includes(start), `${name}: in the report of the build`);
    // The engine leaves a value that is no text out itself; what the site finds never fails a strict build.
    if (name !== 'Number') {
      assert.equal(said[0].kind, 'org-notice', name);
      assert.ok(said[0].message.endsWith(`the organisation README shows ${PROJECTS[name].poster ? 'the poster' : 'no image'}`), said[0].message);
    }
  }
  assert.deepEqual([...new Set(problems.filter((p) => p.field === 'icon').map((p) => p.repo))].sort(), [...LEFT_OUT].sort(), 'nothing said of the others');
});

// 7 -------------------------------------------------------------------------------------------------
/** The engine's loader and the site's, on an organisation of one project, Gizmo, that GitHub serves; `icon` is its answer for the image. */
async function loadFromGitHub(icon) {
  const root = mkdtempSync(join(tmpdir(), 'zurp-icon-'));
  cpSync(join(ROOT, 'zurp-o-matic.yml'), join(root, 'zurp-o-matic.yml'));
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  const asked = [];
  const answer = (path) => {
    if (path.startsWith('/orgs/')) return Response.json([{ name: 'Gizmo', html_url: 'https://github.com/zUrp-Astronomics/Gizmo', license: null }]);
    if (path.endsWith('/Gizmo/releases')) return Response.json([]);
    if (path.endsWith('/Gizmo/contents/9_Assets/zurp.yml')) return new Response(sheetOf('Gizmo', { icon: 'icon.png' }));
    if (path.endsWith('/Gizmo/contents/9_Assets/icon.png')) return icon();
    return new Response('Not Found', { status: 404 });
  };
  const store = new Map();
  const context = {
    config: { root: pathToFileURL(`${root}/`) },
    logger: { info() {}, warn() {} },
    parseData: async ({ data }) => data,
    store: { clear: () => store.clear(), get: (id) => store.get(id), set: (entry) => store.set(entry.id, entry) },
  };
  const was = { fetch: globalThis.fetch, source: process.env.ZURP_CATALOG, token: process.env.ZURP_GITHUB_TOKEN };
  const restore = (key, value) => (value === undefined ? delete process.env[key] : (process.env[key] = value));
  globalThis.fetch = async (url, { headers }) => {
    const { pathname } = new URL(url);
    asked.push([pathname, headers.Authorization]);
    return answer(pathname);
  };
  Object.assign(process.env, { ZURP_CATALOG: 'github', ZURP_GITHUB_TOKEN: 'any-token' });
  try {
    await withProjectIcons(repoProductsLoader()).load(context);
    return { snapshot: snapshotOf(root), entry: store.get('gizmo').data, asked };
  } catch (error) {
    return { error, left: existsSync(join(root, SNAPSHOT_FILE)) };
  } finally {
    globalThis.fetch = was.fetch;
    restore('ZURP_CATALOG', was.source);
    restore('ZURP_GITHUB_TOKEN', was.token);
    rmSync(root, { recursive: true, force: true });
  }
}

test('7. on GitHub: the image is read with the token of the build; a read that fails otherwise than by an absent file fails the build, no snapshot left; an absent file does not', async () => {
  const read = await loadFromGitHub(() => new Response(PROJECTS.Own.files['pictures/own.png']));
  assert.ifError(read.error);
  assert.equal(read.snapshot.products[0].icon, 'icon.png');
  assert.deepEqual(read.asked.filter(([path]) => path.endsWith('/icon.png')), [['/repos/zUrp-Astronomics/Gizmo/contents/9_Assets/icon.png', 'Bearer any-token']]);

  for (const [what, icon] of Object.entries({
    'HTTP 500': () => new Response('down', { status: 500 }),
    'HTTP 403': () => new Response('rate limit', { status: 403 }),
    'socket hang up': () => { throw new Error('socket hang up'); },
  })) {
    const { error, left } = await loadFromGitHub(icon);
    assert.ok(error?.message.includes('/contents/9_Assets/icon.png') && error.message.includes(what), `${what}: ${error?.message}`);
    assert.equal(left, false, `${what}: no snapshot left`);
  }

  const gone = await loadFromGitHub(() => new Response('Not Found', { status: 404 }));
  assert.ifError(gone.error);
  assert.ok(!('icon' in gone.snapshot.products[0]) && !('icon' in gone.entry), 'none in the snapshot, none in the collection');
  assert.ok(gone.snapshot.problems.some((p) => p.field === 'icon' && p.message.includes('9_Assets/icon.png does not exist')));
});

// 8 -------------------------------------------------------------------------------------------------
test('8. `icon` changes the organisation README alone: every other file of the kit and of the site is the same, byte for byte, but for the images it adds', () => {
  // The day of the build, on every page: the two builds may be on either side of midnight.
  const text = (bytes) => bytes.toString('latin1').replace(/\d{4}-\d{2}-\d{2}/g, 'DAY');
  const same = (a, b, but) => {
    const [with_, without_] = [filesOf(a), filesOf(b)];
    for (const files of [with_, without_]) for (const f of files.keys()) if (but(f)) files.delete(f);
    assert.deepEqual([...with_.keys()], [...without_.keys()], 'the same files');
    for (const [f, bytes] of with_) assert.ok(bytes.equals(without_.get(f)) || text(bytes) === text(without_.get(f)), f);
    return with_;
  };
  const dist = same(join(site, 'dist'), join(without, 'dist'), (f) => f.startsWith(join('brand', 'icons')));
  for (const name of Object.keys(PROJECTS)) assert.equal(dist.has(join('brand', 'posters', `${slugOf(name)}.webp`)), Boolean(PROJECTS[name].poster), `${name}: the address of its poster`);
  const kit = same(...[site, without].map((root) => join(root, SNAPSHOT_DIR, 'readme-kit')), (f) => f === join('profile', 'README.md'));
  assert.ok(kit.has(join('readme-kit', 'repos', 'same.md')), 'the header blocks are compared');
});

// 9 -------------------------------------------------------------------------------------------------
test('9. the guide gives the norm with its two lines, and never says `icon` may be written by language', () => {
  const guide = kitFile(site, 'readme-kit/README.md');
  assert.ok(guide.includes('```yaml\nposter: affiche.png\nicon: affiche.png\n```'), 'the example of the norm');
  const start = guide.indexOf('### Un champ dans plusieurs langues');
  const section = guide.slice(start, guide.indexOf('\n### ', start + 1)).replace(/\s+/g, ' ');
  assert.ok(section.includes('Un champ propre au site, sauf `icon`, s\'écrit'), section);
  assert.match(section, /Les champs du moteur \([^)]*\) et `icon` s'écrivent une fois\./);
  assert.equal(section.split('`icon`').length, 3, 'named nowhere else there');
});
