import { writeSummary } from '../../../../tooling/portable/source.mjs';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { chainTrace } from '../../../../tooling/portable/chain.mjs';
import { reference } from '../../../../tooling/portable/parity/replay.mjs';
import { literal } from '../../../../tooling/portable/parity/names.mjs';
import { home } from '../sources.mjs';

/** Exercise a held chain both through the first landing and with an additional charged press. */
export function probes() {
  const { log } = chainTrace();
  const held = [...log.inputs, [451, 'sDown'], [452, 'sUp']];
  const extra = { header: log.header, inputs: held, end: log.end, checks: [] };
  const base = reference(extra);
  return {
    chain: log,
    paid: { ...extra, checks: base.checks, summary: base.summary },
  };
}
if (process.argv[1] === import.meta.filename) {
  for (const [name, log] of Object.entries(probes())) {
    const { events } = reference(log);
    const subset = (select, fields) =>
      events.filter(([, e]) => select(e)).map(([t, e]) => [t, ...fields(e)]);
    const source = {
      opening: log.header.options,
      inputs: log.inputs,
      endTick: log.end,
      launches: subset(
        (e) => e.type === 'special' && e.stage === 'fire' && e.footwork,
        (e) => [e.footwork.code],
      ),
      awards: subset(
        (e) => e.type === 'footwork',
        (e) => [e.code],
      ),
      hits: subset(
        (e) => e.type === 'hit' && e.footwork,
        (e) => [e.footwork.code, e.uid],
      ),
      kicks: subset(
        (e) => e.type === 'kick' && e.side && !e.demolition,
        (e) => [e.side],
      ),
    };
    const output =
      'local J=require("./cli/Fury/shared/js")\nreturn ' +
      literal(source) +
      '\n';
    writeFileSync(join(home, 'work', name + '.luau'), output);
    writeSummary(
      'Overlap trace',
      name,
      source.launches.length,
      'acts',
      source.hits.length,
      'hits',
      source.kicks.length,
      'kicks',
    );
  }
}
