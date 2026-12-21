/**
 * nice -n 19 node --import tsx games/fury/scripts/effort/run.mjs
 * Use --from=30 --to=40 --tries=2 --styles=alt8,feel,one,four for a smaller panel.
 * Add --records=/tmp/effort.json.gz for every checkpoint, earned loadout and trial receipt.
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { stateHash } from '../../../../packages/core/src/index.ts';
import { RULES } from '../../src/sim/tuning.ts';
import { powerCount } from '../../src/sim/types/footwork.ts';
import { effortDoors, effortVisits } from './fights.mjs';
import { effortStyles } from './hands.mjs';
import { effortReport } from './report.mjs';

function number(text, min, max) {
  const value = Number(text);
  if (!Number.isInteger(value) || value < min || value > max)
    throw new Error('Value outside comparison range: ' + text);
  return value;
}

function course(row) {
  const [seed, participant, shop, extra] = row.split(':');
  if (!shop || extra !== undefined)
    throw new Error('Use seed:participant:shop');
  return {
    seed: number(seed, 0, 0xffffffff),
    participant: number(participant, 0, 1000000),
    shop,
  };
}

function settings() {
  const { values } = parseArgs({
    options: {
      from: { type: 'string', default: '25' },
      to: { type: 'string', default: '100' },
      tries: { type: 'string', default: '3' },
      styles: { type: 'string', default: Object.keys(effortStyles).join(',') },
      courses: {
        type: 'string',
        default: '71933:72:rage,163819:75:shell,834743:74:crew',
      },
      records: { type: 'string' },
    },
  });
  const styles = values.styles.split(',');
  for (const name of styles)
    if (!Object.hasOwn(effortStyles, name))
      throw new Error('Unknown style ' + name);
  if (new Set(styles).size !== styles.length)
    throw new Error('Duplicate style');
  const from = number(values.from, 25, 100);
  return {
    rules: RULES,
    from,
    to: number(values.to, from, 100),
    tries: number(values.tries, 1, 10),
    courses: values.courses.split(',').map(course),
    styles,
    records: values.records,
  };
}

function match(entry, participant, options) {
  const { seed, resume } = entry;
  const level = resume.stop + 1;
  const door = stateHash(entry);
  const visits = {};
  const rosters = new Map();
  for (const name of options.styles) {
    const rows = effortVisits(
      entry,
      effortStyles[name],
      participant,
      options.tries,
    );
    for (const { attempt, roster } of rows) {
      if (!roster || (rosters.has(attempt) && rosters.get(attempt) !== roster))
        throw new Error(
          'Unmatched roster at ' + seed + '/' + level + '/' + attempt,
        );
      rosters.set(attempt, roster);
    }
    visits[name] = rows;
  }
  if (door !== stateHash(entry)) throw new Error('Changed carrier');
  return {
    level,
    participant,
    door,
    known: powerCount(seed, resume.stop),
    entry,
    visits,
  };
}

const options = settings();
const panel = [];
for (const c of options.courses) {
  const { doors, carrierDeaths } = effortDoors(c, options.from, options.to);
  c.carrierDeaths = carrierDeaths;
  for (const entry of doors) panel.push(match(entry, c.participant, options));
}
if (options.records)
  writeFileSync(options.records, gzipSync(JSON.stringify({ options, panel })), {
    flag: 'wx',
  });
console.log(
  JSON.stringify({ options, summary: effortReport(panel, options.styles) }),
);
