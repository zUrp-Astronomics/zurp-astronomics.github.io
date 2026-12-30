// A line of text as an image (text-line.mjs): in the font of the file it is given, on every machine,
// or an error that names the file. fontconfig is read once per process: each machine is a fontconfig
// configuration (FONTCONFIG_FILE) given to a process of its own, which draws a list of lines (`on`).
// A process costs more than the lines it draws: each of MACHINES draws those of every test in one
// (`drawnOn`), the lines a test needs in a process of their own aside.
//
// The fonts are the tests' only (test/fonts/, each licence beside its font): Barlow Condensed
// ExtraBold Italic, whose name Pango misreads; IBM Plex Mono Medium; and DejaVu Sans Mono, as wide as
// the latter within 1 %: the font that takes its place unseen by a measure of widths.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

import { textLine } from '../text-line.mjs';
import { ENGINE, PNG, SUITE } from './support.mjs';

const FONTS = join(SUITE, 'fonts');
const BARLOW = join(FONTS, 'BarlowCondensed-ExtraBoldItalic.ttf');
const PLEX = join(FONTS, 'IBMPlexMono-Medium.ttf');
const DEJAVU = join(FONTS, 'DejaVuSansMono.ttf');
const TEXT = 'Rock & <Roll>, 1986';
const WHITE = '#ffffff';

const dir = mkdtempSync(join(tmpdir(), 'engine-text-line-'));
after(() => rmSync(dir, { recursive: true, force: true }));

