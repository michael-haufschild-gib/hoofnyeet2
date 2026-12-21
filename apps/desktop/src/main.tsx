import { prefersReducedData, webPlatform } from '@kiln/platform';
import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { exitLifecycle, readProfile } from './bootstrap.ts';
import type { DesktopProfile, ProfileMirror } from './mirror.ts';
import '../../../player.css';
import './progress.css';

declare global {
  interface Window {
    readonly furyProfile: DesktopProfile;
  }
}
const element = document.getElementById('root');
if (!element) throw new Error('The game root is missing.');
const root = createRoot(element);
const bridge = window.furyProfile;

function SaveIssue({ mirror }: { mirror: ProfileMirror }) {
  const state = useSyncExternalStore(mirror.observe, mirror.status);
  if (state === 'saved' || state === 'writing') return null;
  return (
    <aside className="progress-warning" role="alert">
      {state === 'quota' ? 'Storage full.' : 'Save interrupted.'} Changes are
      still in memory.
      <button type="button" onClick={() => void mirror.drain()}>
        Retry save
      </button>
    </aside>
  );
}

async function start() {
  const [profile, game] = await Promise.all([
    bridge.load(),
    import('@game/fury'),
  ]);
  const mirror = readProfile(bridge, profile, game.FURY_SAVE);
  const lifecycle = exitLifecycle(bridge, mirror);
  const createPlatform = (container: HTMLElement) =>
    webPlatform(container, { kv: mirror, lifecycle });
  root.render(
    <>
      <game.FuryApp
        createPlatform={createPlatform}
        prepareRenderer={() => import('./view/shaders.ts')}
        prefersReducedData={prefersReducedData}
      />
      <SaveIssue mirror={mirror} />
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
        onClick={() => globalThis.location.reload()}
      >
        Reload game
      </button>
    </main>,
  );
});
