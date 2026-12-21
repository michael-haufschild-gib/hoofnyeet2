import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { Cameo, gesture, remnant, stagePin } from './cameo';

function porcelainWings(cape: Container, art: FuryArt) {
  const wings = [];
  for (const side of [-1, 1]) {
    const wing = remnant(
      cape,
      'porcelain wing',
      art.cutout('chew', 9),
      103,
      0,
      0,
    );
    wing.anchor.set(0.16, 0.421);
    wing.scale.x *= side;
    cape.setChildIndex(wing, 0);
    wings.push(wing);
  }
  return wings;
}

/** The pontiff scrubs the wings off a loo and keeps them. */
export function lastRites(rig: Container, art: FuryArt) {
  const altar = new Cameo(stagePin(rig, 'brush'), art, 'looAngel');
  const wings = porcelainWings(stagePin(rig, 'cape'), art);
  const flush = MARK.appendix.flush;
  const bowl = remnant(
    stagePin(rig, 'bowl'),
    'cistern',
    art.cutout('chew', 8),
    85,
    0,
    0,
  );
  const size = bowl.scale.x;
  const { spray } = altar;
  const plunger = art.cutout('chew', 11);
  spray.toss(plunger, 'holy plunger', flush, 0.29, 84, 37, -321, 463, 8);
  spray.toss(
    art.cutout('chew', 10),
    'confession',
    flush + 0.014,
    0.31,
    69,
    -84,
    -386,
    409,
    -6,
  );
  for (let i = 0; i < 4; i++) {
    spray.toss(
      art.cutout('nightshift', 3),
      'holy water',
      flush + 0.018 * i,
      0.266,
      31,
      54 - 37 * i,
      -307 + 37 * i,
      336,
      i * 6,
    );
  }
  return altar.play(
    flush,
    (p) => {
      const scour = gesture(p, 0.227, flush);
      altar.hook();
      altar.pose(
        72,
        -76,
        1.1 + 0.25 * Math.sin(37 * p),
        1.15 - 0.22 * Math.sin(37 * p),
        -0.89 + 0.31 * Math.sin(36 * p) + scour * 1.12,
      );
      spray.update(p, 98, -86);
      const drain = gesture(p, flush, 0.802);
      bowl.visible = p >= flush && p < 0.802;
      altar.loft(bowl, drain, 121, -91, 4, -7, 99);
      bowl.scale.set(size * (1 - drain));
      bowl.rotation = drain * 14;
    },
    (p, seconds) => {
      const t = gesture(p, flush, 0.774);
      for (const wing of wings) {
        const side = Math.sign(wing.scale.x);
        wing.visible = p >= flush;
        altar.loft(
          wing,
          t,
          112 + side * 23,
          -78,
          43 * side,
          -17,
          158 - side * 61,
        );
        wing.rotation =
          side * (0.74 * Math.sin(17 * seconds) - 0.42 + 4.1 * (1 - t));
      }
    },
  );
}

function windKey(p: number, seconds: number, toss: number, seat: number) {
  const wound = gesture(p, 0.83, 1);
  // Wind inwards. A swing beyond the outside of the key clips the aerial on phones.
  const crank = (Math.sin(seconds * 7.57) - 1) * 0.78;
  return (
    0.085 +
    4.32 * toss +
    seat * ((1 - wound) * 0.18 * Math.sin(seconds * 15) + wound * crank)
  );
}