/** A machine: the path of its fontconfig configuration, `body`. */
function machine(name, body) {
  const file = join(dir, `${name}.conf`);
  mkdirSync(join(dir, 'cache'), { recursive: true });
  writeFileSync(file, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><cachedir>${join(dir, 'cache')}</cachedir>${body}</fontconfig>`);
  return file;
}
const OWN_FONTS = `<dir>${FONTS}</dir>`;
const HINTING = '<match target="font"><edit name="hintstyle" mode="assign"><const>hintslight</const></edit></match>';
/** A machine with fonts of its own, that gives `family` for a name it does not know, and smooths the edges in its own way. */
const giving = (name, family) => machine(name, `${OWN_FONTS}${HINTING}<match target="pattern"><edit name="family" mode="append_last" binding="weak"><string>${family}</string></edit></match>`);
/** A machine that gives `family` for every name, one it knows included. */
const replacing = (name, family) => machine(name, `${OWN_FONTS}<match target="pattern"><edit name="family" mode="assign_replace" binding="strong"><string>${family}</string></edit></match>`);

const MACHINES = {
  'no other font': machine('none', ''),
  'DejaVu Sans Mono by default': giving('gives-dejavu', 'DejaVu Sans Mono'),
  'IBM Plex Mono by default': giving('gives-plex', 'IBM Plex Mono'),
  'the machine of the suite': undefined,
};

/**
 * What a process of its own draws on a machine, for each of `jobs`: `{ text, options }`, a line of
 * textLine; `{ text, name, options }`, the same drawn by sharp with the font `name` written by hand.
 * One result each: `{ data, width, height }`, or `{ error }`, its message, with `missing`, its
 * `missingCharacters`, when it has that property.
 */
function on(fontconfig, jobs) {
  const script = `import sharp from 'sharp';
    import { textLine } from ${JSON.stringify(pathToFileURL(join(ENGINE, 'text-line.mjs')).href)};
    const byName = async (text, name, { fontFile, colour }) => {
      const { data, info } = await sharp({ text: { text: '<span foreground="' + colour + '">' + text + '</span>', font: name, fontfile: fontFile, dpi: 72, rgba: true } }).png().toBuffer({ resolveWithObject: true });
      return { data, width: info.width, height: info.height };
    };
    const out = [];
    for (const { text, name, options } of JSON.parse(process.argv.at(-1))) {
      try {
        const line = await (name ? byName(text, name, options) : textLine(text, options));
        out.push({ ...line, data: line.data.toString('base64') });
      } catch (e) {
        out.push({ error: e.message, ...('missingCharacters' in e && { missing: e.missingCharacters }) });
      }
    }
    process.stdout.write(JSON.stringify(out));`;
  const env = { ...process.env, ...(fontconfig && { FONTCONFIG_FILE: fontconfig }) };
  const { status, stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', script, '--', '--root', dir, JSON.stringify(jobs)], { cwd: ENGINE, env, encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(status, 0, stderr);
  return JSON.parse(stdout).map((r) => (r.error === undefined ? { ...r, data: Buffer.from(r.data, 'base64') } : r));
}

/** `drawing` fails with a message `expected` accepts, and is not the error of a character without a glyph. */
const refused = (drawing, expected, what) => assert.rejects(drawing, (e) => expected.test(e.message) && !('missingCharacters' in e), what);

const pixels = async ({ data }) => {
  const { data: raw, info } = await sharp(data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, at: (x, y) => [...raw.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)] };
};

/**
 * How far two lines are from each other: the share of the pixels of either whose ink is not in the
 * other, within a pixel around and 60 levels of 255 (the smoothing of the edges is the machine's); 1
 * when their sizes differ by more than 2 px.
 */
async function apart(one, two) {
  const [a, b] = await Promise.all([pixels(one), pixels(two)]);
  if (Math.abs(a.width - b.width) > 2 || Math.abs(a.height - b.height) > 2) return 1;
  const ink = (image, x, y) => (x < 0 || y < 0 || x >= image.width || y >= image.height ? 0 : image.at(x, y)[3]);
  const unlike = (p, q) => {
    let n = 0;
    for (let y = 0; y < p.height; y++) {
      for (let x = 0; x < p.width; x++) {
        const here = ink(p, x, y);
        if (![0, -1, 1].some((dy) => [0, -1, 1].some((dx) => Math.abs(here - ink(q, x + dx, y + dy)) <= 60))) n++;
      }
    }
    return n / (p.width * p.height);
  };
  return Math.max(unlike(a, b), unlike(b, a));
}
/**
 * The most two images of one font are apart, from a machine to another. At 64 px, the hinting of a
 * machine moves 0.6 % of the pixels at most; DejaVu Sans Mono at the size of IBM Plex Mono, 6 %.
 */
const SAME = 0.015;

const line = (fontFile, text = TEXT, more = {}) => ({ text, options: { fontFile, size: 64, colour: WHITE, ...more } });

/** The lines of test 1: the same on every machine, and one of a third font, to compare them with. */
const COMPARED = [line(BARLOW), line(PLEX)];
const OTHER_FONT = line(DEJAVU);
/**
 * The lines of test 2: a sentence, a letter, dots and dashes, at sizes from the smallest to a title's;
 * and a bar, so thin at 13 and 24 px that DejaVu Sans Mono, in the place of IBM Plex Mono, draws it
 * hardly wider at twice the size: only the heights of the two images tell.
 */
const linesOf = (file) => [TEXT, 'H', '.', '-', "'", '_', '|'].flatMap((text) => [4, 8, 13, 24, 64, 200].map((size) => line(file, text, { size })));
const DRAWN = [PLEX, BARLOW, DEJAVU].flatMap(linesOf);
/** The lines of test 4: a character two fonts have no glyph for, one the third has. */
const GLYPHS = [line(BARLOW, 'H→中'), line(PLEX, 'a😀b'), line(DEJAVU, 'H→'), line(PLEX, '中a😀b中')];

/** What each of MACHINES draws of those lines, in one process, the first time it is asked for. */
const machines = new Map();
/** What the machine `name` draws of `jobs`, among those lines: one result each, as `on` gives it. */
function drawnOn(name, jobs) {
  if (!machines.has(name)) {
    const every = [...COMPARED, OTHER_FONT, ...DRAWN, ...GLYPHS];
    const results = on(MACHINES[name], every);
    machines.set(name, new Map(every.map((job, i) => [JSON.stringify(job), results[i]])));
  }
  return jobs.map((job) => {
    const result = machines.get(name).get(JSON.stringify(job));
    assert.ok(result, `a line ${name} was not asked to draw: ${JSON.stringify(job)}`);
    return result;
  });
}

// 1 -------------------------------------------------------------------------------------------------
test('1. the same line in the same font on a machine without another font, on machines that give another by default, on this one; the same measure refuses a line in another font, DejaVu Sans Mono for IBM Plex Mono included, and the names a machine misreads', async () => {
  const [barlow, plex] = drawnOn('no other font', COMPARED);
  for (const name of Object.keys(MACHINES)) {
    const drawn = drawnOn(name, COMPARED);
    for (const [i, reference] of [barlow, plex].entries()) {
      assert.equal(drawn[i].error, undefined, name);
      const far = await apart(reference, drawn[i]);
      assert.ok(far < SAME, `${COMPARED[i].options.fontFile} on a machine with ${name}: ${far}`);
    }
  }

  // The measure bites: a line drawn in another font, on purpose.
  const [dejavu] = drawnOn('no other font', [OTHER_FONT]);
  for (const [what, a, b] of [['DejaVu Sans Mono for IBM Plex Mono', plex, dejavu], ['DejaVu Sans Mono for Barlow Condensed', barlow, dejavu], ['IBM Plex Mono for Barlow Condensed', barlow, plex]]) {
    const far = await apart(a, b);
    assert.ok(far > 10 * SAME, `${what}: ${far}`);
  }
  // Even at the same size of image, where only the shapes tell: DejaVu Sans Mono stretched to the image of IBM Plex Mono.
  const stretched = await sharp(dejavu.data).resize(plex.width, plex.height, { fit: 'fill' }).png().toBuffer();
  const far = await apart(plex, { data: stretched });
  assert.ok(far > 3 * SAME && far < 1, `DejaVu Sans Mono at the size of IBM Plex Mono: ${far}`);

  // And these machines do put another font in the place of a name Pango misreads, sharp saying nothing:
  // the trap is there. Alone on its machine, the same name gives the right font — in processes of their
  // own: a font drawn before in the same one would be another to match.
  const misread = { ...line(BARLOW, 'Rock and Roll, 1986'), name: 'Barlow Condensed ExtraBold Italic 64' };
  const right = line(BARLOW, 'Rock and Roll, 1986');
  const [wanted, alone] = on(MACHINES['no other font'], [right, misread]);
  assert.ok((await apart(wanted, alone)) < SAME, 'alone on its machine');
  for (const name of ['DejaVu Sans Mono by default', 'IBM Plex Mono by default']) {
    const [named] = on(MACHINES[name], [misread]);
    assert.equal(named.error, undefined, 'sharp says nothing');
    assert.ok((await apart(wanted, named)) > 10 * SAME, `${name}: another font drawn`);
  }
});

// 2 -------------------------------------------------------------------------------------------------
test('2. on a machine that puts another font in the place of the file\'s, the line fails and names the file — DejaVu Sans Mono for IBM Plex Mono included, at any size, for a dot as for a sentence, and not as for a character without a glyph; the same lines are drawn on the other machines', () => {
  for (const [name, family, files] of [
    ['puts-dejavu', 'DejaVu Sans Mono', [PLEX, BARLOW]],
    ['puts-plex', 'IBM Plex Mono', [DEJAVU, BARLOW]],
  ]) {
    const jobs = [...files.flatMap(linesOf), line(files[0], TEXT, { maxWidth: 100 }), line(files[0], TEXT, { spacing: 5 })];
    for (const [i, { error, missing }] of on(replacing(name, family), jobs).entries()) {
      const { text, options } = jobs[i];
      assert.equal(missing, undefined, `${family} for ${options.fontFile}: no character is said missing`);
      assert.ok(error?.includes(options.fontFile) && /another font/.test(error), `${family} for ${options.fontFile}, « ${text} » at ${options.size} px: ${error}`);
    }
  }
  for (const name of Object.keys(MACHINES)) {
    for (const [i, { error }] of drawnOn(name, DRAWN).entries()) assert.equal(error, undefined, `${name}: « ${DRAWN[i].text} » at ${DRAWN[i].options.size} px`);
  }
});

// 3 -------------------------------------------------------------------------------------------------
test('3. a file absent, or that is no font, is refused by its name: a name of a font, a folder, an empty file, a text, an image, a font cut short, a web font; none of these errors is that of a character without a glyph', async () => {
  const put = (name, bytes) => {
    writeFileSync(join(dir, name), bytes);
    return join(dir, name);
  };
  const font = readFileSync(PLEX);
  for (const [what, fontFile, expected] of [
    ['absent', join(dir, 'absent.ttf'), /cannot be read \(ENOENT\)/],
    ['a name of a font', 'IBM Plex Mono', /cannot be read \(ENOENT\)/],
    ['a folder', dir, /cannot be read \(EISDIR\)/],
    ['empty', put('empty.ttf', ''), /not a font/],
    ['a text', put('text.ttf', 'This is not a font, whatever its name says.\n'), /not a font/],
    ['an image', put('image.ttf', PNG), /not a font/],
    ['cut in its directory', put('directory.ttf', font.subarray(0, 40)), /not a font/],
    ['cut in its tables', put('cut.ttf', font.subarray(0, font.length / 2)), /not a font.*cut short/],
    ['a web font', put('web.woff2', Buffer.concat([Buffer.from('wOF2'), font.subarray(4)])), /not a font.*\.ttf or \.otf/],
  ]) {
    await assert.rejects(textLine('A', { fontFile, size: 20, colour: WHITE }), (e) => e.message.includes(fontFile) && expected.test(e.message) && !('missingCharacters' in e), what);
  }
  await refused(textLine('A', { size: 20, colour: WHITE }), /`fontFile`/);
});

// 4 -------------------------------------------------------------------------------------------------
test('4. a character the file has no glyph for is refused, with the file and the character named, on every machine — one that has a font to give for it included; its error gives the characters missing, each once, in `missingCharacters`', () => {
  for (const name of Object.keys(MACHINES)) {
    const [barlow, plex, dejavu, several] = drawnOn(name, GLYPHS);
    assert.ok(barlow.error?.includes(BARLOW) && barlow.error.includes('« 中 » (U+4E2D)'), `${name}: ${barlow.error}`);
    assert.ok(plex.error?.includes(PLEX) && plex.error.includes('« 😀 » (U+1F600)'), `${name}: ${plex.error}`);
    assert.equal(dejavu.error, undefined, `${name}: DejaVu Sans Mono has the arrow`);
    assert.deepEqual([barlow.missing.includes('中'), plex.missing, several.missing], [true, ['😀'], ['中', '😀']], name);
  }
});

// 5 -------------------------------------------------------------------------------------------------
test('5. the text as it is written, the size, the colour, the spacing, on a transparent ground, with the dimensions of the image', async () => {
  const draw = (text, more) => textLine(text, line(PLEX, text, more).options);

  // As it is: in a monospaced font, as many letters, as wide — an entity or a tag read would show.
  for (const text of ['H&H', 'H<H', 'H>H']) assert.equal((await draw(text)).width, (await draw('HHH')).width, text);
  assert.equal((await draw('H&amp;H')).width, (await draw('HHHHHHH')).width, 'an entity is its five characters');
  assert.equal((await draw('H<b>H</b>H')).width, (await draw('H'.repeat(10))).width, 'a tag is its characters');

  // The size, in px: the capital of IBM Plex Mono is 698 units high, of 1000.
  for (const size of [50, 100, 200]) assert.ok(Math.abs((await draw('H', { size })).height - 0.698 * size) <= 1.5, `${size} px`);

  // The colour, on a transparent ground; the dimensions are the image's.
  for (const [colour, rgb] of [['#336699', [0x33, 0x66, 0x99]], ['#fa0', [0xff, 0xaa, 0x00]]]) {
    const image = await draw('H H', { colour });
    const { format, width, height, hasAlpha } = await sharp(image.data).metadata();
    assert.deepEqual([format, width, height, hasAlpha], ['png', image.width, image.height, true]);
    const { at } = await pixels(image);
    const middle = Math.floor(height / 2);
    assert.equal(at(Math.floor(width / 2), middle)[3], 0, 'transparent between the letters');
    const inks = Array.from({ length: width }, (_, x) => at(x, middle)).filter((p) => p[3] === 255);
    assert.ok(inks.length > 10);
    for (const p of inks) assert.deepEqual(p.slice(0, 3), rgb, colour);
  }

  // The spacing, between the letters: n - 1 times.
  const bare = (await draw('HHHHH')).width;
  assert.equal((await draw('HHHHH', { spacing: 10 })).width, bare + 40);
  assert.equal((await draw('HHHHH', { spacing: -3 })).width, bare - 12);
});

// 6 -------------------------------------------------------------------------------------------------
test('6. a line wider than `maxWidth` is set smaller, whole, its spacing with it; one that fits is left as it is; one that cannot fit is refused', async () => {
  for (const [fontFile, spacing] of [[PLEX, 0], [BARLOW, 0], [PLEX, 8]]) {
    const { options } = line(fontFile, TEXT, { spacing });
    const full = await textLine(TEXT, options);
    for (const maxWidth of [full.width, full.width + 1, Infinity]) assert.ok((await textLine(TEXT, { ...options, maxWidth })).data.equals(full.data), `${maxWidth} px: as it is`);
    for (const share of [0.9, 0.5, 0.31]) {
      const maxWidth = Math.floor(full.width * share);
      const fitted = await textLine(TEXT, { ...options, maxWidth });
      assert.ok(fitted.width <= maxWidth && fitted.width > maxWidth * 0.93, `${fitted.width} px for ${maxWidth}`);
      assert.ok(Math.abs(fitted.height / full.height - fitted.width / full.width) < 0.05, 'in its proportions');
      // Whole, not cut: the full line reduced to its size is the same drawing.
      const reduced = await sharp(full.data).resize(fitted.width, fitted.height, { fit: 'fill' }).png().toBuffer();
      const far = await apart(fitted, { data: reduced });
      assert.ok(far < 0.1, `${fontFile} at ${maxWidth} px: ${far} from the full line reduced`);
    }
  }
  await refused(textLine(TEXT, line(PLEX, TEXT, { maxWidth: 5 }).options), /does not fit 5 px/);
});

// 7 -------------------------------------------------------------------------------------------------
test('7. the same inputs give the same bytes, twice in a process and from a process to another', async () => {
  const jobs = [line(BARLOW), line(PLEX, TEXT, { maxWidth: 300, spacing: 2 }), line(BARLOW)];
  const [first, second] = [on(undefined, jobs), on(undefined, jobs)];
  for (const i of jobs.keys()) assert.ok(first[i].data.equals(second[i].data), `line ${i}`);
  assert.ok(first[0].data.equals(first[2].data), 'twice in a process');
});

// 8 -------------------------------------------------------------------------------------------------
test('8. what is not a line to draw is refused, saying which option: an empty text, several lines, a size, a colour, a width or a spacing that is none', async () => {
  for (const [text, more, expected] of [
    ['', {}, /text is empty/],
    ['  ', {}, /text is empty/],
    [undefined, {}, /text is empty/],
    ['a\nb', {}, /one line only/],
    ['a\u2028b', {}, /one line only/],
    ['a', { size: 0 }, /`size`/],
    ['a', { size: '20' }, /`size`/],
    ['a', { colour: undefined }, /`colour`/],
    ['a', { colour: 'red" size="9999' }, /`colour`/],
    ['a', { maxWidth: 0 }, /`maxWidth`/],
    ['a', { maxWidth: NaN }, /`maxWidth`/],
    ['a', { spacing: NaN }, /`spacing`/],
  ]) await refused(textLine(text, line(PLEX, '', more).options), expected, `${JSON.stringify(text)} ${JSON.stringify(more)}`);
});
