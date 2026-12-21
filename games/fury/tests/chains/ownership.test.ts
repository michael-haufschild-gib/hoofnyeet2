import assert from 'node:assert/strict';
import test from 'node:test';
import { actorDef } from '../../src/sim/content/roster';
import { directCombat } from '../../src/view/director';
import { FOOTWORK } from '../../src/sim/footwork';
import { commandShow } from '../../src/sim/types/command';
import { FootworkShow } from '../../src/view/footwork/performance';
import { marchingSheep } from '../combat/entrants';
import { bootContact, liveCommand } from '../moves/fixture';
import { announcerStage } from '../support/announcer';
const { boot, hit, dead } = bootContact;

void test('a sheep passed to the boot keeps its painted scale and earns one splat without a second flying body', async (t) => {
  const { s, step, part, cast, stage } = await liveCommand(t, null);
  const { show, cues } = announcerStage();
  t.after(() => show.art.dispose());
  show.cast = cast;
  const bodies: number[] = [];
  const spray: number[] = [];
  const money: number[] = [];
  Object.assign(show, {
    front: {
      carry(uid: number) {
        bodies.push(uid);
        return true;
      },
    },
  });
  show.gore.spray = (x) => {
    spray.push(x);
  };
  show.popups.award = (e) => {
    if (e.type === 'kill') money.push(e.uid);
  };
  step(55, boot);
  const sheep = marchingSheep(s, s.time + 1.8, -1);
  sheep.size = 1.53;
  const uid = sheep.uid;
  step(233);
  cast.update(s, s.time, 0, stage.layout.span);
  const before = cast.where(uid);
  if (!before) assert.fail('No sheep before the verdict');
  const contact = { ...hit, uid };
  const fall = { ...dead, uid };
  step(234, contact, fall);
  directCombat(show, s, contact);
  directCombat(show, s, fall);
  cast.blows.update(s.time, stage.layout.span);
  cast.blows.update(s.time + 0.2, stage.layout.span);
  assert.deepEqual(bodies, []);
  assert.equal(cast.where(uid), null);
  assert.deepEqual(money, [uid]);
  assert.deepEqual(cues, ['kill-squish']);
  assert.deepEqual(spray, [before.x]);
  assert.equal(part('defendant 1').visible, true);
  assert.equal(before.h, actorDef('sheep').h * sheep.size);
});

void test('every scored seat accepts one actor and reports overflow back to the ordinary exit', async (t) => {
  const { art } = await liveCommand(t, null);
  const show = new FootworkShow(art);
  t.after(() => show.dispose());
  const lamb = art.actor('sheep');
  for (const piece of FOOTWORK) {
    show.start(piece.code, piece.side);
    for (const [strike, blow] of commandShow(piece.code).strikes.entries()) {
      const seats = blow.count === 'all' ? 16 : blow.count;
      for (let i = 0; i < seats; i++)
        assert.equal(
          show.hit(62, 212, 74, lamb, strike),
          true,
          piece.code + ' ' + strike + ' ' + i,
        );
      assert.equal(
        show.hit(62, 212, 74, lamb, strike),
        false,
        piece.code + ' overflow',
      );
    }
    show.stop();
    assert.equal(show.hit(62, 212, 74, lamb, 0), false);
  }
});
