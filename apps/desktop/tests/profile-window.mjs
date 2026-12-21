import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { attachProfile } from '../main/window.mjs';
import { sourceOrigin } from '../main/origin.mjs';
import { localFiles } from '../main/files.mjs';

/** Exercise the installed close handshake against a real disposable profile. */
export async function profileWindow(t, choice = 0) {
  const root = await mkdtemp(join(tmpdir(), 'fury-window-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const ipc = new EventEmitter();
  const handlers = new Map();
  ipc.handle = (channel, fn) => handlers.set(channel, fn);
  const sent = [];
  const sender = {
    mainFrame: { url: sourceOrigin + '/' },
    send: (...row) => sent.push(row),
    isCrashed: () => false,
  };
  const frame = { sender, senderFrame: sender.mainFrame };
  const win = new EventEmitter();
  win.webContents = sender;
  win.isDestroyed = () => false;
  const events = [];
  win.close = () => {
    win.emit('close', { preventDefault: () => events.push('blocked') });
    events.push('closed');
  };
  const request = () =>
    win.listeners('close')[0]({
      preventDefault: () => events.push('held'),
    });
  const dialog = { showMessageBox: async () => ({ response: choice }) };
  attachProfile(win, ipc, localFiles(root), dialog);
  await handlers.get('profile:load')(frame);
  ipc.emit('profile:ready', frame);
  const commit = (revision, clean) =>
    handlers.get('profile:commit')(frame, {
      key: 'kiln:boot',
      text: JSON.stringify({
        version: 1,
        data: { token: null, clean, crashes: 0 },
      }),
      revision,
    });
  const finish = (ticket, ok, source = frame) =>
    ipc.listeners('profile:finished')[0](source, ticket, ok);
  return {
    root,
    events,
    dialog,
    request,
    finish,
    commit,
    sender,
    sent,
    win,
    handlers,
    frame,
  };
}
