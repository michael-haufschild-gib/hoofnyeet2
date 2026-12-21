import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { headlinerPath } from '../../players/program';
import { Debris } from '../debris';
import {
  MatineeVictim,
  matineeJoint,
  matineePhase as cue,
  matineeProp as prop,
} from './victim';

/** The eyes are the last bits through the hose. The beaten yolk stays in the jar. */
export function scrambledPassenger(rig: Container, art: FuryArt) {
  const spin = new MatineeVictim(rig, 'jar', art, 'panicEgg');
  const lip = art.frame(headlinerPath('blender'), 288, 215, 288, 73);
  const rim = prop(spin.stage, lip, 'blender base');
  rim.setSize(163, 41.3);
  rim.position.set(9, 4.25);
  const ring = prop(spin.stage, art.cutout('nightshift', 6), 'vortex');
  const hose = spin.attach(rig, 'hose');
  hose.position.set(-67, 9);
  hose.rotation = 1.14;
  const jet = new Debris(hose);
  jet.toss(
    art.cutout('boudoir', 7),
    'eggshell',
    MARK.blender.crack,
    0.26,
    60,
    -88,
    -330,
    342,
    -6,
  );
  jet.toss(
    art.cutout('boudoir', 5),
    'egg eye',
    0.548,
    0.305,
    50,
    -78,
    -494,
    429,
    8,
  );
  for (let i = 0; i < 7; i++) {
    jet.toss(
      art.stunt('corn'),
      'scramble',
      0.512 + i * 0.022,
      0.217,
      29 - i,
      -64 - 10 * i,
      -266 + i * 51,
      203,
      -8,
    );
  }
  return {
    /** @hot */
    update(p: number) {
      if (!spin.playing(p)) return;
      const dunk = cue(p, 0.237, 0.389);
      const whirl = cue(p, 0.331, 0.564);
      const mix = cue(p, 0.437, 0.537);
      const speed = 11.8 * whirl;
      const angle = Math.sin(speed);
      spin.struggle(
        p,
        19 * angle,
        -116 + dunk * 64 + 8 * angle,
        0.11 + speed,
        94 - mix * 48,
        (1 - mix) * 101,
      );
      const radius = Math.sin(cue(p, 0.348, 0.653) * Math.PI);
      ring.position.set(0, -47 - 16 * angle);
      ring.setSize(128 * radius, 44 * radius);
      ring.rotation = 0.35 + angle * 0.12;
      jet.update(p, 0, 0);
    },
  };
}

/** The toaster gives the chef a promotion. His head becomes its new handle. */
export function poachedChef(rig: Container, art: FuryArt) {
  const toast = new MatineeVictim(rig, 'skull', art, 'rooster');
  const slice = art.frame(headlinerPath('toasterBoss'), 0, 86, 288, 202);
  const front = prop(toast.stage, slice, 'slot');
  front.setSize(191, 134);
  front.y = 28.52;
  const fire = art.cutout('hotseat', 6);
  const flame = prop(toast.stage, fire, 'overdone');
  flame.anchor.y = 1;
  const blast = toast.debris;
  const handle = prop(
    matineeJoint(rig, 'lever'),
    art.cutout('hotseat', 1),
    'cook knob',
  );
  const leg = art.cutout('hotseat', 2);
  const wing = art.cutout('hotseat', 3);
  blast.toss(
    leg,
    'drumstick',
    MARK.toasterBoss.leg,
    0.264,
    56,
    152,
    -357,
    385,
    8,
  );
  blast.toss(wing, 'rooster wing', 0.613, 0.27, 51, -143, -291, 331, -10);
  for (let i = 0; i < 5; i++) {
    blast.toss(
      fire,
      'ember',
      0.569 + 0.018 * i,
      0.176,
      23 + i * 4,
      -97 + i * 51,
      -222 - 23 * i,
      244,
      -0.5 + i * 0.37,
    );
  }
  return {
    /** @hot */
    update(p: number, seconds: number) {
      const arc = cue(p, 0.578, 0.75);
      handle.visible = arc > 0;
      handle.setSize(54 * cue(p, 0.578, 0.617));
      handle.position.set(
        44 - 103 * arc,
        -76 + 75 * arc - Math.sin(arc * Math.PI) * 18,
      );
      handle.rotation = -5.99 * arc + Math.sin(16 * seconds) * 0.17;
      if (!toast.playing(p)) return;
      const carry = cue(p, 0.309, 0.416);
      const lift = Math.sin(carry * Math.PI);
      const push = cue(p, 0.383, 0.471);
      const squirm = Math.sin(51 * p);
      toast.struggle(
        p,
        97 - 101 * carry + squirm * 4,
        -84 - 13 * lift + push * 57,
        0.23 * squirm,
        112 - push * 73,
        116 * (1 - push),
      );
      front.visible = p < 0.47;
      const flare = Math.sin(cue(p, 0.412, 0.722) * Math.PI);
      flame.position.set(1, -56);
      flame.rotation = squirm * 0.17;
      flame.setSize(95 * flare, (145 + squirm * 13) * flare);
      blast.update(p, 4, -83);
    },
  };
}

