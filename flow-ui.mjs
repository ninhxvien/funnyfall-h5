import { nextUncompleted, isLevelUnlocked } from './flow-state.mjs';
import { SHOP_ITEMS, FREE_COIN_COOLDOWN_MS, formatCountdownMMSS } from './player.mjs';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function buildTopBar({ player, lifeDisplay, onProfile, onLives, onShop, onSettings }) {
  const bar = el('header', 'top-bar');

  const profBtn = el('button', 'top-icon-btn');
  profBtn.type = 'button';
  profBtn.setAttribute('aria-label', `Profile: ${player.name}`);
  const profImg = document.createElement('img');
  profImg.src = 'assets/home_avatar_panda.png';
  profImg.alt = '';
  profBtn.append(profImg);
  profBtn.addEventListener('click', onProfile);

  const lifePill = el('button', 'top-pill');
  lifePill.type = 'button';
  lifePill.setAttribute('aria-label', 'Lives');
  const lifeIco = document.createElement('img');
  lifeIco.className = 'top-pill-ico';
  lifeIco.src = lifeDisplay.unlimited ? 'assets/shop_unlimited_heart.png' : 'assets/home_icon_heart.png';
  lifeIco.alt = '';
  const lifeMain = el('span', 'top-pill-main');
  const lifeStrong = el('strong', '', lifeDisplay.label);
  const lifeSmall = el('small', '', lifeDisplay.sub);
  lifeMain.append(lifeStrong, lifeSmall);
  const lifePlus = el('span', 'top-pill-plus', lifeDisplay.isFull ? '✓' : '+');
  lifePill.append(lifeIco, lifeMain, lifePlus);
  lifePill.addEventListener('click', onLives);

  const coinPill = el('button', 'top-pill');
  coinPill.type = 'button';
  coinPill.setAttribute('aria-label', 'Coins');
  const coinIco = document.createElement('img');
  coinIco.className = 'top-pill-ico';
  coinIco.src = 'assets/home_icon_coin.png';
  coinIco.alt = '';
  const coinMain = el('span', 'top-pill-main');
  coinMain.append(el('strong', '', Number(player.coins).toLocaleString()), el('small', '', 'Coins'));
  const coinPlus = el('span', 'top-pill-plus', '+');
  coinPill.append(coinIco, coinMain, coinPlus);
  coinPill.addEventListener('click', onShop);

  const setBtn = el('button', 'top-icon-btn');
  setBtn.type = 'button';
  setBtn.setAttribute('aria-label', 'Settings');
  const setImg = document.createElement('img');
  setImg.src = 'assets/home_icon_settings.png';
  setImg.alt = '';
  setBtn.append(setImg);
  setBtn.addEventListener('click', onSettings);

  bar.append(profBtn, lifePill, coinPill, setBtn);
  return { bar, lifeStrong, lifeSmall, lifePlus, lifeIco };
}

function buildBottomDock({ activeTab, onSwitchTab }) {
  const nav = el('nav', 'bottom-dock');
  nav.setAttribute('aria-label', 'Main navigation');
  const tabs = [
    ['shop', 'Shop', 'assets/home_tab_shop.png'],
    ['home', 'Home', 'assets/home_tab_home.png'],
    ['toys', 'Toys', 'assets/home_tab_claw.png'],
  ];
  for (const [id, label, icon] of tabs) {
    const btn = el('button', `dock-tab${activeTab === id ? ' active' : ''}`);
    btn.type = 'button';
    btn.dataset.tab = id;
    const img = document.createElement('img');
    img.src = icon;
    img.alt = '';
    btn.append(img, el('span', '', label));
    btn.addEventListener('click', () => onSwitchTab(id));
    nav.append(btn);
  }
  return nav;
}

