const TAU = Math.PI * 2;
const PEG_COLORS = [
  ['#ffacc1', '#ff367c', '#cf104a', '#80123a'],
  ['#94ddff', '#128fff', '#174fc9', '#152c78'],
  ['#fff98e', '#ffda0c', '#ee9905', '#a35107'],
  ['#d5ff8a', '#73dc12', '#329a0c', '#145308'],
  ['#a5fcf6', '#20d4d0', '#0b9cab', '#075268'],
  ['#ecd3ff', '#bc73f8', '#813bbd', '#481b87'],
  ['#ffab81', '#ff5133', '#d92224', '#86041b'],
  ['#ffe0a0', '#ff9c30', '#db5b12', '#9a3d15'],
];

const CROP = 164;
const CELEBRATION_WAIT_SEC = 1.65; // Hold full Unity-style confetti & golden rays before Victory popup
const easePin = u => u * u * (3 - 2 * u);
const smoothstep = (a, b, t) => {
  const u = Math.max(0, Math.min(1, t));
  return a + (b - a) * u * u * (3 - 2 * u);
};

function seeded(n) {
  return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function createBoardBridge({
  playEl,
  stageEl,
  frameEl,
  boardCanvas,
  gripCanvas,
  modelCanvas,
  faceCanvas,
  overlayCanvas,
  hudTrayRectProvider,
  audio,
  onStateChange,
  onWinReady,
  onFull,
  onMove,
}) {
  const { Run, W, H, HZ, S, clamp } = ToyMechanics;
  // Always keep full animations enabled (never suppress confetti, bounce, or motion).
  let reduce = false;

  let run = null;
  let model = null;
  let currentLevelEntry = null;
  let freeRescueLeft = true;
  let paused = false;
  let lost = false;
  let destroyed = false;

  let Hv = H;
  let pr = 1;
  let quality = 0.85;
  let bg = null;
  let fg = null;
  let gp = null;
  let ov = null;
  let ovW = 540;
  let ovH = 900;
  let ovDpr = 1;
  let srcCanvas = null;
  let basketBack = null;
  let basketFront = null;

  let cam = 0;
  let camPosition = 0;
  let camSpeed = 0;
  let lastTarget = 0;
  let focus = -1;
  let cacheKey = '';
  let handsKey = '';

  let clock = 0;
  let realtime = 0;
  let acc = 0;
  let lastNow = performance.now();
  let finishAge = 0;
  let winNotified = false;
  let fullNotified = false;
  let catchBeat = null;
  let lastCatchAt = -10;
  let finishAt = -10;
  let contact = null;
  let winFX = null;
  let nudgeUntil = -1;
  let feed = null;
  let pointer = null;
  let fx = [];
  let pinLights = [];

  // Peg flight & tray slot tracking (keyed by stable token.id)
  const flightSlots = new Map();
  const tokenAnchors = new Map();
  const plates = [];
  const halos = [];

  let frameStart = null;
  let frameCount = 0;
  let renderFps = 0;
  let rafId = 0;
  const frameSamples = [];
  const tapRings = [];

  // Cached DOM geometry to eliminate per-frame layout thrashing
  let cachedTraySlots = null;
  let cachedBoardMetrics = null;

  // Offscreen thumbnail cache
  const thumbCache = new Map();
  let thumbRenderer = null;

  function setupContext(c, w, h, s = 1) {
    c.width = Math.round(w * s);
    c.height = Math.round(h * s);
    const ctx = c.getContext('2d');
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    return ctx;
  }

  function disk(g, x, y, r, fill, line, width = 1) {
    g.beginPath();
    g.arc(x, y, Math.max(0, r), 0, TAU);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (line) { g.lineWidth = width; g.strokeStyle = line; g.stroke(); }
  }

  function poly(g, pts, fill, line, width = 1, closed = true) {
    g.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i) g.lineTo(pts[i][0], pts[i][1]);
      else g.moveTo(pts[i][0], pts[i][1]);
    }
    if (closed) g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (line) { g.lineWidth = width; g.strokeStyle = line; g.stroke(); }
  }

  function grad(g, x0, y0, x1, y1, ...stops) {
    const k = g.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => k.addColorStop(i / (stops.length - 1), c));
    return k;
  }

  function starPath(g, x, y, r, fill, stroke = '', points = 5, spin = -Math.PI / 2) {
    const pts = [];
    for (let k = 0; k < points * 2; k++) {
      const u = k * Math.PI / points + spin;
      const v = r * (k % 2 ? 0.53 : 1);
      pts.push([x + v * Math.cos(u), y + v * Math.sin(u)]);
    }
    poly(g, pts, fill, stroke, r * 0.11);
  }

  function drawText(g, txt, x, y, size = 23, color = '#fff', stroke = '', lineW = 3) {
    g.font = `${size}px Round, "Arial Rounded MT Bold", sans-serif`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lineW;
      g.strokeText(txt, x, y + 1);
    }
    g.fillStyle = color;
    g.fillText(txt, x, y);
  }

  function initSprites() {
    if (plates.length) return;
    basketBack = document.createElement('canvas');
    ToyRoomArt.drawBinBack(setupContext(basketBack, W, 72, 1.25), 0);
    basketFront = document.createElement('canvas');
    ToyRoomArt.drawBinFront(setupContext(basketFront, W, 230, 1.25), 12);

    for (let i = 0; i < PEG_COLORS.length; i++) {
      const halo = document.createElement('canvas');
      const hg = setupContext(halo, 104, 104, 1.25);
      const glow = hg.createRadialGradient(52, 52, 26, 52, 52, 51);
      glow.addColorStop(0, PEG_COLORS[i][0] + '78');
      glow.addColorStop(1, PEG_COLORS[i][0] + '00');
      disk(hg, 52, 52, 51, glow);
      disk(hg, 52, 52, 30, PEG_COLORS[i][0]);
      halos[i] = halo;

      const c = document.createElement('canvas');
      const pg = setupContext(c, 88, 88, 1.5);
      const [a, b, d, k] = PEG_COLORS[i];
      pg.shadowColor = '#241034a9';
      pg.shadowBlur = 7;
      pg.shadowOffsetY = 4;
      disk(pg, 44, 46, 29.7, k);
      pg.shadowColor = 'transparent';
      pg.shadowBlur = 0;
      pg.shadowOffsetY = 0;
      disk(pg, 44, 44, 29, grad(pg, 0, 15, 0, 74, a, b, d), a, 1.45);
      disk(pg, 44, 44, 22.25, grad(pg, 0, 22, 0, 69, d, b, a), k, 1.35);
      disk(pg, 44, 45, 20.2, grad(pg, 0, 25, 0, 68, b, b, d), a, 1.1);
      pg.beginPath();
      pg.arc(44, 44, 25.6, 3.65, 5.45);
      pg.lineWidth = 2.25;
      pg.strokeStyle = '#fff5db8a';
      pg.stroke();
      const pattern = i === 4 ? [[-8, 0], [8, 0], [0, 8], [0, -7]] : [[-6, -6], [6, 6], [-6, 6], [6, -6]];
      for (const [px, py] of pattern) disk(pg, 44 + px, 45 + py, 4.1, k, d, 0.85);
      for (let m = 0; m < 2; m++) {
        const p1 = pattern[m * 2];
        const p2 = pattern[m * 2 + 1];
        poly(pg, [[44 + p1[0], 47 + p1[1]], [44 + p2[0], 47 + p2[1]]], null, '#3e2142bb', 6.5, false);
        poly(pg, [[44 + p1[0], 44 + p1[1]], [44 + p2[0], 44 + p2[1]]], null, '#fff4e3', 5.35, false);
      }
      if (i === 4) disk(pg, 44, 44, 3, '#0d948b', '#fff', 1);
      plates[i] = c;
    }
  }

  function drawPeg(g, x, y, colorIdx, scale = 1, rot = 0, boundH = Hv) {
    if (y < -110 || y > boundH + 110 || scale <= 0.005) return;
    const plate = plates[colorIdx] || plates[0];
    if (!plate) return;
    if (!rot) {
      const sz = 88 * scale;
      g.drawImage(plate, x - sz * 0.5, y - sz * 0.5, sz, sz);
      return;
    }
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.scale(scale, scale);
    g.drawImage(plate, -44, -44, 88, 88);
    g.restore();
  }

  function cameraRange() {
    if (!run) return 0;
    const margin = Math.max(226, (Hv - CROP) * 0.23);
    return Math.max(0, run.lip + margin - Hv);
  }

  function cameraLead() {
    if (!run) return 0;
    return run.board ? clamp(Math.round(Hv - run.lip), 0, 176) : 0;
  }

  function stillParts() {
    return run.parts.filter(a => !(a.spawnAt && run.time < a.spawnAt) && !a.appendage && !run.targets[a.owner]?.caughtAt);
  }

  function camTarget() {
    if (!run) return 0;
    const edge = cameraRange();
    const parts = stillParts();
    const filtered = focus < 0 ? parts : parts.filter(p => p.owner === focus);
    if (!parts.length) return edge;
    const ys = (filtered.length ? filtered : parts).map(p => p.b.getPosition().y * S);
    let y = Math.min(...ys);
    y += Math.min((Math.max(...ys) - y) * 0.42, 165);
    const lead = cameraLead();
    const anchor = CROP + (Hv - CROP) * 0.34;
    const follow = clamp(y - anchor, -lead, edge);

    const near = Math.min(...ys);
    const far = Math.max(...ys);
    if (run.targets.length < 2 || focus >= 0 || far - near < 320) return follow;
    const bottom = Math.min(far + 140, run.lip - 50) - Hv + 32;
    return clamp(Math.max(follow, bottom), -lead, Math.min(edge, Math.max(0, near - 192)));
  }

  function syncCamera(dt) {
    if (!run) return;
    const target = camTarget();
    const delta = target - lastTarget;
    lastTarget = target;
    if (dt <= 0) {
      camPosition = target;
      camSpeed = 0;
    } else if (pointer && !pointer.cancel && run.mode === 'live') {
      camSpeed = 0;
      return;
    } else if (!reduce && Math.abs(delta) <= dt * 1150) {
      camPosition += delta * 0.68;
    }
    const k = reduce ? 15 : 22;
    const d = camPosition - target;
    const v = camSpeed + k * d;
    const decay = Math.exp(-k * dt);
    camPosition = clamp(target + (d + v * dt) * decay, -cameraLead(), cameraRange());
    camSpeed = (camSpeed - k * v * dt) * decay;
    if (Math.abs(target - camPosition) < 0.075 && Math.abs(camSpeed) < 1) {
      camPosition = target;
      camSpeed = 0;
    }
    cam = Math.round(camPosition * 8) / 8;
  }

  function buildBoard() {
    if (!run) return;
    const lead = cameraLead();
    const floor = run.lip + lead;
    if (!srcCanvas) srcCanvas = document.createElement('canvas');
    const ctx = setupContext(srcCanvas, W, Math.ceil(Hv + lead + cameraRange()) + 4, 1);
    ToyRoomArt.drawRoom(ctx, W, srcCanvas.height, floor, 0);
    ToyRoomArt.drawBoard(ctx, W, floor);
    cacheKey = '';
  }

  function resize() {
    if (!stageEl || !playEl) return;
    const w = stageEl.clientWidth;
    const h = stageEl.clientHeight;
    if (w < 10 || h < 10) return;

    const V = clamp(Math.round(h / w * W) + CROP, 946, 1340);
    const k = Math.min(w / W, h / (V - CROP));
    Hv = V;
    pr = k > 1 ? Math.min(1.34, k) : 1;
    quality = clamp(k * Math.min(1.5, window.devicePixelRatio || 1), 0.72, 1.25);

    frameEl.style.left = `${(w - W * k) * 0.5}px`;
    frameEl.style.top = `${-CROP * k}px`;
    frameEl.style.width = `${W * k}px`;
    frameEl.style.height = `${Hv * k}px`;

    bg = setupContext(boardCanvas, W, Hv, pr);
    fg = setupContext(faceCanvas, W, Hv, pr);
    gp = setupContext(gripCanvas, W, Hv, pr);

    ovW = playEl.clientWidth || w;
    ovH = playEl.clientHeight || h;
    ovDpr = Math.min(window.devicePixelRatio || 1, 2);
    ov = setupContext(overlayCanvas, ovW, ovH, ovDpr);

    cacheKey = '';
    handsKey = '';
    pointer = null;
    refreshLayoutCache();
    if (run) {
      buildBoard();
      syncCamera(0);
      render(1);
    }
  }

  function refreshLayoutCache() {
    if (!playEl || !frameEl) return;
    const playRect = playEl.getBoundingClientRect();
    const frameRect = frameEl.getBoundingClientRect();
    if (frameRect.width > 0 && frameRect.height > 0) {
      cachedBoardMetrics = {
        offsetX: frameRect.left - playRect.left,
        offsetY: frameRect.top - playRect.top,
        width: frameRect.width,
        height: frameRect.height,
      };
    }
    const slots = hudTrayRectProvider?.();
    if (slots && slots.length >= 7) {
      cachedTraySlots = slots;
    }
  }

  function visualTime() {
    return run ? run.time + (run.mode === 'won' ? finishAge : 0) : 0;
  }

  function impactShake() {
    if (!catchBeat) return 0;
    const age = visualTime() - catchBeat.time;
    return age >= 0 ? Math.sin(age * 27) * Math.exp(-age * 7.2) * 6.8 : 0;
  }

  function drawBackground() {
    const a = run.lip - cam;
    const q = Math.round(impactShake() * 4) / 4;
    const k = `${cam}:${Hv}:${run.level}:${q}`;
    if (cacheKey === k) return;
    cacheKey = k;
    bg.drawImage(srcCanvas, 0, cam + cameraLead(), W, Hv, 0, 0, W, Hv);
    if (a > -180 && a < Hv + 42 && basketBack) {
      bg.drawImage(basketBack, 0, a + q, W, 72);
    }
  }

  function updatePinLights() {
    for (const p of run.pins) {
      if (!p.live) continue;
      const s = pinLights[p.id];
      const dt = run.time - s.time;
      s.time = run.time;
      s.active = run.active(p);
      const rate = s.active ? 1 / 0.16 : run.erase ? -1 / 0.65 : -1 / 0.22;
      s.u = clamp(s.u + dt * rate, 0, 1);
    }
  }

  function drawPin(g, p, t, m) {
    const dy = p.y - cam;
    const topY = dy - 9 * (p.stack.length - 1);
    if (dy < -70 || topY > Hv + 65) return;
    const light = pinLights[p.id];
    const lit = easePin(light.u);
    const hold = light.active && pointer?.id === p.id && !pointer.cancel;
    const amp = p.impact ? 0.062 * m * Math.exp(-17 * (t - p.impact)) * Math.sin((t - p.impact) * 37) : 0;
    const r = run.board ? 0.807 : 0.956;
    const opacity = 0.88 + 0.12 * lit;

    g.save();
    g.globalAlpha = opacity;
    for (let i = p.stack.length - 1; i >= 0; i--) {
      const y = dy - 9 * (p.stack.length - 1 - i);
      const k = r * ((i === 0 ? (hold ? 1.07 : 0.94 + lit * (0.082 + 0.012 * m * Math.sin(t * 4.6 + p.id * 0.27))) : 0.93) + amp);
      if (i === 0 && lit > 0 && halos[p.c]) {
        const size = 104 * k;
        g.globalAlpha = lit;
        g.drawImage(halos[p.c], p.x - size * 0.5, y - size * 0.5, size, size);
        g.globalAlpha = opacity;
      }
      drawPeg(g, p.x, y, p.stack[i], k);
    }
    if (p.stack.length > 1) {
      g.globalAlpha = 0.75 + 0.2 * lit;
      const x = p.x + r * 22;
      const y = topY + r * 22;
      disk(g, x, y, 7.7, '#331d61', '#fff8da', 1.5);
      drawText(g, String(p.stack.length), x, y + 0.2, 12, '#fff');
    }
    g.restore();
  }

  function drawField() {
    const t = run.time;
    const m = reduce ? 0 : 1;
    for (const target of run.targets) {
      if (target.caughtAt || !run.board) continue;
      const parts = run.parts.filter(x => x.owner === target.index && !(x.spawnAt && run.time < x.spawnAt) && !x.appendage);
      if (!parts.length) continue;
      let x = 0;
      let y = 0;
      for (const s of parts) {
        const p = s.b.getPosition();
        x += p.x * S / parts.length;
        y += p.y * S / parts.length;
      }
      if (y - cam < 160 || y - cam > Hv + 160) continue;
      fg.save();
      fg.beginPath();
      fg.rect(28, 185, 484, Math.max(0, Math.min(Hv, run.lip - cam) - 185));
      fg.clip();
      fg.setLineDash([7, 10]);
      disk(fg, x, y - cam, target.radius, null, '#ffe0e677', 2.8);
      fg.restore();
    }
    for (const p of run.pins) {
      if (p.live && p.heldBy < 0) drawPin(fg, p, t, m);
    }
  }

  function drawBinFront() {
    const shake = impactShake();
    const a = run.lip - cam + Math.round(shake * 4) / 4;
    if (a < -180 || a > Hv + 42 || !basketFront) return;
    if (Math.abs(shake) > 0.08) {
      const sq = clamp(shake * 0.0085, -0.05, 0.05);
      fg.save();
      fg.translate(W * 0.5, a + 100);
      fg.scale(1 + sq, 1 - sq);
      fg.drawImage(basketFront, -W * 0.5, -112, W, 230);
      fg.restore();
      return;
    }
    fg.drawImage(basketFront, 0, a - 12, W, 230);
  }

  function paintCelebration(targetG) {
    if (!run || reduce) return;
    const t = visualTime();
    const mouthX = 270;
    const mouthY = run.lip + 21 - cam;

    // 1. Golden mouth glow + 15 sunburst rays (matching NativeEffects.cs)
    const pulse = t - lastCatchAt;
    if (lastCatchAt >= 0 && pulse >= 0 && pulse < 0.90) {
      const strength = Math.exp(-3 * pulse);
      targetG.save();
      const glow = targetG.createRadialGradient(mouthX, mouthY, 8, mouthX, mouthY, 230);
      glow.addColorStop(0, `rgba(255, 239, 151, ${(0.74 * strength).toFixed(3)})`);
      glow.addColorStop(0.55, `rgba(255, 214, 92, ${(0.34 * strength).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 214, 92, 0)');
      targetG.fillStyle = glow;
      targetG.beginPath();
      targetG.arc(mouthX, mouthY, 230, 0, TAU);
      targetG.fill();

      for (let i = 0; i < 15; i++) {
        const angle = i * 0.19 - 2.9 + 0.13 * Math.sin(pulse * 4);
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const len = (210 + 95 * Math.cos(i * 13)) * (1 - Math.exp(-13 * pulse));
        const halfW = 10 + 6 * Math.sin(i);
        const ex = mouthX + dx * len;
        const ey = mouthY + dy * len;
        const rayGrad = targetG.createLinearGradient(mouthX, mouthY, ex, ey);
        rayGrad.addColorStop(0, `rgba(255, 224, 112, ${(0.88 * strength).toFixed(3)})`);
        rayGrad.addColorStop(1, 'rgba(255, 224, 112, 0)');
        targetG.fillStyle = rayGrad;
        targetG.beginPath();
        targetG.moveTo(mouthX, mouthY);
        targetG.lineTo(ex - (-dy) * halfW, ey - dx * halfW);
        targetG.lineTo(ex + (-dy) * halfW, ey + dx * halfW);
        targetG.closePath();
        targetG.fill();
      }
      targetG.restore();
    }

    // 2. 11 large golden stars launching upward in a fan arc (matching NativeEffects.cs)
    if (finishAt >= 0) {
      const age = t - finishAt;
      if (age >= 0 && age < 1.35) {
        targetG.save();
        for (let i = 0; i < 11; i++) {
          const st = age - i * 0.024;
          if (st <= 0 || st >= 0.96) continue;
          const x = mouthX + (i - 5) * 43 * (1 - Math.exp(-6 * st));
          const y = mouthY - (260 + 170 * Math.cos(i * 3)) * st + 150 * st * st - 70;
          const r = (12 + 7 * Math.sin(i + 9 * st)) * Math.sin(Math.PI * clamp(st / 0.93, 0, 1));
          if (r <= 0.5) continue;
          const sg = targetG.createRadialGradient(x, y, 0, x, y, r * 2.2);
          sg.addColorStop(0, 'rgba(255, 239, 151, 0.45)');
          sg.addColorStop(1, 'rgba(255, 239, 151, 0)');
          targetG.fillStyle = sg;
          targetG.beginPath();
          targetG.arc(x, y, r * 2.2, 0, TAU);
          targetG.fill();
          starPath(targetG, x, y, r, '#ffef97', '#fffde8', 5, i + 3 * st);
        }
        targetG.restore();
      }
    }
  }

  function paintFX(targetG, screenLayer) {
    const t = visualTime();
    for (const f of fx) {
      if (Boolean(f.screen) !== screenLayer) continue;
      const u = (t - f.at) / f.life;
      if (u < 0 || u >= 1) continue;
      targetG.save();
      targetG.globalAlpha = Math.pow(1 - u, 0.71);
      if (f.paper) {
        const age = t - f.at;
        const drag = (1 - Math.exp(-2.2 * age)) / 2.2;
        const tilt = Math.cos(f.a + age * f.spin * 0.55);
        const px = f.x + f.dx * drag + age * 22 * Math.sin(f.a + age * 7.5);
        const py = (screenLayer ? f.y : f.y - cam) + f.dy * drag + 420 * age * age;
        targetG.translate(px, py);
        targetG.globalAlpha = clamp((1 - u) * 3.8, 0, 1);
        targetG.rotate(f.a + age * f.spin);
        targetG.scale(0.24 + 0.76 * Math.abs(tilt), 1);
        targetG.fillStyle = tilt >= 0 ? f.c : f.fold;
        targetG.fillRect(-f.r, -f.r * 0.56, 2 * f.r, 1.12 * f.r);
      } else {
        const px = f.x + u * f.dx;
        const py = (screenLayer ? f.y : f.y - cam) + u * f.dy + 165 * u * u;
        starPath(targetG, px, py, f.r * (1 - u * 0.55), f.c, null, f.pts, f.a + 5 * u);
      }
      targetG.restore();
    }
    if (!screenLayer && !reduce) {
      for (const ring of tapRings) {
        const u = (t - ring.at) / ring.life;
        if (u < 0 || u >= 1) continue;
        const ease = 1 - Math.pow(1 - u, 2.2);
        fg.save();
        fg.globalAlpha = (1 - u) * 0.72;
        disk(fg, ring.x, ring.y - cam, 22 + ease * 34, null, ring.c, 3.6 * (1 - u * 0.5));
        fg.restore();
      }
    }
  }

  function drawTutorial() {
    if (!run || run.level !== 1 || !run.board || run.moves || run.time < 0.55 || run.mode !== 'live') return;
    const truck = run.parts[0]?.b;
    if (!truck) return;
    let p = null;
    for (let edge = truck.getContactList(); edge; edge = edge.next) {
      const c = edge.contact;
      if (!c.isTouching() || !c.isEnabled()) continue;
      const id = c.getFixtureA().getUserData()?.pin ?? c.getFixtureB().getUserData()?.pin;
      const pin = run.pins[id];
      if (!pin || pin.y < truck.getPosition().y * S || !run.active(pin)) continue;
      if (!p || (pin.c === 1 && p.c !== 1) || (pin.c === p.c && pin.x < p.x)) p = pin;
    }
    if (!p) return;
    const y = p.y - cam - 9 * (p.stack.length - 1);
    if (y < 185 || y > Hv - 16) return;
    fg.save();
    fg.beginPath();
    fg.rect(0, 0, W, Hv);
    fg.moveTo(p.x + 39, y);
    fg.arc(p.x, y, 39, 0, TAU);
    fg.fillStyle = '#130f3666';
    fg.fill('evenodd');
    disk(fg, p.x, y, 35 + (reduce ? 0 : 3 * Math.sin(run.time * 6)), null, '#fffbd5', 4);
    fg.restore();
  }

  function boardToPlay(bx, by) {
    if (!cachedBoardMetrics) refreshLayoutCache();
    const m = cachedBoardMetrics;
    if (!m || !m.width || !m.height) return { x: bx, y: by };
    return {
      x: m.offsetX + bx * (m.width / W),
      y: m.offsetY + by * (m.height / Hv),
    };
  }

  function drawUnifiedOverlay() {
    if (!ov) return;
    ov.clearRect(0, 0, ovW, ovH);
    if (!run) return;

    if (!cachedTraySlots) refreshLayoutCache();
    const slots = cachedTraySlots;
    if (slots && slots.length >= 7) {
      const slotDiameter = slots[0].size || 34;
      const pegBaseScale = slotDiameter / 58;
      const t = run.time;

      // Group bursting triples so outer pegs visibly converge toward the center peg
      const burstCenters = new Map();
      for (let i = 0; i < run.tray.length; i++) {
        const b = run.tray[i];
        if (!b.burst) continue;
        if (!burstCenters.has(b.c)) burstCenters.set(b.c, []);
        burstCenters.get(b.c).push(i);
      }

      // Draw settled pegs first, then flying pegs on top
      for (const pass of ['settled', 'fly']) {
        for (let i = 0; i < run.tray.length; i++) {
          const b = run.tray[i];
          if ((pass === 'fly') !== Boolean(b.fly)) continue;

          let fs = flightSlots.get(b.id);
          if (!fs) {
            fs = { slot: i, from: i, at: t };
            flightSlots.set(b.id, fs);
          }
          const slotAt = () => smoothstep(fs.from, fs.slot, (t - fs.at) / 0.095);
          if (fs.slot !== i) {
            fs.from = slotAt();
            fs.slot = i;
            fs.at = t;
          }
          const idxPos = slotAt();
          const i0 = clamp(Math.floor(idxPos), 0, 6);
          const i1 = clamp(i0 + 1, 0, 6);
          const frac = idxPos - i0;
          const targetX = slots[i0].x + (slots[i1].x - slots[i0].x) * frac;
          const targetY = slots[i0].y + (slots[i1].y - slots[i0].y) * frac;

          if (b.fly) {
            const anchor = tokenAnchors.get(b.id) || boardToPlay(b.fromX, b.fromY);
            const u = clamp(b.t, 0, 1);
            const side = anchor.x < ovW * 0.5 ? 1 : -1;
            const arc = reduce ? 0 : Math.sin(Math.PI * u);
            const ex = easePin(u);
            const ey = u * u * (3 - 2 * u);
            const overshoot = reduce ? 0 : Math.sin(Math.PI * clamp((u - 0.52) / 0.48, 0, 1)) * 10;
            const px = anchor.x + (targetX - anchor.x) * ex + side * arc * arc * 16;
            const py = anchor.y + (targetY - anchor.y) * ey - overshoot;
            const pop = reduce ? 0 : Math.sin(Math.PI * Math.pow(u, 0.68));
            const boardScale = (ovW / 540) * 0.86;
            const sc = (boardScale + (pegBaseScale - boardScale) * ex) * (1 + 0.22 * pop);

            if (!reduce) {
              ov.save();
              ov.globalAlpha = 0.34 * pop;
              disk(ov, px + 1, py + 7 + 8 * pop, 28 * sc, '#1a092d');
              ov.globalAlpha = 0.55 * pop;
              if (halos[b.c]) {
                const hsz = 104 * sc;
                ov.drawImage(halos[b.c], px - hsz * 0.5, py - hsz * 0.5, hsz, hsz);
              }
              ov.restore();
            }
            drawPeg(ov, px, py, b.c, sc, side * arc * 0.16, ovH);
          } else {
            let px = targetX;
            const py = targetY;
            let sc = pegBaseScale;

            if (b.arrived && !b.burst && !reduce) {
              const age = t - b.arrived;
              sc *= 1 + 0.19 * Math.exp(-17 * age) * Math.sin(age * 31);
            }
            if (b.burst) {
              const group = burstCenters.get(b.c);
              if (group && group.length >= 2) {
                const midSlot = slots[group[Math.floor(group.length / 2)]];
                const mergeU = easePin(clamp((t - b.burst) / 0.13, 0, 1));
                px = px + (midSlot.x - px) * mergeU * 0.85;
              }
              const bu = clamp((t - b.burst) / 0.225, 0, 1);
              sc *= clamp(1 + 0.18 * Math.sin(bu * 4.2) - bu * bu, 0, 1.32);
              if (!reduce && bu < 0.7 && halos[b.c]) {
                ov.save();
                ov.globalAlpha = (1 - bu / 0.7) * 0.75;
                const hsz = 102 * sc;
                ov.drawImage(halos[b.c], px - hsz * 0.5, py - hsz * 0.5, hsz, hsz);
                ov.restore();
              }
            }
            if (sc > 0.01) drawPeg(ov, px, py, b.c, sc, 0, ovH);
          }
        }
      }
    }

    paintFX(ov, true);

    if (feed && run.time < feed.until) {
      ov.save();
      ov.globalAlpha = clamp((feed.until - run.time) * 4, 0, 1);
      const y = (slots?.[0]?.y ?? 68) + 46;
      drawText(ov, feed.what, ovW * 0.5, y, 20, '#ffe9ab', '#18347c', 4.2);
      ov.restore();
    } else if (run.time < nudgeUntil && run.mode === 'live') {
      ov.save();
      const y = (slots?.[0]?.y ?? 68) + 46;
      drawText(ov, 'Tap a glowing pin', ovW * 0.5, y, 18, '#fff9df', '#223d8b', 3.8);
      ov.restore();
    }
  }

  function render(alpha = 1) {
    if (!run || !model || !bg || !fg) return;
    updatePinLights();
    drawBackground();

    const a = run.lip - cam;
    const captureLip = a + Math.round(impactShake() * 4) / 4;
    if (gp) {
      const held = run.gripState.filter(Boolean).map(z => run.pins[z.pin]);
      const k = `${run.level}:${held.map(q => q.id).join(',')}:${Math.round(run.time * 15)}:${cam}`;
      if ((held.length || handsKey) && k !== handsKey) {
        gp.clearRect(0, 0, W, Hv);
        for (const p of held) drawPin(gp, p, run.time, reduce ? 0 : 1);
        handsKey = held.length ? k : '';
      }
    }

    model.render(run, alpha, pointer?.id, 1 / HZ, cam, Hv, quality, run.mode === 'won' ? finishAge : 0, contact, captureLip);
    fg.clearRect(0, 0, W, Hv);
    drawField();
    drawBinFront();
    paintCelebration(fg);
    paintFX(fg, false);
    drawTutorial();
    drawUnifiedOverlay();
  }

  function burst(x, y, c, n = 10, screen = false) {
    if (reduce || !run) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = 41 + 67 * Math.random();
      fx.push({
        x, y,
        at: screen ? visualTime() : run.time,
        life: 0.38 + 0.43 * Math.random(),
        dx: Math.cos(a) * v,
        dy: Math.sin(a) * v - 76,
        c: i % 3 === 0 ? '#fff7b7' : PEG_COLORS[c < 0 ? i % PEG_COLORS.length : c][1],
        r: 3 + Math.random() * 7.5,
        pts: i % 2 ? 4 : 5,
        a,
        screen,
      });
    }
  }

  function spawnConfetti(y) {
    const nowT = visualTime();
    winFX = { at: nowT, y };
    const inks = [
      ['#ff468c', '#c81c5c'],
      ['#2ca5ff', '#166ec2'],
      ['#ffd62a', '#d99e08'],
      ['#8ef240', '#4eb814'],
      ['#2df2f5', '#0eabb3'],
      ['#c67dff', '#8a40d1'],
      ['#ff5c40', '#c72e19'],
      ['#ffa93b', '#d47412'],
      ['#ffffff', '#d8e8ff'],
    ];
    const rand = seeded(8039 + run.level);
    // Layer 1: 180 vivid confetti pieces erupting from inside the basket mouth
    for (let i = 0; i < 180; i++) {
      const speed = 780 + rand() * 1250;
      const angle = (rand() - 0.5) * 1.12;
      const pair = inks[i % inks.length];
      fx.push({
        x: 214 + 112 * rand(),
        y: y + 20,
        at: nowT + 0.015 + rand() * 0.16,
        life: 1.55 + rand() * 0.75,
        dx: Math.sin(angle) * speed,
        dy: -Math.cos(angle) * speed,
        c: pair[0],
        fold: pair[1],
        r: 5.5 + rand() * 5.0,
        spin: 8 + rand() * 16,
        a: rand() * TAU,
        paper: true,
        screen: false,
      });
    }
    // Layer 2: 72 celebratory screen-space confetti pieces firing from left & right cannons
    for (let i = 0; i < 72; i++) {
      const fromLeft = i % 2 === 0;
      const pair = inks[(i * 3) % inks.length];
      const vx = (fromLeft ? 1 : -1) * (240 + rand() * 440);
      const vy = -(540 + rand() * 680);
      fx.push({
        x: fromLeft ? 18 : ovW - 18,
        y: ovH * (0.42 + rand() * 0.28),
        at: nowT + 0.08 + rand() * 0.22,
        life: 1.45 + rand() * 0.65,
        dx: vx,
        dy: vy,
        c: pair[0],
        fold: pair[1],
        r: 5.0 + rand() * 4.5,
        spin: 9 + rand() * 16,
        a: rand() * TAU,
        paper: true,
        screen: true,
      });
    }
  }

  function say(txt) {
    if (!run) return;
    feed = { what: txt, until: run.time + 0.95 };
  }

  function emitState() {
    onStateChange?.(getSnapshot());
  }

  function handleSimEvent(e) {
    if (!run) return;
    if (e.type === 'tap') {
      audio?.playSfx('tap', { color: e.c });
      burst(e.x, e.y, e.c, 5, false);
      if (!reduce) {
        tapRings.push({ x: e.x, y: e.y + cam * 0, at: run.time, life: 0.24, c: PEG_COLORS[e.c]?.[0] || '#fff' });
      }
      if (run.pins[e.id]) run.pins[e.id].impact = run.time;
      const token = run.tray.find(t => t.fly && t.c === e.c && Math.abs(t.fromX - e.x) < 1 && Math.abs(t.fromY - e.screenY) < 1);
      if (token) {
        tokenAnchors.set(token.id, boardToPlay(e.x, e.screenY));
      }
      onMove?.(run.moves);
      emitState();
    } else if (e.type === 'land') {
      audio?.playSfx('land', { slot: e.i });
      const token = run.tray[e.i];
      if (token) tokenAnchors.delete(token.id);
      emitState();
    } else if (e.type === 'bump') {
      if (!reduce && e.v > 3 && run.targets.length === 1) {
        const pinName = e.objects.find(n => n.startsWith('button_'));
        const p = pinName && run.pins[+pinName.slice(7)];
        if (p && (!contact || e.t - contact.at > 0.14)) {
          contact = { at: e.t, x: p.x, y: p.y - 22, strength: Math.min(0.04, e.v * 0.005) };
        }
      }
      audio?.playSfx('bump', { strength: e.v / 10 });
      const hit = e.objects.find(n => n.startsWith('button_'));
      if (hit) {
        const p = run.pins[+hit.slice(7)];
        if (p) {
          p.impact = run.time;
          if (e.v > 5) burst(p.x, p.y - 14, p.c, 4, false);
        }
      }
    } else if (e.type === 'triple') {
      audio?.playSfx('match3');
      if (!cachedTraySlots) refreshLayoutCache();
      const slots = cachedTraySlots;
      const midIndex = clamp(run.tray.findIndex(t => t.burst && t.c === e.c) + 1, 0, 6);
      const target = slots?.[midIndex];
      if (target) burst(target.x, target.y, e.c, 16, true);
      say(e.seventh ? 'Last slot saved!' : 'Three of a kind!');
      emitState();
    } else if (e.type === 'toy-catch') {
      model?.markCaptured(run, e.owner, e.t);
      catchBeat = { time: e.t };
      lastCatchAt = visualTime();
      burst(270, run.lip, -1, 22, false);
      audio?.playSfx('toyCatch');
    } else if (e.type === 'catch') {
      catchBeat = { time: e.t };
      lastCatchAt = visualTime();
      finishAt = visualTime();
      spawnConfetti(run.lip);
      audio?.playSfx('basket');
    } else if (e.type === 'win') {
      finishAge = 0;
      winNotified = false;
      emitState();
    } else if (e.type === 'full') {
      audio?.playSfx('fail');
      emitState();
      if (!fullNotified) {
        fullNotified = true;
        onFull?.(getSnapshot());
      }
    } else if (e.type === 'free') {
      audio?.playSfx('rescue');
      say('Three slots cleared!');
      fullNotified = false;
      emitState();
    }
  }

  function loadLevel(levelEntry) {
    if (!levelEntry?.board) throw new Error('Invalid levelEntry');
    currentLevelEntry = levelEntry;
    initSprites();
    if (!model) {
      model = makeModel(modelCanvas, null, reduce);
    }

    run = new Run(levelEntry.board, handleSimEvent, false);
    run.level = levelEntry.level;
    freeRescueLeft = true;
    winNotified = false;
    fullNotified = false;
    catchBeat = null;
    lastCatchAt = -10;
    finishAt = -10;
    contact = null;
    winFX = null;
    focus = -1;
    pointer = null;
    acc = 0;
    clock = 0;
    finishAge = 0;
    fx = [];
    tapRings.length = 0;
    frameSamples.length = 0;
    feed = null;
    nudgeUntil = -1;
    cacheKey = '';
    handsKey = '';
    cachedTraySlots = null;
    cachedBoardMetrics = null;
    flightSlots.clear();
    tokenAnchors.clear();

    pinLights = run.pins.map(p => ({ time: 0, u: run.active(p) ? 1 : 0, active: false }));
    buildBoard();
    resize();
    syncCamera(0);
    render(1);
    emitState();
  }

  function pointerToBoard(e) {
    const r = faceCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * W / r.width,
      y: (e.clientY - r.top) * Hv / r.height,
    };
  }

  function hitTestPin(x, y) {
    if (!run || paused || run.mode !== 'live' || y < 185) return null;
    let best = null;
    let bestDist = 36;
    for (const p of run.pins) {
      if (!p.live) continue;
      const sy = p.y - cam - 9 * (p.stack.length - 1);
      const d = Math.hypot(p.x - x, sy - y);
      if (d < bestDist) {
        best = p;
        bestDist = d;
      }
    }
    return best ? { id: best.id, y: best.y - cam - 9 * (best.stack.length - 1) } : null;
  }

  function onPointerDown(e) {
    if (pointer || !e.isPrimary || e.button !== 0 || lost || paused || !run || run.mode !== 'live') return;
    e.preventDefault();
    audio?.unlock();
    const pt = pointerToBoard(e);
    const hit = hitTestPin(pt.x, pt.y);
    if (!hit) return;
    pointer = { ...hit, x: pt.x, y: pt.y, pointerId: e.pointerId, cancel: false };
    try { faceCanvas.setPointerCapture(e.pointerId); } catch {}
  }

  function onPointerMove(e) {
    if (!pointer || pointer.pointerId !== e.pointerId) return;
    const pt = pointerToBoard(e);
    if (Math.hypot(pt.x - pointer.x, pt.y - pointer.y) > 32) {
      pointer.cancel = true;
    }
  }

  function onPointerUp(e) {
    if (!pointer || pointer.pointerId !== e.pointerId) return;
    const p = pointer;
    pointer = null;
    try {
      if (faceCanvas.hasPointerCapture(e.pointerId)) faceCanvas.releasePointerCapture(e.pointerId);
    } catch {}
    if (p.cancel || paused || !run || run.mode !== 'live') return;
    const pt = pointerToBoard(e);
    if (Math.hypot(pt.x - p.x, pt.y - p.y) > 32) return;
    const q = run.pins[p.id];
    if (!q?.live) return;
    const sy = q.y - cam - 9 * (q.stack.length - 1);
    if (Math.hypot(q.x - pt.x, sy - pt.y) > 38) return;
    if (!run.active(q)) {
      nudgeUntil = run.time + 0.85;
      audio?.playSfx('blocked');
      return;
    }
    run.remove(p.id, sy);
  }

  function onPointerCancel(e) {
    if (pointer && pointer.pointerId === e.pointerId) pointer = null;
  }

  function onContextLost(e) {
    e.preventDefault();
    lost = true;
    pointer = null;
    acc = 0;
  }

  function onContextRestored() {
    lost = false;
    lastNow = performance.now();
  }

  faceCanvas.addEventListener('pointerdown', onPointerDown);
  faceCanvas.addEventListener('pointermove', onPointerMove);
  faceCanvas.addEventListener('pointerup', onPointerUp);
  faceCanvas.addEventListener('pointercancel', onPointerCancel);
  faceCanvas.addEventListener('lostpointercapture', onPointerCancel);
  modelCanvas.addEventListener('webglcontextlost', onContextLost);
  modelCanvas.addEventListener('webglcontextrestored', onContextRestored);

  function countFps(now) {
    if (frameStart === null) { frameStart = now; return; }
    frameCount++;
    const elapsed = now - frameStart;
    if (elapsed >= 500) {
      renderFps = clamp(Math.round(frameCount * 1000 / elapsed), 0, 999);
      frameCount = 0;
      frameStart = now;
      emitState();
    }
  }

  function loop(now) {
    if (destroyed) return;
    rafId = requestAnimationFrame(loop);
    if (!run || paused || lost || document.hidden) {
      lastNow = now;
      return;
    }
    countFps(now);
    const raw = now - lastNow;
    if (raw > 0 && raw < 250) {
      frameSamples.push(raw);
      if (frameSamples.length > 240) frameSamples.shift();
    }
    const dt = clamp(raw / 1000, 0, 0.08);
    lastNow = now;
    realtime += dt;

    if (run.mode === 'live') {
      clock += dt;
      acc += dt;
      while (acc >= 1 / HZ) {
        model?.snapPrev(run);
        run.advance(1 / HZ);
        acc -= 1 / HZ;
      }
      syncCamera(dt);
      const vt = visualTime();
      fx = fx.filter(x => vt - x.at < x.life);
      for (let i = tapRings.length - 1; i >= 0; i--) {
        if (run.time - tapRings[i].at >= tapRings[i].life) tapRings.splice(i, 1);
      }
    } else if (run.mode === 'won') {
      finishAge += dt;
      syncCamera(dt);
      fx = fx.filter(x => visualTime() - x.at < x.life);
      tapRings.length = 0;
      if (!winNotified && finishAge >= CELEBRATION_WAIT_SEC) {
        winNotified = true;
        onWinReady?.(getSnapshot());
      }
    }

    render(run.mode === 'live' ? clamp(acc * HZ, 0, 1) : 1);
  }

  rafId = requestAnimationFrame(loop);

  function computeFrameStats() {
    if (!frameSamples.length) return { fps: renderFps, p50Ms: 0, p95Ms: 0, hitches: 0 };
    const sorted = frameSamples.slice().sort((a, b) => a - b);
    const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
    const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
    const hitches = sorted.filter(ms => ms > 40).length;
    return {
      fps: renderFps,
      p50Ms: Number(p50.toFixed(1)),
      p95Ms: Number(p95.toFixed(1)),
      hitches,
    };
  }

  function getSnapshot() {
    if (!run) {
      return {
        level: currentLevelEntry?.level ?? 1,
        label: currentLevelEntry?.label ?? '',
        mode: 'idle',
        moves: 0,
        matches: 0,
        trayCount: 0,
        trayDanger: false,
        targets: [],
        focus,
        fps: renderFps,
        frameStats: computeFrameStats(),
        freeRescueLeft,
      };
    }
    const pendingBurstCount = run.tray.filter(t => t.burst).length;
    return {
      level: currentLevelEntry?.level ?? run.level,
      label: currentLevelEntry?.label ?? '',
      mode: run.mode,
      moves: run.moves,
      matches: run.matches,
      trayCount: run.tray.length,
      trayDanger: run.tray.length >= 6 && pendingBurstCount === 0,
      targets: run.targets.map(t => ({ index: t.index, name: t.name, caught: Boolean(t.caughtAt) })),
      focus,
      fps: renderFps,
      frameStats: computeFrameStats(),
      freeRescueLeft,
    };
  }

  function renderToyThumbnail(toyId, levelEntry) {
    if (thumbCache.has(toyId)) return thumbCache.get(toyId);
    if (!levelEntry?.board) return null;
    try {
      if (!thumbRenderer) {
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 160;
        thumbRenderer = {
          canvas: c,
          ren: new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }),
        };
        thumbRenderer.ren.setSize(160, 160, false);
        thumbRenderer.ren.setClearColor(0, 0);
      }
      const { ren, canvas } = thumbRenderer;
      const scene = new THREE.Scene();
      const sun = new THREE.DirectionalLight(0xfff8eb, 2.3);
      sun.position.set(-0.5, 0.85, 1.1);
      scene.add(sun);
      const rim = new THREE.DirectionalLight(0xb7ddff, 1.6);
      rim.position.set(0.85, 0.5, -0.5);
      scene.add(rim);
      scene.add(new THREE.HemisphereLight(0xfffaff, 0xe2d5ff, 1.35));

      const rig = new THREE.Group();
      scene.add(rig);

      const previewRun = new Run(levelEntry.board, () => {}, false);
      const target = previewRun.targets.find(t => t.name === toyId) || previewRun.targets[0];
      const ownerIdx = target?.index ?? 0;
      const ownerParts = previewRun.parts.filter(p => p.owner === ownerIdx);
      let disposeFn = null;

      if (previewRun.hookLab) {
        const kit = previewRun.board.atelier ? AtelierCampaign.make(THREE, toyId) : SnagArts.make(THREE, toyId);
        const lookup = new Map(kit.parts.map(p => [p.id, p.mesh]));
        for (const spec of ownerParts) {
          const mesh = lookup.get(spec.name);
          if (!mesh) continue;
          const q = spec.b.getPosition();
          mesh.position.set(q.x * S, -q.y * S, 0);
          mesh.rotation.set(-0.04, 0.14, -spec.b.getAngle(), 'ZXY');
          mesh.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
          rig.add(mesh);
        }
        disposeFn = kit.dispose;
      } else {
        const paint = new Map([
          [0xd92519, 0xf21f29], [0x8b1714, 0xa81024], [0x3895df, 0x159dff], [0x75d8ff, 0x88e8ff],
          [0xa6c82c, 0x93da28], [0x718e1a, 0x52931c], [0xffce39, 0xffda28], [0xffd109, 0xffdb08],
          [0xb96630, 0xad532c], [0xfff9ee, 0xfff8e6], [0x342824, 0x392631], [0xffa68f, 0xff9998],
        ]);
        const pigment = new THREE.Color();
        const mat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x514845, shininess: 40, side: THREE.DoubleSide });
        const procModels = {};
        for (const spec of ownerParts) {
          const asset = spec.asset;
          if (!asset) continue;
          if (!procModels[asset]) {
            Object.assign(procModels, makeProceduralToyModels(THREE, asset === 'crab' ? { extraOnly: asset } : { playOnly: true, only: asset }));
          }
          const keys = spec.groups[0] === '*' ? Object.keys(procModels[asset] || {}) : spec.groups;
          const meshes = keys.flatMap(k => procModels[asset]?.[k] || []);
          if (!meshes.length) continue;
          const p = [], n = [], idx = [], rgb = [];
          for (const m of meshes) {
            const d = p.length / 3;
            pigment.fromArray(m.color);
            const rep = paint.get(pigment.getHex());
            if (rep !== undefined) pigment.setHex(rep);
            for (let k = 0; k < m.p.length; k += 3) {
              p.push(m.p[k] - spec.pivot[0], m.p[k + 1] - spec.pivot[1], m.p[k + 2]);
              n.push(m.n[k], m.n[k + 1], m.n[k + 2]);
              rgb.push(pigment.r, pigment.g, pigment.b);
            }
            for (const id of m.i) idx.push(id + d);
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
          g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3));
          g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rgb), 3));
          g.setIndex(idx);
          const mesh = new THREE.Mesh(g, mat);
          const q = spec.b.getPosition();
          mesh.position.set(q.x * S, -q.y * S, 0);
          mesh.rotation.set(-0.02, 0.02, -spec.b.getAngle(), 'ZXY');
          mesh.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
          rig.add(mesh);
        }
        disposeFn = () => {
          mat.dispose();
          rig.traverse(o => { if (o.geometry) o.geometry.dispose(); });
        };
      }

      if (rig.children.length === 0) return null;
      const box = new THREE.Box3().setFromObject(rig, true);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const span = Math.max(size.x, size.y, 1) * 1.28;
      const camThumb = new THREE.OrthographicCamera(-span * 0.5, span * 0.5, span * 0.5, -span * 0.5, -500, 1500);
      camThumb.position.set(center.x, center.y, center.z + 400);
      camThumb.lookAt(center);
      ren.render(scene, camThumb);
      const url = canvas.toDataURL('image/png');
      disposeFn?.();
      thumbCache.set(toyId, url);
      return url;
    } catch {
      return null;
    }
  }

  return {
    loadLevel,
    resize,
    setPaused(flag) {
      paused = Boolean(flag);
      pointer = null;
      acc = 0;
      lastNow = performance.now();
      frameStart = null;
      frameCount = 0;
      if (!paused) render(1);
    },
    setFocus(index) {
      focus = index;
      emitState();
    },
    setReducedMotion() {
      reduce = false;
    },
    rescue({ free = true } = {}) {
      if (!run || run.mode !== 'full') return false;
      if (free) {
        if (!freeRescueLeft) return false;
        freeRescueLeft = false;
        run.free = true;
      } else {
        run.free = true;
      }
      const ok = run.rescue();
      if (ok) {
        fullNotified = false;
        render(1);
      }
      return ok;
    },
    getSnapshot,
    renderToyThumbnail,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      faceCanvas.removeEventListener('pointerdown', onPointerDown);
      faceCanvas.removeEventListener('pointermove', onPointerMove);
      faceCanvas.removeEventListener('pointerup', onPointerUp);
      faceCanvas.removeEventListener('pointercancel', onPointerCancel);
      faceCanvas.removeEventListener('lostpointercapture', onPointerCancel);
      modelCanvas.removeEventListener('webglcontextlost', onContextLost);
      modelCanvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (thumbRenderer) {
        try { thumbRenderer.ren.dispose(); } catch {}
        thumbRenderer = null;
      }
    },
  };
}
