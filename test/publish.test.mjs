// The tests of this site's deployment around the publication gate (zurp-o-matic/publish-gate.mjs):
// deploy.yml runs it before the Pages artifact and the README kit artifact are sent, and every job
// is inert outside the organisation; and it builds with the Node of .node-version, the CI's. The gate itself — only a snapshot read on GitHub is published;
// one of the simulator, none, an unreadable one or one of another contract is refused, by the
// function and by the command — is proved by the engine's own suite (zurp-o-matic/test/, `node --test zurp-o-matic/test/*.test.mjs`).
//
// Run with `npm test` (needs `npm ci`).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

import { readConfig } from '../zurp-o-matic/config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// 3 -------------------------------------------------------------------------------------------------
test('3. deploy.yml runs the gate in `build` before the Pages artifact and the README kit artifact are sent, and both deploy and org-readme need `build`', () => {
  const workflow = yaml.load(readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8'));
  const steps = workflow.jobs.build.steps;
  const at = (match) => steps.findIndex(match);
  const gateAt = at((s) => /^node zurp-o-matic\/publish-gate\.mjs\s*$/.test(s.run ?? ''));
  const pagesAt = at((s) => (s.uses ?? '').startsWith('actions/upload-pages-artifact@'));
  const kitAt = at((s) => (s.uses ?? '').startsWith('actions/upload-artifact@') && s.with?.name === 'readme-kit');
  const buildAt = at((s) => s.env?.ZURP_CATALOG === 'github');
  assert.ok(gateAt > -1, 'the gate is a step of `build`');
  assert.ok(pagesAt > -1 && kitAt > -1 && buildAt > -1, 'the build, the Pages artifact and the README kit artifact are steps of `build`');
  assert.ok(buildAt < gateAt, 'the gate reads the snapshot of the build');
  assert.ok(gateAt < pagesAt && gateAt < kitAt, 'the gate runs before anything is sent');
  const step = steps[gateAt];
  assert.equal(step.if, undefined, 'the gate always runs');
  assert.equal(step['continue-on-error'], undefined, 'a refusal stops the job');
  assert.equal(workflow.jobs.deploy.needs, 'build');
  assert.ok([workflow.jobs['org-readme'].needs].flat().includes('build'));
});

// 4 -------------------------------------------------------------------------------------------------
test('4. every job of deploy.yml is inert outside the organisation: each carries, at the job level, the condition on github.repository_owner, the organisation of zurp-o-matic.yml', () => {
  const workflow = yaml.load(readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8'));
  const { org } = readConfig(ROOT);
  const guard = `github.repository_owner == '${org}'`;
  assert.deepEqual(Object.keys(workflow.jobs).sort(), ['build', 'deploy', 'org-readme'], 'the jobs this test guards are all the jobs of the workflow');
  for (const [name, job] of Object.entries(workflow.jobs)) {
    assert.equal(job.if, guard, `${name}: no job relies on a skipped \`needs\` to stay inert`);
  }
});


// 5 -------------------------------------------------------------------------------------------------
test('5. deploy.yml builds with the version of Node .node-version holds, an exact one, the one the CI runs: it names the file, after the checkout, and writes no version itself', () => {
  const text = readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8');
  const { jobs } = yaml.load(text);
  const setups = Object.values(jobs).flatMap((job) => job.steps.filter((s) => (s.uses ?? '').startsWith('actions/setup-node@')));
  assert.equal(setups.length, 1, 'one step sets Node');
  assert.equal(setups[0].with['node-version-file'], '.node-version');
  // Given both, actions/setup-node takes `node-version`.
  assert.equal(setups[0].with['node-version'], undefined);
  const steps = jobs.build.steps;
  const checkout = steps.findIndex((s) => (s.uses ?? '').startsWith('actions/checkout@'));
  assert.ok(checkout > -1 && checkout < steps.indexOf(setups[0]), 'the file is there when the step reads it');
  const version = readFileSync(join(ROOT, '.node-version'), 'utf8').trim();
  assert.match(version, /^\d+\.\d+\.\d+$/, 'an exact version, not a range');
  assert.ok(!text.includes(version), 'the version is written in .node-version only');
});
