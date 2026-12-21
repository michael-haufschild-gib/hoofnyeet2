import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { Cameo, gesture, remnant, stagePin } from '../first/cameo';
import { midnightSpray } from './spray';

/** The cherry is a lit fuse. The Sphincter palms the whole pie into his hole. */
export function cherryBomb(rig: Container, art: FuryArt) {
  const hand = stagePin(rig, 'sling');
  const ring = stagePin(rig, 'ring');
  const pie = new Cameo(ring, art, 'cake');
  const { layer, spray } = pie;
  const cherry = stagePin(pie.body, 'cherry');
  const spark = remnant(
    cherry,
    'burning stem',
    art.cutout('hotseat', 6),
    43,
    21,
    -22,
  );
  spark.anchor.set(0.47, 0.84);
  spark.visible = true;
  const wick = remnant(ring, 'wick', art.cutout('hotseat', 5), 43, 6, 11);
  const flame = remnant(
    layer,
    'backdraft',
    art.cutout('hotseat', 6),
    126,
    0,
    0,
  );
  const tip = { x: 0, y: 0 };
  const fruit = art.cutout('boudoir', 10);
  const tin = art.cutout('boudoir', 8);
  const cream = art.cutout('boudoir', 9);
  spray.toss(
    fruit,
    'cherry',
    MARK.sphincter.cherry,
    0.346,
    51,
    -97,
    -364,
    393,
    -6,
  );
  spray.toss(tin, 'empty tin', 0.542, 0.342, 76, 69, -278, 338, 9);
  for (let i = 0; i < 4; i++) {
    spray.toss(
      cream,
      'cream',
      0.55 + i * 0.014,
      0.295,
      37,
      -168 + i * 84,
      -177 - i * 34,
      246,
      -6 + i * 5,
    );
  }
  midnightSpray(spray, art, 0.54, -2.24, 148);
  return pie.play(
    0.553,
    (p) => {
      const stuff = gesture(p, 0.401, 0.527);
      const crush = gesture(p, 0.468, 0.56);
      tip.x = -136;
      tip.y = -41;
      layer.toLocal(tip, hand, tip);
      spark.rotation = 0.33 * Math.sin(40 * p);
      pie.pose(
        tip.x * (1 - stuff),
        tip.y * (1 - stuff),
        1.03 - 0.99 * crush,
        1.06 - 1.03 * crush,
        -0.18 + stuff * 2.3,
      );
      const blast = gesture(p, 0.526, 0.609) - gesture(p, 0.627, 0.781);
      flame.visible = blast > 0;
      flame.rotation = 0.14 * Math.sin(34 * p);
      flame.y = -34 * blast;
      flame.setSize(112 * blast, 172 * blast);
      spray.update(p, 0, 0);
    },
    (p, seconds) => {
      wick.visible = p >= 0.595;
      wick.rotation = 2.86 + 0.29 * Math.sin(15 * seconds);
    },
  );
}

/** Brenda signs the farm deed with a freshly plucked heart. The seal is still kicking. */
export function bloodMoney(rig: Container, art: FuryArt) {
  const wing = stagePin(rig, 'fling');
  const deed = stagePin(rig, 'deed');
  const lamb = new Cameo(wing, art, 'sheep');
  wing.setChildIndex(lamb.layer, 0);
  const { spray } = lamb;
  const hoof = art.cutout('paddock', 2);
  const eye = art.common('sprites/eye');
  const mark = remnant(
    deed,
    'signed in blood',
    art.common('carnage/splat'),
    74,
    -2,
    23,
  );
  const heart = remnant(
    deed,
    'wax seal',
    art.common('carnage/heart'),
    51,
    -2,
    23,
  );
  spray.toss(hoof, 'last leg', MARK.brenda.leg, 0.328, 52, -68, -329, 437, 9);
  spray.toss(eye, 'witness', 0.526, 0.39, 41, 47, -539, 413, -6);
  for (let i = 0; i < 3; i++) {
    spray.toss(
      art.cutout('paddock', 0),
      'torn fleece',
      0.528 + 0.031 * i,
      0.28,
      46,
      -76 + 65 * i,
      -366 + i * 101,
      333,
      7 - i * 6,
    );
  }
  midnightSpray(spray, art, MARK.brenda.leg, -2.05, 192);
  return lamb.play(
    0.612,
    (p) => {
      const clench = gesture(p, 0.422, 0.532);
      const peck = gesture(p, 0.485, 0.615);
      lamb.pose(
        -145 - 9 * clench,
        -37 + 6 * clench,
        1.1 + 0.22 * clench - 1.28 * peck,
        1.14 - 1.12 * peck,
        0.16 * Math.sin(34 * p) - 0.15 * clench,
      );
      spray.update(p, -159, -36);
    },
    (p, seconds) => {
      const stamp = gesture(p, 0.516, MARK.brenda.stamp);
      heart.visible = p >= 0.516;
      lamb.loft(heart, stamp, -159, -36, -2, 23, 97);
      heart.rotation = 6.32 * stamp + 0.2 * Math.sin(20 * seconds);
      mark.visible = p >= 0.695;
      mark.setSize(78 * gesture(p, 0.691, 0.745));
    },
  );
}
