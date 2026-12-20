import { type KeyboardEvent, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { refreshModulePreloads } from '../packages/assets/src/index';
import './shell.css';

const element = document.getElementById('root');
if (!element) throw new Error('The game root is missing.');
const root = createRoot(element);

function ignoreRepeat(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.repeat && (event.key === 'Enter' || event.key === ' '))
    event.preventDefault();
}

function Reconnect() {
  const [status, setStatus] = useState<'ready' | 'checking' | 'offline'>(
    'ready',
  );
  async function retry() {
    if (status === 'checking') return;
    setStatus('checking');
    if (await refreshModulePreloads()) globalThis.location.reload();
    else setStatus('offline');
  }
  return (
    <main className="boot-trouble">
      <div>
        <h1>Who pulled the plug?</h1>
        <p role="alert">
          {status === 'offline'
            ? 'Still offline? Check your connection and try again.'
            : 'Hoof & Yeet couldn’t load. Check your connection.'}
        </p>
        <button
          type="button"
          aria-busy={status === 'checking'}
          aria-disabled={status === 'checking'}
          ref={(button) => button?.focus()}
          onKeyDown={ignoreRepeat}
          onClick={() => void retry()}
        >
          {status === 'checking' ? 'Checking…' : 'Reload game'}
        </button>
      </div>
    </main>
  );
}

// The game and Pixi are their own chunk, so the entry is only the shell. The
// chunk loads before the first render: a lazy() retry renders in slices, and
// Firefox then fetches every title picture twice, aborting the first request.
void import('../games/fury/src/index').then(
  ({ FuryApp }) => {
    root.render(<FuryApp />);
  },
  () => root.render(<Reconnect />),
);
