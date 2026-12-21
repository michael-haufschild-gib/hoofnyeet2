import { app, phaseRoot, json } from './paths.mjs';
import {
  compareText,
  repo,
  local,
  read as source,
} from '../../../tooling/portable/source.mjs';
import {
  digest,
  identity,
  pretty,
} from '../../../tooling/portable/identity.mjs';
import {
  output,
  report as reportPath,
} from '../../../tooling/portable/stage.mjs';
import { readFileSync as bytes, lstatSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { resolve, join, sep } from 'node:path';
export { repo, local, source, digest, pretty, json, app };
const harness = join(repo, 'tooling/portable');
/** Approved gameplay revision of the enclosing Studio build. */
export const rules = Number(process.env.FURY_ROBLOX_RULES);
assert.ok(
  Number.isSafeInteger(rules) && rules > 0,
  'Run the Studio build entry',
);
/** Temporary root checked against the active build receipt. */
export const home = phaseRoot(rules);
const selection = { declared: rules };
/** Verified portable tree consumed read-only under the build lock. */
export const generated = output(selection);
const recordings = 'games/fury/tests/golden/fury/';

/** Read the exact portable receipt and the independently emitted parity report. */
export function prepare() {
  return {
    receipt: json(join(generated, 'receipt.json')),
    report: json(reportPath(selection)),
  };
}

/** Require a complete recording comparison and exact graph identity. */
export function verify(report, receipt) {
  assert.equal(receipt.artifact, 'offline-reference');
  assert.equal(report.artifact, 'offline-reference');
  assert.equal(
    digest(pretty(receipt)),
    report.graphDigest,
    'wrong graph authority',
  );
  assert.equal(
    report.graphDigest,
    json(join(home, 'owner.json')).graph,
    'stale graph',
  );

  assert.deepEqual(report.stamp, receipt.stamp, 'graph drift');
  assert.equal(report.totals.all, true, 'incomplete parity comparison');
  assert.equal(report.totals.rules, rules, 'rules drift');
  assert.equal(report.totals.hz, 120, 'tick rate drift');
  assert.deepEqual(
    report.reports.map((row) => row.name).sort(compareText),
    receipt.stamp.logs.map((row) => row.name).sort(compareText),
    'incomplete recordings',
  );
  assert.equal(report.totals.cases, report.reports.length);
  assert.equal(
    digest(pretty(report)),
    json(join(home, 'owner.json')).comparison,
    'altered comparison',
  );
  assert.deepEqual(identity(rules), receipt.stamp, 'approval or logs changed');
}

/** Refuse to import a module whose source changed after projection. */
export function checkOrigin(row, data) {
  assert.equal(row.digest, digest(data), 'stale source ' + row.source);
}
function checked(dir, pin, name) {
  const file = resolve(dir, name);
  assert.ok(file.startsWith(dir + sep) && lstatSync(file).isFile(), name);
  const data = bytes(file);
  checkOrigin({ source: name, digest: pin }, data);
  return data;
}
function sources(receipt) {
  for (const row of receipt.inputs) checked(repo, row.digest, row.source);
  for (const row of receipt.stamp.logs)
    checked(repo, row.digest, recordings + row.name);
  for (const row of receipt.tools) checked(harness, row.digest, row.name);
  const map = json(join(generated, 'source-map.json'));
  for (const row of map.types) checked(repo, row.digest, row.source);
  for (const row of map.modules) {
    checked(repo, row.digest, row.source);
  }
  return map;
}

/** Recheck every input and output digest before allowing the native stage to consume it. */
export function tree() {
  const { report, receipt } = prepare();
  verify(report, receipt);
  const files = new Map();
  for (const row of receipt.outputs) {
    const data = checked(generated, row.digest, row.file);
    if (!row.file.startsWith('shared/')) continue;
    assert.match(row.file, /^shared\/[\w-]+\.luau$/);
    files.set(row.file.slice(7), data.toString('utf8'));
  }
  const map = sources(receipt);
  const expected = [
    ...map.modules.map((row) => row.generated.slice(7)),
    'catalog.luau',
    'js.luau',
    'lists.luau',
    'text.luau',
  ];
  assert.deepEqual(
    [...files.keys()].sort(compareText),
    expected.sort(compareText),
    'missing or unexpected runtime outputs',
  );
  assert.deepEqual(
    readdirSync(join(generated, 'shared')).sort(compareText),
    expected,
  );
  assert.equal(map.compiler, local('typescript').version);
  assert.equal(map.modules.length, report.totals.modules);
  return { files, map, report };
}
