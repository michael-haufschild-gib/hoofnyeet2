import { writeSummary } from '../../../../tooling/portable/source.mjs';
import { home, json, repo } from '../sources.mjs';
import { join } from 'node:path';
import { readdirSync, writeFileSync } from 'node:fs';
import { literal } from '../../../../tooling/portable/parity/names.mjs';
import { importGameSource } from '../../../../tooling/portable/runtime.mjs';
const { FURY_SAVE: save } = await importGameSource(
  'games/fury/src/save/save.ts',
);
const dir = join(repo, 'games/fury/tests/fixtures');
const examples = [];
for (const f of readdirSync(dir).filter((name) =>
  /^fury-save-v\d+\.json$/.test(name),
)) {
  const row = json(join(dir, f));
  if (!Number.isSafeInteger(row.version) || !row.data)
    throw Error('malformed fixture ' + f);
  if (f !== 'fury-save-v' + row.version + '.json')
    throw Error('version does not match ' + f);
  let x = structuredClone(row.data);
  for (let v = row.version; v < save.version; v++) x = save.migrate[v](x);
  examples.push({ raw: row, expected: save.parse(x) });
}
const v1 = save.fresh();
examples.push({ raw: { version: 1, data: v1 }, expected: v1 });
const dead = json(join(repo, 'games/fury/tests/golden/fury/death-stop08.json'));
const farm = json(
  join(repo, 'games/fury/tests/golden/fury/perfect-11-l4.json'),
);
const visit = farm.inputs.findIndex(
  ([, key]) => typeof key === 'object' && key.pick === 0,
);
if (visit < 0)
  throw new Error('The Farm tape must include a real perk purchase.');
const first = {
  options: farm.header.options,
  tick: farm.inputs[visit][0],
  presses: farm.inputs.slice(0, visit + 1),
};
// Skipping a sheep changes whether the extra herd exists. Record the
// resulting presses instead of swinging at the absent visitors.
const { recordFury, perfectBot } = await importGameSource(
  'games/fury/tests/support/fury-bot.ts',
);
const recovery = recordFury(
  first.options,
  (state, press) => {
    if (state.tally.hits === 0 || state.time >= 7.5) perfectBot(state, press);
  },
  (state) => state.phase === 'travel',
  60 * farm.header.hz,
);
// The bot makes a pick immediately. Replay applies it on the labelled tick.
const payment = recovery.inputs.at(-1);
if (payment?.[1]?.pick !== 0)
  throw new Error('The missed-sheep run must earn its own first purchase.');
const records = {
  examples,
  missed: {
    options: first.options,
    tick: payment[0],
    presses: recovery.inputs,
  },
  version: save.version,
  dead: dead.header.options,
  first,
};
writeFileSync(
  join(home, 'work/migrations.luau'),
  'local J=require("./cli/Fury/shared/js")\nreturn ' + literal(records) + '\n',
);
writeSummary(examples.length + ' JS envelopes through v' + save.version);