/** One whack knocks the remote loose. The second gets him stuck in an alarm bell. */
export function snooze(rig: Container, art: FuryArt) {
  const inventor = new Cameo(stagePin(rig, 'bells'), art, 'guinea');
  const { spray } = inventor;
  const remote = stagePin(inventor.body, 'remote');
  const { first, second } = MARK.cuckoo;
  const clock = stagePin(rig, 'clock');
  const key = { x: -56, y: 6 };
  const winder = remnant(rig, 'lost remote', art.cutout('school', 6), 64, 0, 0);
  winder.zIndex = stagePin(rig, 'spare').zIndex + 1;
  rig.sortChildren();
  // Match the sleeve pivot and the flattened arm at the first hammer blow.
  winder.anchor.set(230 / 288, 199 / 288);
  const pixel = winder.scale.x / 64;
  const spark = art.cutout('hotseat', 7);
  spray.toss(spark, 'ring', first, 0.094, 98, 1, -56, 49, -3);
  spray.toss(spark, 'snooze', second, 0.128, 125, 11, -52, 55, 1);
  const head = art.cutout('school', 5);
  spray.toss(head, 'professor', second, 0.335, 82, -51, -523, 492, -6);
  spray.toss(
    art.cutout('school', 7),
    'boot',
    second + 0.015,
    0.345,
    54,
    83,
    -388,
    396,
    7,
  );
  for (let i = 0; i < 3; i++) {
    spray.toss(
      art.cutout('school', 8),
      'cog',
      second + 0.011 * i,
      0.244,
      39 + i * 7,
      62 - i * 49,
      -398 + i * 65,
      465,
      -11 + i * 8,
    );
  }
  return inventor.play(
    0.667,
    (p) => {
      const flatten = gesture(p, 0.448, 0.48) - gesture(p, 0.48, 0.535);
      const rebound = gesture(p, 0.48, 0.551) - gesture(p, 0.551, 0.597);
      const again = gesture(p, 0.568, 0.662);
      remote.renderable = p < first;
      inventor.pose(
        94 - 21 * again,
        -59 + 17 * flatten - 14 * rebound + 28 * again,
        1 + 0.22 * flatten + 0.31 * again,
        1.17 - 0.49 * flatten - 0.99 * again,
        -0.16 + 0.43 * flatten - 0.53 * rebound + 0.16 * again,
      );
      spray.update(p, 88, -46);
    },
    (p, seconds) => {
      winder.visible = p >= first;
      if (!winder.visible) return;
      const side = Math.sign(clock.scale.x);
      const toss = Math.min(1, (p - first) / 0.338);
      // The arm is free of the hammer's recoil until the cuff catches the key.
      if (toss < 1) {
        const arc = 4 * toss * (1 - toss);
        winder.position.set(
          side * (75.5 - 144.5 * toss + 36 * arc),
          -87.5 - 61.5 * toss - 80 * arc,
        );
      } else {
        clock.updateLocalTransform();
        clock.localTransform.apply(key, winder.position);
      }
      const spring = gesture(p, first, 0.553);
      const seat = gesture(p, 0.678, 0.823);
      winder.scale.set(
        side * pixel * (95 - 11 * spring - 20 * seat),
        pixel * (66 + 18 * spring - 20 * seat),
      );
      winder.rotation =
        side * windKey(p, seconds, toss, seat) +
        (toss === 1 ? clock.rotation : 0);
    },
  );
}

/** Pan toss, palm slap, then the fried egg goes straight back into the fire. */
export function shortOrder(rig: Container, art: FuryArt) {
  const cook = stagePin(rig, 'pan');
  const guest = new Cameo(cook, art, 'panicEgg');
  const fried = art.headliner('sun')[5];
  if (!fried) throw new Error('Missing fried egg');
  const yolk = remnant(guest.layer, 'sunny side', fried, 111, 91, -6);
  const height = yolk.scale.y;
  const crack = MARK.sun.crack;
  const { spray } = guest;
  spray.toss(
    art.cutout('boudoir', 7),
    'shell',
    crack,
    0.31,
    87,
    56,
    -327,
    431,
    11,
  );
  spray.toss(
    art.cutout('boudoir', 5),
    'eye',
    crack,
    0.32,
    43,
    83,
    -411,
    475,
    -4,
  );
  spray.toss(
    art.cutout('hotseat', 7),
    'sizzle',
    crack,
    0.139,
    104,
    2,
    -39,
    41,
    4,
  );
  for (let i = 0; i < 3; i++) {
    spray.toss(
      art.cutout('hotseat', 6),
      'flare',
      crack + 0.021 * i,
      0.211,
      67,
      -82 + 63 * i,
      -217 - 49 * i,
      183,
      1 - i,
    );
  }
  return guest.play(0.548, (p) => {
    const flip = gesture(p, 0.271, 0.501);
    const hop = Math.sin(flip * Math.PI);
    const smack = gesture(p, 0.487, 0.543);
    guest.pose(
      87 + 20 * hop,
      -53 - 55 * hop + 44 * smack,
      0.96 + 0.29 * smack,
      1.05 - 0.98 * smack,
      flip * 2 * Math.PI - 0.12,
    );
    const serve = gesture(p, 0.566, 0.857);
    yolk.visible = p >= crack && p < 0.86;
    yolk.position.set(
      91 - 41 * serve,
      -12 - 106 * serve - 47 * Math.sin(serve * Math.PI),
    );
    const shrink = 1 - gesture(serve, 0.6, 1);
    yolk.scale.set(
      height * shrink,
      height * (0.21 + 0.79 * gesture(p, crack, 0.633)) * shrink,
    );
    yolk.rotation = serve * -6.47;
    spray.update(p, 95, -22);
  });
}
