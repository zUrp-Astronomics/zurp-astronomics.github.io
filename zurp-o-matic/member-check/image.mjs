// What an image of a member repository is, read from its structure in plain Node: no sharp, no
// native module, nothing installed — the check of a member (check.mjs) runs where nothing is. The
// engine decodes an image a sheet names and an image of a manual with sharp during the build (../catalog/read.mjs
// sheetImageProblem, ../catalog/manual.mjs manualImageOf); the check runs that same code, sharp
// replaced by `sharp` below (the bundle, bundle.mjs).
//
// WHAT IS READ, WITHOUT DECODING A PIXEL (the human's decision of 2026-11-30: « on teste que c'est
// une image, en gros »): the format by its signature, then its structure, whole, to its end —
//   PNG   its chunks, each of its length and its CRC, IHDR first, IDAT, IEND last; the image data
//         inflated to the length IHDR announces (zlib only: no row is unfiltered);
//   JPEG  its segments, a frame (SOF) before its first scan, each scan's entropy-coded data to the
//         marker after it, the end of image (EOI);
//   WebP  its RIFF envelope of the length it announces, its chunks, the header of its bitstream (VP8,
//         VP8L, or VP8X and the frames it holds);
//   AVIF  its ISO boxes (`ftyp` of brand avif or avis, `meta`, the data), the size of its primary item
//         (`ispe`), every extent of its items inside the file.
// So a file cut short, a Git LFS pointer committed in place of the image, a text, a format of another
// name are refused (a poster refused is left out, the product published without one: a warning of
// the check, as of the build). Not seen: data corrupted inside an envelope that holds — in a JPEG's
// scan, a WebP lossless or an AVIF bitstream —, which sharp refuses at the build (the decision
// accepts it: the build publishes the product without that poster, and its report says so).
//
// The formats are named as sharp names them (`png`, `jpeg`, `webp`, and `heif` for AVIF, a HEIF
// container), so that the engine's code reads the answer as it reads sharp's.

import { crc32, inflateSync } from 'node:zlib';

/** The formats a poster or an image of a manual may be, by extension, as sharp names them. */
export const FORMAT_OF_EXTENSION = Object.freeze({ png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp', avif: 'heif' });

/** The pixels sharp decodes at most by default (`limitInputPixels`: 0x3FFF × 0x3FFF): a larger image fails the build. */
const PIXEL_LIMIT = 0x3fff * 0x3fff;

/** The first line of a Git LFS pointer: the file committed in place of the image when it is stored in LFS. */
const LFS_POINTER = 'version https://git-lfs.github.com/spec/';

class ImageError extends Error {}
const fail = (why) => {
  throw new ImageError(why);
};
const need = (bytes, end, what) => {
  if (end > bytes.length) fail(`cut short: ${what} runs past the end of the file (${bytes.length} bytes)`);
};
const sized = (format, width, height) => {
  if (!(width > 0 && height > 0)) fail(`its size is ${width} × ${height}`);
  if (width * height > PIXEL_LIMIT) fail(`${width} × ${height} pixels, more than the ${PIXEL_LIMIT} sharp decodes`);
  return { format, width, height };
};

// --- PNG ----------------------------------------------------------------------------------------

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** The samples per pixel of each colour type of PNG, and the bit depths it allows. */
const PNG_COLOUR = { 0: [1, [1, 2, 4, 8, 16]], 2: [3, [8, 16]], 3: [1, [1, 2, 4, 8]], 4: [2, [8, 16]], 6: [4, [8, 16]] };

/** The bytes of the image data of a PNG of that size once inflated: a filter byte per row, of each pass when interlaced (Adam7). */
function pngDataLength(width, height, bitsPerPixel, interlaced) {
  const rows = (w, h) => (w && h ? h * (1 + Math.ceil((w * bitsPerPixel) / 8)) : 0);
  if (!interlaced) return rows(width, height);
  const passes = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];
  return passes.reduce((n, [x, y, dx, dy]) => n + rows(Math.ceil((width - x) / dx), Math.ceil((height - y) / dy)), 0);
}

function inspectPng(bytes) {
  let at = PNG_SIGNATURE.length;
  let header = null;
  const data = [];
  for (;;) {
    need(bytes, at + 12, 'a chunk');
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    if (length > 0x7fffffff) fail(`chunk ${JSON.stringify(type)} announces ${length} bytes`);
    need(bytes, at + 12 + length, `chunk ${JSON.stringify(type)}`);
    if (crc32(bytes.subarray(at + 4, at + 8 + length)) !== bytes.readUInt32BE(at + 8 + length)) fail(`chunk ${JSON.stringify(type)} is corrupt (its CRC does not match)`);
    const body = bytes.subarray(at + 8, at + 8 + length);
    at += 12 + length;
    if (!header) {
      if (type !== 'IHDR' || length !== 13) fail('its first chunk is not its header (IHDR)');
      const [colourType, bitDepth, interlace] = [body[9], body[8], body[12]];
      const colour = PNG_COLOUR[colourType];
      if (!colour || !colour[1].includes(bitDepth) || body[10] !== 0 || body[11] !== 0 || interlace > 1) fail('its header (IHDR) holds values PNG does not define');
      header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), bitsPerPixel: colour[0] * bitDepth, interlaced: interlace === 1 };
      sized('png', header.width, header.height);
      continue;
    }
    if (type === 'IDAT') data.push(body);
    if (type === 'IEND') break;
  }
  if (!data.length) fail('it holds no image data (IDAT)');
  const expected = pngDataLength(header.width, header.height, header.bitsPerPixel, header.interlaced);
  let inflated;
  try {
    inflated = inflateSync(Buffer.concat(data), { maxOutputLength: expected });
  } catch (e) {
    fail(`its image data does not inflate to its size (${String(e?.message ?? e).split('\n')[0]})`);
  }
  if (inflated.length !== expected) fail(`its image data holds ${inflated.length} bytes, its size needs ${expected}`);
  return sized('png', header.width, header.height);
}

