import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { headlinerPath } from '../../players/program';
import {
  MatineeVictim,
  matineeJoint,
  matineePhase as cue,
  matineeProp as prop,
} from './victim';

/** The bodybuilder goes in snout first. The crank turns out a string of breakfast links. */
export function organMinced(rig: Container, art: FuryArt) {
  const meat = new MatineeVictim(rig, 'grin', art, 'flexPig');
  const lower = art.frame(headlinerPath('organCart'), 288, 193, 288, 95);
  const teeth = prop(meat.stage, lower, 'bottom teeth');
  teeth.setSize(163, 53.77);
  teeth.position.set(-0.57, 7.08);
  const crank = meat.attach(rig, 'crank');
  const sausage = art.common('carnage/sausage');
  const last = prop(matineeJoint(rig, 'crank'), sausage, 'last link');
  last.position.set(47, -44);
  last.anchor.y = 0.2;
  const links = [0, 1, 2, 3].map(() => prop(crank, sausage, 'chain of pork'));
  const arm = art.cutout('paddock', 11);
  const bone = art.common('sprites/bone');
  const skin = art.common('carnage/skin');
  const spurt = meat.debris;
  spurt.toss(arm, 'bicep', MARK.organCart.mince, 0.31, 56, 109, -395, 352, 7);
  spurt.toss(bone, 'wishbone', 0.521, 0.29, 54, -102, -338, 410, -5);
  spurt.toss(skin, 'pork rind', 0.542, 0.24, 43, 73, -260, 355, 6);
  for (let i = 0; i < 5; i++) {
    spurt.toss(
      art.common('carnage/droplet'),
      'drip',
      0.49 + i * 0.014,
      0.24,
      21 + i,
      125 - i * 58,
      -265 + i * 22,
      288,
      5,
    );
  }
  return {
    /** @hot */
    update(p: number, seconds: number) {
      last.visible = p >= 0.631;
      last.rotation = 0.6 + Math.sin(seconds * 9) * 0.38;
      last.setSize(45 * cue(p, 0.631, 0.768));
      if (!meat.playing(p)) return;
      const gulp = cue(p, 0.275, 0.505);
      const chew = cue(p, 0.421, 0.554);
      const buck = Math.sin(39 * p);
      meat.struggle(
        p,
        80 - gulp * 77,
        -52 + 6 * gulp + buck * 5,
        -0.21 + 0.78 * gulp + 0.2 * buck,
        -105 + 83 * chew,
        96 * (1 - chew),
      );
      teeth.visible = p < 0.56;
      spurt.update(p, 11, -41);
      for (let i = 0; i < links.length; i++) {
        const part = links[i];
        if (!part) continue;
        const u = cue(p, 0.458 + i * 0.033, 0.72 + i * 0.026);
        const roll = 6 * u + 0.5;
        const size = Math.sin(u * Math.PI);
        part.position.set(45 * Math.cos(roll), 39 * Math.sin(roll));
        part.setSize(43 * size, 31 * size);
        part.rotation = roll + 1.6;
      }
    },
  };
}

/** Father Floss screws a live sheep onto the bit and unscrews its teeth. */
export function drillSergeant(rig: Container, art: FuryArt) {
  const drill = new MatineeVictim(rig, 'drill', art, 'sheep');
  const tray = drill.debris;
  const patient = matineeJoint(drill.stage, 'sheep');
  const jaw = patient.getChildByLabel('face', true);
  if (!jaw) throw new Error('Missing dental patient');
  const tooth = art.common('carnage/tooth');
  for (let i = 0; i < 6; i++) {
    tray.toss(
      tooth,
      'spun molar',
      MARK.floss.drill + 0.015 * i,
      0.29,
      36 - i,
      -37 + i * 31,
      -392 + i * 41,
      362,
      i % 2 ? 10 : -9,
    );
    tray.toss(
      art.common('carnage/droplet'),
      'gum',
      0.454 + i * 0.02,
      0.19,
      24,
      35 - i * 13,
      76 + i * 8,
      33,
      5,
    );
  }
  tray.toss(
    art.cutout('paddock', 0),
    'tonsil',
    0.552,
    0.28,
    46,
    -49,
    -332,
    423,
    -5,
  );
  const bit = art.frame(headlinerPath('floss'), 0, 288 + 107, 65, 71);
  const cone = prop(matineeJoint(rig, 'drill'), bit, 'auger');
  cone.setSize(39.3, 42.9);
  cone.position.set(-127.8, -5.1);
  return {
    /** @hot */
    update(p: number, seconds: number) {
      cone.rotation = Math.sin(seconds * 43) * 0.062;
      if (!drill.playing(p)) return;
      const wind = cue(p, 0.324, 0.6);
      const hit = cue(p, 0.402, 0.49);
      const dust = cue(p, 0.506, 0.633);
      const twist = wind * 8.7;
      const rattle = Math.sin(77 * p);
      drill.struggle(
        p,
        -146 + 4 * hit,
        6 + rattle,
        -twist + 0.09 * rattle,
        94 * (1 - dust),
        97 * (1 - dust),
      );
      // Spin about the screaming mouth even as the sheep independently kicks and nods.
      jaw.updateLocalTransform();
      const { a, b, c, d, tx, ty } = jaw.localTransform;
      patient.pivot.set(tx + 12 * a - 1.5 * c, ty + 12 * b - 1.5 * d);
      tray.update(p, -145, 7);
    },
  };
}

