// Runs before the installed Android JavaScript bridge inside each isolated page.
export function android({
  campaign = null,
  locked = false,
  deny = false,
  motor = false,
  saved,
}) {
  const game = 'hoof-and-yeet:fury';
  const records =
    saved ??
    [
      game,
      game + ':v1',
      game + ':keyboard',
      'kiln:boot',
      game + ':vibration',
    ].map((key) => ({
      key,
      text: key === game ? campaign : null,
      revision: 0,
    }));
  const handles = new Map();
  const phone = {
    records,
    calls: [],
    pulses: [],
    motorRegistered: motor !== 'missing',
    minimized: 0,
    active: true,
    deny,
    focus: { state: 'idle', sequence: 0, interruptedAt: 0 },
    errors: [],
  };
  function reply({ callbackId, pluginId, methodName }, result, save = false) {
    const data = JSON.stringify({
      callbackId,
      pluginId,
      methodName,
      save,
      ...result,
    });
    window.androidBridge.onmessage({ data });
  }
  function emit(name, data) {
    let count = 0;
    for (const call of handles.values()) {
      if (call.options.eventName !== name) continue;
      reply(call, { success: true, data }, true);
      count++;
    }
    return count;
  }
  phone.lease = (state) => {
    const { sequence, interruptedAt } = phone.focus;
    const lost = ['lost', 'interrupted', 'route'].includes(state);
    phone.focus = {
      state,
      sequence: sequence + 1,
      interruptedAt: lost ? sequence + 1 : interruptedAt,
    };
    emit('focusChange', phone.focus);
    return phone.focus;
  };
  phone.activity = (isActive) => {
    phone.active = isActive;
    return emit('appStateChange', { isActive });
  };
  phone.pop = () => emit('backButton', { canGoBack: false });
  phone.heat = (value) => emit('thermalChange', value);
  window.phone = phone;
  window.Capacitor = { DEBUG: false, isLoggingEnabled: false, Plugins: {} };
  window.CapacitorNativeConfig = { cookiesEnabled: false, httpEnabled: false };
  window.WEBVIEW_SERVER_URL = 'https://localhost';
  function commit({ key, text, revision, generation }) {
    const dest = records.find((record) => record.key === key);
    if (!dest || generation !== 'a1' || dest.revision >= revision)
      throw new Error('Unexpected write');
    dest.text = text;
    dest.revision = revision;
    return { revision, status: 'ok' };
  }
  function invoke(key, options) {
    switch (key) {
      case 'FuryProfile.load':
        return { generation: 'a1', records };
      case 'FuryProfile.commit':
        return commit(options);
      case 'FuryFocus.getState':
        return phone.focus;
      case 'FuryFocus.acquire':
        return phone.lease(phone.deny ? 'denied' : 'granted');
      case 'FuryFocus.abandon':
        return phone.lease('idle');
      case 'FuryThermal.start':
        return { sequence: 0, state: 'nominal' };
      case 'FuryHaptics.available':
        return { supported: motor };
      case 'FuryHaptics.impact':
        if (motor !== true || !phone.active) throw new Error('No active motor');
        phone.pulses.push(options.style);
        return;
      case 'App.getState':
        return { isActive: phone.active };
      case 'App.minimizeApp':
        phone.minimized++;
        return;
      case 'FuryThermal.stop':
        return;
      default:
        throw new Error(key);
    }
  }
  function receive(call) {
    const { callbackId, pluginId, methodName, options } = call;
    const key = pluginId + '.' + methodName;
    phone.calls.push(key);
    if (methodName === 'addListener') {
      handles.set(callbackId, call);
      return;
    }
    if (methodName === 'removeListener') {
      handles.delete(options.callbackId);
      return;
    }
    if (motor === 'failed' && key === 'FuryHaptics.available') {
      reply(call, { success: false, error: { message: 'no service' } });
      return;
    }
    if (locked && key === 'FuryProfile.load') {
      reply(call, { success: false, error: { message: 'device locked' } });
      return;
    }
    try {
      reply(call, { success: true, data: invoke(key, options) });
    } catch (error) {
      phone.errors.push(error.message);
      reply(call, { success: false, error: { message: error.message } });
    }
  }
  window.androidBridge = {
    postMessage: (encoded) =>
      queueMicrotask(() => receive(JSON.parse(encoded))),
  };
}
