import { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { Player } from '../../players/player';
import { midwayArc } from '../midway/mechanism';
import type { MidwayWreck } from '../midway/wreck';
import type { RidgeFrame } from '../showground/ridge';
import { ventImpulse } from '../vents/marks';
import { FallenLight } from './chandelier';

const CAUGHT = 0.47;
const LOOSE = 0.61;
const STUCK = 1.06;

class Hook {
  private readonly chain;
  private readonly links;
  constructor(layer: Container, art: FuryArt) {
    this.chain = new Container({ label: 'rigging' });
    layer.addChild(this.chain);
    this.links = Array.from({ length: 7 }, () => {
      const link = stuntProp(
        art,
        'lastbell',
        this.chain,
        6,
        56,
        'hanging iron',
      );
      link.anchor.set(0.5, 0.91);
      return link;
    });
  }
  /** Space the links from the pivot, including the odd truncheon still hanging after the break. @hot */
  hang(x: number, tip: number, roof: number, lean: number) {
    const chain = this.chain;
    chain.position.set(x, tip);
    chain.rotation = lean;
    chain.scale.y = Math.max(1, (tip - roof + 4) / (46 * this.links.length));
    for (let i = 0; i < this.links.length; i++) {
      const link = this.links[i];
      if (!link) continue;
      link.y = -i * 46;
      link.visible = link.y * chain.scale.y >= roof - tip;
    }
  }
}

/** The ram is still conducting from inside the bell. A lost heel takes out the second chain. */
export class CurtainBell {
  readonly actor = 'diva';
  readonly windup = STUCK;
  readonly ridge = new Container({ label: 'cheap seats' });
  private readonly stage;
  private readonly bell;
  private readonly line;
  private readonly hanger;
  private readonly lamp;
  private readonly clapper;
  private readonly foot;

  constructor(stage: RidgeFrame, art: FuryArt) {
    this.stage = stage;
    this.line = new Hook(this.ridge, art);
    this.hanger = new Hook(this.ridge, art);
    this.lamp = new FallenLight(stage, this.ridge, art);
    this.bell = this.ridge.addChild(new Container({ label: 'bell cradle' }));
    this.clapper = new Player('vibrato', art);
    this.clapper.view.label = 'ram clapper';
    this.bell.addChild(this.clapper.view);
    const rim = stuntProp(art, 'lastbell', this.bell, 4, 120, 'great bell');
    rim.anchor.set(101 / 144, 17 / 144);
    rim.rotation = -0.31;
    this.foot = stuntProp(art, 'lastbell', this.ridge, 7, 43, 'rogue heel');
  }

  /** Once the overture is out, send the fixture after the real horns. */
  track(seconds: number, body: Container) {
    this.lamp.release(seconds, body);
  }

  /** Also play the crash if she went down to a single return. */
  finish(seconds: number, body: Container) {
    this.track(seconds, body);
    return this.lamp.curtain(seconds);
  }

  /** The clapper is tucked behind the rim. Both kicks can wind it up on the same frame. @hot */
  private ring(t: number, w: MidwayWreck | null, x: number, y: number) {
    const age = w?.elapsed ?? -2;
    const turn = w?.swing ?? 0;
    const hit = w?.lift ?? 0;
    const crash = ventImpulse(age, CAUGHT - 0.08, CAUGHT + 0.09, CAUGHT + 0.55);
    const rebound = ventImpulse(
      age,
      CAUGHT + 0.38,
      CAUGHT + 0.66,
      CAUGHT + 0.93,
    );
    const load = hit * 0.21 - 0.46 * crash + 0.26 * rebound;
    this.bell.position.set(x, y + crash * 10);
    this.line.hang(x, this.bell.y, this.stage.roof, 0);
    this.bell.rotation = turn * 0.61 + load + 0.119 * Math.sin(t * 2.64);
    const ram = this.clapper.view;
    ram.visible = w !== null;
    if (!ram.visible) return;
    const k = ease.linear(age / CAUGHT);
    const squish = ventImpulse(
      age,
      CAUGHT - 0.05,
      CAUGHT + 0.02,
      CAUGHT + 0.19,
    );
    const flail = Math.sin(age * 8.72);
    const thump = hit * 0.17 + turn * 0.36 + load * 0.51;
    ram.position.set(
      154 * (1 - k) - 4 + 28 * thump + flail * 8,
      95 + (12 - y) * (1 - k) - 38 * midwayArc(k, 1) - 19 * squish,
    );
    ram.rotation = k * Math.PI + thump + flail * 0.18;
    ram.scale.set(0.81 + 0.25 * squish, 0.81 - 0.32 * squish);
    this.clapper.flail(
      t * 1.87 + (w?.left.travel ?? 0) + (w?.right.travel ?? 0),
    );
  }

  /** @hot */
  private knockLoose(
    age: number,
    x: number,
    y: number,
    tip: number,
    lean: number,
    drop: number,
  ) {
    this.foot.visible = age > LOOSE && drop < 0.62;
    if (!this.foot.visible) return;
    const k = ease.linear((age - LOOSE) / (STUCK - LOOSE));
    const arc = midwayArc(k, 1);
    const leap = ease.linear(drop / 0.62);
    this.foot.position.set(
      this.bell.x + (x - this.bell.x) * k + 122 * leap,
      this.bell.y +
        92 +
        (tip - this.bell.y - 92) * k -
        69 * arc -
        47 * midwayArc(leap, 1) +
        leap * (y - tip + 220) * leap,
    );
    this.foot.rotation = 6.28 * k + lean + 0.24 + leap * 8.3;
  }

  /** @hot */
  frame(t: number, w: MidwayWreck | null, seconds: number) {
    const { right, roof } = this.stage;
    const ceiling = Math.max(-127, Math.min(-42, roof * 0.27));
    const age = w?.elapsed ?? -2;
    const drop = this.lamp.age(seconds);
    const shock = ventImpulse(age, 0.97, 1.1, 1.41);
    const sway =
      Math.sin(t * 2.47 - 0.92) * 0.095 - 0.3 * shock - (w?.swing ?? 0) * 0.28;
    const tall = ease.smoothstep((-roof - 126) / 132);
    const hinge = right - 229 - 92 * tall;
    const x = hinge + sway * 27;
    const y = ceiling + 64 + (w?.lift ?? 0) * 4;
    const snip = ease.outCubic(drop / 0.4);
    const tip = y - 49;
    this.hanger.hang(x, tip + (roof - tip - 6) * snip, roof, sway * 0.22);
    this.ring(t, w, right - 115, ceiling);
    this.knockLoose(age, x, y, tip, sway, drop);
    this.lamp.frame(x, y, sway, drop, seconds);
  }
}
