import { contextBridge, ipcRenderer } from 'electron';

let bound = false;
contextBridge.exposeInMainWorld('furyProfile', {
  load: () => ipcRenderer.invoke('profile:load'),
  commit: ({ key, revision, text }) =>
    ipcRenderer.invoke('profile:commit', { key, revision, text }),
  beforeExit: (finish, visibility) => {
    if (bound) throw new Error('Profile listeners are already attached.');
    bound = true;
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
