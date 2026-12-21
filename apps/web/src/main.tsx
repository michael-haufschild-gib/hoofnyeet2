import { type KeyboardEvent, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { refreshModulePreloads } from '@kiln/assets';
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

// Load the title in one pass. A lazy() retry lets Firefox start and abort
// every title picture before fetching it again. The canvas loads separately.
void import('./player').then(
  ({ webPlayer }) => root.render(webPlayer),
  () => root.render(<Reconnect />),
);
