// What the README kit renders with, and the three things it gives a member to paste or copy ONCE —
// the header block and the footer block of its README, its signal workflow —, one rendering for
// every command that writes them: readme-kit.mjs, from the catalog the site was built with, and
// seedfault.mjs, which writes a member repository before anything is built. A second rendering beside
// this one would drift, and the build would report the member as out of step with the kit
// (catalog/member-kit.mjs, memberKitProblems).
//
// It reads the configuration, the engine's templates (readme-kit/) and the organisation's
// (`files.readmeKitTemplates`, its kit.yml included): no catalog, no snapshot, no network. The
// templates, their views and their helpers are described at the top of readme-kit.mjs.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUSTOM_FIELD, CUSTOM_NATURE, REQUIREMENT_FORMS, describeRequirement } from './catalog/natures.mjs';
import { manualPath } from './catalog/manual.mjs';
import { LANG_TAG, isLangTag } from './catalog/languages.mjs';
import { SIGNAL_EVENT, SIGNAL_SECRET, SIGNAL_WORKFLOW, watchedPaths } from './catalog/member-kit.mjs';
import { notInstalled } from './packages.mjs';

const { default: yaml } = await import('js-yaml').catch(notInstalled('js-yaml'));
const { default: Mustache } = await import('mustache').catch(notInstalled('mustache'));

/** The engine's folder. */
const ENGINE_DIR = dirname(fileURLToPath(import.meta.url));
/** The engine's own templates: those of an organisation that gives none of that name. */
const DEFAULT_TEMPLATES = join(ENGINE_DIR, 'readme-kit');

export const isMapping = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
/** The escape of `{{x}}` in the templates: HTML special characters (`{{{x}}}` is as is). */
const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** `last` on the last item of a list, for the separators of a template (`{{^last}}, {{/last}}`). */
export const withLast = (list) => list.map((item, i) => ({ ...item, last: i === list.length - 1 }));

/**
 * A short text — a name, a title, a field of a sheet — as a template writes it in Markdown or in HTML,
 * shown as it is written: on one line (a blank line would end a block of HTML), each character
 * Markdown or HTML reads as its own written as its character reference, which both show as the
 * character. Anything but a text or a number is '': nothing to show.
 */
