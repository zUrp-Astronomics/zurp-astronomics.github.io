// The icons of the site: every icon a page declares is a file of dist/, and /favicon.ico, which
// browsers request on their own, is there (scripts/lib/check-icons.mjs, run by scripts/check-dist.mjs);
// each one shows the drawing of src/assets/brand/avatar.png, whole or cropped (src/lib/site-icons.ts).
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): 2 and 3 read dist/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import sharp from 'sharp';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { iconProblems, iconsOf, readsIcons } from '../scripts/lib/check-icons.mjs';

const ROOT = join(import.meta.dirname, '..');
const { site, files } = readConfig(ROOT);
const DIST = files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';

test('1. what is an icon of a page: a <link> of its <head> whose `rel` says so, however it is written; its address is a file of dist/, from the root or from the page; one inside the page (`data:`) is no file; the benches are not read', () => {
  const head = (links) => `<!doctype html><html><head>${links}</head><body><link rel="icon" href="/body.png"></body></html>`;
  assert.deepEqual(iconsOf(head(`<link rel="stylesheet" href="/a.css"><link href='/b.png' rel='shortcut icon'><LINK REL=apple-touch-icon HREF=/c.png><link rel="mask-icon" href="/d.svg"><!-- <link rel="icon" href="/old.png"> --><link rel="icon">`)), ['/b.png', '/c.png', '/d.svg', '']);
  assert.deepEqual(['index.html', '404.html', 'kraken/index.html', 'kraken/bench/1/kraken_bench.html', 'a.css'].map(readsIcons), [true, true, true, false, false]);

  const distDir = mkdtempSync(join(tmpdir(), 'zurp-icons-'));
  try {
    mkdirSync(join(distDir, 'kraken'));
    for (const file of ['favicon.ico', 'a.png', 'kraken/b.png']) writeFileSync(join(distDir, file), 'x');
    const problems = (href, rel = 'kraken/index.html') => iconProblems([{ rel, html: head(`<link rel="icon" href="${href}">`) }], { distDir, site }).problems;
    for (const href of ['/a.png', '/a.png?v=2', '../a.png', 'b.png', `${site}/a.png`, 'data:,']) assert.deepEqual(problems(href), [], href);
    // `/kraken/` is a folder; an icon kept elsewhere is no file of dist/ either.
    for (const href of ['/b.png', '/kraken/', '', 'https://elsewhere.test/a.png']) assert.deepEqual(problems(href), [`dist/kraken/index.html: its icon ${href || '(no address)'} is not a file of dist/`], href);
  } finally {
    rmSync(distDir, { recursive: true, force: true });
  }
});

test('2. scripts/check-dist.mjs on the dist/ the build wrote: it passes as built, each page of the site declaring its icons; it fails, the page and the icon named, when an icon they declare is gone or one page declares another, and when /favicon.ico is gone', { skip }, () => {
  assert.ok(iconsOf(readFileSync(join(DIST, 'index.html'), 'utf8')).length > 0, 'the home page declares icons');
  assert.ok(iconsOf(readFileSync(join(DIST, 'kraken', 'index.html'), 'utf8')).length > 0, 'a product page too');
  const copy = mkdtempSync(join(tmpdir(), 'zurp-dist-icons-'));
  const run = () => spawnSync(process.execPath, [join(ROOT, 'scripts', 'check-dist.mjs'), copy], { cwd: ROOT, encoding: 'utf8' });
  const fails = (...said) => {
    const { status, stdout, stderr } = run();
    assert.equal(status, 1, stdout);
    for (const line of said) assert.ok(stderr.includes(line), `${line}\n${stderr}`);
  };
  try {
    cpSync(DIST, copy, { recursive: true });
    const whole = run();
    assert.equal(whole.status, 0, whole.stderr);
    // An icon whose route is gone: every page declares it.
    rmSync(join(copy, 'favicon-32.png'));
    fails('dist/index.html: its icon /favicon-32.png is not a file of dist/', 'dist/kraken/index.html: its icon /favicon-32.png is not a file of dist/');
    cpSync(join(DIST, 'favicon-32.png'), join(copy, 'favicon-32.png'));
    // One page alone declares an icon under another name.
    const page = join(copy, 'kraken', 'index.html');
    const html = readFileSync(page, 'utf8');
    writeFileSync(page, html.replace('href="/apple-touch-icon.png"', 'href="/apple-icon.png"'));
    fails('dist/kraken/index.html: its icon /apple-icon.png is not a file of dist/');
    writeFileSync(page, html);
    // The one no page declares.
    rmSync(join(copy, 'favicon.ico'));
    fails('missing file: dist/favicon.ico');
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

test('3. what the published icons show: the avatar and the large icons, the complete drawing; the tab icons, both images of /favicon.ico included, its square of 400 px at 40 px from each edge', { skip }, async () => {
  const drawing = join(ROOT, 'src', 'assets', 'brand', 'avatar.png');
  const pixels = (image) => image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const shows = async (name, png, size, part) => {
    const shown = await pixels(sharp(png));
    assert.deepEqual([shown.info.width, shown.info.height], [size, size], `${name}: its size`);
    const expected = await pixels(sharp(drawing).extract(part).resize(size, size, { kernel: 'lanczos3' }));
    assert.ok(shown.data.equals(expected.data), `${name}: not the part of the drawing it should show`);
  };
  const whole = { left: 0, top: 0, width: 480, height: 480 };
  const cropped = { left: 40, top: 40, width: 400, height: 400 };
  const file = (name) => readFileSync(join(DIST, name));

  await shows('/brand/avatar.png', file('brand/avatar.png'), 480, whole);
  await shows('/icon-192.png', file('icon-192.png'), 192, whole);
  await shows('/apple-touch-icon.png', file('apple-touch-icon.png'), 180, whole);
  await shows('/favicon-16.png', file('favicon-16.png'), 16, cropped);
  await shows('/favicon-32.png', file('favicon-32.png'), 32, cropped);
  // An ICO: 6 bytes, the count of images in the last two, then 16 per image, its length and its offset at 8 and 12.
  const ico = file('favicon.ico');
  assert.equal(ico.readUInt16LE(4), 2, '/favicon.ico: two images');
  for (const [i, size] of [16, 32].entries()) {
    const [length, offset] = [8, 12].map((at) => ico.readUInt32LE(6 + 16 * i + at));
    await shows(`/favicon.ico, ${size} px`, ico.subarray(offset, offset + length), size, cropped);
  }
});
