import { Container } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryCues } from '../../audio/player';
import { stuntProp } from '../gear/acts';
import { stagePin } from '../openers/first/cameo';
import type { Show } from '../show';
import type { Layout } from '../stage';

type Table = Pick<Show, 'art' | 'extras'> & {
  cues: Pick<FuryCues, 'play'>;
  stage: { layout: Pick<Layout, 'span'> };
};
const FLIGHT = 0.146;
const BELCH = 0.211;
const DURATION = 0.82;

/** The same rigid plate spins off the shoe, leaves the floret behind and skips over the hat. */
function ricochet(
  layer: Container,
  plate: Container,
  boss: Container,
  side: Side,
) {
  const beak = stagePin(boss, 'squawk');
  const floret = stagePin(plate, 'floret');
  const bite = { x: 0, y: 0 };
  const { x, y, rotation } = plate;
  const turn = side * Math.PI * 0.5 - rotation;
  const spin = Math.atan2(Math.sin(turn), Math.cos(turn)) + side * Math.PI * 2;
  const height = floret.scale.y;
  return (age: number) => {
    if (!beak.destroyed && age <= BELCH) {
      bite.x = -26;
      bite.y = -52;
      layer.toLocal(bite, beak, bite);
    }
    const t = ease.linear(age / FLIGHT);
    const gulp = ease.smoothstep((age - FLIGHT) / (BELCH - FLIGHT));
    const skip = ease.linear((age - BELCH) / 0.49);
    floret.scale.y = height * (1 - gulp);
    floret.visible = gulp < 1;
    plate.rotation = rotation + spin * t - side * skip * 13;
    plate.x =
      x + (bite.x - x - side * (17 - 10 * gulp)) * t + side * 162 * skip;
    plate.y =
      y + (bite.y - y) * t - 151 * t * (1 - t) - skip * (371 - 418 * skip);
    plate.alpha = ease.linear((1 - skip) * 4);
  };
}

/** A pressure wave clears the gravy boat before the crown mushrooms out of the stalk. */
function steam(show: Table, layer: Container, boss: Container, side: Side) {
  const rump = stagePin(boss, 'breast');
  const vent = { x: 0, y: 0 };
  const ring = stuntProp(show.art, 'bonebroth', layer, 11, 112, 'brass ring');
  const cap = stuntProp(
    show.art,
    'bonebroth',
    layer,
    10,
    175 * Math.abs(boss.scale.y),
    'broccoli cloud',
  );
  cap.anchor.set(0.5, 0.91);
  const radius = ring.scale.x;
  const size = cap.scale.x;
  let sounded = false;
  return (age: number) => {
    if (!rump.destroyed && age < BELCH + 0.11) {
      vent.x = 58;
      vent.y = -8;
      layer.toLocal(vent, rump, vent);
    }
    const elapsed = age - BELCH;
    ring.visible = elapsed >= 0 && elapsed < 0.24;
    cap.visible = elapsed >= 0;
    if (elapsed < 0) return;
    if (!sounded) {
      show.cues.play('green-cloud');
      sounded = true;
    }
    const wave = ease.outCubic(elapsed / 0.24);
    ring.position.set(vent.x, vent.y - 16 * wave);
    ring.scale.set(radius * (0.12 + wave), radius * (0.24 + wave * 0.3));
    ring.alpha = ease.linear(1 - elapsed / 0.24);
    const rise = elapsed / (DURATION - BELCH);
    const sprout = ease.outCubic(elapsed / 0.17);
    const crown = ease.outCubic((elapsed - 0.048) / 0.16);
    const edge = Math.max(0, side * vent.x + 52 - show.stage.layout.span);
    cap.x = vent.x - side * (edge * crown + 4 * rise);
    cap.y = vent.y - 60 * rise;
    cap.scale.set(
      size * (0.19 * sprout + 0.81 * crown),
      size * sprout * (1.24 - 0.24 * crown),
    );
    cap.rotation = -side * (0.03 + 0.075 * Math.sin(rise * 8));
    cap.alpha = ease.linear((1 - rise) * 3.7);
  };
}

/** The returning dish inherits the held shot's transform, even on the killing counter. */
export function returnSupper(
  show: Table,
  plate: Container,
  boss: Container,
  side: Side,
) {
  const layer = new Container({ label: 'return to sender' });
  layer.addChild(plate);
  layer.once('destroyed', () => plate.destroy());
  const serve = ricochet(layer, plate, boss, side);
  const puff = steam(show, layer, boss, side);
  show.extras.play(DURATION, layer, (k) => {
    const age = k * DURATION;
    serve(age);
    puff(age);
  });
}
