import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { openMobile } from './native.ts';
import '../../../player.css';
import '../../../installed.css';

const element = document.getElementById('root');
if (!element) throw new Error('The game root is missing.');
const root = createRoot(element);

function Installed({ app }: { app: Awaited<ReturnType<typeof openMobile>> }) {
  useEffect(
    () => () => {
      void app.close();
    },
    [app],
  );
  const { game, services, mirror } = app;
  return (
    <>
      <game.FuryApp {...services} />
      <game.SaveIssue mirror={mirror} />
    </>
  );
}

void openMobile().then(
  (app) => root.render(<Installed app={app} />),
  () =>
    root.render(
      <main className="profile-unavailable" role="alert">
        <h1>Couldn’t open the game</h1>
        <p>
          Unlock your device and try again. Your last save stays on this device.
        </p>
        <button type="button" onClick={() => globalThis.location.reload()}>
          Try again
        </button>
      </main>,
    ),
);