export const plainText = (v) =>
  typeof v === 'string' || typeof v === 'number'
    ? String(v).trim().replace(/\s*[\r\n\u2028\u2029]\s*/g, ' ').replace(/[&<>"\\`*_~#[\]]/g, (c) => NAMED_REFERENCES[c] ?? `&#${c.charCodeAt(0)};`)
    : '';
const NAMED_REFERENCES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** `Org/Widget` for https://github.com/Org/Widget. */
export const repoPath = (p) => p.repo.replace(/^https:\/\/github\.com\//, '').replace(/\/+$/, '');

// --- Template helpers ---------------------------------------------------------------------------------

/** shields.io static badge: `-` and `_` are escaped by doubling, the rest is URL-encoded. */
const shieldPart = (s) => encodeURIComponent(s.replace(/-/g, '--').replace(/_/g, '__'));
const shield = (label, message, color) =>
  `![${label}: ${message}](https://img.shields.io/badge/${shieldPart(label)}-${shieldPart(message)}-${color})`;

/** `{{#badge}}label|message|colour{{/badge}}` (the message may itself hold a `|`). */
const badge = () => (text, render) => {
  const s = render(text);
  const first = s.indexOf('|');
  const last = s.lastIndexOf('|');
  if (first < 0 || first === last) throw new Error(`readme-kit: badge ${JSON.stringify(s)} is not label|message|colour`);
  return shield(s.slice(0, first).trim(), s.slice(first + 1, last).trim(), s.slice(last + 1).trim());
};

/** `{{#urlencode}}…{{/urlencode}}`: the content, rendered, then URL-encoded (encodeURIComponent). */
const urlencode = () => (text, render) => encodeURIComponent(render(text));

/** The one language `{{#inLang}}` asks the fields written by language for while it renders its content; null: every language. */
let kitLang = null;

/**
 * `{{#inLang}}<lang>|…{{/inLang}}`: the content after the first `|`, rendered with every field
 * written by language in the language before it (langField). A tag that is no language tag
 * (LANG_TAG) fails the kit, naming it.
 */
const inLang = () => (text, render) => {
  const bar = text.indexOf('|');
  const tag = bar < 0 ? null : text.slice(0, bar).trim();
  if (!isLangTag(tag)) {
    throw new Error(`readme-kit: {{#inLang}}${text.slice(0, 40)}…{{/inLang}} does not start with a language tag (${LANG_TAG.source}) and a | — {{#inLang}}<lang>|…{{/inLang}}`);
  }
  const outer = kitLang;
  kitLang = tag;
  try {
    return render(text.slice(bar + 1));
  } finally {
    kitLang = outer;
  }
};

/** What joins the languages of a field written by language when a template shows them all. */
const LANG_SEPARATOR = ' / ';

/**
 * A field written by language, as a template looks it up: a function, which Mustache calls at each
 * lookup (Context.lookup), so that the language `{{#inLang}}` asks for (kitLang) is the one of the
 * moment. Every language, or the one asked for — the first language written when the field has not
 * that one (« Fields written by language » at the top of readme-kit.mjs).
 * @param {Array<[string, unknown]>} entries the field's languages, in its order (langEntries)
 * @param {string} type its declared type
 */
export const langField = (entries, type) => () => {
  const asked = kitLang === null ? null : (entries.find(([lang]) => lang === kitLang) ?? entries[0]);
  const values = asked === null ? entries.map(([, v]) => v) : [asked[1]];
  if (type === 'list') return values.flat();
  if (values.every((v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) return values.map(String).join(LANG_SEPARATOR);
  return asked === null ? values : asked[1];
};

// --- Rendering: every name a template looks up is in its view ----------------------------------------
//
// Mustache shows a name its view does not have as nothing: a template naming a value the engine no
// longer gives (`{{plateUrl}}`) would publish `<img src="">` without a word, and kit-urls.mjs, which
// checks the URLs written, never sees an empty one. So the kit is rendered by Mustache itself, through
// a context that notes each name its lookup does not find — in the view, nor higher in the context,
// Mustache's own rule (Context.lookup) — and each partial it is not given; nothing is written while
// one is noted, and the failure names every one, by template file. A name present but empty (null,
// '', false, an empty list: an optional field a product does not have) is found, and so are the
// helpers of the view (`badge`, `urlencode`). Only what Mustache looks up is checked: the inside of
// a section that renders nothing is never looked up. The templates stay logic-less: nothing to learn.
//
// Mustache is pinned to an exact version in package.json (the one of package-lock.json), never a
// range: this guard leans on its internals, not on its documented API — `found` re-implements the
// rule of Context.lookup, NotingContext overrides Context.lookup and push, and render() overrides
// Writer.renderPartial. A release that changed one of them could make the guard miss a name, or note
// one that is there, with no test of the API failing; an upgrade re-reads these three against the
// new source, and test/kit.test.mjs keeps package.json and the lockfile on the same version.

/** `obj` holds `key`, its prototype included (Mustache's hasProperty). */
const holds = (obj, key) => obj != null && typeof obj === 'object' && key in obj;

/** Whether Mustache's lookup finds `name` from `context` up: Context.lookup's own rule, a dotted name included. */
function found(context, name) {
  if (name === '.') return true;
  for (let c = context; c; c = c.parent) {
    if (name.indexOf('.') > 0) {
      const names = name.split('.');
      let value = c.view;
      let hit = false;
      for (let i = 0; value != null && i < names.length; i++) {
        if (i === names.length - 1) hit = holds(value, names[i]) || (typeof value !== 'object' && Object.hasOwn(Object(value), names[i]));
        value = value[names[i]];
      }
      if (hit) return true;
    } else if (holds(c.view, name)) return true;
  }
  return false;
}

/** A Mustache context that notes each name its lookup does not find. */
class NotingContext extends Mustache.Context {
  constructor(view, parent, note) {
    super(view, parent);
    this.note = note;
  }
  push(view) {
    return new NotingContext(view, this, this.note);
  }
  lookup(name) {
    if (!found(this, name)) this.note(name);
    return super.lookup(name);
  }
}

// --- The kit of an organisation -----------------------------------------------------------------------

/**
 * What renders the kit of the organisation of `config` (config.mjs). Throws on a folder of templates
 * the configuration names and that is not there, or a kit.yml that is no mapping. Whoever writes what
 * it rendered first asks `absentNames`: a name a template looked up in vain fails the kit.
 * @param {ReturnType<typeof import('./config.mjs').parseConfig>} config
 */
export function kitRenderer(config) {
  /** A file's name for the messages: relative to the site's root, or to the engine's parent for the engine's own. */
  const fileLabel = (file) => {
    const inEngine = !relative(ENGINE_DIR, file).startsWith('..');
    return relative(inEngine ? dirname(ENGINE_DIR) : config.root, file).split('\\').join('/');
  };
  const configLabel = relative(config.root, config.file);

  /** A file named by the configuration (or one of the engine's), as text, with its name for the messages. */
  function readFile(file) {
    const name = fileLabel(file);
    if (!existsSync(file)) throw new Error(`readme-kit: missing file ${name} (named by ${configLabel})`);
    return { name, text: readFileSync(file, 'utf8') };
  }
  const readYaml = (file) => {
    const { name, text } = readFile(file);
    return yaml.load(text, { filename: name });
  };
  /** A Markdown file without its front matter (and the blank lines right after it), the rest as written. */
  const readMarkdown = (file) => {
    const { name, text } = readFile(file);
    if (!FRONT_MATTER.test(text)) throw new Error(`readme-kit: ${name} has no front matter (--- … ---)`);
    return text.replace(FRONT_MATTER, '').replace(/^(?:[ \t]*\r?\n)+/, '');
  };

  /** The organisation's folder of templates, or null: the engine's templates only. */
  const orgTemplates = config.files.readmeKitTemplates;
  if (orgTemplates !== null && !(existsSync(orgTemplates) && statSync(orgTemplates).isDirectory())) {
    throw new Error(`readme-kit: missing folder ${fileLabel(orgTemplates)} (named by ${configLabel}, \`files.readmeKitTemplates\`)`);
  }

  /** The file of the template `name`: the organisation's of that name when it has one, else the engine's. */
  function templateFile(name) {
    const own = orgTemplates === null ? null : join(orgTemplates, `${name}.md`);
    return own !== null && existsSync(own) ? own : join(DEFAULT_TEMPLATES, `${name}.md`);
  }
  const template = (name) => readMarkdown(templateFile(name));

  /** The organisation's short texts of its templates (kit.yml in its folder of templates), or none. */
  const kitFile = orgTemplates === null ? null : join(orgTemplates, 'kit.yml');
  const kit = kitFile !== null && existsSync(kitFile) ? (readYaml(kitFile) ?? {}) : {};
  if (!isMapping(kit)) throw new Error(`readme-kit: ${fileLabel(kitFile)} must be a mapping of the texts its templates show`);

  /** The names the templates looked up and their view does not have: template file → names, in order. */
  const absent = new Map();

  /**
   * The view of the template `name`: the organisation's short texts (kit.yml), then what the engine
   * gives it. A key of kit.yml the engine gives that view itself is refused: one of the two would be
   * hidden.
   */
  function viewOf(name, values) {
    for (const key of Object.keys(kit)) {
      if (Object.hasOwn(values, key)) throw new Error(`readme-kit: ${fileLabel(kitFile)}: \`${key}\` is a value the engine gives the template ${name}`);
    }
    return { ...kit, ...values };
  }

  /** Whether the template `name` is the organisation's own. */
  const isOwn = (name) => dirname(templateFile(name)) !== DEFAULT_TEMPLATES;

  /**
   * The template `name` rendered with `values` (kit.yml's texts and the helpers beside them);
   * `partials`: each partial's name → the template it is. `yielding`: values the engine gives that a
   * key of kit.yml of the same name does not collide with — it stays the organisation's in the
   * organisation's templates, and the engine's templates are given the engine's. A name it looks up
   * that is not in the view is noted against the file that names it, the partial's own when it is in a partial; a partial it
   * is not given, as `{{> name}}`.
   */
  function render(name, values, partials = {}, yielding = {}) {
    const contested = Object.keys(yielding).filter((key) => Object.hasOwn(kit, key));
    /** The value of each name both give, in the template `t`: the kit.yml's in one of the organisation's. */
    const settled = (t) => Object.fromEntries(contested.map((key) => [key, (isOwn(t) ? kit : yielding)[key]]));
    const files = [fileLabel(templateFile(name))];
    const note = (missing) => {
      const file = files.at(-1);
      if (!absent.has(file)) absent.set(file, new Set());
      absent.get(file).add(missing);
    };
    const texts = Object.fromEntries(Object.entries(partials).map(([p, t]) => [p, template(t)]));
    const writer = new Mustache.Writer();
    writer.renderPartial = function renderPartial(token, context, ...rest) {
      if (!Object.hasOwn(partials, token[1])) return void note(`{{> ${token[1]}}}`);
      const partial = partials[token[1]];
      files.push(fileLabel(templateFile(partial)));
      try {
        const own = contested.length > 0 && isOwn(partial) !== isOwn(name) ? context.push(settled(partial)) : context;
        return Mustache.Writer.prototype.renderPartial.call(this, token, own, ...rest);
      } finally {
        files.pop();
      }
    };
    return writer.render(template(name), new NotingContext({ ...yielding, ...viewOf(name, values), ...settled(name), badge, urlencode, inLang }, undefined, note), texts, { escape: escapeHtml });
  }

  // --- The natures of a project, as every template is given them ---------------------------------------
  //
  // The natures a sheet may declare (`kinds`), resolved from the configuration — the engine's, which
  // require nothing, each given the organisation's requirements under its name, then the
  // organisation's own (catalog/natures.mjs, naturesOf) —, each with its requirements, so that a guide
  // says what each one requires from the data, never from a copy: a requirement changed in `natures`
  // of zurp-o-matic.yml changes the guide at the next deployment. Logic-less: a requirement holds every form of
  // REQUIREMENT_FORMS as a key, the one it is holding what it names, the others null, so that
  // `{{#manual}}…{{/manual}}` shows only for its form; `anyOf` is a mapping (its `requires`, the
  // requirements one of which is enough, of the same shape), shown once by `{{#anyOf}}`; `said` is the
  // requirement in a sentence, ready to show (describeRequirement), the only way a template shows an
  // `anyOf` nested in another without logic. The status the organisation publishes is beside them
  // (`releasedStatus`, null when it publishes none): a requirement not met at it is the gravest
  // finding of the natures, a warning of the check of a member all the same — none fails it.

  /** A requirement as a template shows it: every form a key, null but its own; `manualFile`, the file it names; `said`, its sentence. */
  const requirementView = (req) => ({
    ...Object.fromEntries(REQUIREMENT_FORMS.map((form) => [form, null])),
    ...('manual' in req && { manual: req.manual }),
    manualFile: 'manual' in req ? manualPath(config.members.manual, req.manual, '<lang>') : null,
    ...('field' in req && { field: req.field }),
    ...('repoFile' in req && { repoFile: req.repoFile }),
    ...('anyOf' in req && { anyOf: { requires: withLast(req.anyOf.map(requirementView)) } }),
    said: describeRequirement(req),
  });

  /** The natures, in the configuration's order: id, custom (the label's field for the nature `custom`, else null), requires, last. */
  const naturesView = withLast(
    Object.entries(config.natures).map(([id, { requires }]) => ({
      id,
      custom: id === CUSTOM_NATURE ? { field: CUSTOM_FIELD } : null,
      requires: withLast(requires.map(requirementView)),
    })),
  );

  /** What every template is given: the site, the organisation, the natures of a project and the status the organisation publishes. */
  const common = {
    siteUrl: config.site,
    siteHost: config.site.replace(/^https?:\/\//, ''),
    org: config.org,
    orgUrl: `https://github.com/${config.org}`,
    natures: naturesView,
    releasedStatus: config.readmeKit?.releasedStatus ?? null,
  };

  // --- Product README headers (top of each product repository's README.md) -------------------------
  //
  // PASTED ONCE. The site never writes in the product repositories, so a header that copied the sheet
  // would go stale at the first change or release. The block holds only URLs whose content is served,
  // and kept up to date, elsewhere — and no text of the sheet (its name, any field of the
  // organisation): it is never pasted again, such a text would go stale. Its image is a file
  // its sheet names, by its path in the repository itself, relative: an offline clone shows it too —
  // the image for the README (`readmeImage:`), else the poster (`poster:`), each null for a product
  // published without it, which the templates show as no image. That path is the one thing of the
  // sheet in the block: a sheet that names another image changes it, and the member pastes it again
  // (the guide says so). The view: the site, the organisation, the product's slug, repository, poster
  // and image for the README.

  /** @param {{ slug: string, repo: string, posterPath: string | null, readmeImagePath: string | null }} p the product */
  function header(p) {
    return render('product-header', { ...common, slug: p.slug, repo: p.repo, repoPath: repoPath(p), posterPath: p.posterPath, readmeImagePath: p.readmeImagePath });
  }

  // --- Product README footer (end of every product repository's README.md) ------------------------
  //
  // PASTED ONCE, like the header, and the same for every product: no product in its view. What may
  // change is served at stable URLs; the links, to the site and to the organisation, are stable.

  const footer = () => render('product-footer', { ...common });

  // --- The signal workflow (each product repository's .github/workflows/) --------------------------
  //
  // COPIED ONCE, as is: it sends the site's repository the event its deployment listens to, at each
  // release published, unpublished or deleted, and at each push to main that touches what the engine
  // reads of the member (catalog/member-kit.mjs, watchedPaths: its assets, the files of its root the
  // organisation reads, its licence, its README, the workflow itself, .gitea/workflows/ci.yml — not
  // its other workflows). Only when the site's
  // repository is known (`siteRepo` of the configuration, declared or deduced): the kit never guesses a
  // target. The guide is given the same paths (`signal.watched`): it says them, never a list of its own.

  /**
   * The signal: where the member keeps the workflow, its name in the kit, its target, its event and
   * secret, what a push to main must touch to send it (`watched`) — or null.
   */
  const signal =
    config.siteRepo === null
      ? null
      : {
          workflow: SIGNAL_WORKFLOW,
          file: basename(SIGNAL_WORKFLOW),
          siteRepo: config.siteRepo,
          event: SIGNAL_EVENT,
          secret: SIGNAL_SECRET,
          watched: withLast(watchedPaths(config).map((path) => ({ path }))),
        };
  /** The signal workflow, or null when the site's repository is unknown (`noSignal` says why). */
  const signalWorkflow = () => signal && render('signal-workflow', { ...common, ...signal, orgReadmeRepo: config.orgReadmeRepo });
  /** Why there is no signal workflow, for the log of the command that writes none; null when there is one. */
  const noSignal =
    signal === null
      ? `no signal workflow written — the site's repository is unknown: ${config.site} is not ${config.org}'s GitHub Pages site (<org>.github.io), and ${configLabel} declares no \`siteRepo\``
      : null;

  /** The failure of a kit whose templates name values their view does not have, naming each; null when every one was found. */
  function absentNames() {
    if (absent.size === 0) return null;
    const lines = [...absent].map(([file, names]) => `  - ${file}: ${[...names].join(', ')}`);
    return (
      `readme-kit: the templates name ${[...absent.values()].reduce((n, s) => n + s.size, 0)} value(s) their view does not have — Mustache would show them empty; nothing is written.\n${lines.join('\n')}\n` +
      "A template names only values its view holds; one that shows nothing is held empty (null, '', false, an empty list), never left out."
    );
  }

  return { kit, common, fileLabel, readYaml, readMarkdown, templateFile, render, header, footer, signal, signalWorkflow, noSignal, absentNames };
}
