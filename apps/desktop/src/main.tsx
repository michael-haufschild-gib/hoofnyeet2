import {
  holdShellControls,
  prefersReducedData,
  webPlatform,
} from '@kiln/platform';
import { createRoot } from 'react-dom/client';
import {
  exitLifecycle,
  keepOpening,
  type DesktopProfile,
} from './bootstrap.ts';
import '../../../player.css';
import '../../../installed.css';
import './opening.css';

declare global {
  interface Window {
    readonly furyProfile: DesktopProfile;
  }
}
const element = document.getElementById('root');
if (!element) throw new Error('The game root is missing.');
const opening = document.getElementById('desktop-opening');
if (opening) keepOpening(element, opening);
const root = createRoot(element);
const bridge = window.furyProfile;

async function start() {
  const [profile, game] = await Promise.all([
    bridge.load(),
    import('@game/fury'),
  ]);
  const mirror = game.openFuryProfile(bridge, profile);
  const lifecycle = exitLifecycle(bridge, mirror);
  // The window can stay visible and focused under the Steam overlay.
  holdShellControls(lifecycle);
  const createPlatform = (container: HTMLElement) =>
    webPlatform(container, { kv: mirror, lifecycle });
  root.render(
    <>
      <game.FuryApp
        createPlatform={createPlatform}
        prepareRenderer={() => import('./view/shaders.ts')}
        prefersReducedData={prefersReducedData}
      />
      <game.SaveIssue mirror={mirror} />
    </>,
  );
}

void start().catch(() => {
  root.render(
    <main className="profile-unavailable" role="alert">
      <h1>Couldn’t open the game</h1>
      <p>Check the installed files and your save folder, then try again.</p>
      <button
        type="button"
        ref={(button) => button?.focus()}
        onKeyDown={(event) => {
          if (event.repeat && (event.key === 'Enter' || event.key === ' '))
            event.preventDefault();
        }}
        onClick={() => bridge.retry()}
      >
        Reload game
      </button>
    </main>,
  );
});
