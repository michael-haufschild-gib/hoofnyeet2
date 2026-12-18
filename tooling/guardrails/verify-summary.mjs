#!/usr/bin/env node
/**
 * Writes <run-dir>/verify-summary.json for tooling/verify.sh from the run's
 * steps.tsv (name, exit status, `skipped` or `ci-only`, ms) and step logs, and prints a
 * line for each step that ran past its budget in tooling/gates/manifest.json.
 * Budgets are reported, not enforced: a loaded machine must not fail a gate.
 *
 *   node tooling/guardrails/verify-summary.mjs <run-dir> <mode>
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { verifySteps } from '../gates/roots.mjs';

const OK_TAIL = 3;
const FAILED_TAIL = 60;

const [runDir, mode] = process.argv.slice(2);
const budgets = new Map(verifySteps().map((step) => [step.name, step.budgetS]));
const steps = readFileSync(join(runDir, 'steps.tsv'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((line) => summarize(...line.split('\t')));

const failed = steps.filter((step) => !step.ok).map((step) => step.name);
const summary = {
  run: basename(runDir),
  mode,
  ok: failed.length === 0,
  ms: steps.reduce((total, step) => total + step.ms, 0),
  failed,
  steps,
};
writeFileSync(
  join(runDir, 'verify-summary.json'),
  `${JSON.stringify(summary, null, 2)}\n`,
);
for (const step of steps.filter((entry) => entry.slow)) {
  process.stdout.write(
    `slow  ${step.name} took ${(step.ms / 1000).toFixed(1)}s, over its ${step.budgetS}s budget\n`,
  );
}

/** One step's entry: outcome, time, budget and the end of its log. */
function summarize(name, status, ms) {
  const log = join(runDir, `${name}.log`);
  // A CI-only step (the VRT stills) is not run locally and fails nothing.
  const ok = status === '0' || status === 'ci-only';
  const budgetS = budgets.get(name) ?? null;
  const lines = stripVTControlCharacters(readFileSync(log, 'utf8'))
    .split('\n')
    .filter((line) => line.trim() !== '');
  return {
    name,
    ok,
    ms: Number(ms),
    budgetS,
    slow: budgetS !== null && Number(ms) > budgetS * 1000,
    log,
    tail: lines.slice(-(ok ? OK_TAIL : FAILED_TAIL)).join('\n'),
  };
}
