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

  const path = [
    'Start kicking',
    'From start',
    'Pause',
    'Back to the violence',
    'Pause',
  ];
  let step = 0;
  function advance() {
    const warning = document.querySelector('[role=alert]');
    if (warning) {
      send('error ' + warning.textContent);
      return;
    }
    if (step === 2 && foreground()) return;
    if ((step === 2 || step === 4) && button('Back to the violence')) return;
    const control = button(path[step]);
    if (!control) return;
    send('found ' + path[step]);
    step++;
    if (step === 3) send('pause');
    else if (step === 4) send('return');
    else if (step === path.length) {
      observe.disconnect();
      const canvas = document.querySelector('canvas');
      if (!canvas?.width || !canvas.height || window.__kiln || window.__fury)
        send('error unexpected player');
      else send('pass');
    } else control.click();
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
