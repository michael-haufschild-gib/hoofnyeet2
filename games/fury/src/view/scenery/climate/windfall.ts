import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { inkLabel } from '../../controls/keycap';
import { stuntProp } from '../../gear/acts';
import { millPart } from '../sails';
import { ventImpulse } from '../vents/marks';
import { soot } from './boiler';

// The departing board moves in from the right on short screens. When
// the lane sits above 100px it can hang over the centre, leaving the
// gap beside the left stack open instead.
function berth(wing: number, lane: number) {
  if (wing < 300) return 89;
  if (lane < 100) return wing;
  return lane < 140 ? 226 : 165;
}

/** The mill comes out backwards, catches a blade and rights itself before the flag snaps open. */
export class Windfall {
  readonly view = new Container({ label: 'carbon offset' });
  private readonly tower = new Container({ label: 'replacement mill' });
  /** A passing pelican can wind its tow line around the spinning hub. */
  readonly axle = new Container({ label: 'clean power' });
  private readonly banner = new Container({ label: 'greenwashing' });
  private readonly cloth = new Graphics();
  private readonly line = inkLabel('CARBON NEUTRAL', 31);
  private readonly mill;
  private readonly debris;
  private landing = 0;

  constructor(art: FuryArt) {
    this.debris = Array.from({ length: 12 }, (_, i) =>
      i % 3 === 0
        ? stuntProp(art, 'workshop', this.view, 8, 27, 'chain link')
        : soot(art, this.view, 61, i % 2 === 0 ? 0x554562 : 0xd1e86a),
    );
    this.view.addChild(this.tower);
    this.mill = millPart(art, 0, 72, 136);
    this.tower.addChild(this.mill, this.axle, this.banner);
    for (let i = 0; i < 4; i++) {
      const sail = millPart(art, 1, 72, 141);
      sail.scale.set(0.37);
      sail.rotation = i * 0.5 * Math.PI;
      this.axle.addChild(sail);
    }
    stuntProp(art, 'millworks', this.axle, 2, 17, 'hub');
    this.line.label = 'carbon neutral';
    this.line.tint = 0xfffdee;
    this.line.style.align = 'center';
    this.banner.addChild(this.cloth, this.line);
    this.view.visible = false;
  }

  /** In portrait the two roadside signs leave room for a two-line pennant beside the mast. */
  fit(wing: number, lane: number) {
    const landing = berth(wing, lane);
    if (landing === this.landing) return;
    this.landing = landing;
    const narrow = wing < 300 || landing === wing;
    this.mill.scale.set(narrow ? 0.5 : 0.72);
    this.axle.y = narrow ? -40 : -57;
    this.axle.scale.set(narrow ? 0.5 : 1);
    this.printFlag(narrow);
    if (landing === wing) this.banner.y = -72;
  }

  private printFlag(narrow: boolean) {
    this.banner.position.set(narrow ? 18 : 36, narrow ? -30 : -32);
    this.cloth
      .clear()
      .poly(
        narrow
          ? [0, -31, 130, -31, 121, 0, 130, 31, 0, 31]
          : [0, -24, 281, -24, 264, 0, 281, 24, 0, 24],
      )
      .fill(0xcdff69)
      .stroke({ color: 0x252135, width: 5, join: 'round' });
    this.line.text = narrow ? 'CARBON\nNEUTRAL' : 'CARBON NEUTRAL';
    this.line.style.lineHeight = narrow ? 29 : 0;
    this.line.x = narrow ? 61 : 133;
    this.line.scale.set(narrow ? 0.9 : 1);
  }

  /** A capped spray fans in from the two broken chimneys. @hot */
  private burst(time: number, wing: number, tier: number) {
    for (let i = 0; i < this.debris.length; i++) {
      const prop = this.debris[i];
      if (!prop) continue;
      const u = (time - 0.016 * (i % 3)) / (0.54 + 0.064 * (i % 5));
      prop.visible = u >= 0 && u < 1 && (tier < 2 || i < 8);
      if (!prop.visible) continue;
      const sign = i % 2 === 0 ? -1 : 1;
      const x = wing - (43 + ((i * 93) % 256)) * u;
      const y = -118 + 96 * u - (343 + ((i * 79) % 232)) * u * (1 - u);
      prop.position.set(sign * x, y);
      prop.rotation = sign * (i + 7 * u);
      prop.alpha = 1 - ease.smoothstep(4 * u - 3);
    }
  }

  /** Keep the lettering upright and below the result stamp while the propeller freewheels. @hot */
  frame(age: number, wing: number, tier: number) {
    this.view.visible = age >= 0;
    if (!this.view.visible) return;
    this.burst(age, wing, tier);
    const t = ease.linear(age / 0.44);
    const catchBlade = ventImpulse(age, 0.34, 0.44, 0.62);
    this.tower.position.set(
      -wing + (wing - this.landing) * t,
      -98 + 102 * t - 410 * t * (1 - t),
    );
    this.tower.rotation = -2.35 * (1 - ease.outCubic(t)) + 0.13 * catchBlade;
    this.tower.scale.set(0.25 + 0.75 * ease.outCubic(2 * t));
    this.axle.rotation = 8.4 * t + (age - 0.44 * t) * 3.2;
    const open = ease.outCubic((age - 0.33) / 0.17);
    this.banner.visible = open > 0;
    this.banner.scale.x = open;
    this.banner.rotation =
      -0.03 * Math.sin(5.6 * age) - 0.6 * this.tower.rotation;
  }
}
