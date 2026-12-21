import { writeSummary } from './source.mjs';
import assert from 'node:assert/strict';
import { targetRules, identity, digestSource } from './identity.mjs';
import {
  buildStage,
  verifyStage,
  report,
  output,
  writeReport,
  cleanStage,
  withStage,
  resetEvidence,
} from './stage.mjs';
import { compilerSources, project } from './parity/project.mjs';

function checkInputs(result) {
  const { receipt } = result;
  const { stamp } = receipt;
  assert.deepEqual(
    compilerSources(),
    receipt.tools,
    'portable compiler changed during execution',
  );
  assert.deepEqual(
    identity(stamp.declared),
    stamp,
    'rules or recording changed during execution',
  );
  for (const row of [...receipt.inputs, ...result.types, ...result.modules])
    assert.equal(
      digestSource(row.source),
      row.digest,
      'source changed during execution ' + row.source,
    );
}

async function main() {
  const [mode, ...args] = process.argv.slice(2);
  assert.ok(
    ['build', 'test', 'clean'].includes(mode),
    'expected build, test or clean',
  );
  const declared = targetRules(args);
  if (mode === 'clean')
    return withStage({ declared }, () => cleanStage({ declared }));
  const stamp = identity(declared);
  return withStage(stamp, () => check(mode, stamp));
}

async function check(mode, stamp) {
  const result = await project(stamp);
  checkInputs(result);
  if (mode === 'build') buildStage(result);
  verifyStage(result);
  writeSummary('VERIFIED', output(stamp), result.graphDigest);
  writeSummary(
    result.modules.length,
    'runtime modules,',
    result.types.length,
    'declarations,',
    result.data.length,
    'data exports',
  );
  if (mode === 'build') return;
  const { runtimeCheck } = await import('./runtime-check.mjs');
  resetEvidence(stamp, result.graphDigest);
  const evidence = await runtimeCheck(result);
  checkInputs(result);
  verifyStage(result);
  assert.equal(evidence.totals.all, true, 'missing complete parity comparison');
  writeReport(evidence);
  writeSummary('REPORT', report(stamp), JSON.stringify(evidence.totals));
}

try {
  process.env.TSX_DISABLE_CACHE = '1';
  await main();
} catch (error) {
  process.stderr.write(
    'Portable reference failed. ' + (error?.stack ?? String(error)) + '\n',
  );
  process.exitCode = 1;
}
