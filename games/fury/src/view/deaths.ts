import type { FuryState } from '../sim/types/types';
import { PONY_BITS } from './art';
import { pictureOf } from './gear/acts';
import type { Show } from './show';

const RED = 0xc81e2e;
const BANDWAGON = '/arcade/bandwagon.webp';

/** The classic: the pony simply stops being in one piece. */
function giblets(show: Show) {
  show.gore.spray(0, -70, RED, 60, 0);
  show.gore.giblets(0, -70, RED, 12, 0);
  show.gore.stain(0, 12, RED, 2.2);
  const head = {
    texture: show.art.common('sprites/ghost-head'),
    x: 0,
    y: -90,
    width: 70,
    height: 75,
    flip: 1,
    blood: 0x9fe8ff,
  };
  show.gore.corpse(head, 'lens', 1, 1);
  PONY_BITS.forEach((bit, index) => {
    const remains = {
      texture: show.art.get('/art/sprites/' + bit.name + '.webp'),
      x: (index - 3.5) * 9,
      y: -70,
      width: bit.width,
      height: bit.height,
      flip: 1,
      blood: RED,
    };
    const power = 0.6 + (index % 3) * 0.2;
    show.gore.corpse(remains, 'fling', index % 2 === 0 ? 1 : -1, power);
  });
  show.sound.play('explosion', 1, 0.7, 3);
}

/** It is over, so the fat lady sings. */
function encore(show: Show) {
  const diva = pictureOf(show.art.frame(BANDWAGON, 4, 4, 368, 368), 320);
  const size = diva.scale.x;
  show.extras.play(1.6, diva, (k) => {
    const drop = Math.min(1, k * 6);
    const sing = k > 0.17 ? Math.sin(k * 70) * 0.04 : 0;
    diva.position.set(0, -700 + drop * drop * 520);
    diva.scale.set(size * (1 + sing), size * (1 - sing));
  });
  for (let i = 0; i < 7; i += 1) {
    const note = pictureOf(show.art.frame(BANDWAGON, 236, 378, 64, 60), 44);
    const angle = (i / 7) * Math.PI * 2;
    show.extras.play(1.5, note, (k) => {
      const out = Math.max(0, k - 0.15) * 420;
      note.position.set(
        Math.cos(angle) * out,
        -180 + Math.sin(angle) * out * 0.6,
      );
      note.rotation = Math.sin(k * 12 + i) * 0.4;
      note.alpha = k < 0.15 ? 0 : Math.min(1, (1 - k) * 3);
    });
  }
  show.gore.spray(0, -70, RED, 50, 0);
  show.gore.stain(0, 12, RED, 2.2);
  show.sound.play('contralto', 1, 1, 3);
  show.sound.play('glassbreak', 0.8, 0.9, 2);
}

/** Compressed into a tidy cube of hay and regret. */
function baled(show: Show) {
  const cube = pictureOf(show.art.get('/art/sprites/cube.webp'), 118);
  show.extras.play(1.6, cube, (k) => {
    const hop = Math.abs(Math.sin(k * Math.PI * 3)) * (1 - k) * 90;
    cube.position.set(0, -56 - hop);
    cube.rotation = Math.sin(k * 19) * (1 - k) * 0.25;
  });
  show.gore.spray(0, -60, 0xc9a26a, 30, 0);
  show.gore.spray(0, -60, RED, 26, 0);
  show.sound.play('baler', 1, 1.2, 3);
  show.sound.play('wet-baler', 0.9, 1, 2);
}

/** A headstone arrives early and the ghost leaves through the roof. */
function buried(show: Show) {
  const grave = pictureOf(show.art.get('/art/sprites/grave.webp'), 130);
  const ghost = pictureOf(show.art.actor('ghost'), 110);
  show.extras.play(1.6, grave, (k) => {
    const fall = Math.min(1, k * 7);
    grave.position.set(0, -760 + fall * fall * 700);
  });
  show.extras.play(1.6, ghost, (k) => {
    ghost.position.set(Math.sin(k * 9) * 26, -80 - k * 330);
    ghost.alpha = Math.min(1, k * 8) * (1 - k);
  });
  show.gore.spray(0, -30, RED, 34, 0);
  show.gore.stain(0, 12, RED, 1.8);
  show.sound.play('metalcrash', 1, 0.7, 3);
  show.sound.play('haunted-encore', 0.9, 1, 2);
}

/** One stark frame of X-ray, then the skeleton gives up as well. */
function xrayed(show: Show) {
  const bones = pictureOf(show.art.actor('skeleton'), 122);
  const stand = bones.scale.y;
  show.extras.play(1.5, bones, (k) => {
    const drop = Math.max(0, (k - 0.35) / 0.2);
    bones.position.set(Math.sin(k * 90) * (1 - k) * 6, -60 + drop * 44);
    bones.scale.y = stand * Math.max(0.12, 1 - drop);
    bones.alpha = Math.min(1, (1 - k) * 4);
  });
  show.grade.impact(0.22);
  show.gore.giblets(0, -60, 0xf4ead2, 8, 0);
  show.sound.play('rib-xylophone', 1, 1, 3);
  show.sound.play('boneclatter', 0.9, 0.8, 2);
}

/** Death turns up in person, which seems excessive for a pony. */
function reaped(show: Show) {
  const reaper = pictureOf(show.art.actor('reaper'), 190);
  const span = show.stage.layout.span + 160;
  show.extras.play(1.3, reaper, (k) => {
    reaper.position.set(
      -span + k * span * 2,
      -110 - Math.sin(k * Math.PI) * 30,
    );
    reaper.rotation = Math.sin(k * 14) * 0.08;
  });
  show.gore.spray(0, -70, RED, 44, 1);
  show.gore.giblets(0, -70, RED, 8, 1);
  show.gore.stain(0, 12, RED, 2);
  show.sound.play('soul-reject', 1, 1, 3);
  show.sound.play('shave', 0.8, 0.7, 2);
}

const GAGS = [giblets, baled, buried, xrayed, reaped, encore];

/** Kills the pony on screen. Each death in a run gets the next gag. */
export function stageDeath(show: Show, s: FuryState) {
  show.sound.buzz([120, 60, 320]);
  const gag = GAGS[Math.max(0, s.tally.deaths - 1) % GAGS.length] ?? giblets;
  show.pony.looseHats().forEach((hat, index) => {
    show.gore.corpse(hat, 'fling', index % 2 === 0 ? 1 : -1, 0.7);
  });
  show.pony.vanish(true);
  gag(show);
  show.gore.onSmack(0, -120, RED);
  show.grade.shock(0.5, 0.6, 1.5);
  show.grade.flash(0.7);
  show.stage.shake(1);
  show.stage.zoomPunch(0.12);
  show.sound.play('lose', 0.9, 1, 3);
}
