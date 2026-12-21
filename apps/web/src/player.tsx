import { FuryApp } from '@game/fury';
import { prefersReducedData, webPlatform } from '@kiln/platform';

/** Load the game and its devices together so both share the reconnect screen. */
export const webPlayer = (
  <FuryApp
    createPlatform={webPlatform}
    prefersReducedData={prefersReducedData}
  />
);
