import assert from 'node:assert/strict';
import test from 'node:test';
import type { FuryAction } from '../../src/sim/def';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { rehearseClimax } from '../convoy/press-stage';
import { findPerformer } from '../headliners/rehearsal';
import { perfectBot } from '../support/fury-bot';

void test('the real closing kitchen serves one chef only after his knockout and clears the whole dinner at twelve draws a second', (t) => {
  const { s, host } = bossBout(199, 11);
  const rig = rehearseClimax(t, s, 290);
  rig.draw();
  const chef = rig.cast.headliner(host.uid);
  if (!chef) assert.fail('missing chef at the table');
  const table = findPerformer(chef, 'egg table');
  const exits: string[] = [];
  let visible = 0;
  for (let frame = 0; frame < 380 && s.phase === 'boss'; frame++) {
    for (let tick = 0; tick < 10 && s.phase === 'boss'; tick++) {
      const keys: FuryAction[] = [];
      perfectBot(s, (key) => keys.push(key));
      const events = playButtons(s, ...keys);
      for (const ev of events)
        if (ev.type === 'kill' && ev.kind === 'boss') exits.push(ev.actor);
      rig.dispatch(events);
    }
    rig.draw();
    if (!table.destroyed && table.visible) {
      assert.ok(exits.includes('chef'));
      assert.ok(table.parent?.visible);
      visible++;
    }
  }
  for (let frame = 0; frame < 20; frame++) {
    rig.advance(10);
    if (!table.destroyed && table.visible && table.parent?.visible) visible++;
  }
  assert.equal(s.phase, 'clear');
  assert.deepEqual(exits, ['codfish', 'chef']);
  assert.equal(s.tally.bosses, 2);
  assert.ok(visible >= 3, 'only ' + visible + ' dinner frames');
  assert.equal(table.destroyed, true);
});
