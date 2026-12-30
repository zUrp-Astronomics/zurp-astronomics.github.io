// Reads the manual of a member repository — every <manual>/<name>.<lang>.md, <lang> the language it
// is written in, and the images they show — and delivers it AS WRITTEN: every file of the manual it
// reads, each with its name, its language, its Markdown and its images in their original bytes. It
// renders nothing and chooses nothing: which names a site shows (as tabs, for zUrp Astronomics), which
// file of a name, in which language, and how it is rendered, is the site's (for zUrp Astronomics,
// src/lib/manual.mjs). The engine names no file of a manual and knows no tab: it takes every name and
// delivers it (the human's decision of 2026-11-30, « the engine takes and publishes »). What is wrong
// in a manual is reported.
//
// THE CONVENTION. What the engine reads and reports of it:
//   - optional files named <manual>/<name>.<lang>.md: <name> any name without a `.` (MANUAL_FILE_NAME:
//     `overview`, `flash`, `docs`, `Notes` — the engine has no list of them), <lang> a language tag
//     (MANUAL_LANG_TAG: a language subtag in lower case, then optionally a script and a region — the
//     engine knows no language and prefers none). The folder is listed through the backend's listDir
//     (one request on GitHub; a repository without the folder: no manual, nothing reported), and
//     every file of that form is read, through readFile;
//   - every other `.md` file right under <manual>/ (`Overview.md`, `setup.md`, `notes.EN.md`) is
//     REPORTED, never read nor published. A file that is not a `.md` (the manual's images) and a
//     sub-folder are neither reported nor walked;
//   - every file of that form is delivered, grouped by its name (`tabs[].id` of the snapshot — the
//     word is the snapshot's, the choice of tabs is a site's), in every language it is written in;
//     one that is unreadable (not UTF-8) is reported, and not delivered;
//   - the Markdown is delivered as written, without its byte order mark and its optional front
//     matter (`---` … `---` at the top). Its headings are not examined: a norm of writing is the
//     organisation's (its interpretation, interpretation.mjs);
//   - an image is a path relative to the .md file, resolved under <assets>/ only, PNG, JPEG, WebP or
//     AVIF, whose bytes decode as an image. It is delivered in its original bytes, in a file named
//     after their SHA-256 beside the snapshot (loader.mjs); its size on the site is the site's
//     business. An image absent, outside <assets>/, of another format or that does not decode is
//     NOT delivered, and reported;
//   - none of these problems skips the product or fails the build: they are returned, each a
//     `manual-left-out` of the catalog (problems.mjs) naming the repository and the file, for the
//     catalog report. A failed read of the backend (anything but a 404) is not caught: it fails the
//     build, like every other read.
//
// THE READER. To find the images, the engine reads the Markdown with a reader of its own
// (markdownImages below), never a Markdown renderer: fenced code blocks and code spans are skipped,
// inline images, reference images and their definitions are recognised. It may see more than a
// renderer (an image in an indented code block): such an image is read and reported like any other,
// and simply never shown. It must never see LESS: each file carries the images its reader found
// (`images`: each as written, `src`, and where it resolves in the repository, `target`), so that the
// site's renderer fails the build on an image it meets that the engine neither delivered nor
// reported — never shown, never reported, would be a silent loss (src/lib/manual.mjs).
//
// Only <assets>/ is read (the human's rule, at the top of read.mjs): <manual>/ is in it, and an
// image that resolves outside it is never asked for.
//
// The folders are the organisation's configuration (zurp-o-matic.yml, ../config.mjs): <assets> is
// `members.assets`, <manual> `members.manual`. readManual is given it. Its `vocabulary.manualTabs`
// is not read here: it tells the README kit which tabs the organisation's site shows (readme-kit.mjs),
// and the build which requirement of a nature names none of them (natures.mjs, vocabularyNotices).

import { createHash } from 'node:crypto';
import { posix } from 'node:path';
import { LANG_TAG } from './languages.mjs';
import { problem } from './problems.mjs';
import { notInstalled } from '../packages.mjs';

const { default: sharp } = await import('sharp').catch(notInstalled('sharp'));

