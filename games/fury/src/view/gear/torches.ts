import type { Container } from 'pixi.js';
import { flameGeometry, flameMesh } from '../fx/flame-mesh';

/** Flames on everyone's head, for the levels where everyone is flammable. */
export class Torches {
  private readonly geometry = flameGeometry();
  private readonly lit = new Map<number, ReturnType<typeof flameMesh>>();
  private readonly layer: Container;

  constructor(layer: Container) {
    this.layer = layer;
    layer.once('destroyed', () => {
      for (const flame of this.lit.values()) flame.shader?.destroy();
      this.lit.clear();
      this.geometry.destroy(true);
    });
  }

  private light(uid: number) {
    const flame = flameMesh(this.geometry, uid * 1.7);
    flame.rotation = -Math.PI / 2;
    this.layer.addChild(flame);
    this.lit.set(uid, flame);
    return flame;
  }

  /**
   * Sets an attacker alight, or moves the flame it already has. `x` and `y`
   * are the top of its head in world units, `tall` its height, `lane` its
   * place in the draw order.
   */
  hold(uid: number, x: number, y: number, tall: number, lane: number) {
    const flame = this.lit.get(uid) ?? this.light(uid);
    flame.position.set(x, y);
    flame.scale.set(tall * 0.72, tall * 1.15);
    flame.zIndex = lane - 0.5;
  }

  /** Burns for one frame, and puts out everyone who is not in `alive`. */
  update(time: number, alive: ReadonlySet<number>) {
    for (const [uid, flame] of this.lit) {
      const shader = flame.shader;
      if (alive.has(uid)) {
        if (shader) shader.resources.flame.uniforms.uTime = time;
        continue;
      }
      shader?.destroy();
      flame.destroy();
      this.lit.delete(uid);
    }
  }
}
