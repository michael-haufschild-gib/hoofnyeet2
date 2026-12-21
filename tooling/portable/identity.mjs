import { compareText } from './source.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { data, file, read, local } from './source.mjs';
import assert from 'node:assert/strict';

const save = 'games/fury/src/save/save.ts';
const records = 'games/fury/tests/golden/fury/';
const authority = 'tooling/gates/approved-rules.json';
const pin = 'tooling/lint/anti-tamper.mjs';
const tuning = 'games/fury/src/sim/tuning.ts';
/** Identify the exact bytes used in a comparison. */
export const digest = (value) =>
  createHash('sha256').update(value).digest('hex');
/** Bind a release receipt to the source bytes in this checkout. */
export const digestSource = (name) => digest(readFileSync(file(name)));
/** Serialize staged receipts with stable indentation and a final newline. */
export const pretty = (x) => JSON.stringify(x, null, 2) + '\n';

/** Make the release job name the target. A stale source plus stale fixtures cannot self-certify. */
export function expectedRules(args) {
  const parts = args[0] === '--' ? args.slice(1) : args;
  assert.ok(
    parts.length === 2 &&
      parts[0] === '--rules' &&
      /^[1-9][0-9]*$/.test(parts[1]) &&
      Number.isSafeInteger(Number(parts[1])),
    'expected --rules <positive integer>',
  );
  return Number(parts[1]);
}

/** Default to the tutorial fixture and require the complete corpus and approved registry to agree. */
export function targetRules(args) {
  if (args.length) return expectedRules(args);
  const { rules } = data(records + 'tutorial-11.json').header;
  assert.ok(
    Number.isSafeInteger(rules) && rules > 0,
    'invalid recording rules',
  );
  return rules;
}

/** Require one reviewed outcome entry for the requested rules. */
export function assertApproval(want, rows) {
  const matching = rows.filter((row) => row.value === want);
  assert.equal(matching.length, 1, 'R' + want + ' must have one approved row');
  const record = matching[0];
  assert.ok(
    typeof record.wp === 'string' &&
      record.wp.trim().length > 0 &&
      typeof record.reason === 'string' &&
      record.reason.trim().length > 0,
    'approved rule needs work package and reason',
  );
  return record;
}

/** A recording can run only under its declared simulator and clock. */
export function assertIdentity(want, source, headers) {
  assert.equal(
    source.declared,
    want,
    'source declares R' + source.declared + ', expected R' + want,
  );
  assert.ok(headers.length, 'missing gameplay recordings');
  for (const [i, h] of headers.entries()) {
    const name = h.name ?? i;
    const context =
      'recording ' +
      name +
      ' must match R' +
      want +
      ' ' +
      source.game +
      ' ' +
      source.hz +
      ' Hz';
    assert.equal(h.rules, want, context);
    assert.equal(h.hz, source.hz, context);
    assert.equal(h.game, source.game, context);
    if (h.update?.rules !== undefined)
      assert.equal(h.update.rules, want, context + ' update metadata');
  }
  return headers.length;
}

/** Read every recorded game header and fingerprint the complete input bytes. */
export function corpus() {
  const names = readdirSync(file(records))
    .filter((name) => name.endsWith('.json') && name !== 'balance.json')
    .sort(compareText);
  const headers = [],
    logs = [];
  for (const name of names) {
    const bytes = readFileSync(file(records + name));
    const { header } = JSON.parse(bytes.toString('utf8'));
    assert.ok(header, 'missing header ' + name);
    headers.push({ ...header, name });
    logs.push({ name, digest: digest(bytes) });
  }
  return { headers, logs };
}

/** Parse RULES without trusting or executing a candidate graph. */
export function declaration() {
  const ts = local('typescript');
  const sf = ts.createSourceFile(
    tuning,
    read(tuning),
    ts.ScriptTarget.Latest,
    true,
  );
  const bindings = sf.statements
    .filter(ts.isVariableStatement)
    .flatMap((s) =>
      s.declarationList.declarations.filter(
        (d) => d.name.getText() === 'RULES',
      ),
    );
  assert.equal(bindings.length, 1, 'expected a single RULES declaration');
  const value = bindings[0].initializer;
  assert.ok(value && ts.isNumericLiteral(value), 'RULES must be a literal');
  return Number(value.text);
}

// Metadata pin only. Save parsing and migration are outside the simulator graph.
function saveVersion() {
  const ts = local('typescript');
  const sf = ts.createSourceFile(
    save,
    read(save),
    ts.ScriptTarget.Latest,
    true,
  );
  const defs = sf.statements
    .filter(ts.isVariableStatement)
    .flatMap((s) => s.declarationList.declarations)
    .filter((d) => d.name.getText() === 'FURY_SAVE');
  assert.equal(defs.length, 1, 'expected one FURY_SAVE');
  const initializer = defs[0].initializer;
  assert.ok(ts.isObjectLiteralExpression(initializer));
  const versions = initializer.properties.filter(
    (p) => ts.isPropertyAssignment(p) && p.name.getText() === 'version',
  );
  assert.equal(versions.length, 1, 'expected one save version');
  assert.ok(ts.isNumericLiteral(versions[0].initializer));
  return Number(versions[0].initializer.text);
}

/** Bind the requested outcome, approval digest and recording corpus. */
export function identity(want) {
  const declared = declaration();
  const { headers, logs } = corpus();
  const source = {
    declared,
    game: 'fury',
    hz: 120,
    saveVersion: saveVersion(),
  };
  assertIdentity(want, source, headers);
  const actual = digestSource(authority);
  const pinned =
    /\bconst\s+APPROVED_RULES_SHA256\s*=\s*['"]([0-9a-f]{64})['"]/.exec(
      read(pin),
    );
  assert.equal(
    pinned?.[1],
    actual,
    'approved rules do not match their reviewed pin',
  );
  const approval = assertApproval(want, data(authority).games.fury.rules);
  return { ...source, approval, authority: actual, logs };
}
