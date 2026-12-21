#!/usr/bin/env node
/**
 * Keeps the gate configuration generated from tooling/gates/manifest.json.
 *
 *   node tooling/gates/gates.mjs sync    (pnpm gates:sync) rewrite every
 *                                        generated part (outputs.mjs); a
 *                                        second run changes nothing
 *   node tooling/gates/gates.mjs check   (pnpm gates:check) exit 1 on drift
 *                                        between those files and the
 *                                        manifest, and on every problem
 *                                        checks.mjs, history.mjs (exemptions
 *                                        only shrink), generated.mjs
 *                                        (generated-fresh) and ports.mjs
 *                                        (port-has-fake) find
 *   node tooling/gates/gates.mjs list    (pnpm gates:list) every gate with
 *                                        its scope and limit, where code
 *                                        goes, and every exemption (list.mjs)
 *
 * `--root <dir>` points it at a fixture repository (its tests use it).
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRootOf, argsWithoutRoot } from '../guardrails/ratchet.mjs';
import {
  agentsProblems,
  budgetProblems,
  exemptionProblems,
  gameProblems,
  mapProblems,
  packageProblems,
  scopeProblems,
  tagProblems,
} from './checks.mjs';
import { appProblems } from '../guardrails/wiring-packages.mjs';
import { generatedProblems } from './generated.mjs';
import { historyProblems } from './history.mjs';
import { listText } from './list.mjs';
import { renderOutputs } from './outputs.mjs';
import { portProblems } from './ports.mjs';
import { readManifest } from './roots.mjs';

const argv = process.argv.slice(2);
const root = repoRootOf(argv);
const [command = 'check'] = argsWithoutRoot(argv);
const commands = { sync, check, list };

if (!Object.hasOwn(commands, command)) {
  process.stderr.write(
    `[AGENT FIX]: unknown command \`${command}\`; use sync, check or list.\n`,
  );
  process.exitCode = 2;
} else {
  process.exitCode = await commands[command](readManifest(root));
}

/** Writes every generated file whose text differs from the manifest's. */
function sync(manifest) {
  const changed = renderOutputs(root, manifest).filter(
    (output) => output.expected !== output.current,
  );
  for (const output of changed)
    writeFileSync(join(root, output.path), output.expected);
  const names = changed.map((output) => `  ${output.path}\n`).join('');
  process.stdout.write(
    changed.length === 0
      ? 'gates:sync: every generated file already matches the manifest.\n'
      : `gates:sync wrote ${changed.length} file(s):\n${names}`,
  );
  return 0;
}

/** Fails on drift and on every manifest problem, listing each fix. */
async function check(manifest) {
  const drift = renderOutputs(root, manifest)
    .filter((output) => output.expected !== output.current)
    .map(
      (output) =>
        `[AGENT FIX]: ${output.path} does not match tooling/gates/manifest.json. Run \`pnpm gates:sync\` and commit the result; edit the manifest, never the generated parts.`,
    );
  const problems = [
    ...drift,
    ...scopeProblems(root),
    ...packageProblems(root, manifest),
    ...gameProblems(root, manifest),
    ...appProblems(root, manifest.apps),
    ...tagProblems(root, manifest),
    ...(await exemptionProblems(root, manifest)),
    ...historyProblems(root, manifest),
    ...generatedProblems(root, manifest),
    ...portProblems(root, manifest),
    ...agentsProblems(root, manifest),
    ...mapProblems(root),
    ...budgetProblems(manifest),
  ];
  if (problems.length > 0) {
    process.stderr.write(
      `gates:check failed (${problems.length}):\n\n${problems.join('\n')}\n`,
    );
    return 1;
  }
  process.stdout.write(
    `gates:check passed: generated files match the manifest at wave ${manifest.wave}; ${manifest.exempt.length} exemption(s), all due later, still needed and none new; every generated file has a generator and every *.gen.* file is what its generator writes; every exported port has a fake in @kiln/testkit.\n`,
  );
  return 0;
}

/** Prints every gate with its scope and limit, where code goes, and the exemptions. */
function list(manifest) {
  process.stdout.write(`${listText(root, manifest)}\n`);
  return 0;
}
