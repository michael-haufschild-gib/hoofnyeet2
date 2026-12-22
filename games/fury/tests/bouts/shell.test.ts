import assert from 'node:assert/strict';
import test from 'node:test';
import { FuryArt } from '../../src/view/art';
import type { CastingOffice } from '../../src/view/openers/bout/company';
import { ShellArm } from '../../src/view/openers/bout/shell';

type Plate = ShellArm['view'] & { context: CastingOffice['shade'] };

function painted(part: ShellArm['view'] | null): part is Plate {
  return (
    part !== null &&
    'renderPipeId' in part &&
    part.renderPipeId === 'graphics' &&
    'context' in part
  );
}

function paintAt(plate: Plate, x: number, y: number) {
  const colours: number[] = [];
  for (const mark of plate.context.instructions) {
    if (mark.action !== 'fill') continue;
    const parts = mark.data.path.shapePath.shapePrimitives;
    if (parts.some(({ shape }) => shape.contains(x, y)))
      colours.push(mark.data.style.color);
  }
  return colours;
}

void test('the folding claw reuses one painted shell with an unbroken red gleam and a gold pivot', (t) => {
  const art = new FuryArt();
  const texture = art.headliner('lobster')[4];
  if (!texture) assert.fail('No lobster pincer');
  const claw = new ShellArm('right hook', texture);
  t.after(() => {
    claw.view.destroy({ children: true, context: true });
    art.dispose();
  });
  const arm = claw.view.getChildByLabel('upper cut');
  const wrist = claw.view.getChildByLabel('shin');
  if (!painted(arm) || !painted(wrist))
    assert.fail('Both links need a painted shell');
  const plate = arm.context;
  for (const fold of [-0.64, 0.86, 1.55]) {
    claw.pose(18, -60, 156, -104, -0.16, fold);
    assert.equal(wrist.context, plate);
    assert.equal(arm.context, plate);
    assert.deepEqual(paintAt(wrist, 9, -8), [0xa81124, 0xff3821, 0xffae76]);
    assert.deepEqual(paintAt(arm, 64, 0), [0xa81124, 0xffbd16]);
    const pivot = claw.view.toLocal({ x: 64, y: 0 }, arm);
    assert.ok(Math.hypot(pivot.x - wrist.x, pivot.y - wrist.y) < 0.001);
  }
});
