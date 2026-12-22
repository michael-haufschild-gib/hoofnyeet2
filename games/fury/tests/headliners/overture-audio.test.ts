import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { FURY_CUES } from '../../src/audio/cues';
import { armedLead, bossBout, bossLaunch } from '../combat/late-cast';
import { ENTRANCE_SOUNDS } from '../../src/audio/entrances';
import { hasAct } from '../../src/sim/content/bosses';
import { STEP } from '../../src/sim/tuning';
import { findPerformer, rehearseOpening } from './rehearsal';
import { furySoundPage } from '../support/sound-page';

function toss(stop: number) {
  const { s, host } = stop === 0 ? bossBout(stop) : armedLead(stop);
  const shot = bossLaunch(s, host);
  const ev = { type: 'shot', uid: shot.uid, owner: host.uid } as const;
  const rule = FURY_CUES.on.shot;
  if (!rule) throw new Error('Missing volley cue');
  const at = { cue: 'shot', key: 'volley', whenS: 0 };
  const plan = () => planCue(rule, ev, s, at, stream(11, 'volley', stop));
  return { host, plan };
}

void test('the baler sneezes a sheep and the staged office goose stamps its mail, while a side act keeps its ordinary lob', () => {
  const first = toss(0);
  assert.equal(first.plan()?.sound, 'hay-sneeze');
  assert.equal(toss(3).plan()?.sound, 'stamp');
  first.host.kind = 'thrower';
  assert.equal(first.plan()?.sound, 'jump');
});

void test('six staged launch sounds distinguish a roll, sling, glide, ricochet, pop and plunge by ear', () => {
  const shots = [12, 13, 14, 15, 17, 21].map((stop) => toss(stop).plan());
  assert.deepEqual(
    shots.map((shot) => shot?.sound),
    [
      'beat-box',
      'tissue-stretch',
      'udder-zap',
      'boing',
      'gore-ignite',
      'sickle',
    ],
  );
  for (const shot of shots) {
    assert.equal(shot?.max, 2);
    assert.equal(shot?.loop, undefined);
    assert.equal(shot?.duck, undefined);
  }
});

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
  assert.deepEqual(bells(), [
    at + (span * 0.47 - 0.015),
    at + (span * 0.6 - 0.015),
  ]);
  guest.count = 1;
  assert.deepEqual(bells(), []);
});

function opening(level: number) {
  const { s, host } = bossBout(level - 1, 11, 2357);
  const arc = host.path;
  if (arc.type !== 'arc') throw new Error('No first arc');
  const { at, span } = arc;
  function score(from = at, to = at + span) {
    return (FURY_CUES.ahead?.(s, from, to) ?? []).filter((c) =>
      c.key.startsWith('entrance:'),
    );
  }
  return { s, host, at, span, score };
}

// Seconds of recorded lead at show pitch, measured after the sound bank removes encoder padding.
const LEADS: Partial<Record<keyof typeof FURY_CUES.named, number>> = {
  'vortex-suck': 0.134,
  'chipper-wet': 0.045,
  'encore-glass': 0.026,
  'bell-hammer': 0.015,
};

void test('a dropped frame cannot separate the audible attack from the first visible fragment in each act', (t) => {
  const mount = rehearseOpening(t);
  const contacts = [
    [3, 'key-crash', 'trick'],
    [13, 'chipper-wet', 'bicep'],
    [14, 'sweet-tooth', 'spun molar'],
    [15, 'sun-bone', 'wig'],
    [16, 'crunch-bones', 'severed goose'],
    [17, 'zap', 'eggshell'],
    [18, 'pan-seared', 'drumstick'],
    [19, 'pie-bomb', 'hubcap'],
    [20, 'order-up', 'pie tin'],
    [21, 'broiler', 'bacon face'],
    [22, 'proc-ghostly', 'wet sheet'],
    [23, 'crunch-bones', 'last leg'],
    [23, 'gavel', 'stamp'],
    [24, 'last-crack', 'cracked shell'],
    [24, 'encore-glass', 'poached eye'],
    [25, 'sweet-tooth', 'milk tooth'],
    [27, 'chipper-land', 'loose talon'],
    [28, 'paper-kiss', 'express parcel'],
    [29, 'laser-burn', 'charred feather'],
    [31, 'chipper-wet', 'guppy'],
    [32, 'pan-seared', 'yolk eye'],
    [33, 'jaw-snap', 'last wave'],
    [34, 'crunch-bones', 'shin'],
    [36, 'chipper-squish', 'last leg'],
  ] as const;
  for (const [level, cue, part] of contacts) {
    const { s, body, play, arc, e } = mount(level - 1, 11, 290);
    const notes = FURY_CUES.ahead?.(s, arc.at, arc.at + arc.span)?.filter(
      (n) => n.cue === cue && n.key.startsWith('entrance:' + e.uid + ':'),
    );
    const note = notes?.[0];
    if (!note) throw new Error('Missing attack on ' + part);
    const contact = (note.atS + (LEADS[cue] ?? 0) - arc.at) / arc.span;
    play(contact - 0.0001);
    const bit = findPerformer(body, part);
    assert.equal(bit.visible, false, part + ' appeared before the sound');
    play(contact + 0.0001);
    assert.equal(bit.visible, true, part + ' was late');
    play(contact + 0.04);
    assert.equal(bit.visible, true, part + ' missed on the next frame');
  }
});

