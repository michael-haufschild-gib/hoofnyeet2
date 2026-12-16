#!/usr/bin/env node
/**
 * `pnpm kiln new package <name> --purpose "<what it is for>" [--deps a,b]
 * [--dom] [--layer n]` scaffolds a @kiln package (scaffold.mjs).
 * `--root <dir>` points it at a fixture repository (its tests use it).
 */

import { parseArgs } from 'node:util';
import { repoRootOf } from '../../guardrails/ratchet.mjs';
import { scaffoldPackage } from './scaffold.mjs';

const argv = process.argv.slice(2).filter((arg) => arg !== '--');
const { values, positionals } = parseArgs({
  args: argv,
  allowPositionals: true,
  options: {
    deps: { type: 'string', default: 'core' },
    dom: { type: 'boolean', default: false },
    layer: { type: 'string' },
    purpose: { type: 'string' },
    root: { type: 'string' },
  },
});
const [command, kind, name] = positionals;

if (command !== 'new' || kind !== 'package' || positionals.length !== 3) {
  process.stderr.write(
    '[AGENT FIX]: usage: pnpm kiln new package <name> --purpose "<what it is for>" [--deps core,rig] [--dom] [--layer n]\n',
  );
  process.exitCode = 2;
} else {
  const { problems, written, agentsDue } = scaffoldPackage(repoRootOf(argv), {
    name,
    deps: values.deps.split(',').filter(Boolean),
    dom: values.dom,
    layer: values.layer === undefined ? undefined : Number(values.layer),
    purpose: values.purpose,
  });
  if (problems.length > 0) {
    process.stderr.write(`${problems.join('\n')}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(
      `kiln new package wrote:\n${written.map((path) => `  ${path}\n`).join('')}Next: state the contract in packages/${name}/src/index.ts TSDoc, add exports with their tests (and list them in tests/contract.test.ts), then run pnpm verify. Write packages/${name}/AGENTS.md (purpose, API entry points, invariants and the gates that hold them; at most 40 lines) during wave ${agentsDue}: gates:check requires it once the manifest wave passes ${agentsDue}.\n`,
    );
  }
}
