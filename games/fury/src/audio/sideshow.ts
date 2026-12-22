import type { StageAction } from '../sim/types/stage';
import { sfx, type FurySfx } from './sfx';

/** Contact noises for scenery struck or pulled down by the crowd. */
export const CONTACT_SOUNDS: Record<StageAction, FurySfx> = {
  spring: 'snaps',
  pop: 'bone-pop',
  carry: 'woodbreak',
  gust: 'air-biscuit',
  shove: 'air-biscuit',
  press: 'overbite',
  yank: 'pull-out',
  lift: 'up-yours',
};

/** Lock each pitch to one head. Overlapping moo tails make a chord. */
export const SIDESHOW_CUES = {
  'scrap-wah': {
    sound: 'lose',
    bus: 'music',
    gain: 0.85,
    rate: [0.84, 0.84],
    priority: 3,
    max: 1,
  },
  'lid-knock': sfx('lid-knock', 0.73, [0.9, 1.07], 1, { max: 1, gapMs: 280 }),
  'bone-kebab': sfx('bone-kebab', 0.85, 1, 1, { max: 1, gapMs: 120 }),
  'green-cloud': sfx('green-cloud', 0.9, [0.96, 1.05], 2),
  'flume-dive': sfx('water', 0.54, 1, 1, { max: 1 }),
  'flume-breach': sfx('water', 0.37, [0.89, 1.14], 0, { max: 1, gapMs: 680 }),
  'spring-croak': sfx('spring-croak', 0.84, 1, 2),
  'ribs-rise': sfx('ribs-rise', 0.8, 1, 2),
  'rib-snap': sfx('gore-ignite', 0.78, 0.75, 2, { max: 1 }),
  'crack-apart': sfx('crack-apart', 0.75, 1, 2),
  'hay-sneeze': sfx('hay-sneeze', 0.85, [0.93, 1.12], 1, {
    max: 1,
    gapMs: 210,
  }),
  tumbleweed: sfx('tumbleweed', 0.72, [0.8, 1.12], 1, { max: 2, gapMs: 85 }),
  skedaddle: sfx('skedaddle', 0.85, 1.07, 2),
  carpet: sfx('carpet', 0.91, 1, 2),
  'moo-verse': sfx('high-note', 0.75, 0.8, 2),
  'moo-third': sfx('high-note', 0.66, 1, 2),
  'moo-fifth': sfx('high-note', 0.59, 1.2, 2),
  'moo-octave': sfx('high-note', 0.55, 1.6, 2),
  crimp: sfx('dairy-press', 0.89, 1.12, 2),
  stuffing: sfx('bear-hug', 0.9, 0.97, 2),
  gulp: sfx('big-swallow', 0.83, 0.86, 3),
} as const;
