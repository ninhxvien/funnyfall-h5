export const CAMPAIGN_LENGTH = 120;
export const FIRST_WIN_COINS = 50;
export const REPLAY_WIN_COINS = 10;

const intInRange = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;

export function normalizeToyId(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return s === 'caterpillar' ? 'worm' : s;
}

export function formatToyLabel(id) {
  const clean = String(id || '').replace(/[_-]+/g, ' ').trim();
  if (!clean) return 'Toy';
  return clean.replace(/\b\w/g, ch => ch.toUpperCase());
}

/**
 * Build the 120-level campaign order matching FunnyFall Native:
 * Levels 1..8 from videoBoards, levels 9..120 from campaignBoards.
 */
export function buildCampaignOrder(videoBoards = [], campaignBoards = []) {
  const ordered = [];
  const head = Array.isArray(videoBoards) ? videoBoards.slice(0, 8) : [];
  const tail = Array.isArray(campaignBoards) ? campaignBoards.slice(8, CAMPAIGN_LENGTH) : [];

  const pushEntry = (board, source) => {
    if (!board || typeof board !== 'object') return;
    const level = ordered.length + 1;
    const toys = Array.isArray(board.toys) ? board.toys : [];
    const toyIds = [...new Set(toys.map(t => normalizeToyId(t?.name)).filter(Boolean))];
    ordered.push({
      level,
      source,
      board,
      label: board.label || `Level ${level}`,
      toyIds,
    });
  };

  for (const b of head) pushEntry(b, 'video');
  for (const b of tail) {
    if (ordered.length >= CAMPAIGN_LENGTH) break;
    pushEntry(b, 'campaign');
  }
  return ordered;
}

/**
 * Extract unique toy catalog ordered by first appearance across the 120 levels.
 */
export function extractToyCatalog(orderedLevels = []) {
  const seen = new Map();
  for (const entry of orderedLevels) {
    const toys = Array.isArray(entry?.toyIds) ? entry.toyIds : [];
    for (const id of toys) {
      if (!id || seen.has(id)) continue;
      seen.set(id, {
        id,
        label: formatToyLabel(id),
        firstLevel: entry.level,
        group: entry.level > 100 || entry.board?.atelier ? 'atelier' : 'classic',
      });
    }
  }
  return [...seen.values()];
}

export function newProgress(levelCount = CAMPAIGN_LENGTH) {
  const count = intInRange(levelCount, 1, 1000) ? levelCount : CAMPAIGN_LENGTH;
  return {
    version: 1,
    levelCount: count,
    completed: [],
    unlockedToys: [],
  };
}

export function sanitizeProgress(input, levelCount = CAMPAIGN_LENGTH) {
  const out = newProgress(levelCount);
  let raw = input;
  if (typeof raw === 'string') {
    if (raw.length > 500000) return out;
    try { raw = JSON.parse(raw); } catch { return out; }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== 1) return out;

  if (Array.isArray(raw.completed)) {
    out.completed = [...new Set(raw.completed.filter(n => intInRange(n, 1, out.levelCount)))].sort((a, b) => a - b);
  }
  if (Array.isArray(raw.unlockedToys)) {
    out.unlockedToys = [...new Set(
      raw.unlockedToys
        .filter(v => typeof v === 'string' && v.trim().length > 0 && v.length <= 40)
        .map(normalizeToyId)
    )];
  }
  return out;
}

export function nextUncompleted(state) {
  const clean = sanitizeProgress(state, state?.levelCount);
  const done = new Set(clean.completed);
  for (let n = 1; n <= clean.levelCount; n++) {
    if (!done.has(n)) return n;
  }
  return clean.levelCount;
}

export function isLevelUnlocked(state, levelId) {
  const clean = sanitizeProgress(state, state?.levelCount);
  if (!intInRange(levelId, 1, clean.levelCount)) return false;
  return levelId <= nextUncompleted(clean) || clean.completed.includes(levelId);
}

export function completeLevel(state, levelId, { unlockedToys = [] } = {}) {
  const clean = sanitizeProgress(state, state?.levelCount);
  if (!intInRange(levelId, 1, clean.levelCount)) {
    throw new RangeError(`Invalid levelId: ${levelId}`);
  }
  const firstCompletion = !clean.completed.includes(levelId);
  if (firstCompletion) {
    clean.completed.push(levelId);
    clean.completed.sort((a, b) => a - b);
  }
  const existingToys = new Set(clean.unlockedToys);
  const newlyUnlockedToys = [];
  for (const toy of unlockedToys) {
    const id = normalizeToyId(toy);
    if (!id || existingToys.has(id)) continue;
    existingToys.add(id);
    clean.unlockedToys.push(id);
    newlyUnlockedToys.push(id);
  }
  const awarded = firstCompletion ? FIRST_WIN_COINS : REPLAY_WIN_COINS;
  return {
    progress: clean,
    awarded,
    firstCompletion,
    nextLevel: nextUncompleted(clean),
    newlyUnlockedToys,
  };
}
