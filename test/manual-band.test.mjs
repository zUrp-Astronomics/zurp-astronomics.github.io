// The band of the manual's tabs (ticket #180): on a product page with a manual, the row of its tabs
// sticks under the site's bar while the manual is read, shows the product's name at the left of the
// tabs once stuck, never wraps (it scrolls sideways, the selected tab brought into view), clips
// nothing a tab draws outside its box, and the manual's anchors land under the bar and the band; a
// page without a manual has nothing stuck but the bar.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. There is
// no layout engine here (jsdom computes none): the geometry is read from the CSS that the build wrote
// — every stylesheet of a page, inline or in dist/_astro/, cascaded on the page's elements by a small
// reader below (media queries at a desktop and a phone width, specificity, source order, the
// inheritance of what inherits, custom properties, calc()) — and the heights that matter are
// recomputed from the rules of what makes them: the bar's (its padding, its plate, its subtitle, its
// hairline) and the band's (its scroll box's padding, a tab's borders, padding and line). The
// behaviour — the band's `data-stuck`, the selected tab brought into the row's view, the panel
// brought under the band — is the page's script run in jsdom, the positions it reads given to it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';

const ROOT = join(import.meta.dirname, '..');
const DIST = readConfig(ROOT).files.dist;
const ORIGIN = 'https://site.test';
const WIDTHS = { desktop: 1024, phone: 375 };
const ROOT_FONT = 16;

const pageFile = (slug) => join(DIST, slug, 'index.html');
const productPages = existsSync(DIST)
  ? readdirSync(DIST, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(pageFile(d.name)) && readFileSync(pageFile(d.name), 'utf8').includes('data-repo-link'))
      .map((d) => d.name)
      .sort()
  : [];
const html = (slug) => readFileSync(pageFile(slug), 'utf8');
const WITH = productPages.filter((s) => /\sdata-manual[\s>]/.test(html(s)));
const WITHOUT = productPages.filter((s) => !WITH.includes(s));
const noDist = !WITH.length && 'no dist/ with a manual page: run the build first';

// --- A small reader of the built CSS ----------------------------------------------------------------

