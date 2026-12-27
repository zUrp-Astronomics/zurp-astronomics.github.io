// The page of every address that does not exist, dist/404.html (the name GitHub Pages serves): the
// image of zUrp Industries on black, and nothing else. It is not a page of the site's layout: one HTML
// file (public/404.html), its image inside it, the same on every site of zUrp Industries, copied as it is.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';

import { readConfig } from '../zurp-o-matic/config.mjs';

const DIST = readConfig(join(import.meta.dirname, '..')).files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';
// The image as it was given, never re-encoded.
const IMAGE = { bytes: 52424, sha256: '7823d4d0b86a5a4433d9275f9443cb44880ee8d4b12793fc40125e4b792d0fe8' };
const JPEG = 'data:image/jpeg;base64,';

const read = () => readFileSync(join(DIST, '404.html'), 'utf8');
const open = () => new JSDOM(read(), { url: 'https://site.test/x/y/z' }).window;

test('1. the build writes 404.html at the root of dist/ as it is in public/, its image inside it, the given one to the byte (1280 × 655 px, no metadata), and no JPEG beside it', { skip }, async () => {
  assert.ok(existsSync(join(DIST, '404.html')), 'dist/404.html');
  assert.ok(readFileSync(join(DIST, '404.html')).equals(readFileSync(join(import.meta.dirname, '../public/404.html'))), 'no build step makes it');
  const src = open().document.querySelector('img').getAttribute('src');
  assert.ok(src.startsWith(JPEG), 'the image is in the page');
  const image = Buffer.from(src.slice(JPEG.length), 'base64');
  assert.deepEqual({ bytes: image.length, sha256: createHash('sha256').update(image).digest('hex') }, IMAGE);
  const { format, width, height, exif, iptc } = await sharp(image).metadata();
  assert.deepEqual({ format, width, height, exif, iptc }, { format: 'jpeg', width: 1280, height: 655, exif: undefined, iptc: undefined });
  // The PNG files there are the icons of the site.
  assert.deepEqual(readdirSync(DIST).filter((f) => /\.jpe?g$/i.test(f)), [], 'no photo at the root of dist/');
});

test('2. the body is one link holding one image, and no text; the tab says « zUrp Industries »', { skip }, () => {
  const { document } = open();
  assert.equal(document.title, 'zUrp Industries');
  assert.deepEqual([...document.body.querySelectorAll('*')].map((e) => e.localName), ['a', 'img'], 'nothing of the site: no bar, no logo, no footer');
  assert.equal(document.body.textContent.trim(), '');
  // What a browser would show as text: the alternative text of an image that does not load, a tooltip, a style's `content`.
  assert.equal(document.querySelector('img').getAttribute('alt'), '');
  assert.equal(document.querySelector('[title]'), null);
  assert.doesNotMatch(document.querySelector('style').textContent, /\bcontent\s*:/);
});

test('3. the link covers the whole window and leads to /, reachable with the keyboard, with an accessible name', { skip }, () => {
  const window = open();
  const link = window.document.querySelector('a');
  assert.equal(link.getAttribute('href'), '/');
  const { position, inset, pointerEvents, display, visibility } = window.getComputedStyle(link);
  assert.deepEqual({ position, inset }, { position: 'fixed', inset: '0px' }, 'the whole window');
  assert.ok(pointerEvents !== 'none' && display !== 'none' && visibility !== 'hidden', 'clickable');
  assert.equal(link.tabIndex, 0, 'in the order of the Tab key');
  assert.equal(link.closest('[inert], [hidden], [aria-hidden]'), null);
  assert.match(link.getAttribute('aria-label'), /\S/);
});

test('4. it asks the network for nothing, no image, stylesheet, script, font nor icon, and its only link leads to /, at any depth', { skip }, () => {
  const { document } = open();
  const addresses = [...document.querySelectorAll('*')].flatMap((e) => ['href', 'src', 'srcset', 'data', 'poster', 'action'].filter((a) => e.hasAttribute(a)).map((a) => [e.localName, e.getAttribute(a)]));
  // `data:,` is the empty icon; what is in a `data:` address is in the page, and is asked of nobody.
  const outside = addresses.filter(([, address]) => !address.startsWith('data:'));
  assert.deepEqual(outside, [['a', '/']]);
  assert.deepEqual(addresses.filter((a) => !outside.includes(a)).map(([name]) => name), ['link', 'img'], 'the empty icon and the image');
  assert.equal(document.querySelector('link').getAttribute('href'), 'data:,');
  assert.equal(document.querySelector('script, base, meta[http-equiv]'), null);
  assert.doesNotMatch(read(), /url\(|@import|@font-face|\son\w+=/i);
});

test('5. nothing names the site that serves it, and it asks not to be indexed', { skip }, () => {
  assert.doesNotMatch(read(), /astronom/i);
  assert.match(open().document.querySelector('meta[name="robots"]').getAttribute('content'), /\bnoindex\b/);
});
