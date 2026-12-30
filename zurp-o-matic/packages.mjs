// An npm package the engine imports and that is not installed: the engine has no package.json of its
// own, the site holding it declares and installs its packages (setup/README.md, § 2). Node's own error
// says neither, and prints a stack: this one names the package and what to run.
//
// A static import that fails stops node before any line of the engine runs. The modules that the
// commands load therefore import an npm package this way, the package written in full:
//   const { default: yaml } = await import('js-yaml').catch(notInstalled('js-yaml'));
//
// Only the absence of that very package is answered here. Any other failure of its import — a file
// of it broken, a dependency of its own missing — is thrown again as it came.

import { realpathSync } from 'node:fs';
import { dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Whether the process runs a command of the engine: the script node was given is in the engine's folder. */
function runsTheEngine() {
  try {
    return realpathSync(process.argv[1]).startsWith(realpathSync(dirname(fileURLToPath(import.meta.url))) + sep);
  } catch {
    return false;
  }
}

/**
 * What to do when the import of the npm package `name` fails. The package absent: a command of the
 * engine says it and stops, exit 1; a site importing the engine gets an error of the same message.
 * @param {string} name the package, without the path of a file of it
 * @returns {(error: any) => never}
 */
export const notInstalled = (name) => (error) => {
  if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !String(error.message).startsWith(`Cannot find package '${name}' `)) throw error;
  const message = [
    `zurp-o-matic: the npm package ${name} is not installed. Run \`npm install\` at the root of the site, then this command again.`,
    'The packages to declare in its package.json: zurp-o-matic/setup/README.md, § 2.',
  ].join('\n');
  if (!runsTheEngine()) throw new Error(message, { cause: error });
  console.error(message);
  process.exit(1);
};
