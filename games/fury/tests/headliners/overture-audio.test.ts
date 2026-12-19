import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FURY_CUES } from '../../src/audio/cues';
import { bossBout } from '../combat/late-cast';

void test('every headliner sounds its weapon once across touching lookahead windows and falls silent on death', () => {
  const attacks = [];
  for (let stop = 0; stop < 36; stop++) {
    const { s, host } = bossBout(stop, 11, 2357);
    if (host.path.type !== 'arc')
      throw new Error('Missing arc for ' + host.actor);
    const { at, span } = host.path;
    const whole = FURY_CUES.ahead?.(s, at, at + span) ?? [];
    const hits = whole.filter((c) =>
      c.key.startsWith('entrance:' + host.uid + ':'),
    );
    const impact = hits.find((c) => c.atS >= at + span * 0.39) ?? hits[0];
    if (!impact) throw new Error('Missing contact sound for ' + host.actor);
    assert.deepEqual(
      whole.filter((c) => !hits.includes(c) && c.atS >= at + span * 0.39),
      [],
    );
    attacks.push(impact.cue);
    const first = FURY_CUES.ahead?.(s, at, impact.atS) ?? [];
    const rest = FURY_CUES.ahead?.(s, impact.atS, at + span) ?? [];
    assert.deepEqual(
      [...first, ...rest].map((c) => c.key).sort(),
      whole.map((c) => c.key).sort(),
    );
    s.enemies.length = 0;
    assert.deepEqual(FURY_CUES.ahead?.(s, at, at + span), []);
  }
  assert.deepEqual(attacks, [
    'chipper-squish',
    'jaw-snap',
    'key-crash',
    'gavel',
    'udder-zap',
    'sickle',
    'chipper-squish',
    'suck-it',
    'crunch-bones',
    'reaped-shave',
    'holy-shit',
    'sunny-side',
    'chipper-wet',
    'sweet-tooth',
    'sun-bone',
    'crunch-bones',
    'zap',
    'bell-hammer',
    'pie-bomb',
    'order-up',
    'broiler',
    'proc-flush',
    'crunch-bones',
    'last-crack',
    'sweet-tooth',
    'sheep-bleat',
    'chipper-land',
    'paper-kiss',
    'laser-burn',
    'suck-it',
    'chipper-wet',
    'pan-seared',
    'jaw-snap',
    'crunch-bones',
    'pie-bomb',
    'chipper-squish',
  ]);
});

void test('the cuckoo takes both hammer strikes when the organ cart dies before its first note', () => {
  const { s } = bossBout(12);
  const guest = s.enemies[1];
  if (guest?.path.type !== 'arc') throw new Error('Missing returning boss');
  assert.equal(guest.actor, 'cuckoo');
  const { at, span } = guest.path;
  const bells = () =>
    FURY_CUES.ahead?.(s, at, at + span)
      ?.filter((c) => c.cue === 'bell-hammer')
      .map((c) => c.atS);
  assert.deepEqual(bells(), []);
  s.enemies.shift();
  assert.deepEqual(bells(), [at + span * 0.47, at + span * 0.6]);
  guest.count = 1;
  assert.deepEqual(bells(), []);
});
