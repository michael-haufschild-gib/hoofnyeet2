import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  rmdirSync,
  writeFileSync,
  lstatSync,
} from 'node:fs';
import {
  targetRules,
  identity,
  pretty,
} from '../../../tooling/portable/identity.mjs';
import { withStage, report } from '../../../tooling/portable/stage.mjs';
import { writeSummary } from '../../../tooling/portable/source.mjs';
import { studioCommand } from './project.ts';
import { outputRoot, json, pathStat, placeName } from './paths.mjs';
import { begin, recheck } from './inputs.mjs';
import { environment, rehearse } from './runner.mjs';
import { seal, audit, clean } from './artifacts.mjs';

async function build(dir, stamp) {
  assert.ok(
    !pathStat(dir),
    'Existing Studio output. Audit and clean it before rebuilding.',
  );
  const home = mkdtempSync(join(outputRoot, '.build-'));
  try {
    for (const folder of ['tmp', 'work']) mkdirSync(join(home, folder));
    const env = environment(home, stamp.declared);
    const capture = await begin(stamp);
    writeFileSync(join(home, 'owner.json'), pretty(capture.owner), {
      flag: 'wx',
    });
    rehearse(home, env);
    const next = seal(home, capture.owner, stamp, json(report(stamp)).totals);
    recheck(capture, next);
    assert.ok(!pathStat(dir), 'Refusing to overwrite new Studio output');
    renameSync(next, dir);
    writeSummary('Studio-only place', join(dir, placeName(stamp.declared)));
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

async function main() {
  const { mode, args } = studioCommand(process.argv.slice(2));
  const rules = targetRules(args);
  const dir = join(outputRoot, 'R' + rules);
  for (const folder of [dirname(outputRoot), outputRoot]) {
    if (mode === 'build' && !pathStat(folder))
      mkdirSync(folder, { mode: 0o700 });
    if (mode === 'clean' && !pathStat(folder)) return;
    assert.ok(lstatSync(folder).isDirectory(), 'invalid output root');
  }
  const lock = dir + '.lock';
  mkdirSync(lock);
  try {
    if (mode === 'clean') return pathStat(dir) && clean(dir, rules);
    if (mode === 'audit') return audit(dir, rules);
    const stamp = identity(rules);
    await withStage(stamp, () => build(dir, stamp));
  } finally {
    rmdirSync(lock);
  }
}

try {
  process.env.TSX_DISABLE_CACHE = '1';
  await main();
} catch (error) {
  process.stderr.write(
    'Studio build failed. ' + (error?.stack ?? String(error)) + '\n',
  );
  process.exitCode = 1;
}
