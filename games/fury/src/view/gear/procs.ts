import type { FuryCue } from '../../audio/cues';
import type { PerkId } from '../../sim/types/perk-ids';
import { toScreen, type Show } from '../show';
import { pictureOf } from './acts';

const KIT_SURGERY = '/arcade/kit-surgery.webp';

/** What a perk shouts, and the noise it makes, when it does its thing. */
export const PERK_CRIES: Readonly<
  Partial<Record<PerkId, readonly [string, FuryCue]>>
> = {
  flush: ['FLUSHED', 'proc-flush'],
  ghostly: ['BOO', 'proc-ghostly'],
  lifering: ['QUACK', 'proc-lifering'],
  spikes: ['OUCH FOR THEM', 'proc-spikes'],
  valve: ['PAIN IS FUEL', 'proc-valve'],
  salvage: ['CLAIM APPROVED', 'proc-salvage'],
  vows: ['WEDDING CRASHED', 'proc-vows'],
  carbon: ['COPY THAT', 'proc-carbon'],
  auditor: ['AUDITED', 'proc-auditor'],
  wig: ['JUDGES FLATTERED', 'proc-wig'],
};

/** A held perk has just fired: its buckle answers on the harness. */
export function stageProc(show: Show, perk: PerkId) {
  const busy = show.loadout.popping(perk);
  show.loadout.pop(perk);
  if (busy) return;
  const cry = PERK_CRIES[perk];
  if (!cry) return;
  const [text, cue] = cry;
  const at = toScreen(show.stage.layout, 0, -160);
  show.popups.show(text, at.x, at.y, { color: 0xb8e986, size: 22, span: 0.9 });
  show.cues.play(cue);
}

/** A hit has worn off: the crab surgeon was passing and stitched it up. */
export function stageMend(show: Show) {
  const side = show.roll() < 0.5 ? -1 : 1;
  const crab = pictureOf(show.art.frame(KIT_SURGERY, 0, 0, 256, 256), 92);
  const needle = pictureOf(show.art.frame(KIT_SURGERY, 256, 256, 256, 256), 56);
  const width = crab.scale.x;
  show.machinery.play(1.2, crab, (k) => {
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
  show.cues.play('mend');
}