/** `text` split on `sep` outside of quotes, parentheses and brackets. */
function splitTop(text, sep) {
  const out = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if ((sep === ' ' ? /\s/.test(c) : c === sep) && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Offset of the `}` closing the block opened at `open`. */
function closing(css, open) {
  let depth = 0;
  let quote = null;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return css.length;
}

const isLength = (t) => /^(-?(\d+\.?\d*|\.\d+)(px|rem|em)|0|thin|medium|thick|calc\(.*\)|var\(.*\))$/.test(t);
const BORDER_WIDTHS = { thin: '1px', medium: '3px', thick: '5px' };
const SIDES = ['top', 'right', 'bottom', 'left'];

/** A declaration as longhands: the shorthands this test reads (margin, padding, border, outline, overflow, flex) expanded. */
function longhands(property, value) {
  const parts = splitTop(value, ' ');
  const four = (p) => {
    const [t, r = t, b = t, l = r] = parts;
    return [t, r, b, l].map((v, i) => [`${p}-${SIDES[i]}`, v]);
  };
  if (property === 'margin' || property === 'padding') return four(property);
  if (property === 'margin-inline' || property === 'padding-inline') {
    const p = property.split('-')[0];
    return [[`${p}-left`, parts[0]], [`${p}-right`, parts[1] ?? parts[0]]];
  }
  if (property === 'margin-block' || property === 'padding-block') {
    const p = property.split('-')[0];
    return [[`${p}-top`, parts[0]], [`${p}-bottom`, parts[1] ?? parts[0]]];
  }
  const widthOf = () => {
    if (parts.length === 1 && /^(none|0)$/.test(parts[0])) return '0';
    const w = parts.find(isLength) ?? 'medium';
    return BORDER_WIDTHS[w] ?? w;
  };
  if (property === 'border') return SIDES.map((s) => [`border-${s}-width`, widthOf()]);
  const side = property.match(/^border-(top|right|bottom|left)$/);
  if (side) return [[`border-${side[1]}-width`, widthOf()]];
  if (property === 'border-width') return four('border').map(([p, v]) => [`${p}-width`, BORDER_WIDTHS[v] ?? v]);
  if (property === 'outline') return [['outline-width', widthOf()]];
  if (property === 'overflow') return [['overflow-x', parts[0]], ['overflow-y', parts[1] ?? parts[0]]];
  if (property === 'flex') {
    if (value === 'none') return [['flex-grow', '0'], ['flex-shrink', '0']];
    if (value === 'auto') return [['flex-grow', '1'], ['flex-shrink', '1']];
    return [['flex-grow', parts[0]], ['flex-shrink', parts[1] && !isLength(parts[1]) ? parts[1] : '1']];
  }
  if (property === 'flex-flow') return parts.filter((p) => /wrap/.test(p)).map((p) => ['flex-wrap', p]);
  return [[property, value]];
}

function declarationsOf(body) {
  return splitTop(body, ';')
    .map((d) => d.match(/^(--[\w-]+|[-\w]+)\s*:\s*([\s\S]*)$/))
    .filter(Boolean)
    .flatMap(([, property, raw]) => {
      const important = /!important\s*$/i.test(raw);
      const value = raw.replace(/\s*!important\s*$/i, '').trim();
      const name = property.startsWith('--') ? property : property.toLowerCase();
      return (name.startsWith('--') ? [[name, value]] : longhands(name, value)).map(([p, v]) => ({ property: p, value: v, important }));
    });
}

/** The style rules of a stylesheet, each with the media it holds under (null: all). */
function rulesOf(css, media = null, out = []) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    const prelude = text.slice(i, open).split(';').pop().trim();
    const end = closing(text, open);
    const body = text.slice(open + 1, end);
    if (prelude.startsWith('@')) {
      const m = prelude.match(/^@media\s+([\s\S]*)$/i);
      if (m) rulesOf(body, media ? `${media} and ${m[1]}` : m[1], out);
      else if (/^@(supports|layer|container|scope)\b/i.test(prelude)) rulesOf(body, media, out);
    } else {
      out.push({ selectors: splitTop(prelude, ','), declarations: declarationsOf(body), media, order: out.length });
    }
    i = end + 1;
  }
  return out;
}

/** Whether a media query holds at `width` px, on a screen that has no preference and a mouse. */
function mediaHolds(media, width) {
  if (!media) return true;
  return media.split(/\s+and\s+(?![^(]*\))/).every((part) =>
    splitTop(part, ',').some((q) => {
      const c = q.replace(/\s+/g, '');
      if (/^(all|screen)$/i.test(c)) return true;
      let m = c.match(/^\(max-width:(\d+\.?\d*)px\)$/) ?? c.match(/^\(width<=(\d+\.?\d*)px\)$/);
      if (m) return width <= Number(m[1]);
      m = c.match(/^\(min-width:(\d+\.?\d*)px\)$/) ?? c.match(/^\(width>=(\d+\.?\d*)px\)$/);
      if (m) return width >= Number(m[1]);
      return false;
    }),
  );
}

