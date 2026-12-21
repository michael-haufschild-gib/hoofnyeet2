import { writeSummary } from '../../../../tooling/portable/source.mjs';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { literal } from '../../../../tooling/portable/parity/names.mjs';
import { importGameSource } from '../../../../tooling/portable/runtime.mjs';
import { home } from '../sources.mjs';

const load = (name) => importGameSource('games/fury/src/' + name + '.ts');
const { FURY_SAVE } = await load('save/save');
const { planRun } = await load('ui/selection');
const { powerCount } = await load('sim/types/footwork');
const { venueAt } = await load('sim/content/venues');
const { standardRoute } = await load('sim/content/realms');
const save = FURY_SAVE.fresh();
const route = standardRoute();
const rows = Array.from({ length: 200 }, (_, stop) => {
  const free = planRun({ freeLevel: stop + 1 }, save, 11);
  const record = {
    free,
    powers: powerCount(11, stop),
    venue: venueAt(route, stop).level,
  };
  return literal(record);
});
const output =
  'local J=require("./cli/Fury/shared/js")\nreturn {\n' +
  rows.join(',\n') +
  '\n}\n';
writeFileSync(join(home, 'work/starts.luau'), output);
writeSummary(
  rows.length,
  'JS level plans with natural perks and earned book sizes',
);