/** The Concession inhales a kiss through its straw. A high heel gets stuck. */
export function lastKiss(rig: Container, art: FuryArt) {
  const cup = new MatineeVictim(rig, 'straw', art, 'smooch');
  const lip = art.frame(headlinerPath('popcorn'), 288, 288, 93, 183);
  const mouth = prop(cup.stage, lip, 'straw lip');
  mouth.setSize(38.4, 75.6);
  mouth.position.set(-65.5, -67.1);
  const shoe = prop(
    matineeJoint(rig, 'straw'),
    art.cutout('boudoir', 3),
    'stiletto',
  );
  const corn = cup.debris;
  corn.toss(
    art.cutout('boudoir', 1),
    'wig',
    MARK.popcorn.wig,
    0.312,
    56,
    -77,
    -222,
    299,
    -5,
  );
  corn.toss(
    art.common('sprites/eye'),
    'loose eye',
    0.534,
    0.256,
    41,
    63,
    -220,
    319,
    7,
  );
  const kernels = cup.attach(rig, 'brim');
  const pops = [0, 1, 2, 3].map(() =>
    prop(kernels, art.common('carnage/brain'), 'grey matter'),
  );
  return {
    /** @hot */
    update(p: number, seconds: number) {
      const kick = cue(p, 0.497, 0.57) - 0.28 * cue(p, 0.665, 0.743);
      const snag = Math.sin(17 * seconds);
      shoe.position.set(-72 - 12 * kick, -67 + 4 * snag);
      shoe.rotation = 0.66 + snag * 0.38;
      shoe.setSize(64 * kick);
      if (!cup.playing(p)) return;
      const sip = cue(p, 0.312, 0.552);
      const squeeze = cue(p, 0.388, 0.552);
      const wobble = Math.sin(45 * p);
      cup.struggle(
        p,
        -117 + 56 * sip,
        -66 + 4 * wobble - 2 * sip,
        0.89 + 0.2 * wobble + 0.46 * sip,
        -104 + 94 * squeeze,
        110 * (1 - squeeze),
      );
      mouth.visible = p < 0.58;
      mouth.alpha = cue(p, 0.353, 0.419);
      corn.update(p, -66, -68);
      for (let i = 0; i < pops.length; i++) {
        const pop = pops[i];
        if (!pop) continue;
        const t = cue(p, 0.492 + i * 0.035, 0.744 + i * 0.028);
        const arc = Math.sin(t * Math.PI);
        pop.position.set(-82 + 46 * i + t * 15, -20 - (63 + i * 9) * arc);
        pop.rotation = -6 * t;
        pop.setSize(42 * arc);
      }
    },
  };
}

/** The office goose gets one last glide before its head overtakes the skate. */
export function thinIce(rig: Container, art: FuryArt) {
  const rink = new MatineeVictim(rig, 'blade', art, 'goose');
  const ice = rink.debris;
  const smear = prop(
    matineeJoint(rig, 'blade'),
    art.common('carnage/splat'),
    'skid',
  );
  const blade = prop(
    rink.stage,
    art.frame(headlinerPath('frostbite'), 0, 288, 288, 288),
    'edge',
  );
  blade.setSize(248);
  ice.toss(
    art.cutout('paddock', 5),
    'severed goose',
    MARK.frostbite.slice,
    0.35,
    81,
    -121,
    -681,
    598,
    -6,
  );
  ice.toss(
    art.cutout('paddock', 6),
    'paddle',
    0.512,
    0.31,
    53,
    169,
    -412,
    404,
    6,
  );
  ice.toss(
    art.cutout('paddock', 7),
    'wing',
    0.518,
    0.34,
    53,
    37,
    -522,
    429,
    -4,
  );
  for (let i = 0; i < 7; i++) {
    ice.toss(
      art.common('carnage/droplet'),
      'slush',
      0.49 + i * 0.008,
      0.28,
      29 - i,
      178 - i * 35,
      -142 - i * 44,
      182 + i * 31,
      7,
    );
  }
  return {
    /** @hot */
    update(p: number) {
      const skid = cue(p, 0.47, 0.563);
      const lift = cue(p, 0.617, 0.791);
      smear.position.set(-81 + 77 * skid, 45 - 6 * lift);
      smear.setSize(189 * skid - 91 * lift, 26 - 12 * lift);
      if (!rink.playing(p)) return;
      const slide = cue(p, 0.272, 0.531);
      const slice = cue(p, 0.443, 0.517);
      rink.struggle(
        p,
        -116 + 68 * slide,
        -14 + 51 * slide,
        0.12 - 0.37 * slide,
        102 + 21 * slice,
        98 * (1 - slice),
      );
      blade.visible = p < 0.54;
      ice.update(p, -79, 34);
    },
  };
}
