const sandbox = 'allow-pointer-lock allow-same-origin allow-scripts';

// YouTube enforces sandbox in the response header, which a meta element cannot do.
// https://developers.google.com/youtube/gaming/playables/reference/test_suite_guide
const policy = [
  "default-src 'none'",
  "script-src 'report-sample' 'self' 'unsafe-eval' 'unsafe-inline' blob: https://www.youtube.com/game_api/v0 https://www.youtube.com/game_api/v0/ https://www.youtube.com/game_api/v1 https://www.youtube.com/game_api/v1/",
  "object-src 'none'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "font-src 'self' data: https://fonts.googleapis.com https://fonts.gstatic.com",
  "connect-src 'self' blob: data:",
  'sandbox ' + sandbox,
  "base-uri 'self'",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
].join('; ');

/** Apply the published policy only to the entry document, leaving the ZIP bytes intact. */
export function portalResponse(entry, url, file) {
  if (url !== entry) return file;
  return { ...file, headers: { 'Content-Security-Policy': policy } };
}

/** Match the document restrictions even in engines that ignore the header's sandbox directive. */
export function portalFrame(entry) {
  return (
    '<!doctype html><style>body{margin:0}iframe{display:block;border:0;width:100vw;height:100vh}</style>' +
    '<iframe src="' +
    entry +
    '" sandbox="' +
    sandbox +
    '" allow="autoplay"></iframe>'
  );
}

