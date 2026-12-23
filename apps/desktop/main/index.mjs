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
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { localFiles } from './files.mjs';
import { installedPlayer, offlineDirectory } from './profile.mjs';
import { openDesktopStore } from './steam.mjs';
import { steamFiles } from './cloud.mjs';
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

let client;
function failed() {
  client?.close();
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

async function play(folder, store) {
  await app.whenReady();
  app.dock?.setIcon(join(app.getAppPath(), 'buttercup.png'));
  if (store.kind === 'unavailable') {
    const result = await dialog.showMessageBox({
      type: 'warning',
      title: 'Hoof & Yeet',
      message: 'Steam couldn’t open your profile.',
      detail:
        'Restart Steam and try again, or play with this computer’s separate offline save. The two saves stay separate.',
      buttons: ['Quit', 'Play offline'],
      defaultId: 0,
      cancelId: 0,
    });
    if (result.response !== 1) {
      app.quit();
      return;
    }
  }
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
    client,
  );
  const files = client
    ? client.observe(steamFiles(client.profile))
    : localFiles(folder);
  const open = attachProfile(game, ipcMain, files, dialog, client);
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
  await open();
}

function launch() {
  const folder = offlineDirectory(app);
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  const manifest = JSON.parse(
    readFileSync(join(app.getAppPath(), 'package.json'), 'utf8'),
  );
  const store = openDesktopStore(app, manifest, folder);
  if (store.kind === 'restart') {
    app.exit(0);
    return;
  }
  if (store.kind === 'steam') {
    client = store.client;
    app.once('will-quit', () => client.close());
  }
  void play(folder, store).catch(failed);
}
try {
  launch();
} catch {
  failed();
}
