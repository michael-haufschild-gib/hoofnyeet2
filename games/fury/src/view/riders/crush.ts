import { Graphics, type Container } from 'pixi.js';
import { contactDamage } from '../../sim/combat/contact';
import { overtime } from '../../sim/content/realms';
import { fanMail } from '../../sim/types/footwork';
import type { Enemy, FuryState } from '../../sim/types/types';
import type { CastMember } from '../players/member';

function sole() {
  const g = new Graphics();
  g.context.batchMode = 'batch';
  const iron = 0x270e22;
  g.poly([-53, -13, 50, -13, 42, 0, -46, 0]).fill(iron);
  for (const side of [-1, 1]) {
    g.poly([
      21 * side,
      -1,
      34 * side,
      -22,
      42 * side,
      -15,
      62 * side,
      -30,
      52 * side,
      -6,
      45 * side,
      0,
    ])
      .fill(0xff372a)
      .stroke({ color: iron, width: 5, join: 'round' })
      .poly([
        33 * side,
        -6,
        47 * side,
        -7,
        54 * side,
        -18,
        40 * side,
        -10,
        36 * side,
        -14,
      ])
      .fill(0xfff6a3);
  }
  return g;
}

/** The thrown round gets the warning. The boss gets its own on the windup. @hot */
function approaching(e: Enemy, m: CastMember) {
  if (!m.sprite.visible || e.crossed || e.kind === 'vip' || e.kind === 'pinata')
    return false;
  return e.kind !== 'boss' || e.path.type === 'lunge';
}

/** Read the projected radius of a round as it grows away from its muzzle. @hot */
function shoeScale(e: Enemy, m: CastMember) {
  if (e.kind === 'shot') {
    const radius = m.shadow.y - m.at.y - m.y;
    return Math.max(0.72, Math.min(0.9, radius / 40));
  }
  if (e.kind === 'boss')
    return Math.max(1.14, Math.min(1.66, (m.def.h * m.sprite.scale.y) / 108));
  return Math.min(1.25, Math.max(0.78, (m.def.h * e.size) / 106));
}

/** A pair of hot iron teeth follows the loaded foot, behind the wearer and clear of the target ring. */
export class CrushTreads {
  private readonly shoes: Graphics[] = [];
  private count = 0;
  private active = false;
  private mail?: number;

  begin(s: FuryState) {
    this.active =
      (s.phase === 'wave' || s.phase === 'boss') && overtime(s.route, s.stop);
    this.count = 0;
    this.mail = undefined;
  }

  private stamp(layer: Container) {
    const first = this.shoes[0];
    const shoe = first ? new Graphics({ context: first.context }) : sole();
    shoe.label = 'crush tread';
    this.shoes.push(shoe);
    return layer.addChild(shoe);
  }

  /** Return the same damage decision for the helmet, even if the wearer hides its shoes. */
  press(layer: Container, s: FuryState, e: Enemy, m: CastMember, span: number) {
    if (!this.active || !approaching(e, m)) return false;
    if (Math.abs(m.x) > span + 108) return false;
    // Scan the paid moves only once, and only if a threat reaches the camera.
    this.mail ??= fanMail(s);
    if (contactDamage(s, e, this.mail) !== 2) return false;
    const scale = shoeScale(e, m);
    const shoe = this.shoes[this.count++] ?? this.stamp(layer);
    // Tip on the leading tooth. Both dig in as the load hits the flat.
    const pitch = Math.min(0.12, Math.max(0, (Math.abs(m.x) - 138) * 0.001));
    const heel = Math.min(0, m.shadow.y - m.at.y);
    shoe.visible = true;
    shoe.position.set(m.x, heel - scale * (3 + 65 * pitch));
    shoe.scale.set(e.side * scale, scale);
    shoe.rotation = -e.side * pitch;
    shoe.zIndex = m.sprite.zIndex - 0.05;
    shoe.alpha = m.sprite.alpha;
    return true;
  }

  finish() {
    for (let i = this.count; i < this.shoes.length; i++) {
      const shoe = this.shoes[i];
      if (shoe) shoe.visible = false;
    }
  }

  clear() {
    while (this.shoes.length) this.shoes.pop()?.destroy();
    this.count = 0;
  }
}
