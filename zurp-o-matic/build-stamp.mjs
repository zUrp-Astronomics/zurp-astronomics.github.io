// The build stamp: what the engine says of a build, which a site calls at its build, as it calls the
// language of a page (lang/page.mjs) or the install tool (install/). The human's rule of
// 2026-12-07: « le moteur doit fournir ses infos, la mise en page c'est toi qui la fait ». The
// engine gives DATA only — no component, no HTML, no text shown, no style: where the stamp goes,
// how it looks and what it says around these values are the site's.
//
// WHAT IT GIVES (buildStamp):
//   - `engine`: the engine's name, ENGINE_SLUG;
//   - `page`: the public address of the engine's page, ENGINE_PAGE (https, ending with `/`) — a fact
//     of the engine itself, the same for every site, not a key of the configuration. A site whose
//     catalog holds the engine may link to it relatively instead: that is its layout;
//   - `date`: the day of the build, in UTC, `YYYY-MM-DD`;
//   - `commit`: the commit built — the site's, not the engine's —, in full: 40 or 64 hexadecimal
//     characters, in lower case; or null when it cannot be read. NEVER A VALUE MADE UP: a stamp that
//     shows a false commit misleads its reader on what is published;
//   - `rev`: its short form, its first SHORT characters; null without a commit.
//
// THE COMMIT BUILT (builtCommit), in this order: `GITHUB_SHA` of the environment when it has the
// form of a commit; else the `HEAD` of the git repository holding the site's root
// (`git rev-parse HEAD`); else null. A value of another form — a short one, a name, an empty
// output, git absent — is never taken for a commit.
//
// ONCE PER PROCESS. buildStamp reads the clock, the environment and git once, at its first call, and
// gives the same frozen object to every later call of the process, whatever their options: every
// page of one build shows one date, even across midnight. It is kept on globalThis, so that two
// instances of this module in one process (a site's configuration and its pages, bundled apart)
// share it. A script run after the build in another process (a check of dist/) reads it again:
// the commit is the same; the date is that process's.
//
// DETERMINISTIC ELSEWHERE. Nothing of the engine writes the stamp: the snapshot, the catalog's
// report and the README kit hold no date and no commit of the build (readme-kit.mjs), so they only
// change when something really changed.
//
// It imports node: only, so that a site's scripts run outside Astro call it without the site's
// dependencies.

import { execFileSync } from 'node:child_process';

/** The engine's name. */
export const ENGINE_SLUG = 'zurp-o-matic';

/** The public address of the engine's page: https, ending with `/`. */
export const ENGINE_PAGE = 'https://zurp-embedded.github.io/zurp-o-matic/';

/** The length of the short form of a commit. */
export const SHORT = 7;

/** A commit in full: 40 (SHA-1) or 64 (SHA-256) hexadecimal characters, in lower case. */
export const COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/** Where the stamp of the process is kept: one for every instance of this module. */
const KEPT = Symbol.for(`${ENGINE_SLUG}.build-stamp`);

/**
 * What `git rev-parse HEAD` writes in `root`, or null when git is absent or fails (no repository).
 * @param {string} root
 * @returns {string | null}
 */
export function gitHead(root) {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000 });
  } catch {
    return null;
  }
}

/** `value` trimmed and in lower case when it is a commit in full (COMMIT), else null. */
const asCommit = (value) => {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return COMMIT.test(v) ? v : null;
};

/**
 * The commit built: `GITHUB_SHA` when it is a commit in full, else the HEAD git reads in `root`,
 * else null — never a value made up.
 * @param {{ env?: Record<string, string | undefined>, root?: string, git?: (root: string) => string | null }} [options]
 *   `env` the environment (process.env), `root` the site's root (the current directory), `git` the
 *   reading of HEAD (gitHead) — each injectable
 * @returns {string | null}
 */
export function builtCommit({ env = process.env, root = process.cwd(), git = gitHead } = {}) {
  const fromEnv = asCommit(env.GITHUB_SHA);
  if (fromEnv) return fromEnv;
  let head = null;
  try {
    head = git(root);
  } catch {
    head = null;
  }
  return asCommit(head);
}

/**
 * The short form of a commit: its first SHORT characters, or null without a commit.
 * @param {string | null} commit
 */
export const shortRev = (commit) => (commit ? commit.slice(0, SHORT) : null);

/**
 * The day of `now` in UTC, `YYYY-MM-DD`, whatever the local time zone.
 * @param {Date} [now]
 */
export const buildDate = (now = new Date()) => now.toISOString().slice(0, 10);

/**
 * The stamp of the build, read once per process (globalThis): `{ engine, page, date, commit, rev }`,
 * frozen. The options of the first call are those read; a later call gives the same object.
 * @param {{ env?: Record<string, string | undefined>, root?: string, git?: (root: string) => string | null, now?: () => Date }} [options]
 *   as builtCommit's, and `now`, the clock (`() => new Date()`)
 * @returns {Readonly<{ engine: string, page: string, date: string, commit: string | null, rev: string | null }>}
 */
export function buildStamp({ now = () => new Date(), ...commitOptions } = {}) {
  if (!globalThis[KEPT]) {
    const commit = builtCommit(commitOptions);
    globalThis[KEPT] = Object.freeze({ engine: ENGINE_SLUG, page: ENGINE_PAGE, date: buildDate(now()), commit, rev: shortRev(commit) });
  }
  return globalThis[KEPT];
}
