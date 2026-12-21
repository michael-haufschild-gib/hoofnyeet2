import { OPENING_MARKS as MARK } from '../../../rigs/headliners/marks';
import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { Cameo, gesture, remnant, stagePin } from './cameo';

function tractorBeam(cast: Cameo, art: FuryArt) {
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const ring = remnant(
      cast.layer,
      'tractor beam',
      art.cutout('nightshift', 6),
      80,
      0,
      0,
    );
    ring.tint = 0x6bffff;
    ring.rotation = 1.25;
    cast.layer.setChildIndex(ring, 0);
    rings.push(ring);
  }
  return rings;
}

/** The pilot sucks the wizard in through one teat and shoots cheese out of another. */
export function wholeMilk(rig: Container, art: FuryArt) {
  const dairy = new Cameo(stagePin(rig, 'udder'), art, 'cheddar');
  const rings = tractorBeam(dairy, art);
  const oldHat = stagePin(dairy.body, 'moon');
  const hat = remnant(
    stagePin(rig, 'pilot'),
    'wizard hat',
    art.cutout('cheesus', 5),
    92,
    0,
    0,
  );
  const { spray } = dairy;
  spray.toss(
    art.cutout('cheesus', 3),
    'stowaway',
    0.57,
    0.31,
    63,
    -95,
    -179,
    392,
    -9,
  );
  spray.toss(
    art.cutout('cheesus', 7),
    'slipper',
    0.546,
    0.33,
    48,
    -82,
    -102,
    388,
    8,
  );
  return dairy.play(
    0.644,
    (p) => {
      const pull = gesture(p, MARK.mothership.pull, 0.647);
      oldHat.renderable = p < 0.478;
      const squeeze = gesture(p, 0.476, 0.651);
      dairy.pose(
        -103 + 59 * pull,
        70 - 41 * pull,
        -1 + 0.86 * squeeze,
        0.99 + 0.28 * pull - 1.22 * squeeze,
        -0.49 + pull * 1.76,
      );
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];
        if (!ring) continue;
        const t = (p * 5 + i / 3) % 1;
        ring.visible = p > 0.18 && p < 0.67;
        ring.position.set(-131 + 92 * t, 92 - 64 * t);
        ring.scale.set(0.6 - 0.35 * t);
      }
      spray.update(p, -71, 49);
    },
    (p, seconds) => {
      const t = gesture(p, 0.478, 0.798);
      hat.visible = p >= 0.478;
      dairy.loft(hat, t, -77, 12, 4, -50, 114);
      hat.rotation = (t - 1) * 8.3 + 0.3 + 0.14 * Math.cos(seconds * 17);
    },
  );
}

/** The wedding procession parts company at the neck. The head gets a halo. */
export function tillDeath(rig: Container, art: FuryArt) {
  const bride = new Cameo(stagePin(rig, 'cloak'), art, 'bride');
  const { layer, spray } = bride;
  const slice = MARK.reaper.slice;
  const spirit = remnant(
    layer,
    'afterwife',
    art.cutout('vows', 5),
    85,
    138,
    14,
  );
  const halo = remnant(
    stagePin(rig, 'blade'),
    'wedding ring',
    art.cutout('nightshift', 6),
    64,
    0,
    0,
  );
  const dress = remnant(layer, 'widow', art.cutout('vows', 4), 87, 136, 68);
  const shoe = art.cutout('vows', 7);
  spray.toss(shoe, 'slipper', slice + 0.023, 0.327, 43, 72, -380, 432, 8);
  const heart = art.common('carnage/heart');
  spray.toss(heart, 'heartbreak', slice, 0.36, 51, 35, -443, 402, -5);
  for (let i = 0; i < 5; i++) {
    spray.toss(
      art.common('carnage/droplet'),
      'blood',
      slice + 0.012 * i,
      0.224,
      23 + i * 2,
      -27 + i * 31,
      -233 + 16 * i,
      217,
      5 * i,
    );
  }
  return bride.play(
    slice,
    (p) => {
      const duck = gesture(p, 0.39, slice);
      bride.pose(
        145 - 8 * duck,
        37 + 12 * duck,
        1.11,
        1.18 - 0.1 * duck,
        -0.26 + 0.42 * duck,
      );
      const rise = gesture(p, slice, 0.92);
      const fall = gesture(p, slice, 0.732);
      dress.visible = spirit.visible = p >= slice;
      dress.y = 54 + 42 * fall;
      dress.rotation = 0.21 + 0.76 * fall;
      dress.alpha = 1 - gesture(p, 0.72, 0.94);
      spirit.position.set(
        129 + 27 * Math.sin(rise * Math.PI) - 47 * rise,
        21 - 251 * rise,
      );
      spirit.rotation = 0.23 * Math.cos(17 * p) - rise * 0.67;
      spirit.alpha = 1 - gesture(p, 0.758, 0.938);
      spray.update(p, 136, 37);
    },
    (p, seconds) => {
      const snag = gesture(p, 0.693, 0.846);
      halo.visible = p >= 0.545;
      bride.loft(halo, snag, spirit.x, spirit.y - 42, 60, -32, 28);
      halo.rotation = snag * 6.47 + 0.35 * Math.sin(17 * seconds);
    },
  );
}

/** Two vigorous pumps, a burst pufferfish and a tail stuck under the crown. */
export function royalFlush(rig: Container, art: FuryArt) {
  const fish = new Cameo(stagePin(rig, 'plunger'), art, 'siren');
  const { spray } = fish;
  const tail = remnant(
    stagePin(rig, 'crown'),
    'fishtail',
    art.cutout('soak', 3),
    68,
    0,
    0,
  );
  tail.anchor.set(0.23, 0.46);
  const pop = MARK.lobster.pop;
  spray.toss(
    art.cutout('soak', 2),
    'curlers',
    pop,
    0.35,
    72,
    58,
    -376,
    481,
    -6,
  );
  spray.toss(
    art.cutout('soak', 1),
    'still judging',
    pop,
    0.294,
    62,
    83,
    -305,
    354,
    -7,
  );
  for (let i = 0; i < 5; i++) {
    spray.toss(
      art.common('sprites/eye'),
      'roe',
      pop + 0.012 * i,
      0.27,
      19 + i * 3,
      -96 + i * 55,
      -454 + 39 * i,
      451,
      6 * i,
    );
  }
  return fish.play(
    pop,
    (p) => {
      const piston =
        gesture(p, 0.26, MARK.lobster.flush) -
        gesture(p, MARK.lobster.flush, 0.425) +
        gesture(p, 0.425, 0.509) -
        gesture(p, 0.509, pop);
      const inflate = gesture(p, 0.3, pop);
      fish.hook();
      fish.pose(
        99,
        -38,
        1 + inflate * 0.23 + piston * 0.16,
        0.96 + inflate * 0.43 - piston * 0.22,
        -0.23 + 0.16 * piston,
      );
      spray.update(p, 128, -45);
    },
    (p, seconds) => {
      const t = gesture(p, pop, 0.808);
      tail.visible = p >= pop;
      fish.loft(tail, t, 154, -41, 29, -24, 164);
      tail.rotation = (1 - t) * 6 + 0.19 * Math.sin(seconds * 26) - 0.53;
    },
  );
}