/**
 * The form of the language of a manual file, `<lang>` of `<name>.<lang>.md`: a language tag
 * (LANG_TAG of languages.mjs, the same form as a key of a field written by language) — its language
 * subtag in lower case (two or three letters), then optionally its script (`-Hant`) and its region
 * (`-BR`, `-419`), as they are conventionally written. Any language of that form is read.
 */
export const MANUAL_LANG_TAG = LANG_TAG;
/**
 * The form of the name of a file of the manual: `<name>.<lang>.md`, <name> and <lang> without a `.`
 * or a `/` (<lang> then a language tag, MANUAL_LANG_TAG); `.md` in lower case.
 */
export const MANUAL_FILE_NAME = /^([^./]+)\.([^./]+)\.md$/;
/** The form of `<name>` alone: what a name of the snapshot's manual (`tabs[].id`) is. */
export const MANUAL_NAME = /^[^./]+$/;
/** The path of one manual file in its repository (`manualDir`: the configuration's `members.manual`). */
export const manualPath = (manualDir, name, lang) => `${manualDir}/${name}.${lang}.md`;

/** The image formats a manual may show, as their extension and as sharp reports them (AVIF is a HEIF container). */
const IMAGE_EXT = /\.(png|jpe?g|webp|avif)$/i;
const IMAGE_FORMATS = new Set(['png', 'jpeg', 'webp', 'heif']);

const FRONT_MATTER = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** The text of a manual file without its byte order mark and its front matter; null when its bytes are not UTF-8. */
export function manualText(bytes) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  return text.replace(/^﻿/, '').replace(FRONT_MATTER, '');
}

/**
 * Where a relative reference of a manual file points in its repository: a normalised path from the
 * repository root, or null when it climbs out of the repository. A leading `/` is the repository
 * root, as on GitHub.
 * @param {string} ref the reference, without its query or fragment, percent-decoded
 * @param {string} manualDir the folder of the manual (the configuration's `members.manual`)
 */
export function resolveInRepo(ref, manualDir) {
  const joined = ref.startsWith('/') ? ref.slice(1) : posix.join(manualDir, ref);
  const p = posix.normalize(joined);
  if (p === '..' || p.startsWith('../') || p.startsWith('/')) return null;
  return p === '.' ? '' : p.replace(/\/$/, '');
}

/** A reference split into its path (percent-decoded) and its `?…#…` suffix. */
export function splitRef(ref) {
  const i = ref.search(/[?#]/);
  const raw = i < 0 ? ref : ref.slice(0, i);
  let path = raw;
  try {
    path = decodeURIComponent(raw);
  } catch {
    // A malformed escape: keep it as written.
  }
  return { path, suffix: i < 0 ? '' : ref.slice(i) };
}

/** Whether a reference is absolute: a scheme (`https:`, `mailto:`) or a protocol-relative `//`. */
export const isAbsoluteRef = (ref) => ref.startsWith('//') || SCHEME.test(ref);

/**
 * Where the image a manual file shows by `src` is in its repository: a path from its root, or null
 * when it is absolute (on the web) or climbs out of the repository.
 * @param {string} src the image's reference, as the Markdown writes it
 * @param {string} manualDir the folder of the manual
 */
export const imageTarget = (src, manualDir) => (isAbsoluteRef(src) ? null : resolveInRepo(splitRef(src).path, manualDir));

/**
 * The file of the manual a name of <manual>/ is, as { name, lang }, or null when the name is not
 * `<name>.<lang>.md` (MANUAL_FILE_NAME) with <lang> a language tag (MANUAL_LANG_TAG; case counts).
 * Any <name>: the engine has no list of them.
 * @param {string} file the name of the file
 */
export function manualFileOf(file) {
  const m = file.match(MANUAL_FILE_NAME);
  return m && MANUAL_LANG_TAG.test(m[2]) ? { name: m[1], lang: m[2] } : null;
}

/** What the report says of a .md of <manual>/ that is not a file of the manual. */
const unknownFileText = (origin, file, manualDir) =>
  `${origin}, ${manualDir}/${file}: not a file of the manual — its name is not <name>.<lang>.md with <lang> a language tag ` +
  '(a language in lower case, then optionally -Script and -REGION); not published';

/**
 * Why `bytes` cannot be an image of a manual, or null when they decode as a PNG, JPEG, WebP or AVIF
 * image — then with its dimensions as read. Decoded in full, so that a corrupt file is a problem of
 * the manual, not a failure of the site's image pipeline later in the build. Nothing is encoded.
 * @param {Buffer} bytes
 * @returns {Promise<{ problem: string } | { width: number, height: number }>}
 */
export async function manualImageOf(bytes) {
  try {
    const meta = await sharp(bytes).metadata();
    if (!IMAGE_FORMATS.has(meta.format) || !meta.width || !meta.height) {
      return { problem: `is not a PNG, JPEG, WebP or AVIF image (read as ${JSON.stringify(meta.format ?? null)})` };
    }
    await sharp(bytes).stats();
    return { width: meta.width, height: meta.height };
  } catch (e) {
    return { problem: `does not decode as an image (${String(e?.message ?? e).split('\n')[0]})` };
  }
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** The local file of an image of a manual: the SHA-256 of its original bytes, and the extension of its source. */
export const manualImageFile = (bytesSha256, source) => `${bytesSha256}${source.match(IMAGE_EXT)[0].toLowerCase()}`;

// --- The reader ---------------------------------------------------------------------------------
// What a Markdown renderer (CommonMark, markdown-it's rules) would see as an image, read without
// rendering anything.

/** A backslash escape of CommonMark: any ASCII punctuation. */
const ESCAPE = /\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** A reference as the renderer reads it: escapes and character references resolved. */
const unescapeRef = (s) =>
  s.replace(ESCAPE, '$1').replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]+));/g, (all, dec, hex, name) => {
    if (dec || hex) {
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[name] ?? all;
  });

