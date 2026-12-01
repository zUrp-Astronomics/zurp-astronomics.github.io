// The schema of a product's `manual`, as the engine delivers it (manual.mjs, readManual): every file
// of the manual as written, grouped by its name, in each language it is written in, and the images
// they show in their original bytes — no HTML, no image encoded. A name (`tabs[].id`) is any name of
// a file of the manual (MANUAL_NAME: no `.`, no `/`), a file's language any language tag
// (MANUAL_LANG_TAG): the engine has no list of names nor of languages. Which names a page shows, as
// tabs or otherwise, is the site's.
//
// Part of the schema of a product (schema.mjs), tested by test/manual.test.mjs. `z` is given (the
// same astro/zod): this module imports no zod of its own.

import { MANUAL_LANG_TAG, MANUAL_NAME } from './manual.mjs';

/**
 * The schema of `manual`: null, or its tabs and images.
 *   - tabs[]: `id` (the name, `<name>` of `<name>.<lang>.md`), and `files`, at least one: each file
 *     of that name read, `lang` (its language tag), `file` (its path in the repository), `markdown`
 *     (its text as written, without its front matter), `images` (every image the text shows: `src`
 *     as written, `target` where it resolves in the repository, null when on the web or out of it);
 *   - images[]: each image delivered, once: `source` (its path in the repository), `file` (its local
 *     file beside the snapshot, named after the SHA-256 of its original bytes), `size`, `sha256`,
 *     `width` and `height` as read.
 * @param {typeof import('astro/zod').z} z
 * @param {import('astro/zod').ZodType} [image] the site's content collection only: the schema of an
 *   image given as a local file (Astro's image()), the `image` of each image delivered
 */
export function manualSchema(z, image) {
  return z
    .object({
      tabs: z.array(
        z.object({
          id: z.string().regex(MANUAL_NAME),
          files: z
            .array(
              z.object({
                lang: z.string().regex(MANUAL_LANG_TAG),
                file: z.string(),
                markdown: z.string(),
                images: z.array(z.object({ src: z.string(), target: z.string().nullable() })),
              }),
            )
            .min(1),
        }),
      ),
      images: z.array(
        z.object({
          source: z.string(),
          file: z.string(),
          size: z.number(),
          sha256: z.string(),
          width: z.number(),
          height: z.number(),
          ...(image ? { image } : {}),
        }),
      ),
    })
    .nullable();
}
