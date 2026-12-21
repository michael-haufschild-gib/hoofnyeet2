import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  protocol,
  session,
} from 'electron';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { localFiles } from './files.mjs';
import { sourceOrigin } from './origin.mjs';
import { installedPlayer, offlineDirectory } from './profile.mjs';
import { attachProfile, desktopWindow, displayCommand } from './window.mjs';

app.enableSandbox();
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'fury',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
]);

function failed() {
  if (!app.commandLine.hasSwitch('user-data-dir') && installedPlayer(app))
    dialog.showErrorBox(
      'Hoof & Yeet',
      'Could not open the installed game or its save directory.',
    );
  else
    process.stderr.write(
      'Check the desktop player and supply --user-data-dir with a separate, writable profile.\n',
    );
  app.exit(1);
}

async function play(folder) {
  await app.whenReady();
  const root = app.getAppPath();
  const bundle = JSON.parse(await readFile(join(root, 'player.json'), 'utf8'));
  // No built-in reload shortcut can discard a pending checkpoint.
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'Hoof & Yeet',
        submenu: [
          { role: 'minimize' },
          displayCommand(process.platform),
          { role: 'quit' },
        ],
      },
    ]),
  );
  const game = desktopWindow(
    BrowserWindow,
    session.fromPartition('fury'),
    root,
    bundle,
    dialog,
  );
  attachProfile(game, ipcMain, localFiles(folder), dialog);
  // A second launch during startup must not expose the unpainted window.
  game.once('ready-to-show', () => {
    app.on('second-instance', () => {
      if (game.isDestroyed()) return;
      if (game.isMinimized()) game.restore();
      game.show();
      game.focus();
    });
  });
  app.on('window-all-closed', () => app.quit());
  await game.loadURL(sourceOrigin + '/');
}

try {
  const folder = offlineDirectory(app);
  if (app.requestSingleInstanceLock()) void play(folder).catch(failed);
  else app.quit();
} catch {
  failed();
}