export function renderHome({ root, player, catalog, dailyStatus, lifeDisplay, getThumbnail, actions }) {
  const { bar, lifeStrong, lifeSmall, lifePlus, lifeIco } = buildTopBar({
    player,
    lifeDisplay,
    onProfile: actions.onProfile,
    onLives: actions.onLives,
    onShop: () => actions.onSwitchTab('shop'),
    onSettings: actions.onSettings,
  });

  const body = el('div', 'home-body');

  const logo = el('div', 'pd-logo pd-logo--sm');
  logo.innerHTML = 'FUNNY <b>FALL</b>';

  const heroRow = el('div', 'home-hero-row');

  const dailyBtn = el('button', 'home-side-btn left');
  dailyBtn.type = 'button';
  const dImg = document.createElement('img');
  dImg.src = 'assets/home_card_chest.png';
  dImg.alt = '';
  dailyBtn.append(dImg, el('span', '', 'Daily'));
  if (dailyStatus.canClaim) dailyBtn.append(el('span', 'badge-dot'));
  dailyBtn.addEventListener('click', actions.onDaily);

  const panda = document.createElement('img');
  panda.className = 'home-panda';
  panda.src = 'assets/panda.png';
  panda.alt = 'Panda Drop';

  const levelsBtn = el('button', 'home-side-btn right');
  levelsBtn.type = 'button';
  const lImg = document.createElement('img');
  lImg.src = 'assets/pd_claw.png';
  lImg.alt = '';
  levelsBtn.append(lImg, el('span', '', 'Levels'));
  levelsBtn.addEventListener('click', actions.onOpenLevels);

  heroRow.append(dailyBtn, panda, levelsBtn);

  // Toy Shelf (first 10 toys preview, tap opens Toys Collection)
  const unlockedSet = new Set(player.progress.unlockedToys);
  const shelfBtn = el('button', 'shelf-card');
  shelfBtn.type = 'button';
  const shelfHead = el('div', 'shelf-head');
  shelfHead.append(
    el('strong', '', 'Toy Shelf'),
    el('span', '', `${unlockedSet.size} / ${catalog.length}`)
  );
  const shelfGrid = el('div', 'shelf-grid');
  for (const toy of catalog.slice(0, 10)) {
    const slot = el('div', `shelf-slot${unlockedSet.has(toy.id) ? ' unlocked' : ''}`);
    if (unlockedSet.has(toy.id)) {
      const thumb = getThumbnail?.(toy.id);
      if (thumb) {
        const ti = document.createElement('img');
        ti.src = thumb;
        ti.alt = toy.label;
        slot.append(ti);
      } else {
        slot.append(el('span', '', '★'));
      }
    } else {
      slot.append(el('span', '', '?'));
    }
    shelfGrid.append(slot);
  }
  shelfBtn.append(shelfHead, shelfGrid);
  shelfBtn.addEventListener('click', actions.onOpenCollection);

  const nextLvl = nextUncompleted(player.progress);
  const playBtn = el('button', 'play-cta', `▶ Level ${nextLvl}`);
  playBtn.type = 'button';
  playBtn.id = 'home-play-cta';
  playBtn.addEventListener('click', () => actions.onPlayLevel(nextLvl));

  body.append(logo, heroRow, shelfBtn, playBtn);

  const dock = buildBottomDock({ activeTab: 'home', onSwitchTab: actions.onSwitchTab });
  root.replaceChildren(bar, body, dock);

  return {
    updateLife(disp) {
      lifeStrong.textContent = disp.label;
      lifeSmall.textContent = disp.sub;
      lifePlus.textContent = disp.isFull ? '✓' : '+';
      lifeIco.src = disp.unlimited ? 'assets/shop_unlimited_heart.png' : 'assets/home_icon_heart.png';
    },
  };
}

