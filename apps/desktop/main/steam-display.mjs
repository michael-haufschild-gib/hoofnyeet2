/** Electron switches have to be set before the first renderer. Only Windows builds opt into this presenter. */
export function prepareSteamDisplay(app, system, mode) {
  if (app.isReady()) throw new Error('Start Steam before Electron is ready.');
  if (mode === 'native' && (system === 'darwin' || system === 'win32')) return;
  if (system !== 'win32' || !['composition', 'legacy'].includes(mode))
    throw new Error('Unsupported Steam presenter.');
  app.commandLine.appendSwitch('in-process-gpu');
  if (mode === 'legacy')
    app.commandLine.appendSwitch('disable-direct-composition');
}

function available(win) {
  return (
    !win.isDestroyed() &&
    !win.webContents.isCrashed() &&
    win.isVisible() &&
    !win.isMinimized()
  );
}

// The binding shows the same native layer again on focus after a cancelled quit.
function nativeSurface(sdk, win, warn) {
  let tried = false;
  function install() {
    if (tried || !available(win)) return;
    tried = true;
    if (!sdk.isOverlayAvailable()) {
      warn('Steam overlay helper unavailable');
      return;
    }
    const attached =
      sdk.addElectronSteamOverlay(win, {
        title: 'Hoof & Yeet',
        fps: 60,
        vsync: true,
      }) === true;
    if (!attached) warn('Steam overlay attachment failed');
  }
  return install;
}

function refreshOverlay(sdk, window, native, setActive) {
  // Steam may report false until it has hooked a surface in the main process.
  native?.();
  if (!sdk.utils.isOverlayEnabled()) {
    setActive(false);
    return;
  }
  if (sdk.utils.overlayNeedsPresent()) window.webContents.invalidate();
}

function watchOverlay(sdk, setActive, warn) {
  try {
    return sdk.overlay.onGameOverlayActivated((event) =>
      setActive(event?.active),
    );
  } catch (error) {
    warn('Steam overlay events unavailable', error);
    return undefined;
  }
}

/** Deliver pause edges from Steam and request a repaint for idle toasts without advancing game time. */
export function gameOverlay(sdk, mode, warn) {
  let window;
  let ready = false;
  let visible = false;
  let native;
  let changed;
  let off;
  function setActive(active) {
    if (!window || typeof active !== 'boolean' || visible === active) return;
    visible = active;
    changed?.(visible);
  }
  function attach(game, onChange) {
    window = game;
    changed = onChange;
    if (mode === 'native') native = nativeSurface(sdk, game, warn);
    game.webContents.once('did-finish-load', () => {
      ready = true;
    });
    off = watchOverlay(sdk, setActive, warn);
  }
  function present() {
    if (!ready || !window || !available(window)) return;
    refreshOverlay(sdk, window, native, setActive);
  }
  function close() {
    ready = false;
    changed = undefined;
    window = undefined;
    if (typeof off === 'function') off();
  }
  return { attach, present, close };
}