/** The characters a reference keeps unencoded (mdurl's encode, which markdown-it applies to a link). */
const KEEP = /[0-9A-Za-z;/?:@&=+$,\-_.!~*'()#]/;
/** A reference percent-encoded as markdown-it writes it in an <img src>: what the report quotes. */
export function encodeRef(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '%' && /^[0-9a-fA-F]{2}$/.test(s.slice(i + 1, i + 3))) {
      out += s.slice(i, i + 3);
      i += 2;
    } else if (c.charCodeAt(0) < 128) {
      out += KEEP.test(c) ? c : `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`;
    } else {
      const code = s.codePointAt(i);
      if (code >= 0xd800 && code <= 0xdfff) out += '%EF%BF%BD';
      else {
        out += encodeURIComponent(String.fromCodePoint(code));
        if (code > 0xffff) i++;
      }
    }
  }
  return out;
}

/** A reference label as a renderer matches it: trimmed, inner blanks collapsed, case folded. */
const labelKey = (label) => label.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase();

const FENCE = /^[ \t]*(?:>[ \t]?)*[ \t]*(?:(?:[-+*]|\d{1,9}[.)])[ \t]+)?(`{3,}|~{3,})(.*)$/;

/**
 * The lines of a Markdown text that are not in a fenced code block (the others blanked, so that the
 * offsets stay those of the text).
 */
function outsideFences(text) {
  const lines = text.split('\n');
  let fence = null;
  return lines.map((line) => {
    const m = line.match(FENCE);
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) fence = null;
      return '';
    }
    if (m && !(m[1][0] === '`' && m[2].includes('`'))) {
      fence = m[1];
      return '';
    }
    return line;
  });
}

/** The text with its code spans blanked (same length, line breaks kept): no image is read in them. */
function withoutCodeSpans(text) {
  return text.replace(/(?<!\\)(`+)(?!`)((?:(?!\n[ \t]*\n)[\s\S])*?[^`])\1(?!`)/g, (all) => all.replace(/[^\n]/g, ' '));
}

/** The position after a balanced `[…]` label starting at `at` (its `[`), or -1. Labels do not cross a blank line. */
function labelEnd(s, at) {
  let depth = 0;
  for (let i = at; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') i++;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return i + 1;
    else if (c === '\n' && /^\n[ \t]*\n/.test(s.slice(i))) return -1;
  }
  return -1;
}

/** An inline destination and title `(dest "title")` starting at `at` (its `(`): { dest, end } or null. */
function inlineDestination(s, at) {
  let i = at + 1;
  const blanks = () => {
    let lines = 0;
    while (i < s.length && /[ \t\n]/.test(s[i])) if (s[i++] === '\n' && ++lines > 1) return false;
    return true;
  };
  if (!blanks()) return null;
  let dest = '';
  if (s[i] === '<') {
    const close = s.slice(i + 1).search(/(?<!\\)[<>\n]/);
    if (close < 0 || s[i + 1 + close] !== '>') return null;
    dest = s.slice(i + 1, i + 1 + close);
    i += close + 2;
  } else {
    let depth = 0;
    const start = i;
    for (; i < s.length; i++) {
      const c = s[i];
      if (c === '\\' && i + 1 < s.length && /[!-/:-@[-`{-~]/.test(s[i + 1])) i++;
      else if (/[\s\x00-\x1f\x7f]/.test(c)) break;
      else if (c === '(') depth++;
      else if (c === ')') {
        if (depth === 0) break;
        depth--;
      }
    }
    if (depth !== 0) return null;
    dest = s.slice(start, i);
  }
  const beforeTitle = i;
  if (!blanks()) return null;
  if (i > beforeTitle && /["'(]/.test(s[i] ?? '')) {
    const close = s[i] === '(' ? ')' : s[i];
    let j = i + 1;
    for (; j < s.length && s[j] !== close; j++) if (s[j] === '\\') j++;
    if (j >= s.length) return null;
    i = j + 1;
    if (!blanks()) return null;
  }
  return s[i] === ')' ? { dest, end: i + 1 } : null;
}

