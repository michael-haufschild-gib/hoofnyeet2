import { contextBridge, ipcRenderer } from 'electron';

let phase = 'opening';
contextBridge.exposeInMainWorld('furyProfile', {
  load: () => ipcRenderer.invoke('profile:load'),
  retry: () => {
    if (phase !== 'opening') return;
    phase = 'reloading';
    ipcRenderer.send('profile:retry');
  },
  commit: ({ key, revision, text }) =>
    ipcRenderer.invoke('profile:commit', { key, revision, text }),
  beforeExit: (finish, visibility) => {
    if (phase !== 'opening') throw new Error('Profile is no longer opening.');
    phase = 'playing';
    ipcRenderer.on('profile:visibility', (_event, value) => {
      if (value === 'visible' || value === 'hidden') visibility(value);
    });
    ipcRenderer.on('profile:finish', async (_event, id) => {
      try {
        const clean = (await finish()) === true;
        ipcRenderer.send('profile:finished', id, clean);
      } catch {
        ipcRenderer.send('profile:finished', id, false);
      }
    });
    ipcRenderer.send('profile:ready');
  },
});