/** An ambulance plugs the cannon. A well placed match blows the bloody wheels off. */
export function intestinalBlockage(rig: Container, art: FuryArt) {
  const plug = new MatineeVictim(rig, 'gun', art, 'rescue');
  const flash = prop(plug.stage, art.cutout('hotseat', 7), 'backfire');
  const fire = prop(plug.stage, art.cutout('hotseat', 6), 'lit fuse');
  fire.anchor.y = 0.87;
  fire.position.set(32, -57);
  const match = prop(
    matineeJoint(rig, 'match'),
    art.cutout('hotseat', 6),
    'hellfire',
  );
  match.anchor.y = 0.9;
  match.position.set(-60, -52);
  match.setSize(18, 25);
  const wheel = art.cutout('hotseat', 9);
  const siren = art.cutout('hotseat', 10);
  const medic = art.cutout('hotseat', 11);
  const spray = plug.debris;
  spray.toss(
    wheel,
    'hubcap',
    MARK.shitbeard.wheel,
    0.342,
    48,
    -45,
    -533,
    471,
    11,
  );
  spray.toss(wheel, 'hubcap', 0.523, 0.29, 43, 127, -430, 382, 13);
  spray.toss(siren, 'siren', 0.514, 0.31, 47, 42, -628, 487, -9);
  spray.toss(medic, 'medic', 0.53, 0.27, 60, -93, -256, 245, -6);
  for (let i = 0; i < 6; i++) {
    const load = i % 2 ? art.stunt('clod') : art.stunt('corn');
    spray.toss(
      load,
      'buckshot',
      0.493 + i * 0.013,
      0.244,
      44 - i * 4,
      -72 + i * 33,
      -315 + 27 * i,
      229,
      7,
    );
  }
  return {
    /** @hot */
    update(p: number, seconds: number) {
      match.rotation = Math.sin(14.7 * seconds) * 0.37;
      if (!plug.playing(p)) return;
      const jam = cue(p, 0.299, 0.463);
      const shot = cue(p, 0.484, 0.517);
      const rattle = Math.sin(p * 49);
      plug.struggle(
        p,
        -106 + 15 * jam - 13 * shot,
        -1 + 3 * rattle,
        0.101 * rattle,
        79 - 18 * jam,
        85 * (1 - shot),
      );
      const spark = cue(p, 0.324, 0.38) - cue(p, 0.438, MARK.shitbeard.wheel);
      fire.setSize(39 * spark, (57 + 11 * rattle) * spark);
      fire.rotation = 0.3 * rattle;
      flash.position.set(-117, 3);
      flash.rotation = 4 * shot;
      flash.setSize(131 * (shot - cue(p, 0.532, 0.608)));
      spray.update(p, -103, 0);
    },
  };
}

/** He eats the course with his serving tray. The cherry stays up his nose. */
export function trayJaw(rig: Container, art: FuryArt) {
  const tart = new MatineeVictim(rig, 'jaw', art, 'cake');
  const glaze = tart.debris;
  const cherry = prop(
    matineeJoint(rig, 'skull'),
    art.cutout('boudoir', 10),
    'cherry nose',
  );
  glaze.toss(
    art.cutout('boudoir', 8),
    'pie tin',
    MARK.maitre.bite,
    0.303,
    74,
    -84,
    -183,
    363,
    -8,
  );
  glaze.toss(
    art.cutout('boudoir', 11),
    'rolling eyes',
    0.508,
    0.295,
    62,
    -88,
    -348,
    397,
    7,
  );
  for (let i = 0; i < 6; i++) {
    glaze.toss(
      art.cutout('boudoir', 9),
      'cream',
      0.479 + i * 0.012,
      0.239,
      44 - 3 * i,
      103 - 45 * i,
      -271 + 29 * i,
      317,
      -7,
    );
  }
  return {
    /** @hot */
    update(p: number, seconds: number) {
      const stick = cue(p, MARK.maitre.bite, 0.591);
      cherry.position.set(-29 + 4 * stick, 47 - 39 * stick);
      cherry.setSize(33 * stick);
      cherry.visible = p >= MARK.maitre.bite;
      cherry.rotation = Math.sin(10 * seconds) * 0.24;
      if (!tart.playing(p)) return;
      const chomp = cue(p, 0.427, 0.516);
      const leap = Math.sin(cue(p, 0.295, 0.438) * Math.PI);
      tart.struggle(
        p,
        -11 + 12 * leap,
        -52 + 38 * chomp - 19 * leap,
        -leap * 0.32,
        97 + chomp * 39,
        94 * (1 - chomp),
      );
      glaze.update(p, -15, -18);
    },
  };
}