function holdDownload(signal, download) {
  return new Promise((resolve, reject) => {
    if (!signal || signal.aborted) throw new Error('Missing recording signal');
    signal.addEventListener(
      'abort',
      () => {
        download.interrupted++;
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

function intercept(state) {
  const request = window.fetch;
  const { download, forbidden } = state;
  window.fetch = function (...args) {
    if (state.suspended) forbidden.push('fetch under pause');
    const name = String(args[0].url ?? args[0]).split('?')[0];
    if (state.interrupt && name.endsWith('/boing.mp3')) {
      if (++download.open === 1)
        return holdDownload(args[1]?.signal ?? args[0].signal, download);
    }
    return Reflect.apply(request, this, args);
  };
}

function watchDraws(state, gl) {
  if (!gl) return;
  for (const operation of [
    'drawArrays',
    'drawElements',
    'drawArraysInstanced',
    'drawElementsInstanced',
  ]) {
    const send = gl.prototype[operation];
    if (!send) continue;
    gl.prototype[operation] = function (...args) {
      state.draws++;
      return Reflect.apply(send, this, args);
    };
  }
}

// Observe a real kick in the unmodified player by matching the exact bytes of
// the two recordings that the director requests on a swing. Speakers stay disconnected.
function firstKick(timing, matches) {
  const sounds = new WeakMap();
  const prototype = BaseAudioContext.prototype;
  const decode = Reflect.get(prototype, 'decodeAudioData');
  prototype.decodeAudioData = function (bytes, ...args) {
    const body = new Uint8Array(bytes);
    const match = matches.find(
      ({ data }) =>
        data.length === body.length && data.every((v, i) => v === body[i]),
    );
    const ready = Reflect.apply(decode, this, [bytes, ...args]);
    if (match)
      void ready.then(
        (b) => sounds.set(b, match.sound),
        () => undefined,
      );
    return ready;
  };
  const source = AudioBufferSourceNode.prototype;
  const begin = Reflect.get(source, 'start');
  source.start = function (...args) {
    const result = Reflect.apply(begin, this, args);
    const sound = sounds.get(this.buffer);
    if (sound && timing.press !== undefined && timing.kick === undefined) {
      timing.kick = performance.now();
      timing.sound = sound;
    }
    return result;
  };
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.isTrusted && event.code === 'KeyA')
        timing.press ??= performance.now();
    },
    true,
  );
}

function opening(timing) {
  const monitor = new MutationObserver(() => {
    const action = document.querySelector('.fury-arena .fury-pause');
    if (!action?.getBoundingClientRect().width || document.body.inert) return;
    timing.arena = performance.now();
    monitor.disconnect();
  });
  monitor.observe(document.documentElement, { childList: true, subtree: true });
}

function playback(state) {
  // Count submitted frames on the real renderer without introducing a test clock.
  watchDraws(state, window.WebGLRenderingContext);
  watchDraws(state, window.WebGL2RenderingContext);
  const connect = Object.getOwnPropertyDescriptor(
    AudioNode.prototype,
    'connect',
  ).value;
  AudioNode.prototype.connect = function (target, ...args) {
    if (
      target instanceof AudioDestinationNode &&
      !(target.context instanceof OfflineAudioContext)
    )
      return target;
    return Reflect.apply(connect, this, [target, ...args]);
  };
}

function storage(forbidden) {
  for (const item of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(window, item, {
      get() {
        forbidden.push(item);
        throw new Error('Origin storage unavailable');
      },
    });
  }
  for (const item of ['visibilityState', 'hidden']) {
    Object.defineProperty(document, item, {
      get() {
        forbidden.push(item);
        return item === 'visibilityState' ? 'visible' : false;
      },
    });
  }
  const listenOn = document.addEventListener.bind(document);
  document.addEventListener = function (name, ...args) {
    if (name === 'visibilitychange') forbidden.push(name);
    return listenOn(name, ...args);
  };
}

function showFrame(events) {
  const loading = document.getElementById('saddling');
  const visible =
    loading?.checkVisibility?.({
      visibilityProperty: true,
      opacityProperty: true,
    }) ?? loading?.offsetHeight > 0;
  events.push(
    visible && loading?.textContent.includes('Loading') ? 'frame' : 'no-loader',
  );
}

function showGame(events) {
  const button = document.querySelector('button:not([disabled])');
  events.push(
    !document.getElementById('saddling') &&
      button?.getBoundingClientRect().width &&
      !document.body.inert
      ? 'ready'
      : 'too-early',
  );
}

// An eviction may end the page when the pause callback returns.
async function saveData(state, payload) {
  if (state.suspended || document.body.inert) {
    if (!state.finalWrite || new TextEncoder().encode(payload).length > 65536)
      state.forbidden.push('write under pause');
    state.finalWrite = false;
  }
  state.saved = payload;
  state.events.push('write');
}

function cloud(state, kind, wait) {
  const { forbidden, events } = state;
  let fail = kind === 'failed';
  let hang = kind === 'stalled';
  return {
    firstFrameReady() {
      state.timing.frame = performance.now();
      showFrame(events);
    },
    gameReady() {
      state.timing.ready = performance.now();
      showGame(events);
    },
    async loadData() {
      if (state.suspended) forbidden.push('read under pause');
      events.push('read');
      if (kind === 'hold') await wait;
      if (hang) {
        hang = false;
        await wait;
        return '{"version":99}';
      }
      if (fail) {
        fail = false;
        throw new Error('Read interrupted');
      }
      return state.saved;
    },
    saveData: (payload) => saveData(state, payload),
  };
}

function setup(kind, previous, matches) {
  const state = {
    saved: kind === 'future' ? '{"version":99}' : previous,
    timing: {},
    events: [],
    forbidden: [],
    draws: 0,
    suspended: false,
    finalWrite: false,
    interrupt: kind === 'failed',
    download: { open: 0, interrupted: 0 },
  };
  const { events, forbidden, download } = state;
  let lastKey;
  let active = false;
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  const hooks = new Map();
  const listen = (name) => (fn) => {
    if (hooks.has(name)) throw new Error('Duplicate subscription ' + name);
    hooks.set(name, fn);
    return () => hooks.delete(name);
  };
  storage(forbidden);
  playback(state);
  if (matches.length) {
    opening(state.timing);
    firstKick(state.timing, matches);
  }
  intercept(state);
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.code === 'Escape') lastKey = e;
    },
    true,
  );
  window.probe = {
    timing: state.timing,
    events,
    forbidden,
    download,
    get saved() {
      return state.saved;
    },
    get escape() {
      return lastKey?.defaultPrevented;
    },
    get draws() {
      return state.draws;
    },
    pause: () => {
      state.finalWrite = !state.suspended && events.includes('ready');
      state.suspended = true;
      try {
        hooks.get('pause')();
      } finally {
        state.finalWrite = false;
      }
    },
    resume: () => {
      state.suspended = false;
      hooks.get('resume')();
    },
    release,
    audio: (enabled) => {
      active = enabled;
      hooks.get('audio')(enabled);
    },
  };
  window.ytgame = {
    IN_PLAYABLES_ENV: true,
    system: {
      onPause: listen('pause'),
      onResume: listen('resume'),
      isAudioEnabled: () => active,
      onAudioEnabledChange: listen('audio'),
    },
    game: cloud(state, kind, wait),
  };
}

/** The local portal stand-in stays outside the uploaded ZIP. */
export function testPortal(kind, previous, matches) {
  const hooks = [
    opening,
    firstKick,
    holdDownload,
    intercept,
    watchDraws,
    playback,
    storage,
    showFrame,
    showGame,
    saveData,
    cloud,
    setup,
  ];
  return (
    '(()=>{' +
    hooks.map((fn) => fn.toString()).join('\n') +
    '\nsetup(' +
    JSON.stringify(kind) +
    ',' +
    JSON.stringify(previous) +
    ',' +
    JSON.stringify(matches) +
    ');})();'
  );
}
