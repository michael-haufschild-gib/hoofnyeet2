import type { CastRole } from '../content/companies';

/** What a chart slot asks the composer to cast. */
export type Role = CastRole | 'bomber' | 'vip' | 'pinata';

/** One arrival inside a phrase: its beat, its lane and who to cast. */
export interface Hit {
  beat: number;
  /** 0 is the phrase's primary side, 1 the other. */
  lane: 0 | 1;
  role: Role;
}

/** A short pattern of arrivals the composer strings into a wave. */
export interface Phrase {
  tier: number;
  beats: number;
  hits: readonly Hit[];
}

const ROLE_CODES: Record<string, Role> = {
  r: 'runner',
  t: 'tank',
  f: 'flyer',
  d: 'dodger',
  b: 'bomber',
  h: 'thrower',
  v: 'vip',
  p: 'pinata',
};

/**
 * Reads the chart shorthand: `1.5Br` is a runner arriving on beat 1.5 from the
 * secondary side. A bare lane letter casts an ordinary grunt.
 */
function parseHit(token: string): Hit {
  const match = /^([\d.]+)([AB])([a-z]?)$/.exec(token);
  if (!match) throw new Error('Bad chart token ' + token);
  const [, beat = '0', lane, code = ''] = match;
  return {
    beat: Number(beat),
    lane: lane === 'A' ? 0 : 1,
    role: ROLE_CODES[code] ?? 'grunt',
  };
}

function phrase(tier: number, chart: string, beats = 4): Phrase {
  return { tier, beats, hits: chart.split(' ').map(parseHit) };
}

/** Every pattern a wave can be built from, easiest first. */
export const PHRASES: readonly Phrase[] = [
  phrase(0, '0A'),
  phrase(0, '0A 2B'),
  phrase(0, '0A 2A'),
  phrase(1, '0A 2B 3A'),
  phrase(1, '0A 1A 3B'),
  phrase(1, '1Ar 3B'),
  phrase(2, '0A 1B 2A 3B'),
  phrase(2, '0A 1A 2B 3B'),
  phrase(2, '0At 1.5B 3B'),
  phrase(2, '0Ar 2Br'),
  phrase(3, '0A .5A 1A 3B'),
  phrase(3, '0Af 2Bf'),
  phrase(3, '0A 1.5B 2A 3.5B'),
  phrase(3, '0At 1B 2B 3B'),
  phrase(4, '0Ad 1A 3A'),
  phrase(4, '0B 1Ab 1.5A 2A 2.5A'),
  phrase(4, '0A .5A 2B 2.5B'),
  phrase(4, '0Af 1B 2Af 3B'),
  phrase(5, '0Ah 3B 5B 7Br', 8),
  phrase(5, '0A .5B 1A 1.5B 3A'),
  phrase(5, '0B 1Av 2.5B'),
  phrase(5, '0Ad 1Ar 3B'),
  phrase(6, '0A .5A 1A 1.5A 2A 3B 3.5B'),
  phrase(6, '0At .5Bt 3.5A'),
  phrase(6, '0A .5B 1A 1.5B 2A 2.5B 3A 3.5B'),
  phrase(6, '0Ab .5A 1A 2Bb 2.5B 3B'),
  phrase(7, '0Ad .5Bd 3A 3.5B'),
  phrase(7, '0Ar .5Br 1Ar 1.5Br 3A'),
  phrase(7, '0A .25A .5A .75A 2B 2.25B 2.5B 2.75B'),
  phrase(7, '0Ah 1B 2Bf 3B 5Bt 7.5B', 8),
  phrase(8, '0At 0B .5B 1B 1.5B 2B 3Ar'),
  phrase(8, '0Af .5Bf 1Af 1.5Bf 2A 2.5B 3A 3.5B'),
  phrase(8, '0Ad .5A 1Bd 1.5B 2.5A 3.5B'),
];

/** The bonus pattern: one piñata and nothing else for two bars. */
export const BONUS: Phrase = phrase(0, '1Ap', 8);

/** Run straight into a back-and-forth before the heavy acts and their longer walk-ins. */
export const RUSHES: readonly Phrase[] = [
  phrase(4, '0Ar .5B 1.5B 2A 3B 3.5A'),
  phrase(4, '0Ar 1A 1.5B 2B 3Ar 3.5B'),
  phrase(4, '0Af .5Br 1A 2B 2.5B 3A'),
  phrase(4, '0A .5B 1.5A 2B 3Ar 3.5B'),
  phrase(6, '0Ar .5Br 1B 1.5A 2Ar 2.5B 3A 3.5B'),
  phrase(6, '0Ar 0Br .75A 1A 1.5B 2.5Ar 3A 3.5B'),
  phrase(6, '0Af .5A 1B 1.5A 2B 2.5B 3Ar 3.5Br'),
  phrase(6, '0Ar .5Br 1A 1.5Bb 2B 2.5Ar 3A 3.5B'),
  phrase(7, '0Af 0Bf .5A 1A 1.5B 2Br 2.5B 3A'),
];
