import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import { FuryApp } from './fury/fury-app';
import './arcade/browser.css';
import './globals.css';
import './game-ui.css';
import './arcade/illustrations.css';
import './arcade/title.css';
import './arcade/title-layout.css';
import './arcade/buttons.css';
import './arcade/field.css';
import './arcade/hud.css';
import './arcade/pads.css';
import './arcade/in-field/signals.css';
import './arcade/in-field/bank.css';
import './arcade/replay.css';
import './arcade/lessons.css';
import './arcade/rehearsal.css';
import './scoreboard/results.css';
import './quick/choices.css';
import './quick/reveal.css';
import './scoreboard/verdict.css';
import './tour/itinerary.css';
import './tour/route.css';
import './tour/pit.css';
import './panels/shell.css';
import './panels/browse.css';
import './quick/free-play.css';
import './panels/settings.css';
import './panels/scrapbook.css';
import './post/postmark.css';
import './panels/studio.css';
import './fury/fury.css';

const Home = lazy(() => import('./page'));

// iOS versions before dynamic viewport units include the address bar in
// 100vh. Keep the pads in the visible area without following pinch zoom.
if (!CSS.supports('height', '100dvh')) {
  const fit = () => {
    const viewport = window.visualViewport;
    const height = viewport?.scale === 1 ? viewport.height : window.innerHeight;
    document.documentElement.style.setProperty(
      '--screen-h',
      Math.floor(height) + 'px',
    );
  };
  fit();
  window.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', fit);
  if (import.meta.hot)
    import.meta.hot.dispose(() => {
      window.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('resize', fit);
    });
}

const root = document.getElementById('root');
if (!root) throw new Error('The game root is missing.');
const query = new URLSearchParams(window.location.search);
const classic =
  ['classic', 'seed', 'mode', 'v', 'incident'].some((key) => query.has(key)) ||
  Reflect.get(window, '__hoofClassic') === true;
createRoot(root).render(
  classic ? (
    <Suspense fallback={null}>
      <Home />
    </Suspense>
  ) : (
    <FuryApp />
  ),
);
