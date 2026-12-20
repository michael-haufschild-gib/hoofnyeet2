import { FuryArt } from '../../src/view/art';
import type { Card } from '../../src/view/controls/headline';
import { Offal } from '../../src/view/offal/burst';
import { Blows } from '../../src/view/players/impact';
import type { Show } from '../../src/view/show';

/** Collect just the calls the two directors make to the banner and speaker. */
export function announcerStage() {
  const cards: Card[] = [];
  const cues: string[] = [];
  const record = (card: Card) => cards.push(card);
  const quiet = () => {};
  const show = {
    art: new FuryArt(),
    stage: {
      layout: { span: 290, cx: 195, ground: 455, zoom: 0.7 },
      shake: quiet,
      zoomPunch: quiet,
    },
    roll: () => 0.2,
    kills: 0,
    banner: { show: record, queue: record },
    loadout: { pop: quiet, popping: () => false },
    cues: { play: (id: string) => cues.push(id) },
    extras: { play: quiet, after: quiet },
    popups: { show: quiet, award: quiet },
    arena: {
      doom: { down: false },
      tag: quiet,
      knockLater: quiet,
      radar: { clock: quiet },
      props: { smash: () => [] },
      crowd: { splash: quiet, rave: quiet, cheer: quiet },
    },
    cast: {
      blows: new Blows(),
      contact: quiet,
      portrait: quiet,
      where: () => null,
      take: () => null,
      atMuzzle: () => false,
    },
    pads: { splash: quiet },
    pony: { hurt: quiet, burst: quiet, flourish: quiet },
    ink: {
      wound: quiet,
      impact: quiet,
      flash: quiet,
      lunge: quiet,
      shock: quiet,
    },
    gore: {
      onSmack: quiet,
      spray: quiet,
      giblets: quiet,
      stain: quiet,
      offal: new Offal(),
    },
  } as unknown as Show;
  return { show, cards, cues };
}
