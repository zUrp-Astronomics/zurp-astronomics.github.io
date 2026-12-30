// The images the site makes of a picture a project chooses — its poster, the images of its manual —,
// each under the weight ceiling of scripts/check-dist.mjs whatever the picture: an image over it would
// stop the publication of the whole site. The poster's: its tile (src/components/v2/PosterTile.astro),
// the top of its page and its page's og:image (src/pages/[slug]/index.astro), its stable URL
// (src/pages/brand/posters/[slug].webp.ts). A manual's: the variant of each image its page shows
// (src/pages/[slug]/index.astro). The social card needs none of it: its size and quality are fixed, and
// the noisiest poster leaves it far under the ceiling (src/lib/social-card.ts; test/posters.test.mjs
// weighs one).
//
// The images of one <Image>, or one image alone, are weighed together. While every one of them is under
// the ceiling, the page's settings are given back as they are: same files, same bytes. Else they are
// made lighter, in the order of src/lib/poster-weight.mjs.
//
// Astro writes the images of a page after the pages, from the settings the page gave: the weight is
// read before, by encoding here with the same service and the same transforms (`getImage` and the
// service's `getSrcSet`), so the bytes weighed are the bytes written.
import { readFile } from 'node:fs/promises';
import type { ImageMetadata } from 'astro';
import { getImage, imageConfig } from 'astro:assets';
import { BRAND_POSTER_WIDTH, encodeWebp, localImageService, sourcePath } from './brand-images';
import { MAX_IMAGE_BYTES, underCeiling } from './poster-weight.mjs';

/** The settings of an <Image> or of `getImage`: `width`, `widths` or both (`width` left out: the original's). */
interface ImageSettings {
  format: 'webp' | 'jpg';
  quality: number;
  width?: number;
  widths?: number[];
}

/**
 * `settings` for `image`, as they are when every file they give is under the ceiling, else lighter
 * ones. In lighter ones, `width` is the widest of the `widths`: when only the fallback `src` of an
 * original wider than its `srcset` is too heavy, that `src` alone changes.
 *
 * ⚠ `getImage` is asked for its `options` only: reading its `src`, or giving it `widths`, would make the
 * build write the images of settings that are only being weighed; and nothing is read on `image` but
 * its `fsPath` (encodeWebp, src/lib/brand-images.ts, says why).
 */
export async function lightImage(image: ImageMetadata, settings: ImageSettings): Promise<ImageSettings> {
  const service = await localImageService();
  const fsPath = sourcePath(image);
  const source = new Uint8Array(await readFile(fsPath));
  const weighed = new Map<string, Promise<number>>();
  /** The weight of a file, encoded once however many settings ask for it. */
  const weigh = (transform: { width?: unknown; height?: unknown; quality?: unknown }) => {
    const key = `${transform.width}x${transform.height} q${transform.quality}`;
    if (!weighed.has(key)) weighed.set(key, service.transform(source, { ...transform, src: fsPath } as never, imageConfig, console as never).then(({ data }) => data.length));
    return weighed.get(key)!;
  };
  /** The weight of every file these settings give, encoded at the same time: the build waits for the slowest alone. */
  const weights = async ({ widths, ...alone }: ImageSettings) => {
    const { options } = await getImage({ src: image, ...alone });
    const srcset = widths ? await service.getSrcSet!({ ...options, widths: [...widths] }, imageConfig, console as never) : [];
    return Promise.all([options, ...srcset.map((candidate) => candidate.transform)].map(weigh));
  };
  if ((await weights(settings)).every((bytes) => bytes <= MAX_IMAGE_BYTES)) return settings;
  // The original's own width, read on the copy `getImage` gives: no image is wider.
  const { options } = await getImage({ src: image, format: settings.format });
  const original = (options.src as ImageMetadata).width;
  const asked = (settings.widths ?? [settings.width!]).map((width) => Math.min(width, original));
  const lighter = ({ widths, quality }: { widths: number[]; quality: number }): ImageSettings => ({
    ...settings,
    quality,
    width: widths.at(-1)!,
    ...(settings.widths && { widths }),
  });
  return lighter(await underCeiling(asked, settings.quality, async function* (encoding) {
    yield* await weights(lighter(encoding));
  }, fsPath));
}

/** The poster at its stable URL: a WebP BRAND_POSTER_WIDTH px wide, lighter when it would be over the ceiling. */
export async function brandPoster(poster: ImageMetadata): Promise<Response> {
  let data!: Uint8Array<ArrayBuffer>;
  await underCeiling(
    [BRAND_POSTER_WIDTH],
    78,
    async function* ({ widths, quality }: { widths: number[]; quality: number }) {
      data = await encodeWebp(poster, widths[0], quality);
      yield data.length;
    },
    sourcePath(poster),
  );
  return new Response(data, { headers: { 'Content-Type': 'image/webp' } });
}
