(() => {
  const send = (value) =>
    window.webkit.messageHandlers.trace.postMessage(String(value));
  window.addEventListener('error', (event) => send('error ' + event.message));
  window.addEventListener('unhandledrejection', (event) =>
    send('error ' + event.reason),
  );

  function button(name) {
    for (const node of document.querySelectorAll('button')) {
      if (node.disabled) continue;
      const ref = document.getElementById(node.getAttribute('aria-labelledby'));
      const label =
        node.getAttribute('aria-label') || ref?.textContent || node.textContent;
      if (label.trim().toLowerCase() === name.toLowerCase()) return node;
    }
    return null;
  }

  function foreground() {
    if (document.visibilityState !== 'hidden') return false;
    const resume = button('Back to the violence');
    if (!resume) return false;
    // The command-line panel is offscreen. Deliver one foreground notification,
    // then explicitly press Resume. The real native app pause follows separately.
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    send('foreground');
    resume.click();
    return true;
  }

  function watch(control) {
    if (!button('Keep kicking level 16')) return send('error missing level 16');
    send('watch');
    control.click();
  }

  function finish() {
    observe.disconnect();
    const canvas = document.querySelector('.fury-canvas canvas');
    if (!canvas?.width || !canvas.height || window.__kiln || window.__fury)
      send('error unexpected player');
    else send('pass');
  }

  const path = [
    ['Start kicking'],
    ['From start'],
    ['Pause', () => send('pause')],
    ['Back to the violence', () => send('return')],
    ['Pause'],
    ['Flee to the title'],
    ['Start kicking'],
    ['Give me a challenge'],
    ['Pause', () => requestAnimationFrame(() => send('challenge frame'))],
    // An unattended real death banks the level and its retry countdown.
    ['Title'],
    ['I wanna watch', watch],
    ['Watch level 1'],
    ['Stop'],
    [
      'Keep kicking level 16',
      (control) => {
        send('continue');
        control.click();
      },
    ],
    ['Pause'],
    ['Back to the violence'],
    ['Pause', finish],
  ];
  let step = 0;
  function advance() {
    const warning = document.querySelector('[role=alert]');
    if (warning) {
      send('error ' + warning.textContent);
      return;
    }
    const [name, act] = path[step];
    if (name === 'Pause' && button('Back to the violence')) {
      foreground();
      return;
    }
    // Stop is available during loading too. Require a CPU win and its real choice.
    if (
      name === 'Stop' &&
      !document.querySelector('.fury-screen .fury-perk[data-chosen]:disabled')
    )
      return;
    const control = button(name);
    if (!control) return;
    send('found ' + name);
    step++;
    if (act) act(control);
    else control.click();
  }
  window.addEventListener('appActive', () => {
    const play = button('Back to the violence');
    if (!play) send('error game resumed without player consent');
    else play.click();
  });
  const observe = new MutationObserver(advance);
  window.addEventListener('DOMContentLoaded', () => {
    if (
      location.origin !== 'capacitor://localhost' ||
      window.Capacitor.getPlatform() !== 'ios'
    ) {
      send('error unexpected origin');
      return;
    }
    observe.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    advance();
  });
})();
