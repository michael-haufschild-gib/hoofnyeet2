import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { readHandsetPower } from './power.mjs';

function arm(path) {
  const input = JSON.parse(readFileSync(path, 'utf8'));
  const result = readHandsetPower(input);
  if (!['ios', 'android'].includes(input.target))
    throw new Error('Use a physical iOS or Android capture');
  for (const key of ['music', 'effects']) {
    if (typeof input[key] !== 'boolean')
      throw new Error('Record the in-game ' + key + ' switch');
    result.conditions[key] = input[key];
  }
  return result;
}

function diagnostic(a, b) {
  if (a.build === b.build) throw new Error('Identify two distinct builds');
  const changedRates = [];
  for (const [key, value] of Object.entries(a.conditions)) {
    if (value === b.conditions[key]) continue;
    if (key !== 'hz' && key !== 'displayHz')
      throw new Error('Unmatched ' + key);
    changedRates.push(key);
  }
  return {
    kind: 'handset-diagnostic',
    eligibleForRelease: false,
    changedRates,
    arms: [a, b],
  };
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: { baseline: { type: 'string' }, candidate: { type: 'string' } },
  });
  if (!values.baseline || !values.candidate)
    throw new Error('Provide --baseline and --candidate diagnostic captures');
  const report = diagnostic(arm(values.baseline), arm(values.candidate));
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}
