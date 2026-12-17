(() => {
  const splash = document.querySelector('#splash');
  if (!splash) return;

  const statusEl = document.querySelector('#splash-status');
  const fillEl = document.querySelector('#splash-fill');
  const tapEl = document.querySelector('#splash-tap');

  const params = new URLSearchParams(location.search);
  const skipMinDelay = params.has('level');
  const startedAt = performance.now();
  const MIN_SHOW_MS = skipMinDelay ? 120 : 750;

  let pct = 15;
  let ready = false;
  let dismissed = false;
  let resolveDone;
  const donePromise = new Promise(r => { resolveDone = r; });

  function renderProgress(nextPct, label) {
    pct = Math.max(pct, Math.min(100, nextPct));
    if (fillEl) fillEl.style.width = `${pct}%`;
    if (label && statusEl) statusEl.textContent = label;
  }

  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    splash.classList.add('is-leaving');
    setTimeout(() => {
      splash.hidden = true;
      resolveDone();
    }, 290);
  }

  splash.addEventListener('click', () => {
    if (ready) dismiss();
  });

  // Gentle organic fill while scripts parse
  const tick = setInterval(() => {
    if (ready || dismissed) {
      clearInterval(tick);
      return;
    }
    if (pct < 78) renderProgress(pct + 6);
  }, 110);

  window.__funnyFallSplash = Object.freeze({
    setProgress(value, label) {
      renderProgress(value, label);
    },
    finish() {
      ready = true;
      clearInterval(tick);
      renderProgress(100, 'Ready!');
      tapEl?.classList.add('visible');
      const wait = Math.max(0, MIN_SHOW_MS - (performance.now() - startedAt));
      setTimeout(dismiss, wait);
    },
    done: donePromise,
  });
})();
