import assert from 'node:assert/strict';
import { resolveTap } from '../../src/sim/combat/kick';
import { placeEnemy } from '../../src/sim/combat/paths';
import { STEP } from '../../src/sim/tuning';
import type { FuryState, Side } from '../../src/sim/types/types';
import { bossBout } from '../combat/late-cast';
import { stageWave } from '../combat/venue-run';
import { marchingSheep } from '../combat/entrants';

/** Kick a real load with Bowling Shoes, carrying the ordinary bounce budget. */
export function rollingStrike(level: number, side: Side, boss = false) {
  const s = boss ? bossBout(level - 1).s : stageWave(level);
  s.mods.driveSpan = 1.5;
  s.mods.pierce += 2;
  const e = marchingSheep(s, s.time, side);
  resolveTap(s, side);
  const drive = s.missiles[0];
  if (!drive) throw new Error('No live drive');
  assert.equal(drive.uid, e.uid);
  assert.equal(drive.big, true);
  assert.equal(drive.end, 542);
  return { s, drive };
}

/** A thrower standing on its hold until the specified body arrives. */
export function fixedThrower(s: FuryState, side: Side, d: number) {
  const e = marchingSheep(s, 1, side);
  e.kind = 'thrower';
  e.path = { type: 'hold', d };
  e.ammo = 1;
  placeEnemy(e, s.time);
  placeEnemy(e, s.time + STEP);
  return e.uid;
}
