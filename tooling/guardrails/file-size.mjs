#!/usr/bin/env node
/**
 * Holds every authored source file to the manifest's `caps.fileCodeLines`
 * code lines (350; tooling/lint/anti-tamper.mjs keeps it at or under that
 * floor). Files matching a manifest `generated` glob are written by their
 * generator and not counted; tooling/lint/anti-tamper.mjs keeps those globs
 * to the generated kinds, and generated-fresh re-runs the generators of
 * *.gen.* files and fails when one does not write its file as committed.
 *
 * Files that were already longer when the gate arrived are listed in
 * `.guardrails/file-size-allowlist.json` at their size then. They may shrink,
 * never grow, and the list must be tightened as they do.
 */

import {
  countCodeLines,
  listSourceFiles,
  parseSource,
} from './source-files.mjs';
import { entriesGate, keyOf, repoRootOf, runRatchet } from './ratchet.mjs';
import { readManifest } from '../gates/roots.mjs';
import { matchesAny } from '../gates/scopes.mjs';

const argv = process.argv.slice(2);
const repoRoot = repoRootOf(argv);
const manifest = readManifest(repoRoot);
const MAX_CODE_LINES = manifest.caps.fileCodeLines;

const authored = listSourceFiles(repoRoot).filter(
  (file) => !matchesAny(file, manifest.generated),
);
const current = new Map(
  authored.map((file) => [
    keyOf(file),
    countCodeLines(parseSource(repoRoot, file)),
  ]),
);

runRatchet(
  entriesGate({
    root: repoRoot,
    name: 'File size check',
    script: 'tooling/guardrails/file-size.mjs',
    baselinePath: '.guardrails/file-size-allowlist.json',
    fields: ['file'],
    countField: 'lines',
    defaultCeiling: MAX_CODE_LINES,
    describe: ({ key, count, ceiling }) =>
      `[AGENT FIX]: ${key} has ${count} code lines; the ceiling is ${ceiling}` +
      `${ceiling > MAX_CODE_LINES ? ` (allowlisted; new files get ${MAX_CODE_LINES})` : ''}. ` +
      'Split it along a responsibility boundary into sibling modules in the same feature folder ' +
      '(`pnpm gates:list` shows where code goes). Do not raise the ceiling.',
  }),
  current,
  argv,
);
