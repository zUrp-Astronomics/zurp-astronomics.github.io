# Setting up zurp-o-matic in a GitHub organisation

**Date**: 2026-12-01
**Last revision**: 2026-12-30
**Status**: active — the setup of the engine, from an empty GitHub organisation to a site online
**Referenced by**: `zurp-o-matic/setup/deploy.yml`, `zurp-o-matic/config.mjs`, `zurp-o-matic/seedfault.mjs`, the `README.md` of the engine's repository, `zurp-o-matic/setup/README.fr.md` (its French version)

**English** · [Français](README.fr.md)

This guide takes a GitHub organisation from nothing to a site online, built from what each of its
member repositories declares, with its organisation README, the snapshot of its catalog and the
report of its last build kept up to date at each deployment. It is written for whoever sets up the
site of an organisation; what each member repository does is in the guide the engine generates for
the members (§ 9).

The examples use a fictive organisation, `Acme-Tools`, whose site is `https://acme-tools.github.io`.
Replace these with your own.

The engine says how to do things; it does not decide for you. Where the site is hosted and how the
two tokens are issued (a personal access token, a GitHub App) are your organisation's choice: this
guide names the options, and the reference workflow assumes GitHub Pages and two secrets.

## Contents

1. [What you end up with](#1-what-you-end-up-with)
2. [The site's repository and the engine](#2-the-sites-repository-and-the-engine)
3. [The configuration of the organisation](#3-the-configuration-of-the-organisation)
4. [Wiring the engine into the Astro site](#4-wiring-the-engine-into-the-astro-site)
5. [The offline build, the publication gate, the strict mode](#5-the-offline-build-the-publication-gate-the-strict-mode)
6. [The deployment workflow](#6-the-deployment-workflow)
7. [GitHub: Pages, the `.github` repository, the two tokens](#7-github-pages-the-github-repository-the-two-tokens)
8. [The first deployment, and how to check it](#8-the-first-deployment-and-how-to-check-it)
9. [The members](#9-the-members)
10. [Updating the engine](#10-updating-the-engine)
11. [Reference: every key of the configuration](#11-reference-every-key-of-the-configuration)

## 1. What you end up with

Three kinds of repository of the organisation, each with its part:

- **the site's repository** — an Astro site, the engine's folder `zurp-o-matic/` at its root, the
  organisation's configuration `zurp-o-matic.yml` beside it, and the deployment workflow
  `.github/workflows/deploy.yml` (the reference is [`deploy.yml`](deploy.yml), beside this guide).
  At each deployment it reads every public repository of the organisation on GitHub, builds the
  site, deploys it to GitHub Pages, then publishes the README kit;
- **the repository of the organisation README**, `Acme-Tools/.github`, public — GitHub shows its
  `profile/README.md` on the page of the organisation. Each deployment writes in it, and only
  there: `profile/README.md`, `readme-kit/` (the guide of the members, the header of each member's
  README, the common footer, the signal workflow, the step of CI of the check of a member, the
  example of a sheet and the skeleton of a README a new member starts from, and in
  `readme-kit/check/` that check and the configuration it reads), and `zurp-o-matic/snapshot.json`
  and `zurp-o-matic/report.md` (the catalog this deployment published, and the report of its build;
  the next build compares itself with that snapshot);
- **the members** — every public repository that holds a sheet. Each keeps its sheet and its assets,
  a signal workflow that tells the site when it changes, and a step in its CI that checks it as the
  build will read it.

What flows between them: a member changes (a release, or a file the build reads of it: its assets,
its licence, its README…) → its signal workflow sends the event `zurp-catalog` to the site's
repository with the organisation secret `ZURP_SITE_DISPATCH` → the site's deployment reads the
organisation again, deploys, and pushes the kit, the snapshot and the report to `Acme-Tools/.github`
with the secret `README_SYNC_TOKEN`. A rebuild once a day catches up a signal that was lost.

## 2. The site's repository and the engine

**Hosting.** The reference deploys to GitHub Pages. The simplest case is the organisation's own
Pages site: a repository named `<org>.github.io` (`Acme-Tools/acme-tools.github.io`), served at
`https://acme-tools.github.io`; the engine then deduces the site's repository by itself (`siteRepo`,
§ 11). A site served from another repository, or by another host, declares `siteRepo`, and a host
other than Pages replaces the job `deploy` of the workflow with its own.

**The engine.** Copy the folder `zurp-o-matic/` whole to the root of the site, beside `package.json`.
Never edit a file of it: it is the version installed, and `node zurp-o-matic/integrity.mjs` refuses a
folder that differs from its manifest (`zurp-o-matic/SHA256SUMS`) — the deployment runs it before
anything is built (§ 10). Everything of the organisation lives outside it: `zurp-o-matic.yml`, and the
files of the site that configuration names.

**Node and the npm dependencies.** The engine runs on Node 24 or later. It imports nothing but `node:` modules,
the module of the site its configuration names (`files.interpretation`), and these npm packages, which
the site declares in its own `package.json` (the engine has none) and locks in its
`package-lock.json`:

| Package | Version the engine is developed with | What the engine does with it |
|---|---|---|
| `astro` | `^7.3.5` | the content collection and its schema (`astro/zod`) |
| `esbuild` | `0.28.2` | the README kit bundles the check of a member into one file (`zurp-o-matic/member-check/bundle.mjs`) |
| `github-slugger` | `^2.0.0` | the anchors GitHub gives the headings of the manuals (§ 4.4) |
| `js-yaml` | `^4.3.2` | the configuration, the sheets, the texts of the kit |
| `markdown-it` | `^14.3.2` | the headings of the manuals, read and never rendered (§ 4.4) |
| `mustache` | `4.2.0` | the templates of the README kit — an exact version, the lockfile's: the kit's guard leans on its internals |
| `sharp` | `^0.35.5` | the posters and the images of the manuals; a text set in an image, when the site draws one (§ 4.3) |
| `esp-web-tools` | `10.4.0` | the install tool (§ 4.1): ESP Web Tools, bundled by the build into a page that offers an ESP install — an exact version, `ESP_WEB_TOOLS_VERSION` of `zurp-o-matic/install/install.mjs`: the manifests of the members are validated against it, and the engine's suite checks the pin |

`esbuild` is not optional: without it the README kit stops, and nothing is published. The bundled
check depends on the `esbuild` of the lockfile; a site that pins it exactly publishes the same check
at each deployment.

The site's `package.json` also has a `build` script that builds the site (`astro build`): the
deployment runs `npm run build`.

**The version of Node, `.node-version`.** Create the file `.node-version` at the root of the site,
beside `package.json`, and commit it. It holds one line, the exact version of Node the site is built
and tested with — major, minor and patch, for example:

```
24.22.3
```

It must satisfy the minimum of the engine, Node 24. Write the three numbers: `24` alone would be
whichever Node 24 is the latest on the day of the deployment, not the one you tested with. The
deployment reads this file (§ 6, the step « Setup Node ») and installs that version; no version is
written in the workflow, and without the file the deployment fails before anything is built. To
change Node, change this file.

**What git ignores.** Add to the site's `.gitignore`: `dist/`, `.astro/`, `node_modules`, and
`.zurp-catalog/` — the folder where the build writes what it read (the snapshot `remote.json`, the
posters, the report `report.md`, the README kit `readme-kit/`).

## 3. The configuration of the organisation

Write `zurp-o-matic.yml` at the root of the site. It holds every value of the organisation the engine
uses, and the engine refuses a file with a key unknown, missing or malformed, naming each. Every key is
described in § 11. A starting point:

```yaml
org: Acme-Tools
site: https://acme-tools.github.io
reservedSlugs: []
orgReadmeRepo: .github
strict: false

members:
  assets: hardware          # the folder of a member repository the engine reads
  sheet: product.yml        # the sheet, in that folder: a repository without it is not a member
  manual: manual            # the manual, in that folder

vocabulary:
  sections: [tools, lamps, homologation, future]   # homologation: the section of seedfault (§ 8.1)
  statuses: [draft, future, done, released]        # released: its status
  manualTabs: [overview, assembly, setup, usage]   # the four files of its manual (§ 8.3)

sheetFields:
  tagline: { type: text }
  description: { type: list, items: { type: text } }
  basedOn: { type: text, optional: true }

files:
  simulator: catalog-simulator
  dist: dist
```

To check it: `node zurp-o-matic/config.mjs org` prints the organisation, `site` the site's URL,
`org-readme-repo` the repository of the organisation README (`Acme-Tools/.github`) — the deployment
reads the last one there.

Two parts of the configuration are optional, and each is a file of the site the configuration names:

- **the organisation's interpretation** (`files.interpretation`): a module of the site that says what
  the files the engine reads mean — the files attached to a release (`artifacts`), the files of a
  member's root (`repoFiles`) —, the values of its domain the guide of the members shows, and,
  if it wants one, its own order of the products inside a section. Without it, the engine delivers
  what it reads, as it reads it. Its contract is the header of `zurp-o-matic/catalog/interpretation.mjs`;
- **the organisation's templates of the README kit** (`files.readmeKitTemplates`): a folder holding a
  template of the same name as one of the engine's (`zurp-o-matic/readme-kit/`) replaces that one, and
  only that one; a `kit.yml` there gives short texts to every template. Without it, the kit is the
  engine's, in English. A kit in another language is the engine's templates translated, in that
  folder. What each template is given is said in its front matter, and in the header of
  `zurp-o-matic/readme-kit.mjs`: every one is given the natures of a project, resolved from
  `natures`, each with its requirements (`natures`), and the status the organisation publishes
  (`releasedStatus`), at which a requirement not met is the gravest finding of the natures — a
  warning of the check of a member all the same — a guide of the organisation shows what each
  nature requires from them, never by hand. A field a member writes by language (§ 4.2) is written
  by the kit in every language: `{{tagline}}` gives each language of the field, in the order the
  sheet writes them, joined by ` / ` (`The sentence / La phrase`), a list walks the items of every
  language; `{{#inLang}}fr|…{{/inLang}}` writes the fields inside in that one language — or in the
  first language a field has, when it has not that one. A README has no reader whose language is
  known: the kit chooses none. A field written once is written as before.

## 4. Wiring the engine into the Astro site

The engine renders nothing: the pages are the site's. It gives the site a content collection, and a
report at the end of each build. Two files of the site wire it.

**`src/content.config.ts`** declares the collection of the products with the engine's loader and
schema:

```ts
import { defineCollection } from 'astro:content';
import { repoProductsLoader } from '../zurp-o-matic/catalog/loader.mjs';
import { collectionSchema } from '../zurp-o-matic/catalog/schema.mjs';
import { readConfig } from '../zurp-o-matic/config.mjs';

const config = readConfig(process.cwd());

const repoProducts = defineCollection({
  loader: repoProductsLoader(),
  schema: ({ image }) => collectionSchema(config, image()),
});

export const collections = { repoProducts };
```

**`astro.config.mjs`** takes the site's URL from the configuration and writes the report of the
catalog when the build is done — in the build log, in the job summary on GitHub Actions, and in
`.zurp-catalog/report.md`, which the deployment publishes. Without this hook there is no report, and
the deployment stops when it looks for it:

```js
import { defineConfig } from 'astro/config';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from './zurp-o-matic/config.mjs';

const config = readConfig(fileURLToPath(new URL('.', import.meta.url)));

const catalogReport = {
  name: 'catalog-report',
  hooks: {
    'astro:build:done': async () => {
      const { loadBuiltCatalog } = await import('./zurp-o-matic/catalog/built.mjs');
      const { catalogReport, publishCatalogReport, REPORT_FILE } = await import('./zurp-o-matic/catalog/report.mjs');
      publishCatalogReport(catalogReport(await loadBuiltCatalog({ root: config.root, config })), { file: join(config.root, REPORT_FILE) });
    },
  },
};

export default defineConfig({ site: config.site, integrations: [catalogReport] });
```

The pages read the collection — or the whole catalog in display order, as the scripts after the build
read it: `assembleCatalog` of `zurp-o-matic/catalog/assemble.mjs`. Every URL of the site the README
kit cites must be a file of the built site: the deployment checks it (`zurp-o-matic/kit-urls.mjs`).

**The build stamp.** A page that says what it was built from — a footer with the day of the build
and the commit published, a link to the engine — reads it from `buildStamp()` of
`zurp-o-matic/build-stamp.mjs` (its header says each rule). The engine gives the data; where they
go, how they look and the words around them are the site's. It returns a frozen object:

- `engine`: the engine's name, `zurp-o-matic`;
- `page`: the public address of the engine's page (https, ending with `/`) — a fact of the engine,
  the same for every site, not a key of the configuration; a site whose catalog holds the engine may
  link to its own page of it instead;
- `date`: the day of the build in UTC, `YYYY-MM-DD`;
- `commit`: the commit of the site built, in full (40 or 64 hexadecimal characters) — `GITHUB_SHA`
  when it has that form (on GitHub Actions, the commit the deployment builds), else what
  `git rev-parse HEAD` reads in the site's root, else `null`: never a value made up;
- `rev`: its first 7 characters, or `null` without a commit.

```astro
---
import { buildStamp } from '../../zurp-o-matic/build-stamp.mjs';
const stamp = buildStamp();
---
<footer>
  <a href={stamp.page}>{stamp.engine}</a> · {stamp.date}
  {stamp.rev && <code title={stamp.commit}>{stamp.rev}</code>}
</footer>
```

It is read once per process — the first call reads the clock, the environment and git, and every
later call gets the same object (every page of one build shows one date, `astro dev` the day it
started) — from the current directory, the site's root, unless `buildStamp({ root })` names it.
`builtCommit()` and `shortRev()` of the same module give the commit alone, to a script run after the
build (a check of `dist/`); the module imports only `node:`, so it runs without the site's packages.
Nothing else of the engine holds the stamp: the snapshot, the report and the README kit stay free of
any date or commit of the build, and change only when the catalog does.

### 4.1 The install tool (optional)

A site that offers what its members release to install — an ESP firmware flashed from the browser
with ESP Web Tools, a web bench that drives the board over Web Serial, an STM32 `.hex` or a
Raspberry Pi `.img.xz` to download — uses the engine's install tool, `zurp-o-matic/install/`. The
rules are the tool's: the contract with the members, the release read, the validation of the ESP
Web Tools manifest and its chip families, the choice of the bench, the paths in `dist/` (each
folder versioned by its content), the files the routes serve, the guard of `dist/`. Its header,
`zurp-o-matic/install/install.mjs`, says each one and why. The site decides three things only:
whether it shows the install, where, and with which texts and which style. What a member attaches
to a release is said by the guide of the members (§ 9), from the configuration.

What the site needs:

1. **The npm package `esp-web-tools`**, at the exact version of the table of § 2, in its
   `package.json` and its lockfile.
2. **The kinds of artifact the tool reads**, in `artifacts` of `zurp-o-matic.yml`, exactly as below
   (`INSTALL_ARTIFACTS` of `zurp-o-matic/install/install.mjs`); kinds of the organisation's own may
   stand beside them. Declared otherwise, the README kit stops, naming each difference — and the
   site's guard can say the same after the build (`installArtifactProblems`):

   ```yaml
   artifacts:
     kinds:
       esp-manifest: { match: manifest.json, fetch: download }
       esp-image: { match: '*.bin', fetch: download }
       bench: { match: '*_bench.html', fetch: download }
       hex: { match: '*.hex', fetch: link }
       img: { match: '*.img.xz', fetch: link }
     select: [esp-manifest, hex, img]
   ```

3. **The interpretation** (§ 3) calls `readInstall`: its problems join the report (the strict mode
   included), the names it publishes mark the artifacts, and `install` is what the pages read. The
   site calls the same function again when it renders, the bytes read beside the snapshot
   (`artifactFile` of `zurp-o-matic/catalog/loader.mjs`), so that each product of its pages carries
   `install`:

   ```js
   import { readInstall } from '../../zurp-o-matic/install/install.mjs';

   export function interpret(product, { bytes }) {
     const { install, problems, published } = readInstall(product, { bytes });
     return { fields: { install }, problems, published };
   }
   ```

4. **Two routes** serve the files, whether a page shows the install or not:
   `src/pages/[slug]/firmware/[id]/[file].ts` and `src/pages/[slug]/bench/[id]/[file].ts`, each
   the paths and the answer of `zurp-o-matic/install/routes.mjs` (`firmwarePaths`, `benchPaths`,
   `installFileResponse`) on the products the pages read:

   ```ts
   import type { APIRoute } from 'astro';
   import { getCatalog } from '../../../../data/catalog'; // the site's products, each with `install`
   import { firmwarePaths, installFileResponse } from '../../../../../zurp-o-matic/install/routes.mjs';

   export async function getStaticPaths() {
     return firmwarePaths(await getCatalog());
   }

   export const GET: APIRoute<{ sha256: string; type: string }> = ({ props }) => installFileResponse(process.cwd(), props);
   ```

5. **The guard of `dist/`**, in the site's own check after the build:
   `installDistProblems(distDir, products)` of `zurp-o-matic/install/check-dist.mjs` — each
   product's folders, byte for byte, no stray bench; and, on each product page when the site shows
   the install, `installBlockProblems(html, product, { distDir })`: the block, its anchor, a
   paragraph that says the tag installed, the button and its script, the bench, the download links
   and their URLs — never the words of the block, which are the site's.
6. **The page, when it shows the install.** `installPage(product)` gives null, or the attributes of
   each element the guard reads: the block (`#install`), the `<esp-web-install-button>` and the
   button inside it, each download link, the bench's button, « new tab » link, dialog and frame. The
   page spreads them on its own elements, with its texts, classes and layout; the component that
   holds the button loads ESP Web Tools, and a script of the page opens the bench's dialog:

   ```astro
   <esp-web-install-button {...view.esp.element}>
     <button {...view.esp.activate} class="install-button">{texts.button}</button>
   </esp-web-install-button>
   <script>
     import '../../zurp-o-matic/install/esp-web-tools.mjs';
   </script>
   ```

   ```astro
   <script>
     import { openBenchDialogs } from '../../../zurp-o-matic/install/bench-dialog.mjs';
     openBenchDialogs(document);
   </script>
   ```

   The messages of a browser that cannot install are ESP Web Tools' own: the page fills its slot
   `activate` only (`zurp-o-matic/install/esp-web-tools.mjs`).

### 4.2 Languages

A member may write a field of your organisation (`sheetFields`) once, or once per language — a
mapping of language tags to its value; its manual is already one file per name and per language
(`<name>.<lang>.md`). The engine knows no language and prefers none: it delivers every language as
written, and a value written once without a language. A page shows each reader the language they
read, with the engine's mechanism, `zurp-o-matic/lang/page.mjs` (its header says each rule); the
README kit writes every language (§ 3). The rule, the human's: the sources carry their language,
the browser publishes its own, the page shows what it has and what matches —

1. the language the reader chose with the button, when the page has it (kept from page to page,
   and from one visit to the next);
2. else the first language of the browser (`navigator.languages`) the page has — `fr-FR` is `fr`;
3. else the site's default language: **your choice, given to the mechanism** where you call it —
   the engine has none, and the configuration has no key for it.

A content the page has not in that language shows a language it has: no content disappears for a
missing translation, and nothing says one is missing. Without JavaScript, the page shows the default
language, or a content's first language. The mechanism gives no component: the place, the look and
the texts of the button are the site's. What the site does:

1. **Each content written by language**, through `langVersions(value, defaultLang)`: null for a
   value written once (render it as it is); else `group`, the attributes of the element that holds
   the versions, and `versions`, one per language, each with its `value` and its `attrs`, which the
   element of that version takes, as a direct child of the group. A field of a product, the files of
   one name of a manual (`Object.fromEntries(files.map((f) => [f.lang, f]))`) and a text of the
   site written so go the same way:

   ```astro
   ---
   import { langVersions } from '../../zurp-o-matic/lang/page.mjs';
   const tagline = langVersions(product.tagline, DEFAULT_LANG);
   ---
   {tagline ? (
     <p class="tagline" {...tagline.group}>{tagline.versions.map((v) => <span {...v.attrs}>{v.value}</span>)}</p>
   ) : (
     <p class="tagline">{product.tagline}</p>
   )}
   ```

2. **An attribute written by language** (the `alt` of an image), through `langAttributes({ alt },
   defaultLang)`: its value without JavaScript, the others applied by the script.
3. **An output that cannot change with the reader** — a `<meta>`, an image drawn at the build —
   takes `fixedValue(value, defaultLang)`: the default language, or the first the value has. Never
   the mapping itself.
4. **The head of every page**, after its `<title>`: `langHead({ langs, defaultLang, titles })` gives
   the text of a `<style>` (the versions hidden without JavaScript) and of an inline `<script>`,
   which chooses the language and applies it before the first paint — nothing is shown in one
   language to be replaced by another — and wires the button. `langs` is every language the page
   holds (`pageLangs(values)`, from the values it shows); `titles`, the page's title by language,
   when it has one:

   ```astro
   ---
   import { langHead, pageLangs } from '../../zurp-o-matic/lang/page.mjs';
   const head = langHead({ langs: pageLangs([product.tagline, product.description]), defaultLang: DEFAULT_LANG });
   ---
   <html lang={DEFAULT_LANG}>
     <head>
       <title>{title}</title>
       <style is:inline set:html={head.style}></style>
       <script is:inline set:html={head.script}></script>
     </head>
   ```

5. **The button**: elements of your own, one per language of the page, each
   `data-lang-choice="<lang>"` (a click chooses it; the script sets `aria-pressed`), or a
   `<select data-lang-select>` whose options are the languages. Changing the language makes no
   request — every language is already in the page —, sets `<html lang>` and the title, and keeps the
   choice; a storage blocked (a private window) breaks nothing: the page falls back on the rule.

### 4.3 A text in an image (optional)

A site that draws an image at the build — a social card, a signature for the READMEs, a provisional
poster — sets each line of its text with the engine's `textLine`, `zurp-o-matic/text-line.mjs` (its
header says how it works), and lays the result on its own image. What is drawn, and in which font, is
the site's: the engine ships no font.

```js
import sharp from 'sharp';
import { textLine } from '../../zurp-o-matic/text-line.mjs';

// `product.name` is a text of a member: a character the font lacks leaves the line out, not the site down.
const name = await textLine(product.name, {
  fontFile: 'src/assets/fonts/Title-Bold.ttf', // a .ttf or .otf file of the site, its licence beside it
  size: 64, // px
  colour: '#f4ead0', // #rgb or #rrggbb
  maxWidth: 600, // px, optional: a wider line is set smaller, never cut
  spacing: 2, // px, optional: added between the letters
}).catch((error) => {
  if (!error.missingCharacters) throw error; // any other error stops the build
  console.warn(`card of ${product.slug}: drawn without its name — ${error.message}`);
  return null;
});
const lines = name ? [{ input: name.data, left: 40, top: 40 }] : [];
const card = await sharp(background).composite(lines).png().toBuffer();
```

It returns `data`, a transparent PNG cut to the ink of the text, with its `width` and its `height`. The
text is taken as it is written, `&`, `<` and `>` included; one line per call. A relative path starts
from the current directory, the site's root during a build. A variable font is drawn in its default
instance.

**The trap it avoids.** Given a text, `sharp` finds the font by its name, not by the file: a name misread
(« Condensed » or « ExtraBold » taken for a style) matches no font, and the machine puts one of its own in
its place, without an error. On a machine without another font the image is right: the fault is seen only
once online. `textLine` takes no name, only the file, and it throws, naming the file — so, unless the site
catches the error, the build stops, and the site online stays as it is — when the file is absent or is no
font, when it has no glyph for a character of the text, and when the text came out in another font.

**A text of the site, a text of a member.** A text the site writes itself is drawn without a `catch`: a
character its font lacks is a fault of the site, to correct before it is published. A text a member
writes in its sheet, like `product.name`, can hold any character, an emoji included, and must not stop
the publication of the whole organisation. The error of a character without a glyph has a property
`missingCharacters`, the list of those characters; no other error of `textLine` has it. The example above
reads it: it draws the card without the line, says so in the build log, and lets any other error — another
font, a file absent — stop the build. What the image becomes is the site's to choose: without the line,
with another text, or no image at all.

### 4.4 The links and the headings of a manual (optional)

A member writes the links of its manual for GitHub, where it reads them again: `setup.en.md#wiring`,
`#wiring`, `../../README.md`. On your pages they must lead to the same place. Two functions of
`zurp-o-matic/catalog/manual-links.mjs` (its header says each rule) say what they designate, from the
catalog already read, with no request and no file read.

**What the engine gives.** `manualLink(product, from, href)` says what the link `href`, written in the
file `from` of the manual (its path, `files[].file`), designates. Its `kind` is one of five:

| `kind` | What the link designates | What comes with it |
|---|---|---|
| `manual` | a file of the manual the engine delivered; the file the link is written in, when the link has no path (`#wiring`, `?plain=1`, `#`, or empty) | `name`, `lang`, `path`, `section`, `sectionFound`, `url` |
| `manual-absent` | a file of the manual the engine did not deliver: a name `<name>.<lang>.md`, right in the folder of the manual | `name`, `lang`, `path`, `section`, `url` |
| `repository` | any other file or folder of the repository | `path` (empty for the root), `url` |
| `outside` | a path that climbs out of the repository | nothing |
| `absolute` | an address: `https:`, `mailto:`, `//host` | `url`, unchanged |

- `url` is the address of the link on GitHub, its query and its fragment kept (`?plain=1#L3`).
- `section` is the section asked for, decoded, or `null`; `sectionFound` says whether the file has it
  (`null` when none is asked for). A section the file does not have is still given: `#install` or
  `#top` may be an anchor of your page, which the engine does not know.
- A malformed encoding (`%E0%A4`) is taken as written; no link throws an error.

`manualHeadings(markdown)` gives the headings of a file in the order of the text, each with its `level`
and its `anchor`, the one GitHub gives it, or `null` when its title leaves none (punctuation alone).
With `markdown-it` and `html: false`, the n-th heading of the list is the n-th heading of your page.

**The limit.** Of a `repository` path, the engine does not say whether it exists: of a member's
repository, it lists only the folder of the manual. Its address on GitHub may lead to nothing.

**What stays the site's**: the rendering, the `id` of each heading on the page, the tabs, the images,
which files of the manual are shown and in which language, and what to do with a link whose file or
section is absent. A section exists in the file of one language: `lang` says which, and the engine
matches no heading of a language with that of another.

In this example, the page holds each text of the manual in an element whose `id` is `<name>.<lang>`
(`setup.en`):

```js
import MarkdownIt from 'markdown-it';
import { manualHeadings, manualLink } from '../../zurp-o-matic/catalog/manual-links.mjs';

const markdown = new MarkdownIt({ html: false });

// Where a link leads: to the text, when the page shows it, else to GitHub.
function hrefOf(link, product, tabs) {
  if (link.kind === 'outside') return product.repo;
  if (link.kind !== 'manual' || !tabs.includes(link.name)) return link.url;
  const text = `#${link.name}.${link.lang}`;
  return link.sectionFound ? `${text}.${encodeURIComponent(link.section)}` : text;
}

// The HTML of `file`, one of the files of the tab `name`; `tabs`: the names of the tabs the page shows.
// The images are left as written: they are the site's to place.
export function manualHtml(product, name, file, tabs) {
  const tokens = markdown.parse(file.markdown, {});
  const headings = manualHeadings(file.markdown);
  tokens.filter((t) => t.type === 'heading_open').forEach((title, n) => {
    const { anchor } = headings[n];
    if (anchor) title.attrSet('id', `${name}.${file.lang}.${anchor}`);
  });
  for (const token of tokens.flatMap((t) => t.children ?? [])) {
    if (token.type !== 'link_open') continue;
    token.attrSet('href', hrefOf(manualLink(product, file.file, token.attrGet('href')), product, tabs));
  }
  return markdown.renderer.render(tokens, markdown.options, {});
}
```

A link to a section the file does not have leads here to the top of that text. A page with anchors of
its own looks at `link.section` first.

## 5. The offline build, the publication gate, the strict mode

**Where the catalog is read** is always named, by the environment variable `ZURP_CATALOG`, and it has
no default — a build without it fails:

- `ZURP_CATALOG=github` reads the organisation on GitHub, with the token of `ZURP_GITHUB_TOKEN` (the
  deployment gives it its `GITHUB_TOKEN`);
- `ZURP_CATALOG=simulator` reads the imitation repositories of `files.simulator`, offline, with no
  token: `repos/<name>/…` (the default branch of each repository), `releases/<name>.json` and
  `releases/<name>/<tag>/…` (its releases and their files), `licenses/<name>.json` (its licence as
  GitHub detects it). The format is in the header of `simulatorBackend`, `zurp-o-matic/catalog/source.mjs`.
  A file `repos/<orgReadmeRepo>/zurp-o-matic/snapshot.json` there plays the snapshot already published.

A simulator with no repository yet makes an empty catalog, which the README kit refuses. The command
of § 8.1 fills it with seedfault, a complete fictional project, for an offline build that is not empty:
`node zurp-o-matic/seedfault.mjs --out catalog-simulator/repos/seedfault`
(`<files.simulator>/repos/seedfault`).

Offline, on a clone of the site:

```sh
npm ci
ZURP_CATALOG=simulator npm run build    # the site, in dist/; the snapshot and the report in .zurp-catalog/
node zurp-o-matic/readme-kit.mjs        # the README kit, in .zurp-catalog/readme-kit/
node zurp-o-matic/kit-urls.mjs          # every URL of the site the kit cites is a file of dist/
node zurp-o-matic/publish-gate.mjs      # refuses: this catalog was read from the simulator
node --test zurp-o-matic/test/*.test.mjs  # the engine's own suite, on its fictive organisation
```

**When to play the engine's suite**: when `zurp-o-matic/`, the version of Node or `package-lock.json`
changes, and not at every CI. It reads nothing of the site: nothing else can change its verdict.
`node zurp-o-matic/integrity.mjs` is played every time, and holds the rest: the folder is the one
delivered, which passed this suite.

**The publication gate**, `node zurp-o-matic/publish-gate.mjs`, reads the snapshot of the build and
passes only a catalog read on GitHub. A catalog of the simulator can be built anywhere — in your own
CI too —, never published: the deployment runs the gate before Pages and before the kit.

**The strict mode** (`strict: true`): a problem of what the build read that leaves something out —
a member left out, a field of a sheet left out (ill-formed) or expected and missing, a poster left
out (none declared, its file absent, or bytes that do not decode), an image of a README header
(`readmeImage`) left out (its file absent, or bytes that do not decode), a release ignored, a part of a
manual left out, what the interpretation leaves out —, or a section or a status out of the
vocabulary, fails the build, and nothing is published. With `strict: false`, the default, the site
publishes what it finds, and the report says what was left out and why. Either way, the comparison
with the snapshot published, the notices of the interpretation, a field of a sheet ignored (unknown or
deduced), the natures of a member (declared wrong, or a requirement not met — a warning of the
check of a member too, never its failure) and the gaps of the members against the kit are only
reported.

**What leaves a member out**, and only that: nothing to publish. A sheet that is not a mapping of
YAML, a `name`, a `section` or a `status` missing or that is not a text, a slug that cannot be a
page or that `reservedSlugs` reserves. The rest is published and reported — the engine blocks the
danger, says the oversight, and publishes what a member chose as written: a field neither the
engine's nor of `sheetFields` is ignored, a field not of its type is left out of the product, a
field of `sheetFields` not `optional` that the sheet does not write is said expected (the product
published without it), a section or a status out of the vocabulary, its case aside, is published as
written — never replaced: the site renders it as it chooses —, and a member without a poster —
none declared, its file absent, out of the assets folder (never read), of a refused extension or
that does not decode — is published without one (`poster-left-out`). A `readmeImage` with one of the
same faults is left out too (`sheet-field-left-out` for its path or its extension,
`readme-image-left-out` for its file); none declared is said by nothing. The check of a member, in
its CI, fails on what the build leaves out, and says the rest as warnings.

**A product out of the baseline** is the site's to render: its `section` or its `status` may be none
of the vocabulary, and any field of `sheetFields` may be absent from it, `optional` or not. Every
page, card or URL of the site that reads one must render the product all the same — a section out
of the vocabulary shown after the others (the engine orders the sections so: those of
`vocabulary.sections`, then the others by name), a status without a label of its own, a field
absent. The README kit of the engine shows every product, under a section titled by its identifier
when the site's titles do not title it.

**A product without a poster** is the site's to render: the content collection gives its `poster` as
`null` (and the snapshot its `posterPath` and `posterFile`), and every page, card or URL of the site
that shows a poster must show none for it — no image of a file that is not there. The README kit of
the engine shows no poster for it either (the header of its README still shows its `readmeImage`,
when it has one); a template of the organisation that shows `posterPath`
holds it in `{{#posterPath}}…{{/posterPath}}`, and one that cites a URL of the site drawn from the
poster (a copy of it the site serves at a stable URL, say) the same way, unless the site serves that
URL for every product (`zurp-o-matic/kit-urls.mjs` fails on a URL of the site that is not a file of
`dist/`).

**The image of a README header** is the member's choice: its sheet may name, by `readmeImage`, an
image the header of its README shows in place of the poster — a field of the engine, which
`sheetFields` cannot declare. The site keeps the poster: `posterPath` is the poster everywhere, and
the image is given beside it as `readmeImagePath`, its path in the member's repository, `null`
without one — never a local file of the site. The engine's `product-header.md` shows it; **an
organisation that has its own `product-header.md` must use it there**, the poster in its absence, or
the image is shown to no one:

```
{{#readmeImagePath}}<img src="{{readmeImagePath}}" alt="Preview" width="800">{{/readmeImagePath}}
{{^readmeImagePath}}{{#posterPath}}<img src="{{posterPath}}" alt="Poster" width="420">{{/posterPath}}{{/readmeImagePath}}
```

Its own `projects-table.md` may show it the same way (the engine's shows the poster), and its own
`guide.md` has to say the field, and that the header is pasted again when `readmeImage` is added,
changed or removed.

## 6. The deployment workflow

Copy [`deploy.yml`](deploy.yml), beside this guide, to `.github/workflows/deploy.yml` of the site's
repository. It names no organisation: what is yours is read in `zurp-o-matic.yml` or given by GitHub.
Its three jobs:

- `build` — checks the engine's folder against its manifest, installs the dependencies, reads the
  repository of the organisation README in the configuration, builds the site on GitHub, writes the
  README kit, checks its URLs against `dist/`, passes the publication gate, and uploads the site, the
  kit, the snapshot and the report;
- `deploy` — deploys the site to GitHub Pages;
- `org-readme` — checks out the repository of the organisation README with `README_SYNC_TOKEN`,
  replaces `profile/README.md`, `readme-kit/` (the check of a member included) and
  `zurp-o-matic/snapshot.json` and `report.md`, and commits only when something changed.

What you add, and only this:

- **your site's own checks of the build**, each a step of its own, at the place the workflow names
  « THE SITE'S OWN CHECKS », between the build and the README kit — a check of the built pages, for
  instance. Keep the steps of the engine as they are, in their order;
- **your triggers**: the reference runs at a push to `main`, at the event `zurp-catalog` of the
  members, by hand, and once a day (`schedule`). The daily rebuild is what catches up a signal lost;
  a site that drops it is only rebuilt when something tells it to;
- **the owner guard**, when you need it (below).

**Fast tests for your own checks.** A check of `dist/` is tested by altering a built site and seeing
the check refuse it. What costs is copying and reading `dist/`, not checking it:

- put several alterations in a single copy of `dist/`, read once, each where it does not hide another,
  and recognise each by its own message;
- play a check that reads only the CSS once per different CSS, not once per page: pages often share
  the same one;
- beware of the test that stays green because another check says the same thing: « the check fails »
  does not prove that the rule you test does. Look for the message of that rule, and see the test fail
  once with the rule removed.

**The owner guard.** A copy of the site's repository under another owner — a fork, or a repository
that carries the site in one of its folders and one day puts it at its root — would run this workflow
too: build the site, deploy it to its own Pages, and push the kit to your `.github` with whatever
token it holds. If your site's repository may be copied that way, give every job of the workflow the
condition `if: github.repository_owner == 'Acme-Tools'`, your organisation as a literal: the `if:` of a
job is evaluated before any checkout, so `zurp-o-matic.yml` cannot be read there — keep the two in
step by hand. Give it to each job, not only `build`. The condition reads a value GitHub gives, never a
secret or a variable someone must remember to set.

## 7. GitHub: Pages, the `.github` repository, the two tokens

### 7.1 Pages

In the site's repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**. The
workflow deploys with `actions/deploy-pages`, from the jobs' `pages: write` and `id-token: write`.
The hidden files of `dist/` (a `.well-known/`, for instance) are published with the rest: the
reference uploads the site with `include-hidden-files: true`.

- [Configuring a publishing source for your GitHub Pages site — Publishing with a custom GitHub Actions workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow)
- [Using custom workflows with GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

### 7.2 The repository of the organisation README, `<org>/.github`, public

Create the repository `.github` in the organisation, **public**, with a first commit (GitHub's « Add a
README file » will do) so that it has a default branch to check out. Name it in the configuration:
`orgReadmeRepo: .github`.

It must be public, for two reasons:

- GitHub shows the organisation README, `profile/README.md`, only from a public repository named
  `.github` ([Customizing your organization's profile](https://docs.github.com/en/organizations/collaborating-with-groups-in-organizations/customizing-your-organizations-profile#adding-a-public-organization-profile-readme));
- the step of CI of every member fetches the check and the configuration from
  `https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/`, **without a token**.
  From a private repository the fetch fails: the step warns that no check ran, and passes — the
  members are never checked.

### 7.3 `README_SYNC_TOKEN` — the deployment pushes to `<org>/.github`

The job `org-readme` pushes to another repository than its own, which the `GITHUB_TOKEN` of the job
cannot do. `README_SYNC_TOKEN` is a token that can, and only there. With a fine-grained personal access
token:

- **Resource owner**: the organisation. If the organisation requires the approval of fine-grained
  tokens, the token stays `pending`, and reads public resources only, until an owner approves it.
- **Repository access**: *Only select repositories* → `Acme-Tools/.github`, and no other.
- **Permissions**: repository permission **Contents: Read and write** — the checkout reads the
  repository and the commit is pushed with git over HTTPS. Nothing else: the kit writes no file under
  `.github/workflows/` of that repository.
  - Metadata: Read-only, which the form adds to any token given a repository permission *(not
    verified: not found in GitHub's documentation; the closest page is [Permissions required for
    fine-grained personal access tokens — Metadata](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-metadata))*.
- **Expiration**: see § 7.5.

Store it as a secret of the site's repository named `README_SYNC_TOKEN` (**Settings → Secrets and
variables → Actions**), or as an organisation secret the site's repository can read.

The pages that ground it:

- [Managing your personal access tokens — Creating a fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token)
  (resource owner, repository access, approval; its « Push access to repositories » example is
  `contents=write`);
- [Permissions required for fine-grained personal access tokens — Contents](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-contents);
- [Setting a personal access token policy for your organization](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization)
  (blocking fine-grained tokens, approving them, their maximum lifetime).

### 7.4 `ZURP_SITE_DISPATCH` — the members signal the site

The signal workflow of each member (`zurp-site.yml`, from the README kit) sends the event
`zurp-catalog` to the site's repository (`POST /repos/{owner}/{repo}/dispatches`) with the
**organisation secret** `ZURP_SITE_DISPATCH`. With a fine-grained personal access token:

- **Resource owner**: the organisation (and its approval, as above).
- **Repository access**: *Only select repositories* → the site's repository
  (`Acme-Tools/acme-tools.github.io`), and no other.
- **Permissions**: repository permission **Contents: Read and write** — the one the endpoint that
  creates a `repository_dispatch` event requires ([Permissions required for fine-grained personal
  access tokens — Contents](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-contents),
  `POST /repos/{owner}/{repo}/dispatches`: write; the endpoint: [Create a repository dispatch
  event](https://docs.github.com/en/rest/repos/repos#create-a-repository-dispatch-event)).
  - Metadata: Read-only, as above *(not verified, same closest page)*.

Store it as an **organisation** secret (**organisation Settings → Secrets and variables → Actions →
New organization secret**) named `ZURP_SITE_DISPATCH`, with **Repository access: All repositories**.
With the GitHub CLI: `gh secret set --org Acme-Tools ZURP_SITE_DISPATCH --visibility all` — without
`--visibility`, the CLI makes the secret available to private repositories only, and the members,
public, do not get it ([Using secrets in GitHub Actions — Creating secrets for an
organization](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-an-organization)).

**What happens to a repository the secret does not reach** — a new member, when the access is
*Selected repositories* and nobody added it; any public member, when it is *Private repositories*:
the expression of a secret not set is an empty string ([Using secrets in GitHub Actions — Using
secrets in a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#using-secrets-in-a-workflow)),
the signal is sent without a token, its run fails in the member's Actions, and the site is not told:
its build log says nothing of it. The member's change reaches the site at the next daily rebuild, or
at the next deployment for another reason.

### 7.5 Expiration and renewal

A fine-grained token expires: you choose its expiration when you create it, within the maximum lifetime
the organisation allows (366 days by default), and GitHub revokes a token unused for a year. An expired
token cannot be restored: create a new one with the same settings and replace the value of the secret
([Token expiration and revocation](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation);
[Setting a personal access token policy for your organization — maximum lifetime](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization#enforcing-a-maximum-lifetime-policy-for-personal-access-tokens)).
Note the dates somewhere you will see them.

What an expired token breaks:

- `README_SYNC_TOKEN`: the job `org-readme` fails at its checkout. The site is deployed all the same,
  but the organisation README, the kit, the check of the members, the snapshot and the report are no
  longer published — and the next builds compare themselves with a snapshot that grows old;
- `ZURP_SITE_DISPATCH`: every member's signal fails. The site is only rebuilt by its own triggers —
  the daily rebuild catches up a lost signal within a day.

The daily rebuild has its own end: **GitHub disables the scheduled workflows of a public repository
after 60 days without activity**. Look at the site's Actions now and then, and re-enable the workflow
when it is disabled ([Events that trigger workflows — schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule);
[Disabling and enabling a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)).

**Another kind of token.** Both secrets are tokens; how they are issued is your organisation's choice.
A GitHub App installed on the organisation can issue a short-lived token in the workflow instead of a
stored personal token ([Making authenticated API requests with a GitHub App in a GitHub Actions
workflow](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/making-authenticated-api-requests-with-a-github-app-in-a-github-actions-workflow)):
the step that issues it then gives the token where the reference reads the secret, with the same
permissions on the same repository.

## 8. The first deployment, and how to check it

### 8.1 Before it: seedfault, a member to prove the installation

The first deployment needs a member: the README kit refuses an empty catalog, and nothing is
deployed. The engine carries one, **seedfault**, a fictional project that is complete — a sheet, a
poster, a manual in two languages with an image. Published whole, it proves the installation, before
any project of yours depends on it. Its command writes its repository for your organisation: the
folder and the sheet under the names of your `members`, the header and the footer of its README and
its signal workflow as your README kit gives them. It needs no build, no network, no token.

1. **Write it**, from the root of the site, into a folder that is absent or empty (any other is
   refused, untouched):

   ```sh
   node zurp-o-matic/seedfault.mjs --out ../seedfault
   ```

   When the site's repository is unknown (`siteRepo`, § 11), it writes no signal workflow, and says
   so.
2. **Create the repository** `Acme-Tools/seedfault` on GitHub: **public**, empty (no README, no
   licence, no `.gitignore`), and named exactly `seedfault` — the address of its page and the links
   of its README follow from that name.
3. **Push it as it is**:

   ```sh
   cd ../seedfault
   git init -b main
   git add .
   git commit -m "seedfault, to prove the installation"
   git remote add origin https://github.com/Acme-Tools/seedfault.git
   git push -u origin main
   ```

   This push sends the signal (§ 7.4): when the site is already on `main` with its workflow, it
   starts the first deployment by itself.

Never edit it, its sheet least of all: it is a witness, which the engine must publish as written. The
configuration of § 3 declares its section, `homologation`, and its status, `released`: with them it
is published in the strict mode too. Without them it is published all the same, each reported as out
of the vocabulary — but the strict mode then fails the build (§ 5), as it does on a field your
`sheetFields` requires and seedfault does not write.

### 8.2 The deployment

Push the site to `main`, or run the workflow by hand (**Actions → Deploy to GitHub Pages → Run
workflow**).

**In the job summary of `build`**, the report of the catalog: each member published with its origin,
each repository left out with the reason, and the comparison with the snapshot published. At the first
deployment there is none, and the report says so in one line, with no problem:

```
comparison: no snapshot published (Acme-Tools/.github, zurp-o-matic/snapshot.json) — a first publication, nothing compared
```

That line is no error. A comparison is impossible only when a snapshot is published there and cannot
be read (not JSON, not a snapshot, of another contract): the problem `comparison-impossible`, reported,
never a failure.

**Then check:**

- the site is online at its URL (the job `deploy` gives it);
- `Acme-Tools/.github` holds a new commit of the deployment, with `profile/README.md`, `readme-kit/`
  (the guide `readme-kit/README.md`, `repos/`, `footer.md`, the signal workflow `zurp-site.yml`,
  `member-check.yml`, `check/`, the example of a sheet `hardware/product.yml.example` and the
  skeleton of a README `member-readme.md`) and `zurp-o-matic/snapshot.json` and
  `zurp-o-matic/report.md`;
- the organisation README shows on the page of the organisation;
- `https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/zurp-o-matic.yml` answers
  without being signed in.

**The second deployment** (run it again) compares itself with that snapshot —
`comparison: with the snapshot published (Acme-Tools/.github, zurp-o-matic/snapshot.json), 3 product(s) — 0 problem(s)` —
and, when nothing changed, `org-readme` commits nothing: « README kit, snapshot and report already up to
date ».

### 8.3 The installation proven, and seedfault removed

**The installation is proven** when seedfault, pushed as it is, shows in three places:

- **its page is online** on the site, with its poster, its manual and the image of its manual, an
  exploded view in `assembly`. Its manual has four files, `overview`, `assembly`, `setup` and `usage`,
  and the engine delivers all four: a site that shows only the tabs of its `vocabulary.manualTabs`
  shows only those listed there — the list of § 3 has all four;
- **the organisation README lists it**, on the page of the organisation;
- **the report counts it among the projects published**: `1 product(s) published, 0 skipped` when it
  is the only one, and a line `seedfault` with its repository and its manual.

**Warnings are normal, and block nothing**: seedfault writes fields your organisation does not declare
(with the configuration of § 3: `slogan`, `category`, `posterAlt`, `accent`, `measurements`,
`fileStatus`), each said ignored; and it has no CI, so the line of the check is said absent from it.
The project is published all the same.

**To remove it**, delete its repository — **once at least one other member is published**, never
before: with seedfault alone, the catalog would be empty, the README kit would refuse it, every
deployment would fail, and the site online would keep seedfault. The deletion sends no signal: run the
workflow by hand, or wait for the daily rebuild. The report of that deployment says seedfault gone
(`product gone since the last deployment`), once: the next one no longer compares itself with it.

## 9. The members

What each member repository does is in the guide the kit generates for them, at each deployment, from
your configuration: `readme-kit/README.md` of `Acme-Tools/.github`. Send the members there. It covers:

- **how to start a project**: the example of a sheet the kit draws from your configuration, to copy
  and fill, and the skeleton of a README, to copy;
- **its sheet**, in its assets folder, and its images and manual: the fields of your configuration,
  required or not, the sections and statuses, the formats;
- **its natures** — what the project says it is (`kinds` in its sheet) — and what each nature
  requires, as your `natures` declares it (§ 11: the engine's natures require nothing): a
  requirement not met is a warning of the check, at any status, never its failure;
- **its signal workflow**, `.github/workflows/zurp-site.yml`, copied once as is: it needs the
  organisation secret `ZURP_SITE_DISPATCH` (§ 7.4);
- **its line of CI**, the step of `readme-kit/member-check.yml` pasted once in its CI: it fetches the
  check from `Acme-Tools/.github` at each run (§ 7.2);
- **what it attaches to a release to be installable**, when the site uses the install tool (§ 4.1):
  the files, their names, the rules of the ESP Web Tools manifest, the bench;
- the header and the footer of its README, pasted once — the header again when its sheet names
  another image for it (`readmeImage`, else `poster`).

At each build, the report says each member out of step with the kit — never a failure; the check
of a member says the same gaps, in the same words, as warnings in the member's own CI. Every one
of these notices is in `zurp-o-matic/report.md` of `Acme-Tools/.github`, at its end, which anyone
reads without being signed in. The annotations of the run show only 10 warnings per step (GitHub's
cap); past it, the last annotation counts the others and points to that file.

## 10. Updating the engine

The engine is updated by **replacing its folder whole**: delete `zurp-o-matic/`, copy the new one in
its place. Never edit a file of it, never add one: `node zurp-o-matic/integrity.mjs` compares the
folder with its manifest, `zurp-o-matic/SHA256SUMS`, and refuses a file modified, added or missing,
naming each — the deployment runs it first, and stops there. A correction made in your copy would be
lost at the next update anyway. (A checkout that rewrites line endings, git's `core.autocrlf=true`,
changes the bytes too: the check says so.)

After an update, compare `zurp-o-matic/setup/deploy.yml` with your `.github/workflows/deploy.yml`: a
step of the engine added or changed there is to be added or changed in yours, your own checks kept at
their place. Read § 2 again: a new version of the engine may need another dependency or a later Node,
and the step « Setup Node » of the reference reads `.node-version` — create the file if your site has
none. `zurp-o-matic.yml` stays yours; a key the new version no longer accepts, or now requires, is
named by the build.

Then play the engine's suite, `node --test zurp-o-matic/test/*.test.mjs`, from the root of the site, its
dependencies installed: it proves the new version on your Node and your `package-lock.json`. Play it
again when one of these two changes, and not at every CI (§ 5); `integrity.mjs` is played every time.

## 11. Reference: every key of the configuration

`zurp-o-matic.yml` is a mapping of the keys below; the keys of a section (`members.assets`) are the
keys of that mapping. A key not listed here is refused. *Required* is within its section: the keys of
an optional section are only read when the section is written. The paths of `files` are relative to
the folder of `zurp-o-matic.yml`.

| Key | Required | Default | Meaning |
|---|---|---|---|
| `org` | yes | — | The GitHub organisation; its public repositories holding a sheet are the members. |
| `site` | yes | — | The site's URL, `https://` (no query, no fragment; a trailing `/` is dropped): Astro's `site`, and every URL of the site in the README kit. |
| `siteRepo` | no | `<org>/<org>.github.io` when `site` is `https://<org>.github.io`; none otherwise | The site's repository, `owner/name`: where each member's signal sends its event. Without it, and not deduced, the kit writes no signal workflow, and says so. |
| `reservedSlugs` | yes | — | The slugs no member may have — the folders of the site's own pages (`[]` for none). A member whose slug (its repository's name in lower case) is one of them is left out, and reported. |
| `orgReadmeRepo` | yes | — | The name of the repository of the organisation README, in the organisation: `.github` (§ 7.2). The kit, the snapshot and the report are published there; the next build compares itself with that snapshot. |
| `strict` | no | `false` | `true`: a problem of what the build read that leaves something out, or a section or a status out of the vocabulary, fails the build (§ 5). `false`: the site publishes what it finds, and reports. |
| `members` | yes | — | Where a member repository keeps what the engine reads: the three keys below, each one name (no `/`). |
| `members.assets` | yes | — | The folder of a member repository the engine reads. |
| `members.sheet` | yes | — | The file of the sheet, in `members.assets`: a repository without it is no member. |
| `members.manual` | yes | — | The folder of the manual, in `members.assets`. |
| `vocabulary` | yes | — | The words of the catalog: the three lists below, none of them empty. Their titles are the site's. |
| `vocabulary.sections` | yes | — | The sections of the catalog, in their order, each written as you choose (`Homologation`, `Test benches`): any text without a space at either end, and no two that differ only by their case. A sheet's `section` is one of them, whatever its case, and its product carries it as written here — another text is published as the sheet writes it, after them, and reported. |
| `vocabulary.statuses` | yes | — | The statuses a sheet's `status` may be, under the same rule as `vocabulary.sections`: written as you choose, recognised whatever the case of the sheet, carried as written here — another text is published as the sheet writes it, and reported. |
| `vocabulary.manualTabs` | yes | — | The names of the files of a manual the site shows as tabs, in their order, each an identifier (lower case letters, digits, `-` and `_`, a letter first): it is a file name and an anchor — for the guide of the members; the engine delivers every file of a manual, whatever its name. |
| `readmeKit` | no | none: the organisation README lists the products by section | How the organisation README groups the products, beside its list by section: the two keys below. |
| `readmeKit.releasedStatus` | no | none | A status of `vocabulary.statuses`, written as it is there: the products of that status are also listed on their own, by section. |
| `readmeKit.futureSection` | no | none | A section of `vocabulary.sections`, written as it is there, also listed on its own. |
| `sheetFields` | yes | — | The fields of a sheet that are the organisation's, beside the engine's (`{}` for none), in the order of a product: `<name>: { type, optional?, … }` — below. A sheet holding a field neither the engine's nor declared here is published without it: the field is ignored, and reported. |
| `artifacts` | no | none: no file attached to a release is read | The files attached to a release the engine reads: the two keys below. |
| `artifacts.kinds` | yes (when `artifacts` is written) | — | The kinds of file, `<kind>: { match, fetch }` — below. |
| `artifacts.select` | yes (when `artifacts` is written) | — | The kinds of which a release must carry a file to be the one read — the latest such release; at least one when there is a kind. |
| `repoFiles` | no | `[]`: none | The files at the root of a member repository the engine reads, by their path there; each delivered as its text, or none when absent. |
| `natures` | no | the engine's: `hardware`, `firmware`, `software`, `web`, `custom`, none requiring anything | What each nature a project may declare requires — the engine's natures require nothing: each is given the requirements written here under its name, then the organisation's own natures are added — below. |
| `files` | yes | — | The files of the site the engine reads, and nothing else: the keys below. |
| `files.simulator` | yes | — | The folder of the imitation repositories of the offline build (§ 5). |
| `files.readmeKitTemplates` | no | none: the engine's templates | The organisation's folder of templates of the README kit, and its `kit.yml` (§ 3). |
| `files.readmeKitSiteTexts` | no | none | A YAML file of the site's texts the kit shows: `name`, `tagline`, `affiliation`, `signature` (where `{{name}}` and `{{affiliation}}` are replaced by those two), and the title and content of each tab of the manual (`product.manual.tabs`: `id`, `title`, `holds`, each tab of `vocabulary.manualTabs` — one it does not title is titled by its identifier, and the kit says so). |
| `files.readmeKitSections` | no | none: a section's title is its identifier | A YAML file of the titles of the sections: `sections`, a list of `{ id, title }` — a section it does not title, of the vocabulary or not, is titled by its identifier, and the kit says so. |
| `files.readmeKitPitch` | no | none | A Markdown file (with a front matter) of the pitch of the organisation README. |
| `files.dist` | yes | — | The folder of the built site (Astro's `dist`): every URL of the site the kit cites must be a file of it. |
| `files.interpretation` | no | none: the engine delivers what it reads | The module of the site that interprets what was read (§ 3) — the one module of the site the engine imports. |

**A field of `sheetFields`** has a `type`, one of `text`, `number`, `list`, `opaque`
(`zurp-o-matic/catalog/fields.mjs`), and is required unless `optional: true`. A required field
missing is reported as expected, the product published without it; a field not of its type,
required or not, is left out of the product, which is published, and reported. An optional field
missing is said by nothing. A `text` may have a
`pattern` (a regular expression it matches) and `means` (what the pattern means, for the messages);
a `list` has `items`, the declaration of each item (not `opaque`, and without `optional`); an `opaque`
value is passed on as written, for the interpretation to judge. Every field of `sheetFields` may
be written by a member once or once per language (§ 4.2): a mapping of language tags, each value
of the field's type (`zurp-o-matic/catalog/languages.mjs`); for an `opaque` field, a mapping is one
only when every key is a language tag — any other is the value, as written. The engine's fields are
written once.

```yaml
sheetFields:
  accent: { type: text, pattern: '^#[0-9a-fA-F]{6}$', means: 'a #rrggbb colour' }
  description: { type: list, items: { type: text } }
  measurements: { type: opaque, optional: true }
```

**A kind of `artifacts.kinds`** is an identifier, with `match`, the name of a file attached to a release
where `*` stands for one character or more (no `/`), and `fetch`: `download` (the engine downloads its
bytes) or `link` (it gives its URL only).

```yaml
artifacts:
  kinds:
    firmware: { match: '*.fw', fetch: download }
    archive: { match: '*.tar.gz', fetch: link }
  select: [firmware]
```

**What a nature requires is the organisation's.** The engine's natures — `hardware`, `firmware`,
`software`, `web`, and `custom` — are those a sheet may declare, and none of them requires anything:
the engine does not know the names of your manual. Each requirement a member is held to is one you
write here, in the names of your own vocabulary. Without `natures`, a member declares its natures and
none is ever « not met ».

**A nature of `natures`** is an identifier holding `requires`, a list of requirements, each one of:
`{ manual: <name> }` (a file of the manual of that name, not empty), `{ field: <name> }` (a field of the
sheet, present), `{ repoFile: <path> }` (a file of `repoFiles`, present), `{ anyOf: [ … ] }` (one of two
requirements or more). A nature of the engine's written here is given these requirements; any other
name is a nature of the organisation's own, added after the engine's. `custom` is the engine's,
requires nothing but its label, and is not redefined. A `manual` requirement names one of
`vocabulary.manualTabs`: a name out of them asks a member for a page your site shows no tab of — the
build says it, a warning of its log naming the nature, the file and the tabs, and goes on (the
configuration is accepted, the requirement kept). The forms, and why the engine requires nothing, are
in the header of `zurp-o-matic/catalog/natures.mjs`.

With the vocabulary of § 3 (`manualTabs: [overview, assembly, setup, usage]`) and `repoFiles: [NOTICE.txt]`:

```yaml
natures:
  hardware: { requires: [{ manual: assembly }] }                               # a file of the manual
  firmware: { requires: [{ manual: setup }, { field: basedOn }] }              # and a field of the sheet
  software: { requires: [{ anyOf: [{ manual: usage }, { field: docs }] }] }    # one of the two
  web: { requires: [{ field: url }] }
  kit: { requires: [{ repoFile: NOTICE.txt }] }                                # the organisation's own nature
```
