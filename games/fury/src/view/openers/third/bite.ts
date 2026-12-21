import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { headlinerPath } from '../../players/program';
import { Cameo, gesture, remnant, stagePin } from '../first/cameo';
import { midnightSpray } from './spray';

/** Love at first bite. The teeth take the date, the handbag gets the stiletto. */
export function snapOnSmile(rig: Container, art: FuryArt) {
  const jaw = stagePin(rig, 'chin');
  const date = new Cameo(stagePin(rig, 'curlers'), art, 'smooch');
  const satchel = stagePin(rig, 'purse');
  const teeth = headlinerPath('granny');
  const top = remnant(
    date.layer,
    'upper plate',
    art.frame(teeth, 288, 288, 288, 146),
    103,
    -87,
    -41,
  );
  const lower = remnant(
    jaw,
    'lower plate',
    art.frame(teeth, 288, 434, 288, 142),
    98,
    -40,
    0,
  );
  const heel = remnant(
    satchel,
    'bagged shoe',
    art.cutout('boudoir', 3),
    56,
    -79,
    44,
  );
  const { spray } = date;
  const glove = art.cutout('boudoir', 2);
  const heart = art.common('carnage/heart');
  const shoe = art.cutout('boudoir', 3);
  spray.toss(
    glove,
    'last wave',
    MARK.granny.glove,
    0.32,
    51,
    -101,
    -285,
    305,
    8,
  );
  spray.toss(heart, 'heartbreak', 0.513, 0.305, 49, 83, -372, 331, -5);
  spray.toss(shoe, 'lost sole', 0.551, 0.35, 49, -114, -169, 296, -9);
  midnightSpray(spray, art, MARK.granny.glove, -2.76, 159);
  return date.play(
    0.565,
    (p) => {
      const kiss = gesture(p, 0.297, 0.474);
      const bite = gesture(p, 0.445, 0.534);
      const swallow = gesture(p, 0.49, 0.567);
      date.pose(
        -148 + 60 * kiss + 13 * swallow,
        -11 - 0.65 * Math.sin(p * 28) - 8 * bite,
        -1.14 - 0.25 * bite + 1.32 * swallow,
        1.12 - 1.07 * bite,
        -0.14 + 0.16 * Math.sin(32 * p) + 0.32 * kiss,
      );
      const sink = gesture(p, 0.613, 0.718);
      top.visible = p < 0.72;
      top.setSize(103, 52 - 49 * sink);
      top.y = -46 - 13 * sink;
      spray.update(p, -90, -21);
    },
    (p, seconds) => {
      const catchIt = gesture(p, 0.508, 0.691);
      heel.visible = p >= 0.508;
      date.loft(heel, catchIt, -93, -22, -76, 35, 49);
      heel.rotation = -5.7 * catchIt + 0.22 * Math.sin(seconds * 17);
      lower.visible = p < 0.718;
      lower.setSize(98, 49 - 47 * gesture(p, 0.613, 0.718));
    },
  );
}

/** The stork conducts a brass section by cutting a ribcage in half. The skull becomes the clapper. */
export function brassSection(rig: Container, art: FuryArt) {
  const lower = stagePin(rig, 'lower');
  const upper = stagePin(rig, 'upper');
  const skeleton = new Cameo(lower, art, 'skeleton');
  lower.setChildIndex(skeleton.layer, 0);
  const cage = stagePin(skeleton.body, 'cage');
  const skull = remnant(
    stagePin(rig, 'box'),
    'clapper',
    art.cutout('nightshift', 9),
    51,
    3,
    -30,
  );
  const { spray } = skeleton;
  const hook = { x: 0, y: 0 };
  for (let i = 0; i < 4; i++) {
    spray.toss(
      art.cutout('nightshift', 10),
      'shin',
      MARK.forceps.shin + i * 0.012,
      0.31,
      58,
      -76 + i * 68,
      -462 + i * 49,
      399,
      -9 + i * 5,
    );
  }
  spray.toss(
    art.cutout('nightshift', 8),
    'ribs',
    0.515,
    0.35,
    74,
    -41,
    -361,
    451,
    -8,
  );
  spray.toss(
    art.cutout('nightshift', 11),
    'ponytail',
    0.52,
    0.3,
    56,
    112,
    -153,
    332,
    9,
  );
  return skeleton.play(
    0.56,
    (p) => {
      const clamp = gesture(p, 0.439, 0.528);
      const split = gesture(p, 0.493, 0.565);
      hook.x = -79;
      hook.y = -16;
      skeleton.layer.toLocal(hook, upper, hook);
      skeleton.grip(cage, 0, -1);
      skeleton.pose(
        (hook.x - 79) * 0.5 - 7 * (1 - clamp),
        (hook.y - 16) * 0.5,
        1.01 + 0.2 * clamp - 1.14 * split,
        1.07 - 0.79 * clamp - 0.25 * split,
        0.83 - 0.5 * clamp + 0.13 * Math.sin(34 * p),
      );
      spray.update(p, -79, -16);
    },
    (p, seconds) => {
      const toss = gesture(p, 0.502, 0.731);
      skull.visible = p >= 0.502;
      skeleton.loft(skull, toss, -76, -23, 4, -19, 96);
      skull.rotation = 6.2 * toss + 0.38 * Math.sin(15 * seconds);
    },
  );
}
