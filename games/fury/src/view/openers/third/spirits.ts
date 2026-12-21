import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { Cameo, gesture, remnant, stagePin } from '../first/cameo';
import { midnightProp, midnightSpray } from './spray';

/** The heat lamp presses a goose into the tread. An orange foot sticks to the hot bulb. */
export function cookedGoose(rig: Container, art: FuryArt) {
  const bulb = stagePin(rig, 'chick');
  const goose = new Cameo(stagePin(rig, 'iron'), art, 'goose');
  const { spray, layer } = goose;
  const flame = art.cutout('hotseat', 6);
  const fire = [-1, 0, 1].map((side) => {
    const lick = remnant(layer, 'broiler', flame, 100, -101 + side * 29, 63);
    lick.anchor.y = 0.91;
    return lick;
  });
  const pad = remnant(
    bulb,
    'stuck web',
    art.cutout('paddock', 6),
    51,
    -18,
    109,
  );
  pad.anchor.set(0.46, 0.23);
  const ash = midnightProp(art, 'ray');
  spray.toss(
    ash,
    'charred feather',
    MARK.ray.feather,
    0.377,
    82,
    -52,
    -597,
    447,
    -5,
  );
  spray.toss(
    art.common('sprites/bone'),
    'goose bone',
    0.525,
    0.305,
    62,
    155,
    -409,
    369,
    7,
  );
  spray.toss(
    art.cutout('paddock', 7),
    'roast wing',
    0.539,
    0.321,
    45,
    -85,
    -368,
    341,
    -5,
  );
  midnightSpray(spray, art, MARK.ray.feather, -1.99, 204);
  return goose.play(
    0.572,
    (p) => {
      const duck = gesture(p, 0.41, 0.511);
      const flat = gesture(p, 0.522, 0.575);
      goose.pose(
        -102 + 5 * duck,
        16 + 22 * duck + 4 * flat,
        0.97 + 0.2 * duck - 1.13 * flat,
        1.01 - 0.58 * duck - 0.4 * flat,
        0.085 * Math.sin(28 * p) - 0.14 * duck,
      );
      for (let i = 0; i < fire.length; i++) {
        const lick = fire[i];
        if (!lick) continue;
        const flare =
          gesture(p, 0.48 + 0.009 * i, 0.586) -
          gesture(p, 0.603, 0.758 + 0.02 * i);
        lick.visible = flare > 0;
        lick.setSize(54 * flare, (117 - 23 * Math.abs(i - 1)) * flare);
        lick.rotation = 0.39 * (i - 1) + 0.09 * Math.sin(p * 23 + i);
      }
      spray.update(p, -103, 41);
    },
    (p, seconds) => {
      pad.visible = p >= 0.519;
      pad.rotation = 0.38 * Math.cos(seconds * 16) + 0.08;
    },
  );
}

/** The bishop strips a ghost of its halo and inhales the screaming soul through the horn. */
export function poachedSoul(rig: Container, art: FuryArt) {
  const hand = stagePin(rig, 'clutch');
  const ghost = new Cameo(stagePin(rig, 'horn'), art, 'ghost');
  const crown = stagePin(ghost.body, 'halo');
  const ring = art.cutout('nightshift', 6);
  const halo = remnant(hand, 'stolen halo', ring, 51, -122, -11);
  const rings = [0, 1, 2].map(() =>
    remnant(ghost.layer, 'suction', ring, 46, -95, -12),
  );
  const { spray } = ghost;
  spray.toss(
    art.cutout('nightshift', 4),
    'shroud',
    MARK.exorcyst.shroud,
    0.302,
    52,
    -73,
    -223,
    302,
    -4,
  );
  spray.toss(
    art.common('sprites/eye'),
    'evil eye',
    0.593,
    0.296,
    40,
    55,
    -277,
    304,
    6,
  );
  const grip = { x: 0, y: 0 };
  return ghost.play(
    0.617,
    (p) => {
      const take = gesture(p, 0.378, MARK.exorcyst.halo);
      const pull = gesture(p, 0.442, 0.614);
      const twist = gesture(p, 0.476, 0.614);
      const catchAt = 1 - gesture(p, MARK.exorcyst.halo, 0.52);
      grip.x = -122;
      grip.y = -11;
      ghost.layer.toLocal(grip, hand, grip);
      const x = -115 + take * (grip.x + 115);
      const y = -60 + take * (grip.y + 60);
      ghost.grip(crown, 0, 0);
      ghost.pose(
        -76 + (x + 76) * catchAt,
        -16 + (-44 + (y + 60) * catchAt) * (1 - twist),
        1.06 - 1.02 * pull,
        1.06 - 1.03 * twist,
        -0.32 + 0.13 * Math.sin(26 * p) + 0.46 * pull,
      );
      crown.renderable = p < MARK.exorcyst.halo;
      for (let i = 0; i < rings.length; i++) {
        const band = rings[i];
        if (!band) continue;
        const suction = gesture(p, 0.391 + i * 0.034, 0.597 + i * 0.035);
        band.visible = suction > 0 && suction < 1;
        band.position.set(-163 + 79 * suction, 6 - 17 * suction);
        band.rotation = 1.71;
        band.setSize((142 - 97 * suction) * Math.sin(suction * Math.PI));
        band.tint = 0x98e8ff;
      }
      spray.update(p, -92, -14);
    },
    (p, seconds) => {
      halo.visible = p >= MARK.exorcyst.halo;
      halo.rotation = 0.44 * Math.sin(seconds * 11) - 0.49;
    },
  );
}
