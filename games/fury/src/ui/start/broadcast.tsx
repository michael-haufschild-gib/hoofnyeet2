import { useGame } from '../../../../../packages/react/src/index';
import { perkName } from '../../sim/gear/perks';
import { perkLevel } from '../../sim/types/perk-ids';
import type { FuryUi } from '../../game';
import { spectatorChoice } from './spectator';
import type { RunScreenProps } from '../fury-arena';
import { FuryFinishBoard } from '../fury-stats';
import { OfferPerks } from '../fury-perks';
import { MenuButton } from '../paper/button';
import { checkFuryStatus, useCrossing } from './fight';

export { createFurySpectator } from './spectator';

function whole(ui: FuryUi) {
  return ui;
}

/** Spectators see the same verdict and the computer’s actual choice. Only a device interruption needs a gesture. */
export function WatchScreens({ status, host, match, onQuit }: RunScreenProps) {
  const { run, kit } = match;
  const ui = useGame(run, whole);
  const crossing = useCrossing(match, ui, onQuit);
  checkFuryStatus(status);
  if (!ui) return null;
  if (crossing) return crossing;
  if (status?.kind === 'paused') {
    return (
      <div className="fury-veil fury-intermission">
        <MenuButton
          className="fury-button fury-play"
          onClick={() => run.resume()}
        >
          Keep watching
        </MenuButton>
      </div>
    );
  }
  if (ui.phase === 'pick' && ui.offer.length) {
    const index = spectatorChoice(ui.offer);
    const perk = ui.offer[index];
    return (
      <>
        {perk && (
          <output className="fury-sr">
            Buttercup picked{' '}
            {perkName(perk, perkLevel(ui.state.perks, perk) + 1)}.
          </output>
        )}
        <OfferPerks
          free
          run={run}
          host={host}
          ui={ui}
          covered={kit.covered}
          award={<h2>Buttercup’s pick</h2>}
          watched={index}
        />
      </>
    );
  }
  return ui.verdict ? <FuryFinishBoard state={ui.state} ticket={null} /> : null;
}
