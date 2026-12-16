import { LOGICAL_HEIGHT, LOGICAL_WIDTH, YarnGame } from './engine.js';
import { createVisual, renderGame, resetVisual } from './renderer.js';
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';

const PROGRESS_KEY = 'yarn-pull-progress-v1';
const INTRO_KEY = 'yarn-pull-intro-seen';

const canvas = document.getElementById('game');
const stage = document.getElementById('stage');
const overlay = document.getElementById('overlay');
const overlayMark = document.getElementById('overlayMark');
const overlayTitle = document.getElementById('overlayTitle');
const overlayMessage = document.getElementById('overlayMessage');
const overlayStars = document.getElementById('overlayStars');
const overlayPrimary = document.getElementById('overlayPrimary');
const overlaySecondary = document.getElementById('overlaySecondary');
const intro = document.getElementById('intro');
const introStart = document.getElementById('introStart');
const levelTabs = document.getElementById('levelTabs');
const resetBtn = document.getElementById('resetBtn');
const helpBtn = document.getElementById('helpBtn');
const soundBtn = document.getElementById('soundBtn');

const ctx = canvas.getContext('2d');
const game = new YarnGame();
const audio = createAudio();
const effects = createEffects();
const visual = createVisual();
let view = { scale: 1, dpr: 1 };
let activePointerId = null;
let overlayTimer = null;
let failsInLevel = 0;

function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 隐私模式或存储已满时忽略，不影响继续游玩。
  }
}

const progress = readStorage(PROGRESS_KEY, { levels: {} });
if (!progress.levels || typeof progress.levels !== 'object') progress.levels = {};

function starsFor(fails) {
  if (fails <= 0) return 3;
  if (fails === 1) return 2;
  return 1;
}

function recordSuccess(levelId, stars) {
  const previous = progress.levels[levelId];
  progress.levels[levelId] = {
    done: true,
    stars: Math.max(previous?.stars ?? 0, stars)
  };
  writeStorage(PROGRESS_KEY, progress);
}

function resizeCanvas() {
  const style = window.getComputedStyle(stage);
  const paddingX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  const paddingY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
  const availableWidth = Math.max(120, stage.clientWidth - paddingX);
  const availableHeight = Math.max(120, stage.clientHeight - paddingY);
  const scale = Math.min(availableWidth / LOGICAL_WIDTH, availableHeight / LOGICAL_HEIGHT);
  const cssWidth = Math.max(1, Math.floor(LOGICAL_WIDTH * scale));
  const cssHeight = Math.max(1, Math.floor(LOGICAL_HEIGHT * scale));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  view = { scale, dpr };
}

function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT
  };
}

function toClient(point) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: rect.left + (point.x / LOGICAL_WIDTH) * rect.width,
    y: rect.top + (point.y / LOGICAL_HEIGHT) * rect.height
  };
}

function scheduleOverlay() {
  if (overlayTimer) window.clearTimeout(overlayTimer);
  overlayTimer = window.setTimeout(() => {
    overlayTimer = null;
    showOverlayForState();
  }, 260);
}

function tiedMap() {
  const map = new Map();
  for (const plush of game.plushies) map.set(plush.id, plush.tiedTo ? plush.tiedTo.id : null);
  return map;
}

function latchedSet() {
  return new Set(game.targets.filter((target) => target.latched).map((target) => target.id));
}