/** The link reference definitions of a text (`[label]: dest`, its destination on the same line or the next), by label, the first one of each. */
function definitions(lines) {
  const defs = new Map();
  const text = lines.join('\n');
  for (const m of text.matchAll(/^(?:[ \t]*>[ \t]?)*[ ]{0,3}\[((?:[^\]\\\n]|\\.)+)\]:[ \t]*(?:\n(?:[ \t]*>[ \t]?)*[ \t]*)?(<[^<>\n]*>|[^\s<][^\s]*)/gm)) {
    const key = labelKey(m[1]);
    const dest = m[2].startsWith('<') ? m[2].slice(1, -1) : m[2];
    if (key && !defs.has(key)) defs.set(key, dest);
  }
  return defs;
}

/**
 * The images a Markdown text shows, in their order: each as its renderer writes it in an <img src>
 * (escapes resolved, percent-encoded). Inline images `![alt](src "title")`, full, collapsed and
 * shortcut reference images `![alt][label]`, `![alt][]`, `![alt]` (a definition `[label]: src` of
 * the text). Nothing is read in a fenced code block or a code span.
 * @param {string} text
 * @returns {string[]}
 */
export function markdownImages(text) {
  const lines = outsideFences(text);
  const defs = definitions(lines);
  const s = withoutCodeSpans(lines.join('\n'));
  const found = [];
  for (let at = s.indexOf('!['); at >= 0; at = s.indexOf('![', at + 1)) {
    let slashes = 0;
    while (s[at - 1 - slashes] === '\\') slashes++;
    if (slashes % 2) continue;
    const close = labelEnd(s, at + 1);
    if (close < 0) continue;
    let dest = null;
    if (s[close] === '(') {
      dest = inlineDestination(s, close)?.dest ?? null;
    } else {
      let label = s.slice(at + 2, close - 1);
      if (s[close] === '[') {
        const end = labelEnd(s, close);
        if (end > 0 && end - close > 2) label = s.slice(close + 1, end - 1);
      }
      dest = defs.get(labelKey(label)) ?? null;
    }
    if (dest === null) continue;
    const src = encodeRef(unescapeRef(dest));
    // A script or a file is no image source: no image for the renderer either (markdown-it's validateLink).
    const lower = src.trim().toLowerCase();
    if (/^(?:vbscript|javascript|file|data):/.test(lower) && !/^data:image\/(?:gif|png|jpeg|webp);/.test(lower)) continue;
    found.push(src);
  }
  return found;
}