export function renderShop({ root, player, lifeDisplay, now = Date.now(), actions }) {
  const { bar, lifeStrong, lifeSmall, lifePlus, lifeIco } = buildTopBar({
    player,
    lifeDisplay,
    onProfile: actions.onProfile,
    onLives: actions.onLives,
    onShop: () => {},
    onSettings: actions.onSettings,
  });

  const scroll = el('div', 'sub-scroll');
  scroll.append(el('h2', 'sub-title', 'Panda Shop'));

  const list = el('div', 'shop-list');
  let freeBtn = null;

  for (const item of Object.values(SHOP_ITEMS)) {
    const card = el('div', 'shop-card');
    const img = document.createElement('img');
    img.src = `assets/${item.icon}`;
    img.alt = '';
    const info = el('div');
    info.append(el('h3', '', item.title), el('p', '', item.desc));

    const btn = el('button', `shop-buy-btn${item.cost > 0 ? ' is-coin' : ''}`);
    btn.type = 'button';

    if (item.id === 'free_coins') {
      freeBtn = btn;
      const elapsed = now - (player.lastFreeCoinAt || 0);
      const onCooldown = player.lastFreeCoinAt > 0 && elapsed >= 0 && elapsed < FREE_COIN_COOLDOWN_MS;
      btn.disabled = onCooldown;
      btn.textContent = onCooldown ? formatCountdownMMSS(FREE_COIN_COOLDOWN_MS - elapsed) : 'FREE +100';
    } else if (item.id === 'refill_lives') {
      btn.textContent = lifeDisplay.isFull ? 'Full' : `${item.cost} Coins`;
      btn.disabled = lifeDisplay.isFull || player.coins < item.cost;
    } else {
      btn.textContent = `${item.cost} Coins`;
      btn.disabled = player.coins < item.cost;
    }

    btn.addEventListener('click', () => actions.onBuy(item.id));
    card.append(img, info, btn);
    list.append(card);
  }

  scroll.append(list);
  const dock = buildBottomDock({ activeTab: 'shop', onSwitchTab: actions.onSwitchTab });
  root.replaceChildren(bar, scroll, dock);

  return {
    updateLife(disp, tNow = Date.now()) {
      lifeStrong.textContent = disp.label;
      lifeSmall.textContent = disp.sub;
      lifePlus.textContent = disp.isFull ? '✓' : '+';
      lifeIco.src = disp.unlimited ? 'assets/shop_unlimited_heart.png' : 'assets/home_icon_heart.png';
      if (freeBtn) {
        const elapsed = tNow - (player.lastFreeCoinAt || 0);
        const onCooldown = player.lastFreeCoinAt > 0 && elapsed >= 0 && elapsed < FREE_COIN_COOLDOWN_MS;
        freeBtn.disabled = onCooldown;
        freeBtn.textContent = onCooldown ? formatCountdownMMSS(FREE_COIN_COOLDOWN_MS - elapsed) : 'FREE +100';
      }
    },
  };
}

export function renderToys({ root, player, orderedLevels, catalog, subTab = 'collection', lifeDisplay, getThumbnail, actions }) {
  const { bar, lifeStrong, lifeSmall, lifePlus, lifeIco } = buildTopBar({
    player,
    lifeDisplay,
    onProfile: actions.onProfile,
    onLives: actions.onLives,
    onShop: () => actions.onSwitchTab('shop'),
    onSettings: actions.onSettings,
  });

  const scroll = el('div', 'sub-scroll');
  const seg = el('div', 'seg-tabs');
  const colTabBtn = el('button', subTab === 'collection' ? 'active' : '', `Collection (${player.progress.unlockedToys.length}/${catalog.length})`);
  colTabBtn.type = 'button';
  colTabBtn.addEventListener('click', () => actions.onSwitchSubTab('collection'));

  const lvlTabBtn = el('button', subTab === 'levels' ? 'active' : '', `Levels (${player.progress.completed.length}/120)`);
  lvlTabBtn.type = 'button';
  lvlTabBtn.addEventListener('click', () => actions.onSwitchSubTab('levels'));

  seg.append(colTabBtn, lvlTabBtn);
  scroll.append(seg);

  if (subTab === 'collection') {
    const unlockedSet = new Set(player.progress.unlockedToys);
    const grid = el('div', 'toy-catalog-grid');
    for (const toy of catalog) {
      const unlocked = unlockedSet.has(toy.id);
      const card = el('div', `toy-card${unlocked ? '' : ' locked'}`);
      const thumbBox = el('div', 'toy-thumb');
      const thumbUrl = getThumbnail?.(toy.id);
      if (thumbUrl) {
        const ti = document.createElement('img');
        ti.src = thumbUrl;
        ti.alt = unlocked ? toy.label : 'Locked toy';
        thumbBox.append(ti);
      } else {
        thumbBox.append(el('span', '', unlocked ? '★' : '?'));
      }
      card.append(
        thumbBox,
        el('strong', '', unlocked ? toy.label : '???'),
        el('small', '', unlocked ? `Level ${toy.firstLevel}` : `Unlock Lv.${toy.firstLevel}`)
      );
      grid.append(card);
    }
    scroll.append(grid);
  } else {
    const doneSet = new Set(player.progress.completed);
    const nextLvl = nextUncompleted(player.progress);
    const grid = el('div', 'levels-grid');
    for (const entry of orderedLevels) {
      const lvl = entry.level;
      const done = doneSet.has(lvl);
      const unlocked = isLevelUnlocked(player.progress, lvl);
      const isCurrent = lvl === nextLvl && !done;
      const cls = done ? 'done' : isCurrent ? 'current' : unlocked ? '' : 'locked';
      const btn = el('button', `lvl-btn ${cls}`, unlocked ? String(lvl) : '🔒');
      btn.type = 'button';
      btn.disabled = !unlocked;
      btn.title = entry.label;
      btn.addEventListener('click', () => actions.onPlayLevel(lvl));
      grid.append(btn);
    }
    scroll.append(grid);
  }

  const dock = buildBottomDock({ activeTab: 'toys', onSwitchTab: actions.onSwitchTab });
  root.replaceChildren(bar, scroll, dock);

  return {
    updateLife(disp) {
      lifeStrong.textContent = disp.label;
      lifeSmall.textContent = disp.sub;
      lifePlus.textContent = disp.isFull ? '✓' : '+';
      lifeIco.src = disp.unlimited ? 'assets/shop_unlimited_heart.png' : 'assets/home_icon_heart.png';
    },
  };
}

