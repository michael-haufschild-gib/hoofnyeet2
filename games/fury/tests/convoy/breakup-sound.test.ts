import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { levelSounds } from '../../src/audio/stream';
import { wound } from '../../src/sim/combat/blast';
import { stageKnockout } from '../../src/view/players/knockout';
import type { Show } from '../../src/view/show';
import { fitLayout } from '../../src/view/stage';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { sparringRing } from '../headliners/rehearsal';
import { stepOnce } from '../support/fury-bot';
import { furySoundPage } from '../support/sound-page';

function lastPlate(t: TestContext, level: number, nuke: boolean) {
  const { s, host } = bossBout(level - 1);
  bossLaunch(s, host);
  const guest = s.enemies.find((e) => e.kind === 'boss' && e.uid !== host.uid);
  if (guest) {
    bossLaunch(s, guest);
    wound(s, guest, guest.hp, 'kick', 'perfect');
    stepOnce(s);
    assert.equal(s.phase, 'boss');
  }
  const ring = sparringRing(t, 290);
  ring.cast.update(s, s.time, 0, 290);
  wound(s, host, host.hp, nuke ? 'super' : 'kick', 'perfect');
  const ev = stepOnce(s).find((e) => e.type === 'kill' && e.uid === host.uid);
  if (!ev || ev.type !== 'kill') throw new Error('No finishing blow');
  assert.equal(s.phase, 'clear');
  return { s, ev, ring };
}

const CLIPS = [
  'fury-scrunch',
  'fury-clincher',
  'fury-stampede',
  'fury-detonate',
  'jaw-snap',
  'glassbreak',
  'gore-ignite',
] as const;

for (const [level, actor, clip, nuke] of [
  [2, 'jaws', 'jaw-snap', false],
  [40, 'frostbite', 'glassbreak', false],
  [45, 'widow', 'gore-ignite', false],
  [2, 'jaws', 'fury-detonate', true],
] as const)
  void test(`the last ${actor} plate on level ${level} breaks with one slam and ${clip} after half a second`, async (t) => {
    const { s, ev, ring } = lastPlate(t, level, nuke);
    assert.equal(ev.actor, actor);
    const { audio, context, frames, engine, cues, haptics } =
      await furySoundPage(t, { autoplay: 'allowed' });
    t.after(() => engine.dispose());
    const loaded = levelSounds(s);
    assert.ok(loaded.includes(clip));
    await audio.load(CLIPS.filter((id) => loaded.includes(id)));
    audio.setMix({ music: false, effects: true });
    const layout = fitLayout({
      width: 320,
      height: 568,
      safe: { top: 0, bottom: 0, left: 0, right: 0 },
      dpr: 2,
    });
    const noop = () => {};
    const show = {
      ...ring,
      cues,
      machinery: ring.extras,
      stage: {
        layout,
        world: ring.lane,
        closingAge: 0,
        scenery: {},
        shake: noop,
        closeUp: () => true,
      },
      gore: { spray: noop, corpse: noop, giblets: noop, stain: noop },
      arena: { crowd: { splash: noop } },
      ink: { shock: noop },
      hud: { purse: { add: noop } },
      pads: { splash: noop },
    } as unknown as Show;
    const heard = () =>
      context.started.map((v) =>
        CLIPS.find((id) => engine.sounds.buffer(id) === v.buffer),
      );
    cues.at(s.step, s);
    stageKnockout(show, ev, s);
    frames.frame(1499);
    ring.extras.update(0.499);
    ring.extras.update(0);
    assert.deepEqual(heard(), ['fury-scrunch', 'fury-clincher']);
    frames.frame(1500);
    ring.extras.update(0.001);
    assert.deepEqual(heard(), [
      'fury-scrunch',
      'fury-clincher',
      'fury-stampede',
      clip,
    ]);
    assert.deepEqual(
      context.started.slice(2).map((v) => v.startAt),
      [context.currentTime, context.currentTime],
    );
    assert.deepEqual(haptics.pulses, [42, [38, 23, 65]]);
  });

void test('the winning Combine sounds the sausage catch and dash during the close-up while stray splats stay muted', async (t) => {
  const { s, ev } = lastPlate(t, 1, false);
  assert.equal(ev.actor, 'baler');
  const { audio, cues, engine, context, frames } = await furySoundPage(t, {
    autoplay: 'allowed',
  });
  t.after(() => engine.dispose());
  const clips = ['splat', 'sausage-march'] as const;
  await audio.load(clips.filter((id) => levelSounds(s).includes(id)));
  cues.at(s.step, s);
  for (let tick = 1; tick <= 140; tick++) {
    frames.frame(1000 + (1000 * tick) / 120);
    stepOnce(s);
    cues.at(s.step, s);
    if (tick === 105) {
      cues.play('smack');
      cues.play('catch-link');
    }
    if (tick === 140) cues.play('leg-it');
  }
  assert.deepEqual(
    context.started.map((source) => [
      clips.find((id) => engine.sounds.buffer(id) === source.buffer),
      source.playbackRate.value,
    ]),
    [
      ['splat', 0.87],
      ['sausage-march', 1.35],
    ],
  );
});