/** A selector's specificity, as one comparable number. */
function specificity(selector) {
  let s = selector;
  // :where() counts nothing.
  for (let at = s.indexOf(':where('); at >= 0; at = s.indexOf(':where(')) {
    let depth = 0;
    let end = at + 6;
    for (; end < s.length; end++) {
      if (s[end] === '(') depth++;
      else if (s[end] === ')' && --depth === 0) break;
    }
    s = s.slice(0, at) + s.slice(end + 1);
  }
  const attributes = (s.match(/\[[^\]]*\]/g) ?? []).length;
  s = s.replace(/\[[^\]]*\]/g, '').replace(/:(not|is|has)\(/g, ' (');
  const ids = (s.match(/#[\w-]+/g) ?? []).length;
  const classes = (s.match(/\.[\w-]+/g) ?? []).length + (s.match(/(^|[^:]):[\w-]+/g) ?? []).length;
  const types = (s.match(/(^|[\s>+~(])[a-zA-Z][\w-]*/g) ?? []).length + (s.match(/::[\w-]+/g) ?? []).length;
  return ids * 1e6 + (classes + attributes) * 1e3 + types;
}

const matches = (el, selector) => {
  if (selector.includes('::')) return false;
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
};

/** The styles of a page, as its elements get them. */
function styled(doc) {
  const sheets = [...doc.querySelectorAll('style, link[rel~="stylesheet"]')].flatMap((n) => {
    if (n.tagName === 'STYLE') return [n.textContent];
    const href = n.getAttribute('href') ?? '';
    return href.startsWith('/') && !href.startsWith('//') ? [readFileSync(join(DIST, href.slice(1).split(/[?#]/)[0]), 'utf8')] : [];
  });
  const rules = [];
  for (const css of sheets) rulesOf(css, null, rules);
  rules.forEach((r, i) => (r.order = i));
  const cache = new Map();

  /** The declared values of `el` at `width`, the cascade applied. */
  const declared = (el, width) => {
    const key = `${width}`;
    let byWidth = cache.get(el);
    if (!byWidth) cache.set(el, (byWidth = new Map()));
    if (byWidth.has(key)) return byWidth.get(key);
    const won = new Map();
    const rank = new Map();
    const offer = (d, spec, order) => {
      const r = [d.important ? 1 : 0, spec, order];
      const was = rank.get(d.property);
      if (!was || r[0] > was[0] || (r[0] === was[0] && (r[1] > was[1] || (r[1] === was[1] && r[2] >= was[2])))) {
        rank.set(d.property, r);
        won.set(d.property, d.value);
      }
    };
    for (const rule of rules) {
      if (!mediaHolds(rule.media, width)) continue;
      const specs = rule.selectors.filter((s) => matches(el, s)).map(specificity);
      if (!specs.length) continue;
      const spec = Math.max(...specs);
      for (const d of rule.declarations) offer(d, spec, rule.order);
    }
    const inline = el.getAttribute?.('style');
    if (inline) for (const d of declarationsOf(inline)) offer(d, 1e9, Infinity);
    byWidth.set(key, won);
    return won;
  };

  const INHERITED = new Set(['line-height', 'font-size', 'font-family', 'white-space', 'color', 'visibility', 'letter-spacing', 'text-transform']);
  /** The value of `property` on `el` at `width`, inherited where it inherits; undefined if nothing sets it. */
  const value = (el, property, width) => {
    const own = declared(el, width).get(property);
    if (own !== undefined && own !== 'inherit') return own;
    if ((own === 'inherit' || property.startsWith('--') || INHERITED.has(property)) && el.parentElement) return value(el.parentElement, property, width);
    return undefined;
  };

  /** `raw` with its var() replaced by the custom properties of `el` at `width`. */
  const substitute = (el, raw, width) => {
    let out = raw;
    for (let at = out.indexOf('var('); at >= 0; at = out.indexOf('var(')) {
      let depth = 0;
      let end = at + 3;
      for (; end < out.length; end++) {
        if (out[end] === '(') depth++;
        else if (out[end] === ')' && --depth === 0) break;
      }
      const [name, fallback] = splitTop(out.slice(at + 4, end), ',');
      const v = value(el, name.trim(), width) ?? fallback;
      assert.ok(v !== undefined, `var(${name}) is not set on ${el.className || el.tagName}`);
      out = out.slice(0, at) + substitute(el, v, width) + out.slice(end + 1);
    }
    return out;
  };

  /** A length (or a number) of `el` at `width`, in px. */
  const length = (el, raw, width) => {
    if (raw === undefined) return 0;
    const v = substitute(el, raw, width).trim();
    if (BORDER_WIDTHS[v]) return parseFloat(BORDER_WIDTHS[v]);
    const expr = v
      .replace(/calc\(/g, '(')
      .replace(/(\d+\.?\d*|\.\d+)(rem|px|em)?/g, (_, n, unit) => (unit === 'rem' ? `(${n}*${ROOT_FONT})` : unit === 'em' ? `(${n}*${px(el.parentElement ?? el, 'font-size', width) || ROOT_FONT})` : `(${n})`));
    assert.match(expr, /^[\d.\s+\-*/()]+$/, `a length of ${el.className || el.tagName}: ${raw}`);
    return Function(`return ${expr}`)();
  };
  const px = (el, property, width) => length(el, value(el, property, width), width);
  /** The height of the line of `el` (font-size × a unitless line-height, or a length). */
  const line = (el, width) => {
    const lh = value(el, 'line-height', width);
    assert.ok(lh !== undefined && lh !== 'normal', `${el.className || el.tagName}: a line-height set, not normal`);
    const size = px(el, 'font-size', width) || ROOT_FONT;
    return /^\d*\.?\d+$/.test(lh) ? Number(lh) * size : length(el, lh, width);
  };
  return { rules, declared, value, length, px, line };
}

/** The page of `slug`, without JavaScript, and its styles. */
function staticPage(slug) {
  const doc = new JSDOM(html(slug)).window.document;
  return { doc, css: styled(doc) };
}

/** The page of `slug` loaded at `hash`, its inline scripts run (as test/manual-tabs.test.mjs does). */
function openPage(slug, hash = '') {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e));
  const dom = new JSDOM(html(slug), { url: `${ORIGIN}/${slug}/${hash}`, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole });
  const { window } = dom;
  const scrolled = [];
  window.Element.prototype.scrollIntoView = function () {
    scrolled.push(this);
  };
  window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  const inline = [...window.document.querySelectorAll('script:not([src])')];
  for (const script of inline.filter((x) => x.type !== 'module')) window.eval(script.textContent);
  for (const script of inline.filter((x) => x.type === 'module')) window.eval(`(() => {\n'use strict';\n${script.textContent}\n})();`);
  const doc = window.document;
  const manual = doc.querySelector('[data-manual]');
  const tabs = [...manual.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((t) => doc.getElementById(t.getAttribute('aria-controls')));
  return { window, doc, manual, band: manual.querySelector('[data-manual-band]'), row: manual.querySelector('[data-manual-scroll]'), tabs, panels, scrolled, errors };
}

const at = (el, rect) => {
  const r = { top: 0, bottom: 0, left: 0, right: 0, ...rect };
  el.getBoundingClientRect = () => ({ ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top });
};
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} px, expected ${b} px`);
const noErrors = (page) => assert.deepEqual(page.errors.map((e) => e.message), [], 'no script error');

/** The compact bar's height at `width`, from the rules of its parts (SiteHeader.astro). */
function barHeight({ doc, css }, width) {
  const bar = doc.querySelector('.site-bar');
  const inner = bar.querySelector('.site-head-inner');
  const title = bar.querySelector('.site-head-title');
  const home = bar.querySelector('.site-head-home');
  const plate = bar.querySelector('.site-head-plate');
  const subtitle = bar.querySelector('.site-head-subtitle');
  const rule = bar.querySelector('.site-head-rule');
  // What the sum below takes for granted: the plate is the title's only content, block in a
  // line-height 0 title; the container has no vertical padding; the subtitle holds on one line;
  // nothing but the container is in the bar's flow (the button of the languages is positioned).
  assert.equal(css.value(title, 'line-height', width), '0', 'the title has line-height 0');
  assert.equal(css.value(home, 'display', width), 'block');
  assert.equal(css.value(plate, 'display', width), 'block');
  assert.equal(css.px(inner, 'padding-top', width) + css.px(inner, 'padding-bottom', width), 0, 'the container has no vertical padding');
  assert.equal(css.value(subtitle, 'white-space', width), 'nowrap', 'the subtitle on one line');
  for (const child of bar.children) if (child !== inner) assert.ok(['absolute', 'fixed'].includes(css.value(child, 'position', width)), `${child.className}: out of the bar's flow`);
  const [w, h = 1] = css.value(plate, 'aspect-ratio', width).split('/').map(Number);
  return (
    css.px(bar, 'padding-top', width) +
    css.px(bar, 'padding-bottom', width) +
    css.px(home, 'width', width) * (h / w) +
    css.px(subtitle, 'margin-top', width) +
    css.line(subtitle, width) +
    css.px(subtitle, 'margin-bottom', width) +
    css.px(rule, 'margin-top', width) +
    css.px(rule, 'border-top-width', width) +
    css.px(rule, 'height', width) +
    css.px(rule, 'border-bottom-width', width)
  );
}

/** The outer height of a box whose content is one line. */
const boxHeight = (css, el, width) =>
  ['border-top-width', 'padding-top', 'padding-bottom', 'border-bottom-width'].reduce((sum, p) => sum + css.px(el, p, width), css.line(el, width));

/** The band's height at `width`, from the rules of its parts (ManualTabs.astro, V2Layout.astro, the page's link). */
function bandHeight({ doc, css }, width) {
  const band = doc.querySelector('[data-manual-band]');
  const row = band.querySelector('[data-manual-scroll]');
  const name = band.querySelector('.manual-name');
  const tabs = [...row.querySelectorAll('[role="tab"]')];
  const link = row.querySelector('[data-repo-link]');
  const items = Math.max(...tabs.map((t) => boxHeight(css, t, width)), boxHeight(css, link, width));
  const rowHeight = css.px(row, 'padding-top', width) + items + css.px(row, 'padding-bottom', width);
  const nameHeight = css.px(name, 'margin-top', width) + css.line(name, width) + css.px(name, 'margin-bottom', width);
  return ['padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width'].reduce((sum, p) => sum + css.px(band, p, width), Math.max(rowHeight, nameHeight));
}

// --- The CSS -----------------------------------------------------------------------------------------

test('0. dist/ holds product pages with a manual (Basilisk, Cyclops, Kraken) and without one', { skip: noDist }, () => {
  for (const slug of ['basilisk', 'cyclops', 'kraken']) assert.ok(WITH.includes(slug), `dist/${slug}: a manual`);
  assert.ok(WITHOUT.length > 0, 'a product page without a manual');
});

for (const slug of WITH) {
  test(`${slug}: the band in the built CSS`, async (t) => {
    const page = staticPage(slug);
    const { doc, css } = page;
    const html_ = doc.documentElement;
    const bar = doc.querySelector('.site-bar');
    const manual = doc.querySelector('[data-manual]');
    const band = manual.querySelector('[data-manual-band]');
    const row = band?.querySelector('[data-manual-scroll]');
    const list = band?.querySelector('[role="tablist"]');
    const tabs = [...manual.querySelectorAll('[role="tab"]')];
    const link = doc.querySelector('[data-repo-link]');

    await t.test('1. the band sticks right under the bar, at both widths; its containing block is the manual; under the bar', () => {
      assert.ok(band, 'a band [data-manual-band]');
      assert.ok(band.classList.contains('z2-tabrow'), 'the band is the row of the tabs (.z2-tabrow)');
      assert.equal(band.parentElement, manual, 'its parent, the sticky\'s containing block, is the manual: it comes unstuck at the end of the shown panel');
      for (const [w, width] of Object.entries(WIDTHS)) {
        const barH = barHeight(page, width);
        near(css.length(html_, 'var(--site-bar-h)', width), barH, `${w}: --site-bar-h is the bar's height`);
        assert.equal(css.value(bar, 'position', width), 'sticky', `${w}: the bar is sticky`);
        near(css.px(bar, 'top', width), 0, `${w}: the bar's top`);
        assert.equal(css.value(band, 'position', width), 'sticky', `${w}: the band is sticky`);
        near(css.px(band, 'top', width), barH, `${w}: the band's top, the bar's height — neither under it nor apart from it`);
        const z = Number(css.value(band, 'z-index', width));
        assert.ok(z > 0 && z < Number(css.value(bar, 'z-index', width)), `${w}: the band (z-index ${z}) over the page, under the bar`);
        for (let e = manual; e && e.tagName !== 'BODY'; e = e.parentElement) {
          for (const p of ['overflow-x', 'overflow-y', 'contain']) {
            const v = css.value(e, p, width);
            assert.ok(v === undefined || v === 'visible' || (p === 'contain' && v === 'none'), `${w}: ${e.tagName}.${e.className} has ${p}: ${v} — the band would stick to it`);
          }
        }
      }
    });

    await t.test('2. the product\'s name: in the band, at the left of the tabs, out of the tab list, no heading; shown once the band is stuck, hidden before, shown without JavaScript', () => {
      const name = band.querySelector('.manual-name');
      assert.ok(name, 'a name in the band');
      assert.equal(name.textContent.trim(), doc.querySelector('h1').textContent.trim(), 'the product\'s name, as the h1 says it');
      assert.ok(!/^H[1-6]$/.test(name.tagName), 'not a heading');
      assert.equal(name.closest('[role="tablist"]'), null, 'out of the tab list');
      assert.ok(name.compareDocumentPosition(list) & 4, 'before the tab list, at its left');
      assert.equal([...doc.querySelectorAll('h1')].filter((h) => !h.closest('[data-manual-text]')).length, 1, 'the page\'s one h1 (a manual\'s own titles aside)');
      for (const [w, width] of Object.entries(WIDTHS)) {
        // The name's display with the band's `data-stuck` as the script writes it (null: no script).
        const display = (stuck) => {
          if (stuck !== null) band.setAttribute('data-stuck', stuck);
          const d = styled(doc).value(name, 'display', width);
          band.removeAttribute('data-stuck');
          return d;
        };
        assert.equal(display('false'), 'none', `${w}: not stuck, the name is hidden`);
        assert.notEqual(display('true'), 'none', `${w}: stuck, the name is shown`);
        assert.notEqual(display(null), 'none', `${w}: without JavaScript, the name is shown`);
      }
    });

    await t.test('3. one line: nothing wraps, the tab list and the link in a box that scrolls sideways, never centred', () => {
      assert.ok(row && row.contains(list) && row.contains(link), 'the tab list and the link in the scroll box');
      for (const [w, width] of Object.entries(WIDTHS)) {
        for (const el of [band, row, list]) {
          const wrap = css.value(el, 'flex-wrap', width);
          assert.ok(wrap === undefined || wrap === 'nowrap', `${w}: ${el.className} does not wrap (${wrap})`);
          const justify = css.value(el, 'justify-content', width);
          assert.ok(!/center|space-(around|evenly)/.test(justify ?? ''), `${w}: ${el.className} is not centred (${justify}): its start would be out of reach`);
        }
        assert.ok(['auto', 'scroll'].includes(css.value(row, 'overflow-x', width)), `${w}: the scroll box scrolls sideways`);
        near(css.px(row, 'min-width', width), 0, `${w}: the scroll box shrinks to the room left (min-width 0)`);
        assert.equal(css.value(list, 'flex-shrink', width), '0', `${w}: the tab list keeps its width`);
        assert.equal(css.value(link, 'flex-shrink', width), '0', `${w}: the link keeps its width`);
        for (const tab of tabs) assert.equal(css.value(tab, 'white-space', width), 'nowrap', `${w}: a tab on one line`);
      }
    });

    await t.test('4. nothing a tab or the link draws outside its box is clipped by the scroll box: the selected tab raised and shadowed, the focus rings', () => {
      const rulesWith = (re) => css.rules.filter((r) => r.selectors.some((s) => re.test(s)));
      const decl = (re, property) => rulesWith(re).flatMap((r) => r.declarations.filter((d) => d.property === property).map((d) => d.value));
      const selected = /\.manual-tab\b[^\s,]*\[aria-selected=["']?true/;
      const raise = Math.max(0, ...decl(selected, 'transform').map((v) => -parseFloat(v.match(/translateY\((-?[\d.]+)px\)/)?.[1] ?? '0')));
      assert.ok(raise > 0, 'the selected tab is raised');
      const shadow = decl(selected, 'box-shadow').map((v) => v.match(/^(-?[\d.]+)px\s+(-?[\d.]+)px/)).filter(Boolean).map((m) => [Number(m[1]), Number(m[2])]);
      assert.ok(shadow.length, 'the selected tab casts a shadow');
      const ring = (re) => Math.max(...rulesWith(re).map((r) => {
        const get = (p) => r.declarations.find((d) => d.property === p)?.value;
        return get('outline-width') === undefined ? 0 : parseFloat(BORDER_WIDTHS[get('outline-width')] ?? get('outline-width')) + parseFloat(get('outline-offset') ?? '0');
      }));
      const tabRing = ring(/\.manual-tab\b[^\s,]*:focus-visible/);
      const linkRing = ring(/(^|\s)a:focus-visible$/);
      assert.ok(tabRing > 0 && linkRing > 0, 'the rings are found');
      for (const [w, width] of Object.entries(WIDTHS)) {
        const pad = Object.fromEntries(SIDES.map((s) => [s, css.px(row, `padding-${s}`, width)]));
        assert.ok(pad.top >= raise + tabRing, `${w}: padding-top ${pad.top} px holds the raised tab's ring (${raise} + ${tabRing} px)`);
        assert.ok(pad.top >= linkRing, `${w}: padding-top ${pad.top} px holds the link's ring (${linkRing} px)`);
        for (const s of ['left', 'right']) assert.ok(pad[s] >= Math.max(tabRing, linkRing), `${w}: padding-${s} ${pad[s]} px holds the rings`);
        assert.ok(pad.right >= Math.max(...shadow.map(([x]) => x)), `${w}: padding-right holds the selected tab's shadow`);
        assert.ok(pad.bottom >= Math.max(tabRing, linkRing, ...shadow.map(([, y]) => y - raise)), `${w}: padding-bottom ${pad.bottom} px holds the rings and the shadow`);
        assert.ok([undefined, 'visible'].includes(css.value(band, 'overflow-x', width)) && [undefined, 'visible'].includes(css.value(band, 'overflow-y', width)), `${w}: the band clips nothing`);
      }
    });

    await t.test('5. the anchors land under the bar and the band, at both widths: the panels, #install, #fab and everything in a panel', () => {
      const targets = [...manual.querySelectorAll('[role="tabpanel"], [role="tabpanel"] [id], [role="tabpanel"] h2, [role="tabpanel"] h3')];
      for (const id of ['install', 'fab']) if (doc.getElementById(id)) assert.ok(targets.includes(doc.getElementById(id)), `#${id} is a target of the manual`);
      for (const [w, width] of Object.entries(WIDTHS)) {
        const barH = barHeight(page, width);
        const bandH = bandHeight(page, width);
        near(css.length(manual, 'var(--manual-band-h)', width), bandH, `${w}: --manual-band-h is the band's height`);
        const padding = css.px(html_, 'scroll-padding-top', width);
        near(padding, barH, `${w}: on a product page the scroll padding is the bar's height (the band's tabs out of it: focusing one never scrolls)`);
        for (const target of targets) {
          const margin = css.px(target, 'scroll-margin-top', width);
          assert.ok(padding + margin >= barH + bandH, `${w}: ${target.id ? `#${target.id}` : target.tagName} lands ${padding + margin} px down, under the bar and the band (${barH + bandH} px)`);
        }
      }
    });

    await t.test('6. the GitHub link stays on the row, at the right of the tabs, out of the tab list, in the Tab order', () => {
      assert.ok(band.contains(link), 'in the band');
      assert.equal(link.closest('[role="tablist"]'), null, 'out of the tab list');
      assert.ok(list.compareDocumentPosition(link) & 4, 'after the tab list, at its right');
      assert.notEqual(link.getAttribute('tabindex'), '-1', 'in the Tab order');
      for (const [w, width] of Object.entries(WIDTHS)) assert.equal(css.value(link, 'margin-left', width), 'auto', `${w}: pushed to the right end while the row fits`);
    });
  });
}

test('7. a product page without a manual: nothing stuck but the bar; the row of its GitHub link is no band', { skip: noDist }, () => {
  for (const slug of WITHOUT) {
    const { doc, css } = staticPage(slug);
    const row = doc.querySelector('[data-repo-link]').closest('.z2-tabrow');
    assert.ok(row, `${slug}: the link's row`);
    assert.equal(doc.querySelector('[data-manual-band], .manual-name, [data-manual-scroll]'), null, `${slug}: no band`);
    // The elements a rule may stick or fix, then those it does.
    const may = css.rules.filter((r) => r.declarations.some((d) => d.property === 'position' && /sticky|fixed/.test(d.value))).flatMap((r) => r.selectors);
    const candidates = [...new Set(may.flatMap((s) => {
      if (s.includes('::')) return [];
      try {
        return [...doc.querySelectorAll(s)];
      } catch {
        return [];
      }
    }))];
    for (const [w, width] of Object.entries(WIDTHS)) {
      const stuck = candidates.filter((e) => ['sticky', 'fixed'].includes(css.value(e, 'position', width)));
      assert.deepEqual(stuck.map((e) => e.className), [doc.querySelector('.site-bar').className], `${slug}, ${w}: only the bar sticks`);
      assert.equal(css.value(row, 'flex-wrap', width), 'wrap', `${slug}, ${w}: the row as it was`);
    }
  }
});

// --- The script --------------------------------------------------------------------------------------

for (const slug of WITH) {
  test(`${slug}: the band in the browser`, async (t) => {
    await t.test('8. data-stuck: false at load, true once the band is drawn below the top of the shown panel, false again above', () => {
      const page = openPage(slug);
      const shownPanel = page.panels.find((p) => !p.hidden);
      assert.equal(page.band.dataset.stuck, 'false', 'at load, at its place');
      at(page.band, { top: 98, bottom: 170 });
      at(shownPanel, { top: -400, bottom: 600 });
      page.window.dispatchEvent(new page.window.Event('scroll'));
      assert.equal(page.band.dataset.stuck, 'true', 'scrolled into the manual: stuck');
      at(page.band, { top: 300, bottom: 372 });
      at(shownPanel, { top: 372, bottom: 1400 });
      page.window.dispatchEvent(new page.window.Event('scroll'));
      assert.equal(page.band.dataset.stuck, 'false', 'back above: at its place');
      noErrors(page);
    });

    await t.test('9. the selected tab is brought into the visible part of the row, the row only', () => {
      const page = openPage(slug);
      const { row, tabs, window } = page;
      let left = 0;
      Object.defineProperty(row, 'scrollLeft', { configurable: true, get: () => left, set: (v) => (left = v) });
      const pad = parseFloat(window.getComputedStyle(row).paddingLeft) || 0;
      at(row, { left: 0, right: 200, top: 0, bottom: 60 });
      tabs.forEach((tab, i) => at(tab, { left: 10 + i * 150, right: 150 + i * 150, top: 10, bottom: 50 }));
      const last = tabs.length - 1;
      page.scrolled.length = 0;
      tabs[last].click();
      near(left, 150 + last * 150 - (200 - pad), `the last tab chosen: the row scrolled to its right edge`);
      left = 400;
      at(tabs[0], { left: -380, right: -240, top: 10, bottom: 50 });
      tabs[0].click();
      near(left, 400 - (pad + 380), 'the first tab chosen: the row scrolled back to its left edge');
      assert.deepEqual(page.scrolled, [], 'the page did not scroll');
      noErrors(page);
    });

    await t.test('10. a tab chosen from the stuck band, past its panel\'s top: the panel brought back under the band; at its place, nothing scrolls', () => {
      const page = openPage(slug);
      const { band, tabs, panels } = page;
      at(band, { top: 98, bottom: 170 });
      panels.forEach((p) => at(p, { top: -900, bottom: 200 }));
      tabs[1].click();
      assert.deepEqual(page.scrolled, [panels[1]], 'stuck, deep in the manual: the chosen panel brought under the band');
      page.scrolled.length = 0;
      at(band, { top: 300, bottom: 372 });
      panels.forEach((p) => at(p, { top: 372, bottom: 1400 }));
      tabs[0].click();
      assert.deepEqual(page.scrolled, [], 'at its place: the page does not scroll');
      noErrors(page);
    });
  });
}