function triggerEffects(events, before) {
  if (!events.length) return;
  const snapshot = game.getSnapshot();

  for (const event of events) {
    if (event === 'wrap') {
      const plushId = game.interaction?.plushId;
      const plush = snapshot.plushies.find((item) => item.id === plushId);
      const pegId = plush?.route[plush.route.length - 1];
      const peg = snapshot.pegs.find((item) => item.id === pegId);
      if (peg) effects.burst('sparkle', peg.x, peg.y, { count: 5 });
    } else if (event === 'tie') {
      for (const plush of snapshot.plushies) {
        if (before.tied.get(plush.id) || !plush.tiedTo || !plush.tiePoint) continue;
        effects.burst('sparkle', plush.tiePoint.x, plush.tiePoint.y, { count: 8 });
        effects.burst('ring', plush.tiePoint.x, plush.tiePoint.y, { size: 8, life: 0.45 });
      }
    } else if (event === 'untie') {
      for (const plush of snapshot.plushies) {
        if (!before.tied.get(plush.id) || plush.tiedTo || !plush.looseEnd) continue;
        effects.burst('puff', plush.looseEnd.x, plush.looseEnd.y, { count: 7 });
      }
    } else if (event === 'latch') {
      for (const target of snapshot.targets) {
        if (before.latched.has(target.id) || !target.latched) continue;
        effects.burst('sparkle', target.x, target.y, { count: 12, spread: 1.4 });
        effects.burst('ring', target.x, target.y, { size: 10, life: 0.6 });
      }
    } else if (event === 'success') {
      for (const target of snapshot.targets) {
        effects.burst('confetti', target.x, target.y - 20, { count: 22 });
      }
    } else if (event === 'fail') {
      const plush = snapshot.plushies.find((item) => item.id === snapshot.failedPlushId);
      if (plush) effects.burst('fluff', plush.bodyX, plush.bodyY, { count: 18 });
    }
  }
}

function handleEvents(events, before = { tied: tiedMap(), latched: latchedSet() }) {
  if (!events.length) return;
  for (const event of events) {
    audio.play(event);
    if (event === 'fail') failsInLevel += 1;
    if (event === 'success' || event === 'fail') scheduleOverlay();
  }
  triggerEffects(events, before);
  updateUi();
}

function showOverlayForState() {
  if (game.status === 'playing') {
    overlay.hidden = true;
    return;
  }
  const level = game.level;
  if (game.status === 'success') {
    const lastLevel = game.levelIndex === game.levels.length - 1;
    const stars = starsFor(failsInLevel);
    recordSuccess(level.id, stars);
    overlayMark.textContent = '🧶';
    overlayTitle.textContent = level.successTitle;
    overlayMessage.textContent = lastLevel
      ? `${game.levels.length} 关都完成啦！核心动作已经跑通，可以开始找人试玩了。`
      : level.successMessage;
    overlayPrimary.textContent = lastLevel ? '回到第 1 关' : '下一关';
    overlaySecondary.textContent = '再玩一次';
    overlay.dataset.status = 'success';
    overlayStars.hidden = false;
    overlayStars.replaceChildren();
    for (let index = 0; index < 3; index += 1) {
      const star = document.createElement('span');
      star.className = index < stars ? 'star is-on' : 'star';
      star.textContent = '★';
      star.style.animationDelay = `${index * 0.09}s`;
      overlayStars.append(star);
    }
  } else {
    overlayMark.textContent = '🧶';
    overlayTitle.textContent = '线散了';
    overlayMessage.textContent = '拉过头了，绒绒散架了。再试一次，注意身体下面的线量。';
    overlayPrimary.textContent = '再来一次';
    overlaySecondary.textContent = '回到第 1 关';
    overlay.dataset.status = 'failed';
    overlayStars.hidden = true;
  }
  overlay.hidden = false;
  updateUi();
}

function hideOverlay() {
  if (overlayTimer) {
    window.clearTimeout(overlayTimer);
    overlayTimer = null;
  }
  overlay.hidden = true;
}

function updateUi() {
  for (const button of levelTabs.querySelectorAll('.level-tab')) {
    const index = Number(button.dataset.level);
    const level = game.levels[index];
    const active = index === game.levelIndex;
    button.classList.toggle('is-active', active);
    button.classList.toggle('is-done', Boolean(progress.levels[level.id]?.done));
    if (active) {
      button.setAttribute('aria-current', 'true');
    } else {
      button.removeAttribute('aria-current');
    }
  }
  soundBtn.textContent = audio.isEnabled() ? '🔊' : '🔇';
  soundBtn.setAttribute('aria-label', audio.isEnabled() ? '关闭音效' : '开启音效');
}

function loadLevel(index) {
  game.loadLevel(index);
  failsInLevel = 0;
  effects.clear();
  resetVisual(visual, game);
  hideOverlay();
  updateUi();
}

function resetLevel() {
  game.reset();
  failsInLevel = 0;
  effects.clear();
  resetVisual(visual, game);
  hideOverlay();
  updateUi();
}

