import {
  CAMPAIGN_LENGTH,
  buildCampaignOrder,
  extractToyCatalog,
  newProgress,
  nextUncompleted,
  completeLevel,
} from './flow-state.mjs';
import {
  RESCUE_COIN_COST,
  loadPlayer,
  savePlayer,
  syncLives,
  computeLifeDisplay,
  spendLife,
  grantCoins,
  spendCoins,
  getDailyStatus,
  claimDaily,
  buyShopItem,
} from './player.mjs';
import { createAudio } from './audio.mjs';
import { createBoardBridge } from './board-bridge.mjs';
import { createPopupManager } from './popup-ui.mjs';
import {
  renderHome,
  renderShop,
  renderToys,
  updatePlayHud,
  playCurtainTransition,
} from './flow-ui.mjs';

function waitReady(check, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    function poll() {
      if (check()) return resolve();
      if (performance.now() - start > timeoutMs) return reject(new Error('Core scripts timed out'));
      requestAnimationFrame(poll);
    }
    poll();
  });
}

async function boot() {
  const splash = window.__funnyFallSplash;
  splash?.setProgress(35, 'Loading physics & 3D toys…');

  await waitReady(() => (
    typeof videoBoards !== 'undefined' &&
    typeof campaignBoards !== 'undefined' &&
    typeof ToyMechanics !== 'undefined' &&
    typeof makeModel === 'function' &&
    typeof ToyRoomArt !== 'undefined'
  ));

  splash?.setProgress(65, 'Preparing 120 levels…');

  const orderedLevels = buildCampaignOrder(videoBoards, campaignBoards);
  const catalog = extractToyCatalog(orderedLevels);
  const toyFirstLevelMap = new Map(catalog.map(t => [t.id, orderedLevels[t.firstLevel - 1]]));

  let player = loadPlayer();
  const persist = () => savePlayer(player);

  const audio = createAudio(player.settings);
  const popups = createPopupManager({ audio });

  const screens = {
    home: document.querySelector('#screen-home'),
    shop: document.querySelector('#screen-shop'),
    toys: document.querySelector('#screen-toys'),
    play: document.querySelector('#screen-play'),
  };

  let activeScreen = 'home';
  let toysSubTab = 'collection';
  let activeViewHandle = null;
  let currentLevelEntry = orderedLevels[0];

  const getThumbnail = toyId => bridge.renderToyThumbnail(toyId, toyFirstLevelMap.get(toyId));

  function hudTrayRectProvider() {
    const playRect = screens.play.getBoundingClientRect();
    const slotEls = document.querySelectorAll('#hud-tray .hud-slot');
    if (!playRect.width || slotEls.length < 7) return null;
    const rects = [];
    for (const el of slotEls) {
      const r = el.getBoundingClientRect();
      rects.push({
        x: r.left - playRect.left + r.width * 0.5,
        y: r.top - playRect.top + r.height * 0.5,
        size: r.width,
      });
    }
    return rects;
  }

  const bridge = createBoardBridge({
    playEl: screens.play,
    stageEl: document.querySelector('#play-stage'),
    frameEl: document.querySelector('#board-frame'),
    boardCanvas: document.querySelector('#board'),
    gripCanvas: document.querySelector('#grip'),
    modelCanvas: document.querySelector('#model'),
    faceCanvas: document.querySelector('#face'),
    overlayCanvas: document.querySelector('#play-overlay'),
    hudTrayRectProvider,
    audio,
    onStateChange(snap) {
      updatePlayHud({
        snap,
        showFps: player.settings.showFps,
        onSelectFocus: idx => {
          audio.playSfx('uiClick');
          bridge.setFocus(idx);
        },
        onFocusVisibilityChange: () => {
          requestAnimationFrame(() => bridge.resize());
        },
      });
    },
    onMove() {},
    onWinReady(snap) {
      handleWin(snap);
    },
    onFull(snap) {
      handleFull(snap);
    },
  });

  function showScreen(name) {
    activeScreen = name;
    for (const [k, el] of Object.entries(screens)) {
      el.hidden = k !== name;
    }
    if (name !== 'play') {
      bridge.setPaused(true);
    }
    renderActiveMetaScreen();
  }

  function toggleSetting(key) {
    player = {
      ...player,
      settings: {
        ...player.settings,
        [key]: !player.settings[key],
      },
    };
    persist();
    audio.setFlags(player.settings);
    return player.settings[key];
  }

  function openSettings() {
    audio.playSfx('uiClick');
    popups.openSettingsPopup({
      settings: player.settings,
      currentLevel: nextUncompleted(player.progress),
      maxLevel: orderedLevels.length,
      onToggle: toggleSetting,
      onToggleFps: () => toggleSetting('showFps'),
      onFullscreen: () => {
        const target = document.documentElement;
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        else target.requestFullscreen?.().catch(() => {});
      },
      onJumpLevel: lvl => startLevel(lvl, { bypassLifeCheck: true }),
      onResetProgress: () => {
        player = {
          ...player,
          progress: newProgress(CAMPAIGN_LENGTH),
        };
        persist();
        renderActiveMetaScreen();
      },
    });
  }

  function openDaily() {
    audio.playSfx('uiClick');
    const status = getDailyStatus(player);
    popups.openDailyPopup({
      status,
      onClaim: () => {
        const res = claimDaily(player);
        if (res.ok) {
          player = res.player;
          persist();
          audio.playSfx('coin');
          renderActiveMetaScreen();
        }
      },
    });
  }

  function openLives(afterRefill) {
    audio.playSfx('uiClick');
    player = syncLives(player);
    persist();
    const disp = computeLifeDisplay(player);
    popups.openLivesPopup({
      display: disp,
      coins: player.coins,
      onRefill: () => {
        const res = buyShopItem(player, 'refill_lives');
        if (res.ok) {
          player = res.player;
          persist();
          audio.playSfx('coin');
          renderActiveMetaScreen();
          afterRefill?.();
        }
      },
      onOpenShop: () => {
        showScreen('shop');
      },
    });
  }

  function openProfile() {
    audio.playSfx('uiClick');
    popups.openProfilePopup({
      player,
      stats: {
        completed: player.progress.completed.length,
        toysUnlocked: player.progress.unlockedToys.length,
        toysTotal: catalog.length,
        matches: player.totalMatches,
      },
      onSaveName: name => {
        player = { ...player, name };
        persist();
        renderActiveMetaScreen();
      },
    });
  }

  function renderActiveMetaScreen() {
    player = syncLives(player);
    const disp = computeLifeDisplay(player);
    const dailyStatus = getDailyStatus(player);

    const commonActions = {
      onProfile: openProfile,
      onLives: () => openLives(),
      onSettings: openSettings,
      onSwitchTab: tab => {
        audio.playSfx('uiClick');
        showScreen(tab);
      },
    };

    if (activeScreen === 'home') {
      activeViewHandle = renderHome({
        root: screens.home,
        player,
        catalog,
        dailyStatus,
        lifeDisplay: disp,
        getThumbnail,
        actions: {
          ...commonActions,
          onDaily: openDaily,
          onOpenLevels: () => {
            audio.playSfx('uiClick');
            toysSubTab = 'levels';
            showScreen('toys');
          },
          onOpenCollection: () => {
            audio.playSfx('uiClick');
            toysSubTab = 'collection';
            showScreen('toys');
          },
          onPlayLevel: lvl => startLevel(lvl),
        },
      });
    } else if (activeScreen === 'shop') {
      activeViewHandle = renderShop({
        root: screens.shop,
        player,
        lifeDisplay: disp,
        actions: {
          ...commonActions,
          onBuy: itemId => {
            const res = buyShopItem(player, itemId);
            if (res.ok) {
              player = res.player;
              persist();
              audio.playSfx('coin');
              renderActiveMetaScreen();
            }
          },
        },
      });
    } else if (activeScreen === 'toys') {
      activeViewHandle = renderToys({
        root: screens.toys,
        player,
        orderedLevels,
        catalog,
        subTab: toysSubTab,
        lifeDisplay: disp,
        getThumbnail,
        actions: {
          ...commonActions,
          onSwitchSubTab: sub => {
            audio.playSfx('uiClick');
            toysSubTab = sub;
            renderActiveMetaScreen();
          },
          onPlayLevel: lvl => startLevel(lvl),
        },
      });
    } else {
      activeViewHandle = null;
    }
  }

  async function startLevel(levelNum, { bypassLifeCheck = false } = {}) {
    audio.unlock();
    player = syncLives(player);
    const disp = computeLifeDisplay(player);
    if (!bypassLifeCheck && !disp.unlimited && disp.lives <= 0) {
      openLives(() => startLevel(levelNum));
      return;
    }
    const idx = Math.max(0, Math.min(orderedLevels.length - 1, levelNum - 1));
    currentLevelEntry = orderedLevels[idx];

    await playCurtainTransition(async () => {
      showScreen('play');
      bridge.loadLevel(currentLevelEntry);
      bridge.setPaused(false);
    });
  }

  function openPause() {
    if (activeScreen !== 'play' || popups.isOpen()) return;
    const snap = bridge.getSnapshot();
    if (snap.mode !== 'live') return;
    bridge.setPaused(true);
    audio.setPaused(true);
    const disp = computeLifeDisplay(player);

    popups.openPausePopup({
      level: currentLevelEntry.level,
      settings: player.settings,
      moves: snap.moves,
      unlimited: disp.unlimited,
      onToggle: toggleSetting,
      onResume: () => {
        audio.setPaused(false);
        bridge.setPaused(false);
      },
      onRestart: () => {
        audio.setPaused(false);
        if (snap.moves > 0) {
          const spent = spendLife(player);
          player = spent.player;
          persist();
        }
        startLevel(currentLevelEntry.level);
      },
      onHome: () => {
        audio.setPaused(false);
        if (snap.moves > 0) {
          const spent = spendLife(player);
          player = spent.player;
          persist();
        }
        playCurtainTransition(() => showScreen('home'));
      },
    });
  }

  function handleWin(snap) {
    bridge.setPaused(true);
    audio.playSfx('win');
    const winRes = completeLevel(player.progress, currentLevelEntry.level, {
      unlockedToys: currentLevelEntry.toyIds,
    });
    player = grantCoins(
      {
        ...player,
        totalMatches: player.totalMatches + (snap.matches || 0),
        progress: winRes.progress,
      },
      winRes.awarded
    );
    persist();

    const isLastLevel = currentLevelEntry.level >= orderedLevels.length;
    popups.openWinPopup({
      level: currentLevelEntry.level,
      awarded: winRes.awarded,
      firstCompletion: winRes.firstCompletion,
      newToys: winRes.newlyUnlockedToys,
      getThumbnail,
      isLastLevel,
      onNext: () => startLevel(currentLevelEntry.level + 1, { bypassLifeCheck: true }),
      onHome: () => playCurtainTransition(() => showScreen('home')),
    });
  }

  function handleFull(snap) {
    bridge.setPaused(true);
    popups.openLosePopup({
      level: currentLevelEntry.level,
      freeRescueLeft: snap.freeRescueLeft,
      coins: player.coins,
      onRescueFree: () => {
        if (bridge.rescue({ free: true })) {
          bridge.setPaused(false);
        }
      },
      onRescueCoins: () => {
        const res = spendCoins(player, RESCUE_COIN_COST);
        if (!res.ok) return;
        player = res.player;
        persist();
        if (bridge.rescue({ free: false })) {
          bridge.setPaused(false);
        }
      },
      onRetry: () => {
        const spent = spendLife(player);
        player = spent.player;
        persist();
        if (!spent.ok) {
          openLives(() => startLevel(currentLevelEntry.level));
          return;
        }
        startLevel(currentLevelEntry.level);
      },
      onHome: () => {
        const spent = spendLife(player);
        player = spent.player;
        persist();
        playCurtainTransition(() => showScreen('home'));
      },
    });
  }

  document.querySelector('#hud-pause').addEventListener('click', () => {
    audio.playSfx('uiClick');
    openPause();
  });

  window.addEventListener('resize', () => bridge.resize());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && activeScreen === 'play' && !popups.isOpen()) {
      openPause();
    }
  });

  // Unlock audio cleanly on first gesture
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  // 1-second ticker for life regen countdown & shop cooldowns
  setInterval(() => {
    const now = Date.now();
    player = syncLives(player, now);
    const disp = computeLifeDisplay(player, now);
    activeViewHandle?.updateLife?.(disp, now);
    popups.updateLiveLifeText(disp);
  }, 1000);

  // Check URL entry (?level=N)
  const params = new URLSearchParams(location.search);
  const directLevel = Number(params.get('level'));
  if (Number.isInteger(directLevel) && directLevel >= 1 && directLevel <= orderedLevels.length) {
    currentLevelEntry = orderedLevels[directLevel - 1];
    showScreen('play');
    bridge.loadLevel(currentLevelEntry);
    bridge.setPaused(false);
  } else {
    showScreen('home');
  }

  // Expose QA handle
  window.__funnyFallApp = Object.freeze({
    getState: () => ({
      screen: activeScreen,
      level: currentLevelEntry?.level ?? 1,
      player,
      board: bridge.getSnapshot(),
      popupOpen: popups.isOpen(),
    }),
    jumpLevel: n => startLevel(n, { bypassLifeCheck: true }),
    goHome: () => playCurtainTransition(() => showScreen('home')),
  });

  splash?.finish();
}

boot().catch(err => {
  console.error('[FunnyFall H5] Boot failed:', err);
  const statusEl = document.querySelector('#splash-status');
  if (statusEl) statusEl.textContent = 'Failed to load game. Please reload.';
});
