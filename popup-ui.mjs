import { validateProfileName, RESCUE_COIN_COST } from './player.mjs';
import { formatToyLabel } from './flow-state.mjs';

const ORB_SVGS = {
  sound: {
    on: `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M5 12.5h5.2L17 7v18l-6.8-5.5H5a1.5 1.5 0 0 1-1.5-1.5v-4A1.5 1.5 0 0 1 5 12.5z" fill="currentColor"/><path d="M21 11.2a6.6 6.6 0 0 1 0 9.6M24.2 8a11 11 0 0 1 0 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`,
    off: `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M5 12.5h5.2L17 7v18l-6.8-5.5H5a1.5 1.5 0 0 1-1.5-1.5v-4A1.5 1.5 0 0 1 5 12.5z" fill="currentColor" opacity=".82"/><path d="M21.5 12l6.5 8M28 12l-6.5 8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>`,
  },
  music: {
    on: `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M12.5 22.5V9.2l13-2.7v13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M12.5 13l13-2.7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="9.5" cy="23" r="3.4" fill="currentColor"/><circle cx="22.5" cy="20" r="3.4" fill="currentColor"/></svg>`,
    off: `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M12.5 22.5V9.2l13-2.7v13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/><circle cx="9.5" cy="23" r="3.2" fill="currentColor" opacity=".75"/><circle cx="22.5" cy="20" r="3.2" fill="currentColor" opacity=".75"/><path d="M5 6l22 20" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>`,
  },
  vibration: {
    on: `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><rect x="10.5" y="5.5" width="11" height="21" rx="2.6" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="16" cy="22.6" r="1.2" fill="currentColor"/><path d="M6.5 11.5c-1.4 2.4-1.4 6.6 0 9M25.5 11.5c1.4 2.4 1.4 6.6 0 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
    off: `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><rect x="10.5" y="5.5" width="11" height="21" rx="2.6" fill="none" stroke="currentColor" stroke-width="2.5" opacity=".78"/><circle cx="16" cy="22.6" r="1.2" fill="currentColor" opacity=".78"/><path d="M5 6l22 20" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>`,
  },
};

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

export function createPopupManager({ audio } = {}) {
  const panel = document.querySelector('#game-panel');
  let generation = 0;
  let dismissHandler = null;
  let lifeTimerTextEl = null;

  function playSfx(name) {
    audio?.playSfx?.(name);
  }

  function closePopup(after, reason = 'dismiss') {
    if (!panel?.open || panel.dataset.closing) return;
    const token = ++generation;
    panel.dataset.closing = String(token);
    playSfx('popupClose');
    lifeTimerTextEl = null;
    const finish = () => {
      if (panel.dataset.closing !== String(token)) return;
      delete panel.dataset.closing;
      panel.close(reason);
      after?.();
    };
    const exit = typeof panel.animate === 'function'
      ? panel.animate(
          [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(6px) scale(0.94)' }],
          { duration: 165, easing: 'ease-in' }
        )
      : null;
    if (exit?.finished) exit.finished.then(finish, finish);
    else finish();
  }

  panel.addEventListener('cancel', e => {
    e.preventDefault();
    if (panel.dataset.locked === '1') return;
    const cb = dismissHandler;
    dismissHandler = null;
    closePopup(cb, 'cancel');
  });

  panel.querySelector('.popup-close').addEventListener('click', () => {
    if (panel.dataset.locked === '1') return;
    const cb = dismissHandler;
    dismissHandler = null;
    closePopup(cb, 'close');
  });

  function openPanel({ title, kind = 'notice', content, actions = [], locked = false, walletCoins, onDismiss }) {
    const wasOpen = Boolean(panel.open && !panel.dataset.closing);
    generation++;
    if (panel.dataset.closing) delete panel.dataset.closing;
    panel.dataset.kind = kind;
    panel.dataset.locked = locked ? '1' : '0';
    dismissHandler = onDismiss || null;
    lifeTimerTextEl = null;

    panel.querySelector('.popup-close-form').hidden = locked;
    panel.querySelector('#panel-title').textContent = title;

    const body = panel.querySelector('.panel-body');
    const nodes = [];
    if (walletCoins !== undefined) {
      const pill = el('div', 'popup-wallet');
      const img = document.createElement('img');
      img.src = 'assets/home_icon_coin.png';
      img.alt = '';
      pill.append(img, el('b', '', Number(walletCoins).toLocaleString()));
      nodes.push(pill);
    }
    if (typeof content === 'string') nodes.push(el('p', 'popup-note', content));
    else if (content) nodes.push(content);
    body.replaceChildren(...nodes);
    body.scrollTop = 0;

    const bar = panel.querySelector('.panel-actions');
    bar.replaceChildren();
    for (const actSpec of actions) {
      const btn = el('button', `plush-action ${actSpec.tone || 'green'}`, actSpec.label);
      btn.type = 'button';
      btn.disabled = Boolean(actSpec.disabled);
      btn.addEventListener('click', () => {
        playSfx('uiClick');
        if (actSpec.keepOpen) {
          actSpec.act?.();
        } else {
          dismissHandler = null;
          closePopup(() => actSpec.act?.(), 'action');
        }
      });
      bar.append(btn);
    }

    const wrap = panel.querySelector('.popup-wrap');
    if (wasOpen) {
      wrap.classList.remove('popup-swap');
      void wrap.offsetWidth;
      wrap.classList.add('popup-swap');
    } else {
      playSfx('popupOpen');
      panel.showModal();
    }
  }

  function buildToggles(settings, onToggle) {
    const row = el('div', 'settings-orbs');
    const items = [
      ['sound', 'Sound'],
      ['music', 'Music'],
      ['vibration', 'Vibrate'],
    ];
    for (const [key, label] of items) {
      const col = el('div', 'settings-orb-col');
      const btn = el('button', 'settings-orb');
      btn.type = 'button';
      const sync = on => {
        btn.setAttribute('aria-pressed', String(on));
        btn.innerHTML = on ? ORB_SVGS[key].on : ORB_SVGS[key].off;
      };
      sync(Boolean(settings[key]));
      btn.addEventListener('click', () => {
        const nextVal = onToggle(key);
        sync(nextVal);
        playSfx('uiClick');
      });
      col.append(btn, el('span', '', label));
      row.append(col);
    }
    return row;
  }

  function confirmLifeLoss(actionLabel, onConfirm, onCancel) {
    const wrap = el('div', 'popup-story');
    const img = document.createElement('img');
    img.className = 'hero-ico';
    img.src = 'assets/home_icon_heart.png';
    img.alt = '';
    wrap.append(
      img,
      el('p', 'popup-note', 'Leaving now will cost 1 heart!'),
      el('p', 'popup-sub', `Are you sure you want to ${actionLabel.toLowerCase()}?`)
    );
    openPanel({
      title: 'Lose a Heart?',
      kind: 'confirm-life',
      content: wrap,
      onDismiss: onCancel,
      actions: [
        { label: `Yes, ${actionLabel}`, tone: 'red', act: onConfirm },
        { label: 'Keep Playing', tone: 'green', act: onCancel },
      ],
    });
  }

  function openPausePopup({ level, settings, moves, unlimited, onToggle, onResume, onRestart, onHome }) {
    const box = document.createDocumentFragment();
    box.append(el('p', 'popup-sub', `Level ${level}`));
    box.append(buildToggles(settings, onToggle));

    const pair = el('div', 'pause-pair');
    const restartBtn = el('button', 'plush-action blue', 'Restart');
    restartBtn.type = 'button';
    restartBtn.addEventListener('click', () => {
      playSfx('uiClick');
      if (moves > 0 && !unlimited) {
        confirmLifeLoss('Restart', onRestart, () => openPausePopup({ level, settings, moves, unlimited, onToggle, onResume, onRestart, onHome }));
      } else {
        dismissHandler = null;
        closePopup(onRestart, 'restart');
      }
    });

    const homeBtn = el('button', 'plush-action blue', 'Home');
    homeBtn.type = 'button';
    homeBtn.addEventListener('click', () => {
      playSfx('uiClick');
      if (moves > 0 && !unlimited) {
        confirmLifeLoss('Go Home', onHome, () => openPausePopup({ level, settings, moves, unlimited, onToggle, onResume, onRestart, onHome }));
      } else {
        dismissHandler = null;
        closePopup(onHome, 'home');
      }
    });
    pair.append(restartBtn, homeBtn);
    box.append(pair);

    openPanel({
      title: 'Paused',
      kind: 'pause',
      content: box,
      onDismiss: onResume,
      actions: [
        { label: '▶ Resume', tone: 'green', act: onResume },
      ],
    });
  }

  function openSettingsPopup({ settings, currentLevel, maxLevel = 120, onToggle, onToggleFps, onFullscreen, onJumpLevel, onResetProgress }) {
    const box = document.createDocumentFragment();
    box.append(buildToggles(settings, onToggle));

    const extra = el('div', 'settings-extra');

    const row1 = el('div', 'settings-row');
    const fpsBtn = el('button', 'mini-btn', settings.showFps ? 'FPS: ON' : 'FPS: OFF');
    fpsBtn.type = 'button';
    fpsBtn.addEventListener('click', () => {
      const next = onToggleFps();
      fpsBtn.textContent = next ? 'FPS: ON' : 'FPS: OFF';
      playSfx('uiClick');
    });
    const fsBtn = el('button', 'mini-btn', document.fullscreenElement ? 'Exit Full' : 'Fullscreen');
    fsBtn.type = 'button';
    fsBtn.addEventListener('click', () => {
      onFullscreen();
      playSfx('uiClick');
    });
    row1.append(fpsBtn, fsBtn);
    extra.append(row1);

    const row2 = el('div', 'settings-row');
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Select level');
    for (let i = 1; i <= maxLevel; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = `Level ${i}${i <= 8 ? ' (Ref)' : i >= 101 ? ' (Atelier)' : ''}`;
      if (i === currentLevel) opt.selected = true;
      select.append(opt);
    }
    const playJumpBtn = el('button', 'mini-btn', 'Play');
    playJumpBtn.type = 'button';
    playJumpBtn.addEventListener('click', () => {
      const target = Number(select.value) || 1;
      dismissHandler = null;
      closePopup(() => onJumpLevel(target), 'jump');
    });
    row2.append(select, playJumpBtn);
    extra.append(row2);

    const row3 = el('div', 'settings-row');
    let armed = false;
    const resetBtn = el('button', 'mini-btn warn', 'Reset Progress');
    resetBtn.type = 'button';
    resetBtn.style.width = '100%';
    resetBtn.addEventListener('click', () => {
      playSfx('uiClick');
      if (!armed) {
        armed = true;
        resetBtn.textContent = 'Tap Again to Confirm Reset';
        return;
      }
      dismissHandler = null;
      closePopup(onResetProgress, 'reset');
    });
    row3.append(resetBtn);
    extra.append(row3);

    box.append(extra);

    openPanel({
      title: 'Settings',
      kind: 'settings',
      content: box,
      actions: [{ label: 'Done', tone: 'green' }],
    });
  }

  function openWinPopup({ level, awarded, firstCompletion, newToys = [], getThumbnail, isLastLevel, onNext, onHome }) {
    const story = el('div', 'popup-story');
    const img = document.createElement('img');
    img.className = 'hero-ico';
    img.src = 'assets/panda.png';
    img.alt = '';

    const rewardPill = el('div', 'win-reward-pill');
    const coinImg = document.createElement('img');
    coinImg.src = 'assets/home_icon_coin.png';
    coinImg.alt = '';
    rewardPill.append(coinImg, el('span', '', `+${awarded} Coins`));

    story.append(
      img,
      el('p', 'popup-note', isLastLevel ? `All 120 Levels Complete!` : `Level ${level} Cleared!`),
      rewardPill,
      el('p', 'popup-sub', firstCompletion ? 'First clear bonus!' : 'Replay bonus')
    );

    if (newToys.length) {
      const strip = el('div', 'new-toys-strip');
      strip.append(el('div', '', `New Toy Unlocked:`));
      for (const id of newToys) {
        const chip = el('span', 'new-toy-chip');
        const thumbUrl = getThumbnail?.(id);
        if (thumbUrl) {
          const ti = document.createElement('img');
          ti.src = thumbUrl;
          ti.alt = '';
          chip.append(ti);
        }
        chip.append(document.createTextNode(formatToyLabel(id)));
        strip.append(chip);
      }
      story.append(strip);
    }

    openPanel({
      title: 'Victory!',
      kind: 'win',
      locked: true,
      content: story,
      actions: [
        { label: isLastLevel ? 'Back to Home' : `Next Level ${level + 1}`, tone: 'green', act: isLastLevel ? onHome : onNext },
        ...(isLastLevel ? [] : [{ label: 'Home', tone: 'blue', act: onHome }]),
      ],
    });
  }

  function openLosePopup({ level, freeRescueLeft, coins, onRescueFree, onRescueCoins, onRetry, onHome }) {
    const story = el('div', 'popup-story');
    const img = document.createElement('img');
    img.className = 'hero-ico';
    img.src = 'assets/home_icon_heart.png';
    img.alt = '';
    story.append(
      img,
      el('p', 'popup-note', freeRescueLeft ? 'Tray full! Clear 3 slots for free.' : 'Tray full! Clear 3 slots to continue?'),
      el('p', 'popup-sub', `Level ${level}`)
    );

    const canAfford = coins >= RESCUE_COIN_COST;
    const rescueAction = freeRescueLeft
      ? { label: 'Clear 3 · FREE', tone: 'green', act: onRescueFree }
      : {
          label: `Clear 3 · ${RESCUE_COIN_COST} Coins`,
          tone: 'amber',
          disabled: !canAfford,
          act: onRescueCoins,
        };

    openPanel({
      title: 'Out of Space!',
      kind: 'lose',
      locked: true,
      walletCoins: coins,
      content: story,
      actions: [
        rescueAction,
        { label: 'Retry (-1 Heart)', tone: 'blue', act: onRetry },
        { label: 'Home', tone: 'red', act: onHome },
      ],
    });
  }

  function openDailyPopup({ status, onClaim }) {
    const box = el('div', 'popup-story');
    const grid = el('div', 'daily-grid');
    status.rewards.forEach((amt, idx) => {
      const cell = el('div', 'daily-cell');
      const claimedBefore = idx < (status.streak % 7) || (!status.canClaim && idx === (status.dayIndex === 0 && status.streak > 0 ? 6 : status.dayIndex - 1));
      if (idx === status.dayIndex && status.canClaim) cell.classList.add('current');
      else if (claimedBefore) cell.classList.add('claimed');
      const ico = document.createElement('img');
      ico.src = idx === 6 ? 'assets/shop_coin_3.png' : 'assets/shop_coin_1.png';
      ico.alt = '';
      cell.append(el('span', '', `Day ${idx + 1}`), ico, el('b', '', `+${amt}`));
      grid.append(cell);
    });
    box.append(
      grid,
      el('p', 'popup-sub', status.canClaim ? `Today's reward: +${status.rewards[status.dayIndex]} Coins` : 'Already claimed today. Come back tomorrow!')
    );

    openPanel({
      title: 'Daily Bonus',
      kind: 'daily',
      content: box,
      actions: status.canClaim
        ? [{ label: `Claim +${status.rewards[status.dayIndex]} Coins`, tone: 'green', act: onClaim }]
        : [{ label: 'Nice!', tone: 'blue' }],
    });
  }

  function openLivesPopup({ display, coins, onRefill, onOpenShop }) {
    const box = el('div', 'popup-story');
    const img = document.createElement('img');
    img.className = 'hero-ico';
    img.src = display.unlimited ? 'assets/shop_unlimited_heart.png' : 'assets/home_icon_heart.png';
    img.alt = '';

    const mainText = el('p', 'popup-note', display.unlimited ? `Unlimited Hearts (${display.sub})` : `${display.lives} / 5 Hearts`);
    const subText = el('p', 'popup-sub', display.isFull ? (display.unlimited ? 'Play freely without losing hearts!' : 'Hearts are full!') : `Next heart in ${display.sub}`);
    lifeTimerTextEl = { mainText, subText };

    box.append(img, mainText, subText);
    const actions = [];
    if (!display.isFull && !display.unlimited) {
      actions.push({
        label: 'Refill Full · 150 Coins',
        tone: 'green',
        disabled: coins < 150,
        act: onRefill,
      });
      actions.push({ label: 'Get Coins in Shop', tone: 'amber', act: onOpenShop });
    } else {
      actions.push({ label: 'Great!', tone: 'green' });
    }

    openPanel({
      title: 'Lives',
      kind: 'lives',
      walletCoins: coins,
      content: box,
      actions,
    });
  }

  function openProfilePopup({ player, stats, onSaveName }) {
    const box = el('div', 'popup-story');
    const img = document.createElement('img');
    img.className = 'hero-ico';
    img.src = 'assets/home_avatar_panda.png';
    img.alt = '';

    const input = document.createElement('input');
    input.className = 'popup-input';
    input.type = 'text';
    input.maxLength = 24;
    input.value = player.name;
    input.setAttribute('aria-label', 'Player name');

    const errLine = el('p', 'popup-sub', '');
    errLine.style.color = '#dc2626';

    const statsLine = el('p', 'popup-sub', `Levels: ${stats.completed}/120 • Toys: ${stats.toysUnlocked}/${stats.toysTotal} • Triples: ${stats.matches}`);
    box.append(img, input, errLine, statsLine);

    openPanel({
      title: 'Profile',
      kind: 'profile',
      content: box,
      actions: [
        {
          label: 'Save Name',
          tone: 'green',
          keepOpen: true,
          act: () => {
            const check = validateProfileName(input.value);
            if (!check.valid) {
              errLine.textContent = check.error;
              return;
            }
            onSaveName(check.value);
            closePopup();
          },
        },
      ],
    });
  }

  return {
    openPanel,
    closePopup,
    isOpen: () => Boolean(panel?.open && !panel.dataset.closing),
    updateLiveLifeText(display) {
      if (!lifeTimerTextEl || !panel?.open || panel.dataset.kind !== 'lives') return;
      lifeTimerTextEl.mainText.textContent = display.unlimited ? `Unlimited Hearts (${display.sub})` : `${display.lives} / 5 Hearts`;
      lifeTimerTextEl.subText.textContent = display.isFull ? (display.unlimited ? 'Play freely without losing hearts!' : 'Hearts are full!') : `Next heart in ${display.sub}`;
    },
    openPausePopup,
    openSettingsPopup,
    openWinPopup,
    openLosePopup,
    openDailyPopup,
    openLivesPopup,
    openProfilePopup,
  };
}
