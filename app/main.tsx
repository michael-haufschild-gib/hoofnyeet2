import { createRoot } from 'react-dom/client';
import './shell.css';

const element = document.getElementById('root');
if (!element) throw new Error('The game root is missing.');
const root = createRoot(element);
// The game and Pixi are their own chunk, so the entry is only the shell. The
// chunk loads before the first render: a lazy() retry renders in slices, and
// Firefox then fetches every title picture twice, aborting the first request.
void import('../games/fury/src/index').then(({ FuryApp }) => {
  root.render(<FuryApp />);
});
