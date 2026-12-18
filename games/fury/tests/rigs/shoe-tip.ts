import { POSE_STRIDE, slotAt } from '../../../../packages/rig/src/index';
import { PONY } from '../../src/rigs/pony';
import type { Side } from '../../src/sim/types/types';
import type { PonyView } from '../../src/view/pony-view';

/** Centre of the blunt painted tip, 2.5 world units across the art from its axis. */
export function shoeTip(pony: PonyView, side: Side, trail = false) {
  const across = side === pony.view.scale.x;
  const name = trail
    ? across
      ? 'frontLeg2'
      : 'frontLeg1'
    : across
      ? 'backLeg1'
      : 'backLeg2';
  const { rig, pose } = pony;
  const slot = slotAt(rig, name);
  const picked = rig.attachments[pose.attachment[slot] ?? -1] ?? '';
  const image = PONY.skins.default?.[name]?.[picked];
  if (image?.type !== 'region') throw new Error('Missing shoe at ' + name);
  const off = (rig.slotBone[slot] ?? 0) * POSE_STRIDE;
  const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = pose.world.subarray(
    off,
    off + POSE_STRIDE,
  );
  const length = (0.985 - image.pivot[1]) * image.h;
  return {
    x: pony.view.scale.x * (x + length * a - 2.5 * c),
    y: y + length * b - 2.5 * d,
    width: Math.hypot(c, d),
    stretch: Math.hypot(a, b),
  };
}