/**
 * Reads the manual of repository `repo` (the listing of <manual>/, its files `<name>.<lang>.md`,
 * then the images they name) and delivers it as written: every file read, of every name, in every
 * language. Never throws for something wrong in the manual: it is in `problems` (problems.mjs), each
 * with the repository and the file, its message prefixed by them — a .md that is not a file of the
 * manual first. A failed read of the backend (anything but a 404) throws.
 * @param {{ readFile(repo: string, path: string): Promise<Buffer | null>, listDir(repo: string, path: string): Promise<null | Array<{ name: string, type: string }>> }} backend
 * @param {string} repo the repository's name
 * @param {{ origin: string }} product
 * @param {{ members: { assets: string, manual: string } }} config the engine's configuration
 *   (../config.mjs): the folders of a member repository
 * @returns {Promise<{ manual: null | { tabs: Array<{ id: string, files: Array<{ lang: string, file: string, markdown: string, images: Array<{ src: string, target: string | null }> }> }>, images: Array<{ source: string, file: string, size: number, sha256: string, width: number, height: number }> }, problems: Array<ReturnType<typeof problem>>, files: Map<string, Buffer> }>}
 *   `tabs`: each name with a file read (its `id`), in the order of the names of their files; its
 *   `files`, one per language read, in the order of their names; `files[].images`: every image the
 *   file shows, as written and where it resolves in the repository; `images`: those delivered, each
 *   once, by their path in the repository; `files`: the local file name → original bytes of each
 *   image delivered, written beside the snapshot (never in it)
 */
export async function readManual(backend, repo, { origin }, { members: { assets: assetsDir, manual: manualDir } }) {
  const problems = [];
  const entries = await backend.listDir(repo, manualDir);
  if (entries === null) return { manual: null, problems, files: new Map() };
  const present = [];
  for (const file of entries.filter((e) => e.type === 'file').map((e) => e.name).sort()) {
    if (!/\.md$/i.test(file)) continue;
    const of = manualFileOf(file);
    if (of) present.push(of);
    else problems.push(problem('manual-left-out', { repo, file: `${manualDir}/${file}`, message: unknownFileText(origin, file, manualDir) }));
  }
  const read = [];
  // In the order of the names of the files: the files of one name are next to each other (no `.` in a name).
  for (const { name, lang } of present) {
    const file = manualPath(manualDir, name, lang);
    const bytes = await backend.readFile(repo, file);
    if (bytes === null) continue;
    const text = manualText(bytes);
    if (text === null) {
      problems.push(problem('manual-left-out', { repo, file, message: `${origin}, ${file}: unreadable — not UTF-8 text; not published` }));
      continue;
    }
    read.push({ name, lang, file, text });
  }
  if (!read.length) return { manual: null, problems, files: new Map() };

  const images = new Map(); // repository path → { source, file, … } | { problem }
  const files = new Map();
  const tabs = [];
  for (const { name, lang, file, text } of read) {
    const refs = [];
    for (const src of markdownImages(text)) {
      const quoted = JSON.stringify(src);
      const target = imageTarget(src, manualDir);
      refs.push({ src, target });
      let image;
      if (target === null || !target.startsWith(`${assetsDir}/`)) {
        image = { problem: `image ${quoted} is not under ${assetsDir}/ of the repository — not shown` };
      } else if (!IMAGE_EXT.test(target)) {
        image = { problem: `image ${quoted} (${target}) is not a PNG, JPEG, WebP or AVIF file — not shown` };
      } else if (images.has(target)) {
        image = images.get(target);
      } else {
        const bytes = await backend.readFile(repo, target);
        if (bytes === null) image = { problem: `image ${quoted} (${target}) does not exist in the repository — not shown` };
        else {
          const decoded = await manualImageOf(bytes);
          if (decoded.problem) image = { problem: `image ${quoted} (${target}) ${decoded.problem} — not shown` };
          else {
            const digest = sha256(bytes);
            const local = manualImageFile(digest, target);
            files.set(local, bytes);
            image = { source: target, file: local, size: bytes.length, sha256: digest, width: decoded.width, height: decoded.height };
          }
        }
        images.set(target, image);
      }
      if (image.problem) problems.push(problem('manual-left-out', { repo, file, message: `${origin}, ${file}: ${image.problem}` }));
    }
    const entry = { lang, file, markdown: text, images: refs };
    const last = tabs.at(-1);
    if (last?.id === name) last.files.push(entry);
    else tabs.push({ id: name, files: [entry] });
  }
  const delivered = [...images.values()].filter((i) => !i.problem);
  return { manual: { tabs, images: delivered }, problems, files };
}