let lastFocusKey = '';
let lastFocusVisible = null;

export function updatePlayHud({ snap, showFps, onSelectFocus, onFocusVisibilityChange }) {
  const lvlEl = document.querySelector('#hud-level-num');
  const fpsEl = document.querySelector('#hud-fps');
  const trayEl = document.querySelector('#hud-tray');
  const focusBar = document.querySelector('#hud-focus-bar');

  if (lvlEl) lvlEl.textContent = String(snap.level);
  if (fpsEl) {
    fpsEl.hidden = !showFps;
    if (showFps) fpsEl.textContent = snap.fps > 0 ? `${snap.fps} FPS` : '-- FPS';
  }
  if (trayEl) {
    trayEl.classList.toggle('is-danger', Boolean(snap.trayDanger));
  }
  if (focusBar) {
    const multi = Boolean(snap.targets && snap.targets.length > 1);
    const key = multi
      ? `${snap.focus}|${snap.targets.map(t => `${t.index}:${t.name}:${t.caught ? 1 : 0}`).join(',')}`
      : 'single';
    if (key !== lastFocusKey) {
      lastFocusKey = key;
      if (!multi) {
        focusBar.hidden = true;
        focusBar.replaceChildren();
      } else {
        focusBar.hidden = false;
        const chips = [];
        const allBtn = el('button', `hud-focus-chip${snap.focus < 0 ? ' active' : ''}`, 'All Toys');
        allBtn.type = 'button';
        allBtn.addEventListener('click', () => onSelectFocus(-1));
        chips.push(allBtn);

        for (const t of snap.targets) {
          const lbl = (t.caught ? '✓ ' : '') + (t.name.charAt(0).toUpperCase() + t.name.slice(1));
          const b = el('button', `hud-focus-chip${snap.focus === t.index ? ' active' : ''}`, lbl);
          b.type = 'button';
          b.disabled = Boolean(t.caught);
          b.addEventListener('click', () => onSelectFocus(t.index));
          chips.push(b);
        }
        focusBar.replaceChildren(...chips);
      }
    }
    if (lastFocusVisible !== multi) {
      lastFocusVisible = multi;
      onFocusVisibilityChange?.(multi);
    }
  }
}

export async function playCurtainTransition(taskFn) {
  const curtain = document.querySelector('#curtain');
  const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  if (!curtain || reduced) {
    await taskFn();
    return;
  }
  curtain.classList.add('active');
  await new Promise(r => setTimeout(r, 170));
  await taskFn();
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
  curtain.classList.remove('active');
}
