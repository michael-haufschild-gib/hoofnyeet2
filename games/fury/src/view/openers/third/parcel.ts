import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { costumePath } from '../../players/program';
import { Cameo, gesture, remnant, stagePin } from '../first/cameo';
import { midnightProp, midnightSpray } from './spray';

/** A struggling cockerel goes into the capsule. His hat goes on the magpie. */
export function consolationPrize(rig: Container, art: FuryArt) {
  const grip = stagePin(rig, 'grip');
  const head = stagePin(rig, 'magpie');
  const chute = stagePin(rig, 'chute');
  const hen = new Cameo(grip, art, 'rooster');
  grip.setChildIndex(hen.layer, 0);
  const { spray } = hen;
  const chuteTip = { x: 0, y: 0 };
  const hat = remnant(
    head,
    'toque prize',
    art.frame(costumePath('hotseat'), 144, 0, 144, 59),
    67,
    0,
    -96,
  );
  const leg = art.cutout('hotseat', 2);
  spray.toss(leg, 'loose talon', MARK.claw.talon, 0.31, 50, -31, -315, 382, -8);
  spray.toss(
    art.cutout('hotseat', 3),
    'bare wrist',
    0.551,
    0.32,
    43,
    134,
    -367,
    396,
    9,
  );
  midnightSpray(spray, art, MARK.claw.talon, -1.38, 143);
  return hen.play(
    0.685,
    (p) => {
      const crush = gesture(p, 0.493, 0.56);
      const drop = gesture(p, 0.522, 0.615);
      const down = gesture(p, 0.59, 0.69);
      const shake = Math.sin(p * 46);
      chuteTip.x = -101;
      chuteTip.y = 51;
      hen.layer.toLocal(chuteTip, chute, chuteTip);
      const x = -78 + shake * 3;
      const y = 20 + shake * 4;
      hen.pose(
        x + (chuteTip.x - x) * drop,
        y + (chuteTip.y - y) * drop,
        -0.98 - 0.12 * crush + 1.06 * down,
        1.07 - 0.61 * crush - 0.43 * down,
        0.21 * shake - 0.57 * crush + drop * 3.2,
      );
      spray.update(p, -78, 19);
    },
    (p, seconds) => {
      const spin = gesture(p, MARK.claw.talon, 0.767);
      hat.visible = p > MARK.claw.talon;
      hen.loft(hat, spin, -77, -4, -6, -102, 99);
      hat.rotation = -5.9 * spin + 0.17 * Math.sin(seconds * 13);
    },
  );
}

/** The courier becomes a letter under the stamp. The parcel takes the express route. */
export function postageDue(rig: Container, art: FuryArt) {
  const stamp = stagePin(rig, 'stamp');
  const stork = new Cameo(stagePin(rig, 'uniform'), art, 'stork');
  const wing = remnant(
    stamp,
    'registered wing',
    art.cutout('nightshift', 2),
    55,
    -125,
    31,
  );
  wing.anchor.set(0.76, 0.77);
  const letter = remnant(
    stork.layer,
    'love letter',
    midnightProp(art, 'postmaster'),
    108,
    -135,
    52,
  );
  const { spray } = stork;
  spray.toss(
    art.cutout('nightshift', 3),
    'express parcel',
    MARK.postmaster.parcel,
    0.356,
    58,
    -23,
    -595,
    542,
    8,
  );
  spray.toss(
    art.cutout('nightshift', 2),
    'flight cancelled',
    0.51,
    0.34,
    52,
    117,
    -760,
    550,
    -8,
  );
  spray.toss(
    art.common('carnage/heart'),
    'priority organ',
    0.503,
    0.324,
    46,
    -52,
    -476,
    407,
    9,
  );
  midnightSpray(spray, art, MARK.postmaster.parcel, -1.83, 294);
  return stork.play(
    0.552,
    (p) => {
      const press = gesture(p, 0.47, 0.529);
      const fold = gesture(p, 0.53, 0.705);
      const dive = gesture(p, 0.299, 0.465);
      stork.pose(
        -110 - 11 * dive,
        31 + 16 * dive + 7 * press,
        0.95 + 0.43 * press,
        1.01 - 0.86 * press,
        -0.25 + 0.11 * Math.sin(33 * p) + 0.26 * dive,
      );
      spray.update(p, -128, 59);
      letter.visible = p >= 0.517 && p < 0.737;
      letter.position.set(-133 + 25 * fold, 56 - 127 * fold);
      letter.rotation = fold * 5.75;
      letter.setSize(
        112 - 64 * fold,
        74 * gesture(p, 0.484, 0.554) * (1 - gesture(p, 0.65, 0.737)),
      );
    },
    (p, seconds) => {
      wing.visible = p >= 0.503;
      wing.rotation = -0.66 + 0.37 * Math.sin(19 * seconds);
    },
  );
}
