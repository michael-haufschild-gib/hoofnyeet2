import { stateHash } from '../../../../core/src/index.ts';
import {
  type FixtureMount,
  metronomeBot,
  metronomeSim,
  playSim,
} from '../../../src/index.ts';

/**
 * The metronome in the page: play(seed, level) runs metronomeBot through a
 * level and returns the state's hash and the summary, for the spec to hold
 * to Node's.
 */
const mount: FixtureMount = () => ({
  play(seed: number, level: number) {
    const played = playSim(metronomeSim, {
      options: { seed, level },
      bot: metronomeBot,
      until: (s) => s.endedAt !== null,
      maxTicks: 1000,
    });
    return { hash: stateHash(played.state), summary: played.summary };
  },
});

export default mount;
