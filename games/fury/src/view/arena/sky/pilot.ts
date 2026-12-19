import { Container, Graphics, Sprite } from 'pixi.js';
import { POSE_STRIDE } from '../../../../../../packages/rig/src/index';
import type { FuryArt } from '../../art';
import { Player } from '../../players/player';
import { booking } from '../../players/roles';

function axis(name: 'down' | 'beak') {
  const bone = booking('pelican').rig.boneIndex.get(name);
  if (bone === undefined) throw new Error('Missing pelican joint ' + name);
  return bone * POSE_STRIDE;
}

function feather() {
  return new Graphics()
    .moveTo(-7, 5)
    .bezierCurveTo(-6, -8, 8, -2, 11, -7)
    .bezierCurveTo(9, 3, 4, 2, 1, 3)
    .lineTo(4, 4)
    .quadraticCurveTo(-2, 7, -7, 5)
    .fill(0xfffaf2)
    .stroke({ color: 0x49253a, width: 1.15 })
    .moveTo(-10, 8)
    .quadraticCurveTo(-6, 3, 3, 0)
    .stroke({ color: 0x49253a, width: 1.3 });
}

/** The aviator's tow rope follows the moving rump. The bulging eyes ride the beak. */
export class TowPilot {
  readonly view = new Container({ label: 'air freight' });
  readonly rump = new Container({ label: 'tow hitch' });
  private readonly body;
  private readonly stare = new Container({ label: 'bird panic' });
  private readonly head = axis('beak');
  private readonly seat = axis('down');
  private readonly down;
  private turns = 0;

  constructor(art: FuryArt) {
    this.body = new Player('pelican', art);
    this.view.addChild(this.body.view, this.stare, this.rump);
    const eye = art.common('sprites/eye');
    for (const i of [0, 1]) {
      const ball = this.stare.addChild(new Sprite(eye));
      ball.anchor.set(0.5);
      ball.setSize(19 + i * 5, 21 + i * 6);
      ball.position.set(16 * i - 9, -4 + i * 3);
      ball.rotation = i ? -0.16 : 0.32;
    }
    this.down = Array.from({ length: 6 }, () => this.view.addChild(feather()));
  }

  /** Advance on draw time, so holding a pose for a paused game also holds the wings. */
  fly(dt: number, panic: number, shed: number) {
    this.turns += dt * (2.38 + panic * 3.6);
    this.body.flail(this.turns);
    const w = this.body.pose.world;
    const j = this.seat;
    this.rump.position.set(
      (w[j + 4] ?? 0) + 30 * (w[j] ?? 1),
      (w[j + 5] ?? 0) + 30 * (w[j + 1] ?? 0),
    );
    this.stare.visible = panic > 0;
    if (this.stare.visible) this.goggle(panic);
    this.moult(shed);
  }

  private goggle(panic: number) {
    const w = this.body.pose.world;
    const j = this.head;
    const a = w[j] ?? 1,
      b = w[j + 1] ?? 0;
    const dx = -12 - 3 * panic,
      dy = -21 - 3 * panic;
    this.stare.position.set(
      (w[j + 4] ?? 0) + dx * a - dy * b,
      (w[j + 5] ?? 0) + dx * b + dy * a,
    );
    this.stare.rotation = Math.atan2(b, a);
    const size = 0.6 + 0.79 * panic;
    this.stare.scale.set(size, size * (1 + 0.04 * Math.cos(this.turns * 9)));
  }

  private moult(age: number) {
    for (let i = 0; i < this.down.length; i++) {
      const plume = this.down[i];
      if (!plume) continue;
      const t = (age - 0.025 * (i % 3)) / 0.52;
      plume.visible = t >= 0 && t < 1;
      if (!plume.visible) continue;
      const arc = 1 - (1 - t) * (1 - t);
      const dx = arc * (i - 2.5) * 34;
      const dy = -arc * (i % 2 === 0 ? 39 : 67) + 79 * t * t;
      plume.position.set(this.rump.x + dx, this.rump.y + dy);
      plume.scale.set((1 - t * t) * (1 + 0.35 * (i % 3)));
      plume.rotation = i + 6 * t;
    }
  }
}