// --- JPEG ---------------------------------------------------------------------------------------

/** The markers of a frame (SOFn): every one from C0 to CF but DHT (C4), JPG (C8) and DAC (CC). */
const isFrame = (m) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
/** The markers without a length: TEM, RSTn, SOI, EOI. */
const isStandalone = (m) => m === 0x01 || (m >= 0xd0 && m <= 0xd9);

function inspectJpeg(bytes) {
  let at = 2;
  let frame = null;
  let scans = 0;
  for (;;) {
    need(bytes, at + 2, 'a marker');
    if (bytes[at] !== 0xff) fail(`no marker where one is due (byte ${at})`);
    while (bytes[at + 1] === 0xff) at++; // fill bytes
    need(bytes, at + 2, 'a marker');
    const marker = bytes[at + 1];
    at += 2;
    if (marker === 0xd9) break; // EOI
    if (marker === 0xd8 || marker === 0x00) fail(`a marker out of place (0xFF${marker.toString(16).toUpperCase().padStart(2, '0')}, byte ${at - 2})`);
    if (isStandalone(marker)) continue;
    need(bytes, at + 2, 'a segment');
    const length = bytes.readUInt16BE(at);
    if (length < 2) fail(`a segment of length ${length}`);
    need(bytes, at + length, 'a segment');
    if (isFrame(marker)) {
      if (frame) fail('it holds two frames (SOF)');
      if (length < 8) fail('its frame (SOF) is too short');
      frame = { height: bytes.readUInt16BE(at + 3), width: bytes.readUInt16BE(at + 5) };
    }
    at += length;
    if (marker === 0xda) {
      if (!frame) fail('a scan (SOS) before its frame (SOF)');
      scans++;
      // The entropy-coded data: up to the next marker that is not a stuffed byte (FF00) nor a restart (RSTn).
      for (;;) {
        const ff = bytes.indexOf(0xff, at);
        if (ff < 0 || ff + 1 >= bytes.length) fail('cut short: the data of a scan runs to the end of the file, without its end of image (EOI)');
        const next = bytes[ff + 1];
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7) || next === 0xff) {
          at = ff + 1;
          continue;
        }
        at = ff;
        break;
      }
    }
  }
  if (!frame) fail('it holds no frame (SOF)');
  if (!scans) fail('it holds no scan (SOS)');
  return sized('jpeg', frame.width, frame.height);
}

// --- WebP ---------------------------------------------------------------------------------------

