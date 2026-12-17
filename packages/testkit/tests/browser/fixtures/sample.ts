import { stateHash } from '../../../../core/src/index.ts';
import { type FixtureMount, playSim } from '../../../src/index.ts';
import { chaser, coinsTaken, walkSim } from '../../support/walk-sim.ts';

/**
 * The harness's sample fixture: the testkit's walk sim played in the page.
 * play(seed, coins) runs it with the chaser and shows the coins taken;
 * hash(json) is @kiln/core's stateHash of the parsed JSON text (text, so a
 * lone surrogate survives the trip into the page). The spec holds both to
 * Node's.
 */
const mount: FixtureMount = (root) => {
  const out = document.createElement('output');
  out.textContent = 'ready';
  root.append(out);
  return {
    play(seed: number, coins: number) {
      const played = playSim(walkSim, {
        options: { seed, width: 24 },
        bot: chaser,
        until: coinsTaken(coins),
        maxTicks: 5000,
      });
      out.textContent = `coins ${played.state.coins} by tick ${played.log.end}`;
      return {
        hash: stateHash(played.state),
        summary: played.summary,
        log: played.log,
      };
    },
    hash: (json: string) => stateHash(JSON.parse(json)),
  };
};

export default mount;