void test('on its first bill Popcorn starts the vacuum before the straw draws in the customer', () => {
  const { at, span, score } = opening(15);
  const due = at + (span * 0.335 - 0.134);
  const heard = score(at, due).filter((n) => n.cue === 'vortex-suck');
  assert.deepEqual(
    heard.map((n) => n.atS),
    [due],
  );
  assert.equal(
    score(due).some((n) => n.cue === 'vortex-suck'),
    false,
  );
});

void test('all late pairs keep the authored windups and a single lead sound sheet across touching windows', () => {
  let plans = 0,
    guestNotes = 0,
    pairs = 0;
  for (let level = 1; level <= 200; level++) {
    const { s, at, span, score } = opening(level);
    const both = score();
    const keys = [];
    for (const [index, e] of s.enemies.entries()) {
      if (e.kind !== 'boss' || !hasAct(e.actor)) continue;
      for (const [portion, cue] of ENTRANCE_SOUNDS[e.actor]) {
        if (index > 0 && portion >= 0.39) break;
        const key = 'entrance:' + e.uid + ':' + portion;
        const note = both.find((c) => c.key === key);
        assert.equal(note?.cue, cue, key);
        if (level < 35)
          assert.equal(note?.atS, at + (span * portion - (LEADS[cue] ?? 0)));
        keys.push(key);
      }
    }
    assert.deepEqual(
      both.map((c) => c.key),
      keys,
    );
    if (level < 35 || s.enemies[1]?.kind !== 'boss') continue;
    const border = at + span * 0.39;
    const split = [...score(at, border), ...score(border)];
    assert.deepEqual(split.map((c) => c.key).sort(), keys.sort());
    pairs++;
    plans += both.length;
    const id = 'entrance:' + s.enemies[1].uid + ':';
    guestNotes += both.filter((c) => c.key.startsWith(id)).length;
  }
  assert.deepEqual([pairs, plans, guestNotes], [152, 305, 56]);
});

void test('the organ pumps before the rasp and the vacuum and wet crunch start in time for their recorded attacks', () => {
  const cues = [38, 40, 55].map((level) => {
    const { score, at } = opening(level);
    return score()
      .sort((a, b) => a.atS - b.atS)
      .map(({ cue, atS }) => [cue, Math.round((atS - at) / STEP)]);
  });
  assert.deepEqual(cues, [
    [
      ['organ-pump', 25],
      ['reaped-shave', 34],
      ['sweet-tooth', 54],
    ],
    [
      ['vortex-suck', 28],
      ['goose-honk', 32],
      ['crunch-bones', 57],
    ],
    [['chipper-wet', 48]],
  ]);
});

void test('the survivor inherits only future impacts on the same guest arc and never reprises them on a crossing', () => {
  const { s, at, score, span } = opening(45);
  const guest = s.enemies[1];
  if (!guest) throw new Error('No guest');
  const due = at + span * 0.59;
  assert.deepEqual(
    score().map((c) => c.cue),
    ['broiler'],
  );
  s.enemies.shift();
  assert.deepEqual(score(at + span * 0.5, due), [
    { cue: 'order-up', key: 'entrance:' + guest.uid + ':0.49', atS: due },
  ]);
  assert.deepEqual(score(due), []);
  guest.count = 1;
  assert.deepEqual(score(), []);
});

for (const elapsed of [0, 80]) {
  void test(`losing Popcorn after ${elapsed} ms cancels a future vacuum and leaves a playing one alone`, async (t) => {
    const p = await furySoundPage(t, { autoplay: 'allowed' });
    await p.context.settle();
    await p.audio.load(['vacuum-pack']);
    const { s, score, at, span } = opening(40);
    const source = at + span * ((0.335 * 0.605) / 0.51) - 0.134;
    const pending = score(source - 0.06, source + 0.001).filter(
      (c) => c.cue === 'vortex-suck',
    );
    assert.deepEqual(
      pending.map((c) => c.cue),
      ['vortex-suck'],
    );
    const note = pending[0];
    if (!note) throw new Error('Missing windup');
    assert.ok(Math.abs(source - note.atS) < 1e-9);
    const rule = FURY_CUES.named[note.cue];
    const voice = planCue(
      rule,
      undefined,
      s,
      { cue: note.cue, key: note.key, whenS: 0.06 },
      stream(11, 'vacuum', 40),
    );
    if (!voice) throw new Error('Silent vacuum');
    assert.equal(voice.sound, 'vacuum-pack');
    p.engine.ahead([voice]);
    p.engine.ahead([voice]);
    p.frames.frame(p.frames.ms + elapsed);
    s.enemies.pop();
    assert.deepEqual(
      score(source - 0.06, source + 0.001).filter(
        (c) => c.cue === 'vortex-suck',
      ),
      [],
    );
    p.engine.ahead([]);
    assert.equal(p.context.started.length, 1);
    const first = p.context.started[0];
    if (!first) throw new Error('Missing vacuum');
    if (elapsed === 0) assert.ok((first.stopAt ?? 1) < (first.startAt ?? 0));
    else assert.equal(first.stopAt, null);
    s.phase = 'dead';
    assert.deepEqual(score(), []);
  });
}
