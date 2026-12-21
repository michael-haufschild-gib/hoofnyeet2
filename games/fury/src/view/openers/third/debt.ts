import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container, Sprite, Texture } from 'pixi.js';
import type { FuryArt } from '../../art';
import { Cameo, gesture, remnant, stagePin } from '../first/cameo';
import { midnightProp, midnightSpray } from './spray';

/** Wind the screaming egg shut by the mouth, pull the lock out of it and spit it back at Buttercup. */
export function lockedOut(rig: Container, art: FuryArt) {
  const key = stagePin(rig, 'key');
  const crow = stagePin(rig, 'crow');
  const egg = new Cameo(key, art, 'panicEgg');
  const mouth = stagePin(egg.body, 'gape');
  key.setChildIndex(egg.layer, 0);
  const cap = remnant(key, 'keyring', art.cutout('boudoir', 7), 58, -96, 33);
  const lock = remnant(
    crow,
    'foreclosure',
    midnightProp(art, 'rent'),
    68,
    -56,
    -22,
  );
  const { spray } = egg;
  spray.toss(
    art.common('carnage/tooth'),
    'milk tooth',
    MARK.rent.tooth,
    0.32,
    37,
    -77,
    -375,
    394,
    -6,
  );
  spray.toss(
    art.common('sprites/eye'),
    'deadbolt',
    0.526,
    0.32,
    45,
    94,
    -349,
    421,
    8,
  );
  midnightSpray(spray, art, MARK.rent.tooth, -2.12, 159);
  return egg.play(
    0.651,
    (p) => {
      const wind = gesture(p, 0.282, 0.44);
      const click = gesture(p, 0.434, MARK.rent.tooth);
      const pop = gesture(p, 0.505, 0.655);
      const roll = gesture(p, 0.483, 0.64);
      egg.grip(mouth, -5, 0);
      egg.pose(
        -118 - 7 * wind + 13 * click,
        31,
        -1.07 + 0.32 * click + 0.68 * pop,
        1.04 + 0.13 * click - 1.12 * pop,
        -0.12 - 0.52 * wind + roll * 4.8 + 0.08 * Math.sin(40 * p),
      );
      spray.update(p, -114, 28);
    },
    (p, seconds) => {
      cap.visible = p >= 0.566;
      cap.rotation = 2.9 + 0.39 * Math.sin(12 * seconds);
      const lift = gesture(p, 0.515, 0.69);
      lock.visible = p > 0.494 && p < 0.84;
      if (!lock.visible) return;
      lock.setSize(
        74 * gesture(p, 0.494, 0.581) * (1 - gesture(p, 0.726, 0.84)),
      );
      lock.rotation = -0.55 * (1 - lift);
      egg.loft(lock, lift, -116, 27, -56, -22, 41);
    },
  );
}

function intake(fan: Sprite, left: Sprite, right: Sprite, p: number) {
  const lift = gesture(p, 0.25, 0.37) * (1 - gesture(p, 0.6, 0.79));
  fan.visible = lift > 0;
  if (fan.visible) fan.setSize(109 * lift, 86 * lift);
  const dust = 1 - gesture(p, 0.64, 0.82);
  left.setSize(54 * dust);
  right.setSize(52 * dust);
}

// The factory chews through the wool. The guest keeps both whiskers.
function fleece(whiskers: Container, tuft: Texture, fan: Sprite | null) {
  const left = remnant(whiskers, 'left floss', tuft, 54, -69, -18);
  const right = remnant(whiskers, 'right floss', tuft, 52, 70, -15);
  left.tint = fan ? 0x62576f : 0xff84ac;
  right.tint = fan ? 0x897d94 : 0xffb5c7;
  return (p: number, seconds: number) => {
    if (fan && p >= 0.82) {
      fan.visible = left.visible = right.visible = false;
      return;
    }
    if (fan) intake(fan, left, right, p);
    left.visible = p >= 0.469;
    right.visible = p >= 0.522;
    left.rotation = 0.5 + 0.18 * Math.sin(seconds * 11);
    right.rotation = -0.31 + 0.22 * Math.sin(seconds * 10);
  };
}

/** The baron twirls a bleating sheep into candyfloss. Its wool winds around both whiskers. */
export function candyFloss(rig: Container, art: FuryArt, smog = false) {
  const whiskers = stagePin(rig, 'toffee');
  const fan = smog
    ? remnant(whiskers, 'exhaust fan', art.cutout('workshop', 4), 105, 0, 0)
    : null;
  const lamb = new Cameo(whiskers, art, 'sheep');
  const { spray } = lamb;
  const tuft = art.cutout('paddock', 0);
  const fluff = fleece(whiskers, tuft, fan);
  for (let i = 0; i < 4; i++) {
    spray.toss(
      tuft,
      'spun wool',
      0.493 + i * 0.019,
      0.273,
      49 - i * 3,
      -114 + i * 69,
      -244 - i * 14,
      280,
      -9 + 5 * i,
    );
  }
  if (!fan) {
    spray.toss(
      art.cutout('paddock', 2),
      'chopstick',
      MARK.sugar.stick,
      0.33,
      48,
      91,
      -339,
      370,
      11,
    );
    spray.toss(
      art.common('carnage/brain'),
      'bonbon',
      0.523,
      0.346,
      44,
      -54,
      -329,
      417,
      -6,
    );
    midnightSpray(spray, art, MARK.sugar.stick, -0.82, 129);
  }
  return lamb.play(
    0.572,
    (p) => {
      const snare = gesture(p, 0.32, 0.46);
      const spin = gesture(p, 0.41, 0.571);
      const squash = gesture(p, 0.477, 0.574);
      lamb.pose(
        -107 + 37 * snare + 61 * spin,
        -23 + 15 * snare - 0.65 * Math.sin(33 * p),
        1.02 + 0.36 * snare - 1.34 * squash,
        1.08 - 1.03 * spin,
        -0.15 + 0.19 * Math.sin(38 * p) + 0.89 * spin,
      );
      spray.update(p, -12, -5);
    },
    fluff,
  );
}
