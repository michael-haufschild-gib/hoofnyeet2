// Both local smoke tests use the installed native JavaScript bridge. The OS
// plugin registry normally supplies these method signatures before game code.
(() => {
  const headers = {
    FuryProfile: ['load', 'commit'],
    FuryFocus: [
      'getState',
      'addListener',
      'removeListener',
      'acquire',
      'abandon',
    ],
    App: ['addListener', 'removeListener', 'getState', 'minimizeApp'],
    Haptics: ['impact'],
  };
  if (window.phone?.motorRegistered !== false)
    headers.FuryHaptics = window.androidBridge
      ? ['available', 'impact']
      : ['available'];
  // Keep WebKit on the unsupported-plugin path.
  if (window.androidBridge)
    headers.FuryThermal = ['addListener', 'removeListener', 'start', 'stop'];

  window.Capacitor.PluginHeaders = Object.entries(headers).map(
    ([name, methods]) => ({
      name,
      methods: methods.map((name) => ({
        name,
        rtype: name.endsWith('Listener') ? undefined : 'promise',
      })),
    }),
  );
})();