function buildLevelTabs() {
  levelTabs.replaceChildren();
  for (const level of game.getLevelSummaries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'level-tab';
    button.dataset.level = String(level.index);
    button.textContent = String(level.index + 1);
    button.title = `第 ${level.index + 1} 关 · ${level.title}`;
    button.setAttribute('aria-label', `第 ${level.index + 1} 关：${level.title}`);
    button.addEventListener('click', () => {
      audio.unlock();
      audio.play('tap');
      loadLevel(level.index);
    });
    levelTabs.append(button);
  }
}

function showIntro() {
  intro.hidden = false;
}

function hideIntro(markSeen) {
  intro.hidden = true;
  if (markSeen) writeStorage(INTRO_KEY, 1);
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== undefined && event.button !== 0) return;
  event.preventDefault();
  audio.unlock();
  const result = game.startPointer(toLogical(event));
  if (result.started) {
    activePointerId = event.pointerId;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      activePointerId = event.pointerId;
    }
  }
  handleEvents(result.events);
});

canvas.addEventListener('pointermove', (event) => {
  if (activePointerId !== event.pointerId) return;
  event.preventDefault();
  const result = game.movePointer(toLogical(event));
  handleEvents(result.events);
});

canvas.addEventListener('pointerup', (event) => {
  if (activePointerId !== event.pointerId) return;
  event.preventDefault();
  const before = { tied: tiedMap(), latched: latchedSet() };
  const result = game.endPointer(toLogical(event));
  activePointerId = null;
  handleEvents(result.events, before);
});

canvas.addEventListener('pointercancel', (event) => {
  if (activePointerId !== event.pointerId) return;
  game.cancelPointer();
  activePointerId = null;
});

canvas.addEventListener('contextmenu', (event) => event.preventDefault());

overlayPrimary.addEventListener('click', () => {
  audio.unlock();
  audio.play('tap');
  if (game.status === 'success') {
    const nextIndex = game.levelIndex === game.levels.length - 1 ? 0 : game.levelIndex + 1;
    loadLevel(nextIndex);
  } else {
    resetLevel();
  }
});

overlaySecondary.addEventListener('click', () => {
  audio.unlock();
  audio.play('tap');
  if (game.status === 'success') {
    resetLevel();
  } else {
    loadLevel(0);
  }
});

resetBtn.addEventListener('click', () => {
  audio.unlock();
  audio.play('tap');
  resetLevel();
});

helpBtn.addEventListener('click', () => {
  audio.unlock();
  audio.play('tap');
  showIntro();
});

introStart.addEventListener('click', () => {
  audio.unlock();
  audio.play('tap');
  hideIntro(true);
});

soundBtn.addEventListener('click', () => {
  audio.setEnabled(!audio.isEnabled());
  if (audio.isEnabled()) {
    audio.unlock();
    audio.play('tap');
  }
  updateUi();
});

window.addEventListener('resize', resizeCanvas);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resizeCanvas).observe(stage);
}

function frame(now) {
  const transformScale = view.dpr * view.scale;
  ctx.setTransform(transformScale, 0, 0, transformScale, 0, 0);
  renderGame(ctx, game, now, { visual, effects });
  window.requestAnimationFrame(frame);
}

window.__yarnGame = {
  getState() {
    return game.getSnapshot();
  },

  getHandles() {
    const handles = game.getHandles();
    const rect = canvas.getBoundingClientRect();
    const withClientPoint = (item) => ({ ...item, ...toClient(item) });
    return {
      canvas: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height
      },
      looseEnds: handles.looseEnds.map(withClientPoint),
      knots: handles.knots.map(withClientPoint),
      bodies: handles.bodies.map(withClientPoint),
      plushLoops: handles.plushLoops.map(withClientPoint),
      pegs: handles.pegs.map(withClientPoint),
      targetLoops: handles.targetLoops.map(withClientPoint)
    };
  },

  getProgress() {
    return JSON.parse(JSON.stringify(progress));
  },

  loadLevel,
  reset: resetLevel
};

buildLevelTabs();
resizeCanvas();
resetVisual(visual, game);
updateUi();
if (readStorage(INTRO_KEY, null) !== 1) showIntro();
window.requestAnimationFrame(frame);
