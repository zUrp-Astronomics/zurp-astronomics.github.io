// The icons of the site: every icon a page declares is a file of dist/, and /favicon.ico, which
// browsers request on their own, is there (scripts/lib/check-icons.mjs, run by scripts/check-dist.mjs).
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): 2 reads dist/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
