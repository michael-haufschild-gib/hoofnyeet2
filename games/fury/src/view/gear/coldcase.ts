import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntProp } from './acts';

type Phase = 'fall' | 'land' | 'wait' | 'fire' | 'leave';

const CELL = 144;

/** A single loose joint would tear the fish in half during the dive.
 * Its tail and dorsal fin inherit the bend at the gills. */
class Mackerel {
  readonly view = new Container({ label: 'mackerel' });
  private readonly spine = new Container({ label: 'gills' });
  private readonly tail: Sprite;
  private readonly fin: Sprite;

  constructor(art: FuryArt) {
    this.spine.x = -25;
    this.view.addChild(this.spine);
    this.tail = stuntProp(art, 'coldcase', this.spine, 6, 39, 'tail');
    this.tail.anchor.set(0.18, 0.5);
    this.tail.scale.x *= -1;
    this.tail.x = -30;
    this.fin = stuntProp(art, 'coldcase', this.spine, 7, 23, 'dorsal');
    this.fin.anchor.set(0.22, 0.74);
    this.fin.scale.x *= -1;
    this.fin.position.set(-9, -7);
    const body = stuntProp(art, 'coldcase', this.spine, 4, 47, 'fillet');
    body.anchor.set(0.8, 0.5);
    const head = stuntProp(art, 'coldcase', this.view, 5, 44, 'fang');
    head.anchor.set(121 / CELL, 73 / CELL);
  }

  /** Keep the upper tooth on the arc through every turn.
   * A close target still gets a rising fish and a visible dive. @hot */
  swim(k: number, x: number, y: number, pony: number, floor: number) {
    this.view.visible = k > 0;
    if (!this.view.visible) return;
    const flex = Math.sin(10 * k);
    const rise =
      (45 + Math.min(20, x * 0.08)) * ease.smoothstep((y + 200) / 130);
    const vault = 4 * k * (1 - k);
    const start = 28;
    const side = Math.max(0, 20 - x * 0.18);
    // Shape the extra height around the pony's actual position on unequal lanes.
    // Both the lift and its slope vanish at each end so the bite still meets the tooth.
    const mid = Math.min(
      0.74,
      Math.max(0.26, (pony - start) / Math.max(1, x - start)),
    );
    const low = floor - 54 + (y + 54) * mid - 4 * mid * (1 - mid) * rise;
    const high = pony > 0 && pony < x ? Math.max(0, 241 + low) : 0;
    const leg = k < mid ? mid : mid - 1;
    const offset = (mid - k) / leg;
    const lift = 1 - offset * offset;
    this.view.position.set(
      start * (1 - k) + x * k + side * vault,
      -54 * (1 - k) + y * k - rise * vault - high * lift * lift,
    );
    const drop =
      y + 54 - 4 * rise * (1 - 2 * k) - (4 * high * lift * offset) / leg;
    this.view.rotation = Math.atan2(drop, Math.max(46, x - start)) + 0.1 * flex;
    this.view.scale.set(0.2 + 0.8 * ease.outQuad(k * 4.6));
    this.spine.rotation = 0.28 * flex - 0.12;
    this.tail.rotation = 0.5 * Math.sin(15 * k - 1);
    this.fin.rotation = -0.2 - 0.42 * Math.sin(10 * k - 0.7);
  }
}

/** A hungry freezer that keeps the fish in sight until it comes loose. */
export class ColdCase {
  readonly view = new Container({ label: 'coldcase', visible: false });
  /** Put this at the same ground point in front of the crowd. A close
   * victim should hide the box but never the fish bearing down on it. */
  readonly shot = new Container({ label: 'fish counter', visible: false });
  private readonly floor = new Graphics().ellipse(0, 0, 44, 8).fill(0x32102a);
  private readonly side = new Container();
  private readonly box = new Container({ label: 'freezer' });
  private readonly siren: Sprite;
  private readonly eyes: Sprite;
  /** The same hinged panel goes flying on a charged delivery. */
  readonly door: Sprite;
  private prince?: Sprite;
  private readonly tray: Sprite;
  private readonly meat: Sprite;
  private readonly cube: Sprite;
  private readonly jaws: Sprite;
  private readonly fish: Mackerel;
  private readonly chips = new Graphics()
    .poly([6, -22, -10, -58, 8, -34])
    .poly([34, -18, 54, -48, 52, -31])
    .poly([42, 13, 65, 17, 80, 35])
    .poly([-18, 18, -52, 29, -33, 13])
    .fill(0xc0ffff)
    .stroke({ color: 0x104183, width: 2.5, join: 'round' });