/** The size of a VP8 (lossy) or VP8L (lossless) bitstream, read from its header; it fails when the header is not one. */
function webpBitstream(type, body) {
  if (type === 'VP8 ') {
    if (body.length < 10) fail('its VP8 bitstream is too short');
    const tag = body.readUIntLE(0, 3);
    if (tag & 1 || body[3] !== 0x9d || body[4] !== 0x01 || body[5] !== 0x2a) fail('its VP8 bitstream does not start with a key frame');
    if (tag >>> 5 > body.length - 10) fail('cut short: its VP8 bitstream announces a first partition longer than itself');
    return { width: body.readUInt16LE(6) & 0x3fff, height: body.readUInt16LE(8) & 0x3fff };
  }
  if (body.length < 5 || body[0] !== 0x2f) fail('its VP8L bitstream does not start with its signature');
  const bits = body.readUInt32LE(1);
  if (bits >>> 29 !== 0) fail('its VP8L bitstream is of a version WebP does not define');
  return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
}

function inspectWebp(bytes) {
  const end = 8 + bytes.readUInt32LE(4);
  need(bytes, end, 'its RIFF envelope');
  const chunks = [];
  for (let at = 12; at < end; ) {
    need(bytes, at + 8, 'a chunk');
    if (at + 8 > end) fail('a chunk runs past its RIFF envelope');
    const type = bytes.toString('latin1', at, at + 4);
    const length = bytes.readUInt32LE(at + 4);
    if (at + 8 + length > end) fail(`cut short: chunk ${JSON.stringify(type)} runs past its RIFF envelope`);
    chunks.push({ type, body: bytes.subarray(at + 8, at + 8 + length) });
    at += 8 + length + (length & 1);
  }
  if (!chunks.length) fail('its RIFF envelope holds no chunk');
  const [first] = chunks;
  if (first.type === 'VP8 ' || first.type === 'VP8L') {
    const { width, height } = webpBitstream(first.type, first.body);
    return sized('webp', width, height);
  }
  if (first.type !== 'VP8X' || first.body.length < 10) fail('its first chunk is neither a bitstream (VP8, VP8L) nor its extended header (VP8X)');
  const width = first.body.readUIntLE(4, 3) + 1;
  const height = first.body.readUIntLE(7, 3) + 1;
  const animated = (first.body[0] & 0x02) !== 0;
  if (animated) {
    const frames = chunks.filter((c) => c.type === 'ANMF');
    if (!frames.length) fail('an animation (VP8X) without a frame (ANMF)');
    for (const frame of frames) {
      if (frame.body.length < 16 + 8) fail('a frame (ANMF) too short to hold its bitstream');
      const inner = frame.body.subarray(16);
      const type = inner.toString('latin1', 0, 4);
      const length = inner.readUInt32LE(4);
      const bitstream = type === 'ALPH' ? null : type;
      if (bitstream !== null && bitstream !== 'VP8 ' && bitstream !== 'VP8L') fail(`a frame (ANMF) holds ${JSON.stringify(type)}, no bitstream`);
      if (8 + length > inner.length) fail('cut short: a frame (ANMF) holds less than its bitstream');
      if (bitstream) webpBitstream(bitstream, inner.subarray(8, 8 + length));
    }
  } else {
    const bitstream = chunks.find((c) => c.type === 'VP8 ' || c.type === 'VP8L');
    if (!bitstream) fail('its extended header (VP8X) is followed by no bitstream (VP8, VP8L)');
    webpBitstream(bitstream.type, bitstream.body);
  }
  return sized('webp', width, height);
}

// --- AVIF ---------------------------------------------------------------------------------------

