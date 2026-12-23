import { EventEmitter } from 'node:events';
import type { ProfileRecord } from '../packages/platform/src/index';
import { FURY_SAVE } from '../games/fury/src/save/save';
import type { SteamCampaign } from '../apps/desktop/main/campaign.mjs';
import type { localFiles } from '../apps/desktop/main/files.mjs';
import { sourceOrigin } from '../apps/desktop/main/origin.mjs';
import { attachProfile } from '../apps/desktop/main/window.mjs';
import { inspectDesktopSave } from '../apps/desktop/src/bootstrap';

/** Wire a trusted renderer to the real profile handlers for a local or Steam campaign. */
export function mountDesktopProfile(
  files: ReturnType<typeof localFiles> | ReturnType<SteamCampaign['observe']>,
  store?: { attach(): void; activity(name: string): void },
) {
  const handlers = new Map();
  const ipc = Object.assign(new EventEmitter(), {
    handle(name: string, fn: unknown) {
      handlers.set(name, fn);
    },
  });
  const sender = {
    mainFrame: { url: sourceOrigin + '/' },
    isCrashed: () => false,
    send() {},
  };
  const event = { sender, senderFrame: sender.mainFrame };
  const win = Object.assign(new EventEmitter(), {
    webContents: sender,
    isDestroyed: () => false,
  });
  attachProfile(win, ipc, files, null, store);
  const load = (mode?: 'previous'): Promise<ProfileRecord[] | null> =>
    handlers.get(mode === 'previous' ? 'profile:previous' : 'profile:load')(
      event,
    );
  const inspect = async () => {
    const rows = await load();
    return inspectDesktopSave(FURY_SAVE, { load }, rows);
  };
  return { handlers, ipc, event, inspect, load };
}