  constructor(art: FuryArt) {
    const body = stuntProp(art, 'coldcase', this.box, 0, 112, 'icebox');
    body.anchor.set(0.5, 140 / CELL);
    this.siren = stuntProp(art, 'coldcase', this.box, 3, 45, 'alarm');
    this.siren.anchor.set(0.5, 0.74);
    this.siren.position.set(-7, -100);
    this.jaws = stuntProp(art, 'coldcase', this.box, 11, 58, 'tongue');
    this.jaws.scale.x *= -1;
    this.cube = stuntProp(art, 'coldcase', this.box, 8, 48, 'frozen');
    this.meat = stuntProp(art, 'coldcase', this.box, 9, 24, 'sweetheart');
    this.tray = stuntProp(art, 'coldcase', this.box, 10, 52, 'crisper');
    this.door = stuntProp(art, 'coldcase', this.box, 1, 78, 'door');
    this.door.anchor.set(0.92, 0.5);
    this.door.position.set(39, -51);
    this.eyes = stuntProp(art, 'coldcase', this.box, 2, 60, 'glare');
    this.fish = new Mackerel(art);
    this.chips.position.set(18, -55);
    this.side.addChild(this.box);
    this.shot.addChild(this.chips, this.fish.view);
    this.view.addChild(this.floor, this.side);
  }

  /** A full egg tray pushes the door ajar before the fridge hits the ground. */
  stock(art: FuryArt, loaded: boolean) {
    this.door.visible = true;
    if (this.door.parent !== this.box) {
      this.box.addChildAt(this.door, this.box.getChildIndex(this.eyes));
      this.door.anchor.set(0.92, 0.5);
      this.door.position.set(39, -51);
      this.door.rotation = 0;
      this.door.scale.y = 78 / CELL;
    }
    if (loaded && !this.prince) {
      this.prince = stuntProp(art, 'sidecar', this.box, 5, 43, 'egg prince');
      this.prince.anchor.set(0.39, 0.81);
      this.box.setChildIndex(this.prince, this.box.getChildIndex(this.tray));
    }
    if (this.prince) this.prince.visible = loaded;
    this.meat.visible = !loaded;
  }

  /** The last small passenger ducks behind the lip of the crisper on every recoil. @hot */
  private ride(phase: Phase, k: number) {
    const prince = this.prince;
    if (!prince?.visible) return;
    const recoil =
      phase === 'wait' ? Math.sin(k * 10) * 0.12 : Math.sin(k * Math.PI);
    const pop = phase === 'land' ? Math.sin(7.8 * k) * (1 - k) : 0;
    prince.position.set(
      this.tray.x - 1,
      this.tray.y - 10 - 11 * pop + 2 * recoil,
    );
    prince.scale.set(
      (43 / CELL) * (1 + 0.23 * recoil),
      (43 / CELL) * (1 - 0.21 * recoil + 0.42 * pop),
    );
    prince.rotation = this.tray.rotation - 0.18 * recoil + 0.4 * pop;
  }

  /** Feet pivot on their outside corners and the roof alarm lags behind the box. @hot */
  private brace(lift: number, lean: number, rattle: number) {
    this.box.rotation = lean;
    this.box.y = -Math.max(lift, 29 * Math.abs(lean));
    this.siren.rotation = rattle;
    this.floor.alpha = 0.28 * ease.linear(1 - lift / 500);
    this.floor.scale.set(1 - 0.6 * ease.linear(lift / 320));
  }

  /** Foreshorten the door about its painted hinge until it passes edge-on. @hot */
  private open(amount: number, toss: number, slide: number) {
    if (this.door.parent === this.box) {
      const angle = amount * 1.74;
      this.door.scale.x = (77 / CELL) * Math.cos(angle);
      this.door.skew.y = 0.16 * Math.sin(angle);
    }
    this.tray.position.set(8 + slide * 17, -26 + 7 * slide);
    this.tray.rotation = 0.11 * slide;
    this.meat.position.set(4 - 18 * slide, -28 - 38 * toss);
    this.meat.rotation = -0.28 - 4.5 * toss;
    this.cube.position.set(11 + 6 * slide, -52 - 6 * toss);
    this.cube.rotation = 0.26 * toss - 0.12 * slide;
  }

  /** The brows cling to the casing even while the loose contents leave the shelf. @hot */
  private squint(look: number, blink: number) {
    this.eyes.position.set(10 + look * 6, -88 + 4 * blink);
    this.eyes.rotation = 0.08 * look;
    this.eyes.scale.y = (60 / CELL) * (1 - blink * 0.7);
  }