/** The boxes of `bytes` from `start` to `end`: { type, start (of its content), end }. */
function boxes(bytes, start, end, where) {
  const out = [];
  for (let at = start; at < end; ) {
    if (at + 8 > end) fail(`cut short: a box of ${where} runs past its end`);
    let size = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    let header = 8;
    if (size === 1) {
      if (at + 16 > end) fail(`cut short: box ${JSON.stringify(type)} of ${where}`);
      size = Number(bytes.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header) fail(`box ${JSON.stringify(type)} of ${where} of size ${size}`);
    if (at + size > end) fail(`cut short: box ${JSON.stringify(type)} of ${where} runs past its end`);
    out.push({ type, start: at + header, end: at + size });
    at += size;
  }
  return out;
}
const child = (list, type) => list.find((b) => b.type === type) ?? null;

/** An unsigned integer of `size` bytes (0, 4 or 8) at `at`. */
function uint(bytes, at, size) {
  if (size === 0) return 0;
  if (size === 4) return bytes.readUInt32BE(at);
  if (size === 8) return Number(bytes.readBigUInt64BE(at));
  return fail(`a field of ${size} bytes in its item locations (iloc)`);
}

/** The extents of every item of an `iloc` box: [{ item, method, offset, length }]. */
function itemLocations(bytes, box) {
  const version = bytes[box.start];
  let at = box.start + 4;
  need(bytes, at + 2, 'its item locations (iloc)');
  const sizes = bytes.readUInt16BE(at);
  const [offsetSize, lengthSize, baseSize] = [sizes >> 12, (sizes >> 8) & 0xf, (sizes >> 4) & 0xf];
  const indexSize = version >= 1 ? sizes & 0xf : 0;
  at += 2;
  const wide = version === 2;
  const count = wide ? bytes.readUInt32BE(at) : bytes.readUInt16BE(at);
  at += wide ? 4 : 2;
  const out = [];
  for (let i = 0; i < count; i++) {
    if (at > box.end) fail('cut short: its item locations (iloc)');
    const item = wide ? bytes.readUInt32BE(at) : bytes.readUInt16BE(at);
    at += wide ? 4 : 2;
    let method = 0;
    if (version >= 1) {
      method = bytes.readUInt16BE(at) & 0xf;
      at += 2;
    }
    at += 2; // data reference index
    const base = uint(bytes, at, baseSize);
    at += baseSize;
    const extents = bytes.readUInt16BE(at);
    at += 2;
    for (let e = 0; e < extents; e++) {
      at += indexSize;
      const offset = uint(bytes, at, offsetSize);
      at += offsetSize;
      const length = uint(bytes, at, lengthSize);
      at += lengthSize;
      out.push({ item, method, offset: base + offset, length });
    }
  }
  if (at > box.end) fail('cut short: its item locations (iloc)');
  return out;
}

/** The properties (ipco, 1-based) associated with each item (ipma): Map item → indices. */
function itemProperties(bytes, box) {
  const version = bytes[box.start];
  const flags = bytes.readUIntBE(box.start + 1, 3);
  let at = box.start + 4;
  const count = bytes.readUInt32BE(at);
  at += 4;
  const out = new Map();
  for (let i = 0; i < count; i++) {
    if (at > box.end) fail('cut short: its item properties (ipma)');
    const item = version < 1 ? bytes.readUInt16BE(at) : bytes.readUInt32BE(at);
    at += version < 1 ? 2 : 4;
    const n = bytes[at++];
    const indices = [];
    for (let j = 0; j < n; j++) {
      indices.push(flags & 1 ? bytes.readUInt16BE(at) & 0x7fff : bytes[at] & 0x7f);
      at += flags & 1 ? 2 : 1;
    }
    out.set(item, indices);
  }
  if (at > box.end) fail('cut short: its item properties (ipma)');
  return out;
}

function inspectAvif(bytes) {
  const top = boxes(bytes, 0, bytes.length, 'the file');
  const ftyp = top[0];
  const brands = [];
  for (let at = ftyp.start; at + 4 <= ftyp.end; at += 4) if (at !== ftyp.start + 4) brands.push(bytes.toString('latin1', at, at + 4));
  if (!brands.includes('avif') && !brands.includes('avis')) fail(`an ISO media file of brands ${brands.map((b) => JSON.stringify(b)).join(', ')}, none of them AVIF (avif, avis)`);
  const meta = child(top, 'meta');
  if (!meta) fail('it holds no description of its items (meta)');
  const inMeta = boxes(bytes, meta.start + 4, meta.end, 'its meta box');
  const pitm = child(inMeta, 'pitm');
  const iloc = child(inMeta, 'iloc');
  const iprp = child(inMeta, 'iprp');
  if (!pitm || !iloc || !iprp) fail('its meta box lacks its primary item (pitm), its item locations (iloc) or its item properties (iprp)');
  const primary = bytes[pitm.start] === 0 ? bytes.readUInt16BE(pitm.start + 4) : bytes.readUInt32BE(pitm.start + 4);
  const inIprp = boxes(bytes, iprp.start, iprp.end, 'its item properties');
  const ipco = child(inIprp, 'ipco');
  const ipma = child(inIprp, 'ipma');
  if (!ipco || !ipma) fail('its item properties lack their list (ipco) or their association (ipma)');
  const properties = boxes(bytes, ipco.start, ipco.end, 'its item properties');
  const ispe = (itemProperties(bytes, ipma).get(primary) ?? []).map((i) => properties[i - 1]).find((p) => p?.type === 'ispe');
  if (!ispe || ispe.end - ispe.start < 12) fail('its primary item has no size (ispe)');
  const idat = child(inMeta, 'idat');
  const locations = itemLocations(bytes, iloc);
  if (!locations.some((l) => l.item === primary)) fail('its primary item has no location (iloc)');
  for (const { item, method, offset, length } of locations) {
    if (method > 1) continue; // an item built of another item: its extents are not bytes of the file
    if (method === 1 && !idat) fail(`item ${item} is located in an item data box (idat) it does not hold`);
    const [from, to, where] = method === 1 ? [idat.start, idat.end, 'its item data (idat)'] : [0, bytes.length, 'the file'];
    if (from + offset + length > to) fail(`cut short: the data of item ${item} runs past the end of ${where}`);
  }
  return sized('heif', bytes.readUInt32BE(ispe.start + 4), bytes.readUInt32BE(ispe.start + 8));
}

// --- The image ----------------------------------------------------------------------------------

/**
 * What `bytes` are as an image: { format, width, height } — the format as sharp names it (`png`,
 * `jpeg`, `webp`, `heif` for AVIF). Throws, saying why, when they are no well-formed PNG, JPEG,
 * WebP or AVIF image: a Git LFS pointer, another format, a structure cut short or broken.
 * @param {Buffer | Uint8Array} input
 * @returns {{ format: 'png' | 'jpeg' | 'webp' | 'heif', width: number, height: number }}
 */
export function inspectImage(input) {
  const bytes = Buffer.isBuffer(input) ? input : Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (bytes.toString('latin1', 0, LFS_POINTER.length) === LFS_POINTER) {
    fail('a Git LFS pointer, not the image: the repository keeps the image in Git LFS, and its file holds only the pointer');
  }
  try {
    if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return inspectPng(bytes);
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return inspectJpeg(bytes);
    if (bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return inspectWebp(bytes);
    if (bytes.length >= 12 && bytes.toString('latin1', 4, 8) === 'ftyp') return inspectAvif(bytes);
  } catch (e) {
    // A read past the end the checks above did not foresee is a file cut short, as any other.
    if (e instanceof RangeError) fail('cut short: its structure runs past the end of the file');
    throw e;
  }
  return fail(bytes.length ? 'not a PNG, JPEG, WebP or AVIF image (its first bytes are of no such format)' : 'an empty file');
}

/**
 * Why the image at `path` (its extension) is not of the format its bytes are, or null when it is —
 * or when its bytes are no image (inspectImage says that).
 * @param {string} path
 * @param {Buffer} bytes
 */
export function extensionProblem(path, bytes) {
  const ext = path.match(/\.([^./]+)$/)?.[1]?.toLowerCase();
  let format;
  try {
    ({ format } = inspectImage(bytes));
  } catch {
    return null;
  }
  const expected = FORMAT_OF_EXTENSION[ext];
  if (expected === format) return null;
  const named = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP', heif: 'AVIF' };
  return `its bytes are ${named[format]}, its extension .${ext} says ${expected ? named[expected] : 'no format of an image'}`;
}

/**
 * sharp, as far as the engine's reading calls it (`sharp(bytes).metadata()`, then `.stats()`):
 * the format and the size read from the structure (inspectImage), and the same refusal when it is
 * no image. The bundle of the check puts it in sharp's place (bundle.mjs).
 * @param {Buffer} input
 */
export default function sharp(input) {
  return {
    async metadata() {
      return inspectImage(input);
    },
    async stats() {
      inspectImage(input);
      return {};
    },
  };
}
