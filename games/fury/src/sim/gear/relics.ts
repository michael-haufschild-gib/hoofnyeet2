import type { Mods } from './mods';

/**
 * The second shelf of perks. As on the first, `id` doubles as the icon name
 * under /arcade/gear and `apply` folds the perk into a run's modifiers.
 */
export const RELICS = [
  {
    id: 'aftershock',
    name: 'Aftershock',
    blurb: 'Every explosion goes off twice. The second one is out of spite.',
    apply: (m: Mods) => {
      m.echo = true;
    },
  },
  {
    id: 'auditor',
    name: 'Tax Audit',
    blurb: 'Bosses turn up a third lighter. Deductions.',
    apply: (m: Mods) => {
      m.bossHp *= 0.67;
    },
  },
  {
    id: 'beater',
    name: 'Egg Beater',
    blurb: 'A PERFECT kick scrambles everyone in reach, not just the first.',
    apply: (m: Mods) => {
      m.cleave = true;
    },
  },
  {
    id: 'carbon',
    name: 'Photocopier',
    blurb: 'AUTO reloads once for free. Kick when ready.',
    apply: (m: Mods) => {
      m.encore = true;
    },
  },
  {
    id: 'confetti',
    name: 'Party Popper',
    blurb: 'Each trick fills a quarter of AUTO.',
    apply: (m: Mods) => {
      m.trickFury = 0.25;
    },
  },
  {
    id: 'discount',
    name: 'Season Ticket',
    blurb: 'Loot four perks deep instead of three.',
    apply: (m: Mods) => {
      m.choices = 4;
    },
  },
  {
    id: 'eyes',
    name: 'Spare Eyes',
    blurb: 'Kick too early and the kick waits for its victim.',
    apply: (m: Mods) => {
      m.patience = 0.32;
    },
  },
  {
    id: 'feather',
    name: 'Feather Touch',
    blurb: 'Sloppy kicks still count towards tricks.',
    apply: (m: Mods) => {
      m.sloppy = true;
    },
  },
  {
    id: 'flush',
    name: 'Panic Flush',
    blurb: 'Getting hit flushes the whole queue back down the lane.',
    apply: (m: Mods) => {
      m.flush = true;
    },
  },
  {
    id: 'ghostly',
    name: 'Vengeful Ghost',
    blurb:
      'Stay untouchable twice as long after a hit. Touching you then is fatal.',
    apply: (m: Mods) => {
      m.ghost = true;
    },
  },
  {
    id: 'honey',
    name: 'Honey Glaze',
    blurb: 'Each kick you land in RAMPAGE buys 1s. Up to 4s.',
    apply: (m: Mods) => {
      m.glaze = 1;
    },
  },
  {
    id: 'lifering',
    name: 'Rubber Ducky',
    blurb: 'Clearing a wave shakes off a hit.',
    apply: (m: Mods) => {
      m.waveHeal = true;
    },
  },
  {
    id: 'salvage',
    name: 'Whiff Insurance',
    blurb: 'Whiff in a fight for five coins. One insurance scam every 2s.',
    apply: (m: Mods) => {
      m.whiffPay = 5;
    },
  },
  {
    id: 'spikes',
    name: 'Spiked Shoes',
    blurb: 'Get hit, blow up that side. Land kicks to blow up BOTH.',
    apply: (m: Mods) => {
      m.thorns = true;
    },
  },
  {
    id: 'tailwind',
    name: 'Second Wind',
    blurb: 'Walk off a hit in half the time.',
    apply: (m: Mods) => {
      m.mend *= 0.5;
    },
  },
  {
    id: 'teapot',
    name: 'Boiling Point',
    blurb: 'RAGE builds half as fast again.',
    apply: (m: Mods) => {
      m.rageGain *= 1.5;
    },
  },
  {
    id: 'trifle',
    name: 'Jelly Legs',
    blurb: 'A whiff no longer breaks your combo. You just wobble.',
    apply: (m: Mods) => {
      m.wobble = true;
    },
  },
  {
    id: 'valve',
    name: 'Pressure Valve',
    blurb: 'Getting hit fills half of AUTO. Pain is fuel.',
    apply: (m: Mods) => {
      m.painFury = 0.5;
    },
  },
  {
    id: 'vows',
    name: 'Wedding Crasher',
    blurb: 'Third PERFECT each level adds 10% RAGE.',
    apply: (m: Mods) => {
      m.crash = 0.1;
    },
  },
  {
    id: 'wig',
    name: 'Powdered Wig',
    blurb: 'The judges grade you one letter higher.',
    apply: (m: Mods) => {
      m.flatter = true;
    },
  },
] as const;
