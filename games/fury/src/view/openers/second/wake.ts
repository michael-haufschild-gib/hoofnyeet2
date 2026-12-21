import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import { type Container, Graphics } from 'pixi.js';
import type { FuryArt } from '../../art';
import { headlinerPath } from '../../players/program';
import { Debris } from '../debris';
import {
  MatineeVictim,
  matineeJoint,
  matineePhase as cue,
  matineeProp as prop,
} from './victim';

/** The mitt pins a squealing bodybuilder to the coals. Only the ribs get a second flip. */
export function pulledPork(rig: Container, art: FuryArt) {
  const grate = new MatineeVictim(rig, 'grill', art, 'flexPig');
  const tongues = [0, 1, 2, 3].map(() => {
    const fire = prop(grate.stage, art.cutout('hotseat', 6), 'grease fire');
    fire.anchor.y = 0.92;
    return fire;
  });
  const ribs = prop(grate.stage, art.cutout('nightshift', 8), 'spare ribs');
  const pilot = prop(
    matineeJoint(rig, 'grill'),
    art.cutout('hotseat', 6),
    'pilot light',
  );
  pilot.position.set(52, -44);
  pilot.anchor.y = 0.88;
  pilot.setSize(36, 46);
  const head = art.cutout('paddock', 9);
  const link = art.common('carnage/sausage');
  const bone = art.common('sprites/bone');
  const fat = grate.debris;
  fat.toss(
    head,
    'bacon face',
    MARK.widow.grill,
    0.33,
    68,
    -78,
    -486,
    413,
    -6.1,
  );
  fat.toss(link, 'frank', 0.517, 0.317, 64, 97, -448, 417, 9);
  fat.toss(bone, 'drumstick', 0.539, 0.27, 48, -50, -283, 325, 9);
  for (let i = 0; i < 5; i++) {
    fat.toss(
      art.common('carnage/droplet'),
      'dripping',
      0.465 + 0.019 * i,
      0.235,
      23,
      -76 + i * 41,
      -261 - i * 37,
      229,
      5,
    );
  }
  return {
    /** @hot */
    update(p: number, seconds: number) {
      pilot.rotation = 0.16 + Math.sin(15.9 * seconds) * 0.29;
      if (!grate.playing(p)) return;
      const slap = cue(p, 0.41, 0.507);
      const wriggle = Math.sin(47 * p);
      grate.struggle(
        p,
        -74 + slap * 29,
        -87 + 50 * slap + 7 * wriggle,
        0.15 + wriggle * 0.16 + 1.3 * slap,
        95 - 40 * slap,
        103 * (1 - slap),
      );
      const flip = cue(p, 0.487, 0.757);
      const up = Math.sin(Math.PI * flip);
      ribs.position.set(-50 + 54 * flip, -48 - up * 105);
      ribs.rotation = 6.28 * flip;
      ribs.setSize(89 * (cue(p, 0.487, 0.531) - cue(p, 0.693, 0.764)));
      for (let i = 0; i < tongues.length; i++) {
        const fire = tongues[i];
        if (!fire) continue;
        const burn =
          cue(p, 0.41 + i * 0.018, 0.526 + i * 0.015) -
          cue(p, 0.563 + i * 0.031, 0.741 + i * 0.027);
        fire.position.set(-78 + i * 31, -33);
        fire.rotation = Math.sin(p * 41 + i) * 0.34;
        fire.setSize(58 * burn, (111 + 37 * Math.sin(p * 31 + i * 3.2)) * burn);
      }
      fat.update(p, -42, -49);
    },
  };
}

// One shape at birth. Aim it from the moving eye instead of retessellating a hose every frame.
function water(layer: Container, x: number, y: number) {
  const jet = new Graphics()
    .moveTo(0, -3)
    .bezierCurveTo(-49, -21, -104, -36, -157, -8)
    .lineTo(-152, 14)
    .bezierCurveTo(-118, -11, -53, -6, 0, 4)
    .closePath()
    .fill(0x3ceaff)
    .stroke({ color: 0x182244, width: 2 })
    .moveTo(-14, -4)
    .bezierCurveTo(-71, -26, -128, -21, -147, -7)
    .stroke({ color: 0xecffff, width: 4 });
  jet.position.set(x, y);
  layer.addChild(jet);
  return jet;
}

/** Funeral hydration. One sob strips the halo and sheet right off a dead horse. */
export function pressureWashed(rig: Container, art: FuryArt) {
  const sob = new MatineeVictim(rig, 'face', art, 'ghost');
  const near = water(sob.stage, 19, -6);
  const far = water(sob.stage, -47, -22);
  const flood = sob.debris;
  flood.toss(
    art.cutout('nightshift', 4),
    'wet sheet',
    MARK.dove.sheet,
    0.29,
    98,
    95,
    -264,
    300,
    4,
  );
  flood.toss(
    art.cutout('nightshift', 7),
    'lost soul',
    0.548,
    0.333,
    87,
    -36,
    -209,
    346,
    -6.7,
  );
  flood.toss(
    art.cutout('nightshift', 6),
    'bent halo',
    0.531,
    0.291,
    48,
    17,
    -322,
    260,
    10,
  );
  for (let i = 0; i < 8; i++) {
    flood.toss(
      art.cutout('nightshift', 3),
      'spray',
      0.459 + 0.019 * i,
      0.234,
      27 - i,
      -39 + i * 18,
      -189 + i * 33,
      157,
      -4,
    );
  }
  return {
    /** @hot */
    update(p: number) {
      if (!sob.playing(p)) return;
      const drench = cue(p, 0.437, 0.559);
      const sway = Math.sin(p * 40);
      const spout = cue(p, 0.395, 0.476) - cue(p, 0.567, 0.674);
      sob.struggle(
        p,
        -99 - drench * 48,
        29 + 6 * sway,
        -0.11 - drench * 0.66,
        119 - 53 * drench,
        110 * (1 - cue(p, 0.519, 0.563)),
      );
      near.scale.set((0.74 + 0.34 * drench) * spout, spout);
      near.rotation = -0.075 + sway * 0.061;
      far.scale.set((0.46 + 0.26 * drench) * spout, 0.7 * spout);
      far.rotation = -0.33 - sway * 0.071;
      flood.update(p, -136, 1);
    },
  };
}

