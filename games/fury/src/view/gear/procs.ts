import type { FurySfx } from '../../audio/sound';
import type { PerkId } from '../../sim/types/perk-ids';
import { toScreen, type Show } from '../show';
import { pictureOf } from './acts';

const KIT_SURGERY = '/arcade/kit-surgery.webp';

/** What a perk shouts, and the noise it makes, when it does its thing. */
const CRIES: Partial<Record<PerkId, readonly [string, FurySfx, number]>> = {
  flush: ['FLUSHED', 'water', 1],
  ghostly: ['BOO', 'ghost', 1.2],
  lifering: ['QUACK', 'goose', 1.3],
  spikes: ['OUCH FOR THEM', 'metalcrash', 1.2],
  valve: ['PAIN IS FUEL', 'gas-spring', 1],
  salvage: ['CLAIM APPROVED', 'insurance', 1.2],
  vows: ['WEDDING CRASHED', 'organ-windup', 1.2],
  carbon: ['COPY THAT', 'receipt-rip', 1],
  auditor: ['AUDITED', 'stamp', 0.9],
  wig: ['JUDGES FLATTERED', 'barbershop', 1.2],
};

/** A held perk has just fired: its icon jumps out of the pony's head. */
export function stageProc(show: Show, perk: PerkId) {
  const busy = show.loadout.popping(perk);
  show.loadout.pop(perk);
  if (busy) return;
  const icon = pictureOf(show.art.get('/arcade/gear/' + perk + '.webp'), 74);
  const base = icon.scale.x;
  show.extras.play(0.9, icon, (k) => {
    const pop = Math.sin(Math.min(1, k * 5) * Math.PI) * 0.35;
    icon.scale.set(base * (Math.min(1, k * 8) + pop));
    icon.position.set(0, -215 - k * 70);
    icon.alpha = Math.min(1, (1 - k) * 3);
  });
  const cry = CRIES[perk];
  if (!cry) return;
  const [text, sound, rate] = cry;
  const at = toScreen(show.stage.layout, 0, -160);
  show.popups.show(text, at.x, at.y, { color: 0xb8e986, size: 22, span: 0.9 });
  show.sound.play(sound, 0.7, rate, 1);
}

/** A hit has worn off: the crab surgeon was passing and stitched it up. */
export function stageMend(show: Show) {
  const side = show.roll() < 0.5 ? -1 : 1;
  const crab = pictureOf(show.art.frame(KIT_SURGERY, 0, 0, 256, 256), 92);
  const needle = pictureOf(show.art.frame(KIT_SURGERY, 256, 256, 256, 256), 56);
  const width = crab.scale.x;
  show.extras.play(1.2, crab, (k) => {
    const up = Math.min(1, k * 6) - Math.max(0, (k - 0.82) / 0.18);
    crab.position.set(side * 84, 40 - up * 86);
    crab.scale.x = -side * width;
    crab.rotation = Math.sin(k * 30) * 0.06;
  });
  show.extras.play(1.2, needle, (k) => {
    const stitch = Math.sin(k * 26);
    needle.position.set(side * (40 + stitch * 12), -62 + Math.cos(k * 26) * 10);
    needle.rotation = side * (0.6 + stitch * 0.5);
    needle.alpha = Math.min(1, k * 8, (1 - k) * 5);
  });
  const at = toScreen(show.stage.layout, side * 84, -120);
  show.popups.show('STITCHED UP', at.x, at.y, {
    color: 0x8dff9a,
    size: 20,
    span: 0.9,
  });
  show.sound.play('tissue-stretch', 0.5, 1.3, 0);
}
