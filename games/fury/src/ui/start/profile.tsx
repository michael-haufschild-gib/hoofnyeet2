import { useSyncExternalStore } from 'react';
import type { ProfileMirror } from '../../../../../packages/platform/src/index';
/** Native writes finish after SaveStore has accepted the change in memory. */
export function SaveIssue({ mirror }: { mirror: ProfileMirror }) {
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