/** The undertaker swallows a horse whole. The tail seals its last will with its skull. */
export function sealedWill(rig: Container, art: FuryArt) {
  const worm = new MatineeVictim(rig, 'head', art, 'skeleton');
  const jaw = art.frame(headlinerPath('rites'), 288, 198, 168, 90);
  const fangs = prop(worm.stage, jaw, 'second jaw');
  fangs.position.set(-31.46, 51.91);
  fangs.setSize(88.08, 47.19);
  const bones = worm.debris;
  bones.toss(
    art.cutout('nightshift', 10),
    'last leg',
    MARK.rites.leg,
    0.299,
    65,
    -79,
    -331,
    492,
    -9,
  );
  bones.toss(
    art.cutout('nightshift', 11),
    'mane',
    0.487,
    0.279,
    55,
    -94,
    -183,
    290,
    5,
  );
  for (let i = 0; i < 5; i++) {
    bones.toss(
      art.common('sprites/bone'),
      'cracked rib',
      0.455 + i * 0.015,
      0.276,
      44 - i * 3,
      53 - 37 * i,
      -251 + 19 * i,
      267 + 18 * i,
      -6,
    );
  }
  const nib = worm.attach(rig, 'tail');
  const skull = prop(nib, art.cutout('nightshift', 9), 'last request');
  const seal = prop(nib, art.actor('waxSeal'), 'hot wax');
  const wax = new Debris(nib);
  wax.toss(
    art.common('carnage/splat'),
    'stamp',
    MARK.rites.stamp,
    0.239,
    84,
    -46,
    -126,
    245,
    -1,
  );
  return {
    /** @hot */
    update(p: number) {
      if (!worm.playing(p)) return;
      const suck = cue(p, 0.277, 0.506);
      const chew = cue(p, 0.412, 0.514);
      worm.struggle(
        p,
        -97 + 66 * suck,
        20 + 8 * Math.sin(p * 32),
        -0.124 + 0.484 * suck,
        99 - 65 * chew,
        99 * (1 - chew),
      );
      const pop = cue(p, 0.455, 0.577);
      const squash = cue(p, 0.567, 0.629);
      skull.position.set(-119 - 11 * pop, -155 + pop * 81);
      skull.rotation = pop * 6.6;
      skull.setSize(69 * (pop - squash), 73 * (pop - squash));
      seal.position.set(-109, -76);
      seal.setSize(87 * (cue(p, 0.565, 0.616) - cue(p, 0.67, 0.766)));
      bones.update(p, -41, 37);
      wax.update(p, -104, -77);
    },
  };
}

/** He uses a top hat as an egg cup. The white lands in his own face. */
export function eggInMourning(rig: Container, art: FuryArt) {
  const pan = new MatineeVictim(rig, 'coffin', art, 'panicEgg');
  const trim = art.frame(headlinerPath('blueSun'), 576, 154, 288, 82);
  const rim = prop(pan.stage, trim, 'casket rim');
  rim.position.set(63.73, 28.51);
  rim.setSize(161, 45.84);
  const shell = pan.debris;
  const chip = art.cutout('boudoir', 7);
  shell.toss(
    chip,
    'cracked shell',
    MARK.blueSun.shell,
    0.319,
    62,
    110,
    -398,
    312,
    7,
  );
  shell.toss(chip, 'shell cap', 0.535, 0.32, 54, -109, -376, 298, -8);
  shell.toss(
    art.cutout('boudoir', 5),
    'poached eye',
    MARK.blueSun.eye,
    0.287,
    47,
    75,
    -503,
    336,
    9,
  );
  for (let i = 0; i < 6; i++) {
    shell.toss(
      art.stunt('corn'),
      'yolk spray',
      0.512 + 0.013 * i,
      0.249,
      30 - i * 2,
      -83 + 32 * i,
      -307 + 27 * i,
      277,
      9,
    );
  }
  return {
    /** @hot */
    update(p: number) {
      if (!pan.playing(p)) return;
      const pressure = cue(p, 0.418, 0.522);
      const rattle = Math.sin(p * 38);
      pan.struggle(
        p,
        75 + 7 * rattle,
        -47 + 45 * pressure,
        0.22 * rattle,
        -93 - pressure * 42,
        103 * (1 - pressure),
      );
      rim.visible = p < 0.54;
      shell.update(p, 78, -15);
    },
  };
}
