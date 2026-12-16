/**
 * The gates that are not a verify step of their own but run inside one (most
 * inside `pnpm gates:check`, which verify runs through its rule tests), each
 * with what it holds. Agent docs cite a gate as `[gate:<name>]`; the name is
 * a manifest `steps` entry or one of these, and tooling/docs/check.mjs
 * fails on any other. `pnpm gates:list` prints them.
 */

import { readManifest } from './roots.mjs';

/** Meta-gates by name, with what each one fails on. */
export const META_GATES = {
  'gates:check':
    'drift between the manifest and the files gates:sync writes, an undescribed package or game folder, an unread tag, an agent doc past its wave, step budgets over 8 minutes',
  'generated-fresh':
    'a file matching a manifest `generated` glob that no manifest generator claims, a generator whose freshness step verify does not run, or a *.gen.* file its generator, re-run in a temporary copy, does not write byte for byte',
  'port-has-fake':
    "a *Port interface a package exports with no fake that @kiln/testkit's entry exports (a class assignable to it, or a class, function or const that implements, returns or holds it)",
  exemptions:
    'an exemption that is new (one for a moved file counts as kept only once the old path is gone), outlives its wave, extends its until, or no longer matches; a manifest wave that goes down',
  'approved-rules':
    'tooling/gates/approved-rules.json edited without the sha256 pin in tooling/lint/anti-tamper.mjs, or malformed',
  canary:
    "a static verify gate that lets a planted violation pass: in a new package, game or tooling root, a top-level code folder outside the roots, or a lib/game file outside Fury's closure (tooling/gates/tests/canary.test.mjs)",
  'lint-config-integrity':
    'a lint floor loosened, a rule below error, a lint root dropped, a manifest cap above its floor, a suppression comment',
  'check-wiring':
    'the hook, CI or verify dropping a step, a code directory outside the roots, a strict flag off, a catalog pin loosened',
  'folder-structure': 'more source files in one folder than caps.folderFiles',
};

/** Every name `[gate:<name>]` may cite: the verify steps, then the meta-gates. */
export function gateNames(root) {
  return [
    ...readManifest(root).steps.map((step) => step.name),
    ...Object.keys(META_GATES),
  ];
}
