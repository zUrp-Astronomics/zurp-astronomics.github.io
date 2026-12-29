// What the tests of the site's geometry share: a small reader of the CSS the build wrote, and the
// height of the compact bar computed with it. jsdom lays nothing out: every stylesheet of a page of
// dist/, inline or in dist/_astro/, is cascaded on the page's elements (media queries at a width,
// container queries and `cqw` where the container is as wide as the page, specificity, source order, the
// inheritance of what inherits, custom properties, calc(), min(), max() and clamp()), and the tests
// recompute the sizes from the rules.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readConfig } from '../zurp-o-matic/config.mjs';

const DIST = readConfig(join(import.meta.dirname, '..')).files.dist;
export const ROOT_FONT = 16;

/** `text` split on `sep` outside of quotes, parentheses and brackets. */
export function splitTop(text, sep) {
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

export const isLength = (t) => /^(-?(\d+\.?\d*|\.\d+)(px|rem|em)|0|thin|medium|thick|calc\(.*\)|var\(.*\))$/.test(t);
export const BORDER_WIDTHS = { thin: '1px', medium: '3px', thick: '5px' };
export const SIDES = ['top', 'right', 'bottom', 'left'];
const BORDER_STYLES = /^(none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/;

/** A declaration as longhands: the shorthands this test reads (margin, padding, inset, border, outline, overflow, flex) expanded. */
function longhands(property, value) {
  const parts = splitTop(value, ' ');
  const four = (p) => {
    const [t, r = t, b = t, l = r] = parts;
    return [t, r, b, l].map((v, i) => [`${p}-${SIDES[i]}`, v]);
  };
  if (property === 'margin' || property === 'padding') return four(property);
  if (property === 'inset') return four(property).map(([p, v]) => [p.replace('inset-', ''), v]);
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
  // A border's side: its width, its style and its colour (`none` and `currentcolor` where unsaid).
  const sideOf = (s) => {
    const width = parts.find(isLength);
    return [
      [`border-${s}-width`, widthOf()],
      [`border-${s}-style`, parts.find((p) => BORDER_STYLES.test(p)) ?? 'none'],
      [`border-${s}-color`, parts.filter((p) => p !== width && !BORDER_STYLES.test(p)).join(' ') || 'currentcolor'],
    ];
  };
  if (property === 'border') return SIDES.flatMap(sideOf);
  const side = property.match(/^border-(top|right|bottom|left)$/);
  if (side) return sideOf(side[1]);
  if (property === 'border-width') return four('border').map(([p, v]) => [`${p}-width`, BORDER_WIDTHS[v] ?? v]);
  if (property === 'border-color') return four('border').map(([p, v]) => [`${p}-color`, v]);
  if (property === 'outline') return sideOf('top').map(([p, v]) => [p.replace('border-top', 'outline'), v]);
  if (property === 'overflow') return [['overflow-x', parts[0]], ['overflow-y', parts[1] ?? parts[0]]];
  if (property === 'flex') {
    if (value === 'none') return [['flex-grow', '0'], ['flex-shrink', '0']];
    if (value === 'auto') return [['flex-grow', '1'], ['flex-shrink', '1']];
    return [['flex-grow', parts[0]], ['flex-shrink', parts[1] && !isLength(parts[1]) ? parts[1] : '1']];
  }
  if (property === 'flex-flow') return parts.filter((p) => /wrap/.test(p)).map((p) => ['flex-wrap', p]);
  if (property === 'gap') return [['row-gap', parts[0]], ['column-gap', parts[1] ?? parts[0]]];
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

/** The style rules of a stylesheet, each with the media and the container query it holds under (null: all). */
function rulesOf(css, media = null, out = [], container = null) {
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
      const c = prelude.match(/^@container\s*([\s\S]*)$/i);
      if (m) rulesOf(body, media ? `${media} and ${m[1]}` : m[1], out, container);
      else if (c) rulesOf(body, media, out, container ? `${container} and ${c[1]}` : c[1]);
      else if (/^@(supports|layer|scope)\b/i.test(prelude)) rulesOf(body, media, out, container);
    } else {
      out.push({ selectors: splitTop(prelude, ','), declarations: declarationsOf(body), media, container, order: out.length });
    }
    i = end + 1;
  }
  return out;
}

/** Whether a media query holds at `width` px, on a screen that has no preference and a mouse. */
export function mediaHolds(media, width) {
  if (!media) return true;
  return media.split(/\s+and\s+(?![^(]*\))/).every((part) =>
    splitTop(part, ',').some((q) => {
      const c = q.replace(/\s+/g, '');
      if (/^(all|screen)$/i.test(c)) return true;
      let m = c.match(/^\(max-width:(\d+\.?\d*)px\)$/) ?? c.match(/^\(width<=(\d+\.?\d*)px\)$/);
      if (m) return width <= Number(m[1]);
      m = c.match(/^\(min-width:(\d+\.?\d*)px\)$/) ?? c.match(/^\(width>=(\d+\.?\d*)px\)$/);
      if (m) return width >= Number(m[1]);
      m = c.match(/^\(width<(\d+\.?\d*)px\)$/);
      if (m) return width < Number(m[1]);
      return false;
    }),
  );
}

/** A selector's specificity, as one comparable number. */
export function specificity(selector) {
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

export const matches = (el, selector) => {
  if (selector.includes('::')) return false;
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
};

/** The styles of a page, as its elements get them, `scrollBar` px of the window taken by a classic scroll bar. */
export function styled(doc, { scrollBar = 0 } = {}) {
  const sheets = [...doc.querySelectorAll('style, link[rel~="stylesheet"]')].flatMap((n) => {
    if (n.tagName === 'STYLE') return [n.textContent];
    const href = n.getAttribute('href') ?? '';
    return href.startsWith('/') && !href.startsWith('//') ? [readFileSync(join(DIST, href.slice(1).split(/[?#]/)[0]), 'utf8')] : [];
  });
  const rules = [];
  for (const css of sheets) rulesOf(css, null, rules);
  rules.forEach((r, i) => (r.order = i));
  const cache = new Map();

  /** The width of the container of `el` in a window of `width`: the page's, of the two read here. */
  const containerWidth = (el, width) => {
    let up = el.parentElement;
    while (up && !['inline-size', 'size'].includes(declared(up, width).get('container-type'))) up = up.parentElement;
    assert.ok(up?.matches('.hero > .site-head-full, body > .site-bar'), `${el.className || el.tagName}, ${width} px: its container, ${up?.className ?? 'none'}, is not known to be as wide as the page`);
    return width - scrollBar;
  };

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
      if (rule.container && !mediaHolds(rule.container, containerWidth(el, width))) continue;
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

  /** A length (or a number) of `el` at `width`, in px; `of`, what its percentages are of (without it, none is read). */
  const length = (el, raw, width, of) => {
    if (raw === undefined) return 0;
    const v = substitute(el, raw, width).trim();
    if (BORDER_WIDTHS[v]) return parseFloat(BORDER_WIDTHS[v]);
    const unit = {
      '': () => 1,
      px: () => 1,
      rem: () => ROOT_FONT,
      em: () => px(el.parentElement ?? el, 'font-size', width) || ROOT_FONT,
      vw: () => width / 100,
      cqw: () => containerWidth(el, width) / 100,
      '%': () => (of === undefined ? NaN : of / 100),
    };
    const expr = v
      .replace(/calc\(/g, '(')
      .replace(/(\d+\.?\d*|\.\d+)(rem|px|em|vw|cqw|%)?/g, (_, n, u = '') => {
        const by = unit[u]();
        assert.ok(!Number.isNaN(by), `a percentage of ${el.className || el.tagName}, of nothing known: ${raw}`);
        return `(${n}*${by})`;
      });
    assert.match(expr.replace(/\b(min|max|clamp)\(/g, '('), /^[\d.\s+\-*/(),e]+$/, `a length of ${el.className || el.tagName}: ${raw}`);
    return Function('min', 'max', 'clamp', `return ${expr}`)(Math.min, Math.max, (lo, v, hi) => Math.max(lo, Math.min(v, hi)));
  };
  /** A property of `el` at `width`, in px: its `em` is the size of its own text, but in `font-size` itself. */
  const px = (el, property, width) => {
    const raw = value(el, property, width);
    if (raw === undefined || property === 'font-size') return length(el, raw, width);
    const v = substitute(el, raw, width);
    return length(el, /[\d.]em\b/.test(v) ? v.replace(/(\d+\.?\d*|\.\d+)em\b/g, (_, n) => `${n * px(el, 'font-size', width)}px`) : v, width);
  };
  /** The height of the line of `el` (font-size × a unitless line-height, or a length). */
  const line = (el, width) => {
    const lh = value(el, 'line-height', width);
    assert.ok(lh !== undefined && lh !== 'normal', `${el.className || el.tagName}: a line-height set, not normal`);
    const size = px(el, 'font-size', width) || ROOT_FONT;
    return /^\d*\.?\d+$/.test(lh) ? Number(lh) * size : length(el, lh, width);
  };
  /** The value of `property` on `el` at `width`, its var() replaced. */
  const resolved = (el, property, width) => {
    const v = value(el, property, width);
    return v === undefined ? v : substitute(el, v, width);
  };
  return { rules, declared, value, resolved, substitute, length, px, line };
}

/**
 * The compact bar's height at `width`: its `height` (SiteHeader.astro, `--site-bar-h`), once held
 * against what the bar contains — from 720 px on the plate, and beside it the subtitle and the line in
 * chalk, in what the paddings leave; on phones the plate over the subtitle, no line in chalk, their sum
 * with the paddings the height exactly.
 */
export function barHeight({ doc, css }, width) {
  const bar = doc.querySelector('.site-bar');
  const inner = bar.querySelector('.site-head-inner');
  const title = bar.querySelector('.site-head-title');
  const home = bar.querySelector('.site-head-home');
  const plate = bar.querySelector('.site-head-plate');
  const subtitle = bar.querySelector('.site-head-subtitle');
  const chalk = bar.querySelector('.chalk-line');
  // What the sizes below take for granted: the plate is the title's only content, block in a
  // line-height 0 title; the container has no vertical padding and holds the title, the subtitle and the
  // line in chalk, nothing else; both texts hold on one line; nothing but the container is in the bar's flow (the
  // button of the languages and the braid are positioned).
  assert.equal(css.value(title, 'line-height', width), '0', 'the title has line-height 0');
  assert.equal(css.value(home, 'display', width), 'block');
  assert.equal(css.value(plate, 'display', width), 'block');
  assert.equal(css.px(inner, 'padding-top', width) + css.px(inner, 'padding-bottom', width), 0, 'the container has no vertical padding');
  assert.equal(css.value(subtitle, 'white-space', width), 'nowrap', 'the subtitle on one line');
  assert.equal(css.value(chalk, 'white-space', width), 'nowrap', 'the line in chalk on one line');
  assert.deepEqual([...inner.children], [title, subtitle, chalk], 'the title, the subtitle and the line in chalk, nothing else in the container');
  for (const child of bar.children) if (child !== inner) assert.ok(['absolute', 'fixed'].includes(css.value(child, 'position', width)), `${child.className}: out of the bar's flow`);
  assert.equal(css.value(bar, 'box-sizing', width), 'border-box', 'its paddings in its height');
  const height = css.px(bar, 'height', width);
  const paddings = css.px(bar, 'padding-top', width) + css.px(bar, 'padding-bottom', width);
  const [w, h = 1] = css.value(plate, 'aspect-ratio', width).split('/').map(Number);
  const plateHeight = css.px(home, 'width', width) * (h / w);
  const [subtitleHeight, chalkHeight] = [subtitle, chalk].map((el) => css.px(el, 'margin-top', width) + css.line(el, width) + css.px(el, 'margin-bottom', width));
  if (css.value(inner, 'display', width) === 'grid') {
    assert.equal(css.value(inner, 'height', width), '100%', 'the container as high as what the paddings leave');
    // The two texts in one cell, each moved off its middle by its margin.
    for (const el of [subtitle, chalk]) assert.equal(css.value(el, 'grid-area', width).replace(/\s/g, ''), '1/2', `${el.className}: in the cell beside the plate`);
    assert.ok(Math.max(plateHeight, subtitleHeight, chalkHeight) <= height - paddings, `${width} px: the bar, ${height} px high, holds the plate (${plateHeight} px), the subtitle (${subtitleHeight} px) and the line in chalk (${chalkHeight} px) over its paddings (${paddings} px)`);
  } else {
    assert.equal(css.value(chalk, 'display', width), 'none', `${width} px: no line in chalk`);
    const sum = paddings + plateHeight + subtitleHeight;
    assert.ok(Math.abs(sum - height) < 0.01, `${width} px: the bar is ${height} px high, its parts ${sum} px`);
  }
  return height;
}