  /** Brake in sight, then dive the last two hundred units hard enough to jar the door. @hot */
  private fall(k: number) {
    const wind = Math.sin(10 * k) * (1 - k);
    const before = ease.inQuad(1 - 2 * k);
    const drop = ease.inQuad(2 * k - 1);
    this.brace(200 + 560 * before - 200 * drop, 0.32 * wind, -0.5 * wind);
    const peek = this.prince?.visible
      ? ease.smoothstep((k - 0.22) * 3.8) *
        (1 - ease.smoothstep((k - 0.73) * 3.8))
      : 0;
    this.open(0.72 * peek, 0, 0.56 * peek);
    this.squint(wind, 0.28 + 0.72 * drop);
  }

  /** The trussed heart cartwheels out of the eye drawer and lands back in it. @hot */
  private land(k: number) {
    const thump = 4 * k * (1 - k);
    const rebound = Math.sin(9 * k) * (1 - k);
    const spill = ease.linear((k - 0.14) / 0.86);
    this.brace(7 * thump, 0.18 * rebound, -0.65 * rebound);
    this.open(
      ease.outBack(k * 1.5),
      4 * spill * (1 - spill),
      0.55 * ease.outBack(k * 2),
    );
    this.squint(thump, 1 - ease.outQuad(k * 2));
  }

  /** A double stomp, then one blink while dinner fights its way out. @hot */
  private wait(age: number) {
    const cycle = age % 1.43;
    const stomp = Math.sin(Math.PI * ease.linear(cycle / 0.43));
    const lean = 2 * stomp * Math.cos(Math.PI * ease.linear(cycle / 0.43));
    const knock = Math.sin(age * 11);
    const blink = ease.smoothstep(1 - Math.abs(cycle - 1.11) * 13);
    this.brace(8 * stomp * stomp, 0.1 * lean, -0.3 * lean + 0.08 * knock);
    this.open(1 + 0.05 * knock, 0.14 * stomp, 0.55 + 0.2 * knock);
    this.cube.x += 3 * knock;
    this.cube.rotation += 0.23 * Math.sin(age * 16);
    this.squint(Math.sin(age * 4.4), blink);
  }

  /** Open wide enough to spit the ice out whole, then cock another cube. @hot */
  private fire(k: number) {
    const recoil = ease.linear((k - 0.08) / 0.92);
    const kick = Math.sin(Math.PI * ease.outQuad(recoil));
    const burst = ease.linear((k - 0.08) * 1.5);
    this.brace(10 * kick, -0.22 * kick, 0.56 * kick);
    this.open(1 + 0.18 * kick, 0.42 * kick, 0.55 + 0.65 * kick);
    this.squint(kick, 0.86 * kick);
    this.jaws.position.set(10 + 14 * kick, -52 + 3 * kick);
    this.jaws.rotation = -0.26 * kick;
    this.cube.visible = k < 0.1 || (k > 0.78 && !this.prince?.visible);
    if (k > 0.78) this.cube.y += 22 * (1 - ease.outQuad((k - 0.78) / 0.22));
    this.chips.visible = burst > 0 && burst < 1;
    this.chips.scale.set(ease.outQuad(burst));
    this.chips.alpha = 1 - burst;
    this.chips.rotation = 0.34 * burst;
  }

  /** Latch before takeoff so the groceries stay with the box. @hot */
  private leave(k: number) {
    const latch = ease.inOutQuad(k * 3.6);
    const launch = ease.inQuad((k - 0.24) / 0.76);
    this.brace(760 * launch, -0.38 * launch, -0.3 * Math.sin(10 * k));
    this.open(1 - latch, 0, 0.55 * (1 - latch));
    this.squint(-latch, 0.88 * latch);
  }

  /** Ground the view at the drop. Pass progress in [0,1], or seconds while waiting.
   * dx and dy locate the victim from that origin. The sign of dx sets facing. @hot */
  pose(
    phase: Phase,
    k: number,
    dx: number,
    dy: number,
    facing = dx < 0 ? -1 : 1,
  ) {
    this.view.visible = phase !== 'leave' || k < 1;
    this.shot.visible = phase === 'fire' && k >= 0.08;
    this.side.scale.x = facing;
    this.shot.scale.x = this.side.scale.x;
    // Toggling the active sprites twice would dirty Pixi's tree on every shot frame.
    if (phase !== 'fire') {
      this.cube.visible = !this.prince?.visible;
      this.chips.visible = false;
    }
    this.jaws.visible = phase === 'fire' && k >= 0.1 && k < 0.9;
    this[phase](k);
    this.ride(phase, k);
    const fired = phase === 'fire' ? ease.linear((k - 0.1) / 0.9) : 0;
    this.fish.swim(fired, dx * facing, dy, -this.view.x * facing, this.view.y);
  }
}
