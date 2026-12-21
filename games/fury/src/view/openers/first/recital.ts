import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { Cameo, gesture, remnant, stagePin } from './cameo';

/** Jawbreaker turns a bodybuilder into links. One bicep keeps flexing in its gums. */
export function chopShop(rig: Container, art: FuryArt) {
  const jaw = stagePin(rig, 'lower');
  const pig = new Cameo(jaw, art, 'flexPig');
  const { spray } = pig;
  const bite = MARK.jaws.bite;
  for (let i = 0; i < 3; i++) {
    spray.toss(
      art.common('carnage/sausage'),
      'pork link',
      bite + 0.013 * i,
      0.33,
      67,
      -90 - 159 * i,
      -560 + 81 * i,
      475 - 59 * i,
      6 - i * 8,
    );
  }
  spray.toss(
    art.common('sprites/eye'),
    'watchful eye',
    bite,
    0.45,
    48,
    -234,
    -669,
    592,
    7,
  );
  for (let i = 0; i < 6; i++) {
    spray.toss(
      art.common('carnage/droplet'),
      'spray',
      bite + 0.006 * i,
      0.23,
      21 + i * 2,
      -155 + 14 * i,
      -435 + 81 * i,
      214,
      3 + i,
    );
  }
  const arm = remnant(jaw, 'last rep', art.cutout('paddock', 11), 60, -179, -3);
  arm.anchor.set(0.21, 0.78);
  const rest = arm.scale.x;
  return pig.play(
    0.534,
    (p) => {
      const yank = gesture(p, 0.31, bite);
      const crush = gesture(p, 0.427, 0.537);
      pig.pose(
        -194 + 51 * yank,
        -114 + 74 * yank,
        1.12 - 0.51 * crush,
        1.06 - 0.99 * crush,
        0.09 + Math.sin(p * 17) * 0.15,
      );
      spray.update(p, -191, -44);
    },
    (p, seconds) => {
      arm.visible = p >= bite;
      const flex = gesture(p, bite, 0.558) * (1 - gesture(p, 0.662, 0.778));
      const curl = -1.235 + 0.153 * gesture(p, 0.562, 0.662);
      const hang =
        1.61 - 0.46 * Math.cos(seconds * 15) + 0.33 * Math.cos(seconds * 21);
      arm.rotation = hang + (curl - hang) * flex;
      arm.scale.set(rest * (1 + 0.695 * flex));
    },
  );
}

/** One rabbit under a hammer, one out of the pianist's hat. */
export function rabbitSolo(rig: Container, art: FuryArt) {
  const bunny = new Cameo(stagePin(rig, 'keys'), art, 'magicRabbit');
  const singer = stagePin(rig, 'singer');
  const ears = remnant(
    singer,
    'rabbit ears',
    art.cutout('ta-da', 5),
    84,
    -13,
    -16,
  );
  singer.setChildIndex(ears, 0);
  const { spray } = bunny;
  spray.toss(
    art.cutout('ta-da', 6),
    'wand',
    MARK.piano.hammer + 0.006,
    0.36,
    82,
    76,
    -442,
    349,
    9,
  );
  spray.toss(
    art.cutout('ta-da', 4),
    'cape',
    MARK.piano.hammer + 0.027,
    0.32,
    74,
    12,
    -459,
    388,
    -7,
  );
  for (let i = 0; i < 6; i++) {
    const a = i * 1.11;
    spray.toss(
      art.cutout('hotseat', 7),
      'trick',
      MARK.piano.hammer + 0.008 * i,
      0.27,
      54 - 3 * i,
      71 * Math.cos(a),
      100 * Math.sin(a) - 56,
      47,
      i,
    );
  }
  return bunny.play(
    0.573,
    (p) => {
      const key = gesture(p, 0.505, 0.571);
      bunny.pose(
        139 - 17 * key,
        -46 + 35 * key,
        0.98 + 0.32 * key,
        0.99 - 0.93 * key,
        0.12 * Math.sin(23 * p),
      );
      spray.update(p, 122, -21);
    },
    (p, seconds) => {
      ears.visible = p >= 0.56;
      ears.y = -19 - 59 * gesture(p, 0.56, 0.709) + 6 * Math.cos(seconds * 13);
      ears.rotation = -0.23 + 0.12 * Math.sin(8 * seconds);
    },
  );
}

/** The appeal is heard, overruled and worn as a second wig. */
export function smallClaims(rig: Container, art: FuryArt) {
  const appeal = new Cameo(stagePin(rig, 'belly'), art, 'judgeEgg');
  const wig = remnant(
    stagePin(rig, 'wig'),
    'junior wig',
    art.cutout('injunction', 5),
    59,
    -8,
    -53,
  );
  const { spray } = appeal;
  const slam = MARK.officeGoose.slam;
  spray.toss(
    art.cutout('injunction', 6),
    'appeal',
    slam,
    0.39,
    67,
    45,
    -468,
    423,
    -9,
  );
  spray.toss(
    art.cutout('injunction', 4),
    'robe',
    slam,
    0.29,
    68,
    21,
    -248,
    266,
    5,
  );
  spray.toss(
    art.cutout('injunction', 7),
    'ruff',
    slam + 0.04,
    0.29,
    46,
    66,
    -335,
    215,
    -4,
  );
  spray.toss(
    art.cutout('hotseat', 7),
    'order',
    slam - 0.007,
    0.157,
    115,
    7,
    -52,
    45,
    -1,
  );
  return appeal.play(
    0.573,
    (p) => {
      const flatten = gesture(p, 0.507, 0.571);
      appeal.pose(
        116 - 9 * flatten,
        44 + 28 * flatten,
        1 + 0.38 * flatten,
        1.1 - 1.03 * flatten,
        -0.16 + 0.08 * Math.sin(26 * p),
      );
      spray.update(p, 116, 54);
    },
    (p, seconds) => {
      const fall = 1 - gesture(p, slam, 0.77);
      wig.visible = p >= slam;
      appeal.loft(wig, 1 - fall, 110, 39, -8, -53, 149);
      wig.rotation = fall * 8 + 0.2 * Math.sin(seconds * 16);
    },
  );
}
