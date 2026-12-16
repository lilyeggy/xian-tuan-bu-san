import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PEG_WRAP_RADIUS,
  TIE_RADIUS,
  pullAxisVector
} from './engine.js';

const COLORS = {
  paper: '#FFF8EE',
  paperDeep: '#F8E7D7',
  ink: '#594454',
  muted: '#907887',
  wood: '#D9B393',
  woodDark: '#B78662',
  woodLight: '#F0D4B7',
  coral: '#EF8F8F',
  coralDark: '#D76E73',
  green: '#5FBD98',
  red: '#E96B6B',
  gold: '#F3BE55',
  lavender: { base: '#C9B6FF', dark: '#9982DB', light: '#F2ECFF' },
  peach: { base: '#FFB9AA', dark: '#DD8579', light: '#FFF0EA' },
  mint: { base: '#A9E3C8', dark: '#65B596', light: '#E9FFF5' }
};

const BOARD = { x: 18, y: 104, w: 354, h: 402, radius: 26 };
const WINDOW = { x: 34, y: 132, w: 96, h: 118 };
const FONT_STACK = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, width, height, radius, fillStyle, strokeStyle, lineWidth = 1) {
  roundedRect(ctx, x, y, width, height, radius);
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function measureText(ctx, text, size, weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  return ctx.measureText(text).width;
}

function drawText(ctx, text, x, y, size, color, options = {}) {
  const {
    align = 'left',
    baseline = 'middle',
    weight = 700,
    maxWidth = null,
    minSize = 10
  } = options;
  let fontSize = size;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  while (true) {
    ctx.font = `${weight} ${fontSize}px ${FONT_STACK}`;
    if (!maxWidth || ctx.measureText(text).width <= maxWidth || fontSize <= minSize) break;
    fontSize -= 1;
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function paletteFor(colorName) {
  return COLORS[colorName] || COLORS.lavender;
}

function drawSparkle(ctx, x, y, size, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + size * 0.18, y - size * 0.18, x + size, y);
  ctx.quadraticCurveTo(x + size * 0.18, y + size * 0.18, x, y + size);
  ctx.quadraticCurveTo(x - size * 0.18, y + size * 0.18, x - size, y);
  ctx.quadraticCurveTo(x - size * 0.18, y - size * 0.18, x, y - size);
  ctx.fill();
  ctx.restore();
}

function sampleQuadratic(start, control, finish, steps) {
  const points = [];
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const inverse = 1 - t;
    points.push({
      x: inverse * inverse * start.x + 2 * inverse * t * control.x + t * t * finish.x,
      y: inverse * inverse * start.y + 2 * inverse * t * control.y + t * t * finish.y
    });
  }
  return points;
}

// ---------------------------------------------------------------------------
// 画面平滑状态：闸门开合、机关位置与关卡淡入都由 main.js 持有，渲染器只做缓动。
// ---------------------------------------------------------------------------

export function createVisual() {
  return { gates: {}, targets: {}, fade: 0, lastTime: null };
}

export function resetVisual(visual, game) {
  visual.gates = {};
  visual.targets = {};
  visual.fade = 1;
  visual.lastTime = null;
  for (const gate of game.gates) {
    visual.gates[gate.id] = game.isGateOpen(gate.id) ? 1 : 0;
  }
  for (const target of game.targets) {
    visual.targets[target.id] = game.getTargetGeometry(target).x;
  }
}

function ease(current, target, dt, speed) {
  if (!Number.isFinite(current)) return target;
  const next = current + (target - current) * (1 - Math.exp(-speed * dt));
  return Math.abs(next - target) < 0.01 ? target : next;
}

// ---------------------------------------------------------------------------
// 场景：墙面、窗、光束、钉板、置物架
// ---------------------------------------------------------------------------

function drawCloud(ctx, x, y, scale) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  for (const [dx, dy, radius] of [
    [0, 0, 9],
    [10, -4, 11],
    [22, 0, 9],
    [11, 4, 9]
  ]) {
    ctx.beginPath();
    ctx.arc(x + dx * scale, y + dy * scale, radius * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWindow(ctx, time) {
  const { x, y, w, h } = WINDOW;
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#BCE2F8');
  sky.addColorStop(1, '#EFFAFF');
  fillRoundRect(ctx, x, y, w, h, 12, sky, null);

  ctx.save();
  roundedRect(ctx, x, y, w, h, 12);
  ctx.clip();
  const glow = ctx.createRadialGradient(x + w * 0.74, y + 26, 2, x + w * 0.74, y + 26, 40);
  glow.addColorStop(0, 'rgba(255, 248, 214, 0.95)');
  glow.addColorStop(1, 'rgba(255, 248, 214, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);

  const drift = (time * 0.004) % (w + 70);
  drawCloud(ctx, x - 30 + drift, y + 40, 0.9);
  drawCloud(ctx, x + w + 40 - drift * 0.8, y + 72, 0.72);

  ctx.fillStyle = '#BFE6CB';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.3, y + h + 6, w * 0.5, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#A9DBBB';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.78, y + h + 10, w * 0.42, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#E3B48F';
  ctx.lineWidth = 5;
  roundedRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 2);
  ctx.lineTo(x + w / 2, y + h - 2);
  ctx.moveTo(x + 2, y + h / 2);
  ctx.lineTo(x + w - 2, y + h / 2);
  ctx.stroke();
  ctx.restore();
  fillRoundRect(ctx, x - 7, y + h - 3, w + 14, 10, 5, COLORS.woodLight, '#C49776', 2);
}

function drawLightBeam(ctx, time) {
  const { x, y, w, h } = WINDOW;
  ctx.save();
  const beam = ctx.createLinearGradient(0, y + h, 0, BOARD.y + BOARD.h);
  beam.addColorStop(0, 'rgba(255, 255, 255, 0.30)');
  beam.addColorStop(1, 'rgba(255, 255, 255, 0.06)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + h);
  ctx.lineTo(x + w - 6, y + h);
  ctx.lineTo(x + w + 170, BOARD.y + BOARD.h);
  ctx.lineTo(x + 70, BOARD.y + BOARD.h);
  ctx.closePath();
  ctx.fill();

  for (let index = 0; index < 14; index += 1) {
    const baseX = x + 24 + ((index * 57) % 190);
    const baseY = y + h + 12 + ((index * 71) % 220);
    const dx = Math.sin(time * 0.0006 + index * 1.3) * 9;
    const dy = Math.cos(time * 0.0005 + index * 1.9) * 12;
    const alpha = 0.22 + 0.2 * Math.sin(time * 0.0018 + index * 2.1);
    ctx.fillStyle = `rgba(255, 255, 255, ${clamp(alpha, 0.05, 0.5)})`;
    ctx.beginPath();
    ctx.arc(baseX + dx, baseY + dy, 1.4 + (index % 3) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBunting(ctx) {
  ctx.save();
  ctx.strokeStyle = 'rgba(214, 153, 133, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(146, 128);
  ctx.quadraticCurveTo(248, 152, 350, 128);
  ctx.stroke();
  const flags = [
    [168, '#FFD5BE'],
    [200, '#D8CCFF'],
    [232, '#FFE6A7'],
    [264, '#BFE9D7'],
    [296, '#FFD5BE'],
    [328, '#D8CCFF']
  ];
  for (const [x, color] of flags) {
    const t = (x - 146) / 204;
    const y = 128 + 48 * t * (1 - t);
    ctx.beginPath();
    ctx.moveTo(x - 11, y);
    ctx.lineTo(x + 11, y);
    ctx.lineTo(x, y + 23);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.fill();
  }
  ctx.restore();
}

function drawBackground(ctx, time) {
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  ctx.save();
  ctx.shadowColor = 'rgba(91, 61, 69, 0.12)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  fillRoundRect(ctx, BOARD.x, BOARD.y, BOARD.w, BOARD.h, BOARD.radius, '#FBE9D8', null);
  ctx.restore();
  fillRoundRect(ctx, BOARD.x, BOARD.y, BOARD.w, BOARD.h, BOARD.radius, null, '#E8CCB7', 2);

  ctx.save();
  roundedRect(ctx, BOARD.x, BOARD.y, BOARD.w, BOARD.h, BOARD.radius);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 1;
  for (let x = 42; x < LOGICAL_WIDTH; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, BOARD.y);
    ctx.lineTo(x - 30, BOARD.y + BOARD.h);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(178, 133, 133, 0.13)';
  for (let y = 118; y < 492; y += 26) {
    for (let x = 30; x < LOGICAL_WIDTH; x += 26) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawWindow(ctx, time);
  drawLightBeam(ctx, time);
  ctx.restore();

  drawBunting(ctx);

  ctx.fillStyle = 'rgba(93, 62, 72, 0.12)';
  ctx.beginPath();
  ctx.ellipse(195, 516, 172, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  fillRoundRect(ctx, 10, 499, 370, 24, 10, '#D9B596', '#BE9272', 2);
  fillRoundRect(ctx, 10, 499, 370, 8, 5, '#EBCBAE');

  ctx.fillStyle = '#F5E4D5';
  ctx.fillRect(0, 523, LOGICAL_WIDTH, LOGICAL_HEIGHT - 523);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  for (let x = 18; x < LOGICAL_WIDTH; x += 42) {
    ctx.beginPath();
    ctx.ellipse(x, 538, 11, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVignette(ctx) {
  const gradient = ctx.createRadialGradient(195, 330, 160, 195, 330, 430);
  gradient.addColorStop(0, 'rgba(120, 82, 92, 0)');
  gradient.addColorStop(1, 'rgba(120, 82, 92, 0.16)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
}

function drawBarrier(ctx, barrier) {
  if (!barrier) return;
  ctx.save();
  ctx.shadowColor = 'rgba(91, 61, 69, 0.16)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  fillRoundRect(ctx, barrier.x, barrier.y, barrier.w, barrier.h, 12, '#E8C3A7', '#C49776', 2);
  ctx.restore();

  ctx.save();
  roundedRect(ctx, barrier.x, barrier.y, barrier.w, barrier.h, 12);
  ctx.clip();
  ctx.strokeStyle = 'rgba(160, 111, 80, 0.35)';
  ctx.lineWidth = 2;
  for (let x = barrier.x + 10; x < barrier.x + barrier.w; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, barrier.y + 8);
    ctx.lineTo(x + 5, barrier.y + barrier.h - 8);
    ctx.stroke();
  }
  ctx.restore();
  fillRoundRect(ctx, barrier.x - 7, barrier.y - 4, barrier.w + 14, 16, 8, '#F1D3B9', '#C49776', 2);
  fillRoundRect(ctx, barrier.x - 7, barrier.y + barrier.h - 12, barrier.w + 14, 16, 8, '#F1D3B9', '#C49776', 2);
  drawText(ctx, '挡', barrier.x + barrier.w / 2, barrier.y + barrier.h / 2, 15, '#A47458', {
    align: 'center',
    weight: 900
  });
}

function drawGate(ctx, gate, openAmount) {
  if (openAmount >= 0.995) return;
  const { x, y, w, h } = gate;
  const half = w / 2;
  ctx.save();
  ctx.globalAlpha = 1 - openAmount;
  ctx.translate(0, openAmount * h * 0.85);

  fillRoundRect(ctx, x, y, w, h, 10, 'rgba(217, 179, 147, 0.42)', null);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#C99C7B';
  ctx.lineWidth = 5;
  for (let index = 1; index < 5; index += 1) {
    const barX = x + (w * index) / 5;
    ctx.beginPath();
    ctx.moveTo(barX, y + 6);
    ctx.lineTo(barX, y + h - 6);
    ctx.stroke();
  }
  ctx.lineWidth = 4;
  for (const ratio of [0.28, 0.72]) {
    ctx.beginPath();
    ctx.moveTo(x + 6, y + h * ratio);
    ctx.lineTo(x + w - 6, y + h * ratio);
    ctx.stroke();
  }
  ctx.strokeStyle = COLORS.woodDark;
  ctx.lineWidth = 5;
  roundedRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + half, y + 4);
  ctx.lineTo(x + half, y + h - 4);
  ctx.stroke();

  const centerX = x + half;
  const centerY = y + h / 2;
  fillRoundRect(ctx, centerX - 14, centerY - 11, 28, 24, 7, COLORS.gold, '#B98034', 2);
  ctx.fillStyle = '#8A5A2B';
  ctx.beginPath();
  ctx.arc(centerX, centerY - 3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(centerX - 1.6, centerY - 2, 3.2, 8);
  ctx.restore();
}

function drawPegs(ctx, state, time) {
  const draggingLoose = state.interaction?.type === 'looseEnd';
  const draggingPlush = draggingLoose
    ? state.plushies.find((plush) => plush.id === state.interaction.plushId)
    : null;
  const loosePoint = draggingPlush?.looseEnd || null;

  for (const peg of state.pegs) {
    const near =
      draggingLoose &&
      loosePoint &&
      Math.hypot(loosePoint.x - peg.x, loosePoint.y - peg.y) <= PEG_WRAP_RADIUS;
    ctx.save();
    ctx.fillStyle = 'rgba(91, 61, 69, 0.12)';
    ctx.beginPath();
    ctx.ellipse(peg.x, peg.y + 22, 17, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    fillRoundRect(ctx, peg.x - 6, peg.y - 10, 12, 30, 6, COLORS.wood, COLORS.woodDark, 2);
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#F4D6AB';
    ctx.fill();
    ctx.strokeStyle = COLORS.woodDark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.woodDark;
    ctx.fill();
    ctx.restore();

    if (peg.active) {
      ctx.save();
      ctx.strokeStyle = COLORS.coral;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, 20, -0.2, Math.PI * 1.25);
      ctx.stroke();
      ctx.restore();
    }
    if (near) {
      const pulse = 22 + Math.sin(time * 0.008) * 3;
      ctx.save();
      ctx.strokeStyle = peg.full ? 'rgba(233, 107, 107, 0.9)' : 'rgba(244, 184, 83, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (Number.isFinite(peg.capacity)) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(peg.x + 15, peg.y - 15, 9, 0, Math.PI * 2);
      ctx.fillStyle = peg.full ? COLORS.red : '#FFFDF8';
      ctx.fill();
      ctx.strokeStyle = peg.full ? '#C45454' : COLORS.woodDark;
      ctx.lineWidth = 2;
      ctx.stroke();
      drawText(ctx, peg.full ? '满' : String(peg.capacity), peg.x + 15, peg.y - 14.5, 9, peg.full ? '#FFFFFF' : COLORS.ink, {
        align: 'center',
        weight: 900
      });
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------------
// 机关
// ---------------------------------------------------------------------------

function drawTrack(ctx, target, minX = 0) {
  const x1 = Math.max(target.startX - target.maxTravel - 12, minX);
  const x2 = target.startX + 14;
  const y = target.y;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#D7BBA8';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.strokeStyle = '#F6E5D7';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  for (let x = x1; x <= x2; x += 16) {
    ctx.strokeStyle = 'rgba(174, 134, 105, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x, y + 5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTargetLoop(ctx, target, time, highlight = null) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(target.x, target.y, 11, 0, Math.PI * 2);
  ctx.fillStyle = target.blocked ? '#EDE3DC' : '#FFFDF8';
  ctx.fill();
  ctx.strokeStyle = target.blocked ? '#B9A79C' : COLORS.woodDark;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(target.x, target.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = target.blocked ? '#D9CBC2' : '#EAD8C8';
  ctx.fill();
  if (highlight) {
    const pulse = 18 + Math.sin(time * 0.009) * 3;
    ctx.strokeStyle = highlight === 'ok' ? COLORS.green : COLORS.red;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(target.x, target.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCookieBox(ctx, target, time, highlight, minX) {
  drawTrack(ctx, target, minX);
  const progress = target.progress;
  ctx.save();
  ctx.fillStyle = 'rgba(91, 61, 69, 0.12)';
  ctx.beginPath();
  ctx.ellipse(316, 501, 34, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  fillRoundRect(ctx, 287, 428, 58, 72, 15, '#FFF9F0', '#D5A98A', 2.5);
  ctx.fillStyle = '#F6E7D8';
  roundedRect(ctx, 291, 432, 50, 24, 10);
  ctx.fill();

  const cookies = [
    [302, 466, 11],
    [319, 459, 12],
    [321, 479, 11],
    [303, 485, 9]
  ];
  for (const [x, y, radius] of cookies) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#E8AE6B';
    ctx.fill();
    ctx.strokeStyle = '#C88B52';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#7B5544';
    for (const [dx, dy] of [[-3, -2], [3, 2], [1, -5]]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const lidX = 287 - progress * 24;
  fillRoundRect(ctx, lidX, 411, 58, 18, 9, '#FFD2B6', '#D69A7B', 2.5);
  ctx.strokeStyle = '#D69A7B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(target.x, target.y + 8);
  ctx.lineTo(lidX + 29, 420);
  ctx.stroke();
  drawTargetLoop(ctx, target, time, highlight);
  ctx.restore();

  if (progress >= 0.99) {
    drawSparkle(ctx, 344, 420, 7, COLORS.gold, 0.9);
    drawSparkle(ctx, 278, 452, 5, COLORS.coral, 0.8);
    drawText(ctx, '打开啦', 316, 407, 11, COLORS.coralDark, { align: 'center', weight: 900 });
  }
}

function drawBellShape(ctx, swing) {
  ctx.save();
  ctx.rotate(swing);
  ctx.beginPath();
  ctx.moveTo(-19, 28);
  ctx.quadraticCurveTo(-19, 0, 0, 0);
  ctx.quadraticCurveTo(19, 0, 19, 28);
  ctx.lineTo(25, 40);
  ctx.lineTo(-25, 40);
  ctx.closePath();
  ctx.fillStyle = '#FFE09A';
  ctx.fill();
  ctx.strokeStyle = '#C99854';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-8, 14, 4, 9, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 40, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#B77B55';
  ctx.fill();
  ctx.restore();
}

function drawBellRinging(ctx, x, y, label) {
  ctx.save();
  ctx.strokeStyle = 'rgba(239, 143, 143, 0.8)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const radius of [28, 38]) {
    ctx.beginPath();
    ctx.arc(x, y, radius, -1.2, -0.2);
    ctx.stroke();
  }
  ctx.restore();
  drawSparkle(ctx, x + 37, y - 22, 7, COLORS.gold, 0.9);
  drawText(ctx, label, x + 35, y - 34, 13, COLORS.coralDark, { align: 'center', weight: 900 });
}

function drawStandBell(ctx, target, time, highlight, minX) {
  drawTrack(ctx, target, minX);
  const progress = target.progress;
  ctx.save();
  ctx.fillStyle = 'rgba(91, 61, 69, 0.12)';
  ctx.beginPath();
  ctx.ellipse(316, 501, 34, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  fillRoundRect(ctx, 308, 408, 9, 90, 4, COLORS.wood, COLORS.woodDark, 2);
  fillRoundRect(ctx, 286, 403, 54, 10, 5, COLORS.woodLight, COLORS.woodDark, 2);
  fillRoundRect(ctx, 296, 494, 42, 12, 6, COLORS.wood, COLORS.woodDark, 2);

  ctx.save();
  ctx.translate(311, 412);
  drawBellShape(ctx, progress * 0.22);
  ctx.restore();

  ctx.strokeStyle = '#B78662';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(target.x, target.y + 8);
  ctx.quadraticCurveTo(288, 424, 311, 414);
  ctx.stroke();
  drawTargetLoop(ctx, target, time, highlight);
  ctx.restore();

  if (progress >= 0.99) drawBellRinging(ctx, 311, 438, '叮！');
}

function drawWallBell(ctx, target, time, highlight, minX) {
  drawTrack(ctx, target, minX);
  const progress = target.progress;
  const x = target.x;
  const y = target.y;
  const stopX = target.startX - target.maxTravel - 6;

  ctx.save();
  fillRoundRect(ctx, stopX - 5, y - 18, 10, 36, 5, COLORS.wood, COLORS.woodDark, 2);
  ctx.beginPath();
  ctx.arc(stopX + 8, y + 2, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#FFE09A';
  ctx.fill();
  ctx.strokeStyle = '#C99854';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  fillRoundRect(ctx, x - 15, y - 13, 30, 10, 5, COLORS.woodLight, COLORS.woodDark, 2);
  ctx.translate(x, y - 3);
  const swing = progress >= 1 ? Math.sin(time * 0.016) * 0.12 : progress * 0.16;
  drawBellShape(ctx, swing);
  ctx.restore();

  drawTargetLoop(ctx, target, time, highlight);
  if (progress >= 0.99) drawBellRinging(ctx, x, y + 26, '叮！');
}

function drawCart(ctx, target, time, highlight) {
  const goalX = target.startX - target.required;
  ctx.save();
  ctx.strokeStyle = '#D5B8A3';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(224, 505);
  ctx.lineTo(356, 505);
  ctx.stroke();
  ctx.strokeStyle = '#F4E1D1';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(224, 505);
  ctx.lineTo(356, 505);
  ctx.stroke();
  for (let x = 230; x <= 354; x += 20) {
    ctx.strokeStyle = '#C9A88D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 500);
    ctx.lineTo(x, 510);
    ctx.stroke();
  }

  ctx.strokeStyle = COLORS.coralDark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(goalX, 500);
  ctx.lineTo(goalX, 450);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(goalX, 450);
  ctx.lineTo(goalX + 24, 458);
  ctx.lineTo(goalX, 467);
  ctx.closePath();
  ctx.fillStyle = COLORS.coral;
  ctx.fill();
  ctx.restore();

  const progress = target.progress;
  ctx.save();
  ctx.fillStyle = 'rgba(91, 61, 69, 0.13)';
  ctx.beginPath();
  ctx.ellipse(target.x, 501, 36, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  fillRoundRect(ctx, target.x - 33, 462, 66, 34, 11, '#FFD0C2', '#D98E80', 2.5);
  fillRoundRect(ctx, target.x - 24, 455, 48, 16, 8, '#FFE7DD', '#D98E80', 2);
  for (const dx of [-20, 20]) {
    ctx.beginPath();
    ctx.arc(target.x + dx, 500, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#6B5663';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(target.x + dx, 500, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#F8E7D9';
    ctx.fill();
  }
  ctx.strokeStyle = '#B78662';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(target.x, target.y + 8);
  ctx.lineTo(target.x, 456);
  ctx.stroke();
  drawTargetLoop(ctx, target, time, highlight);
  ctx.restore();

  if (progress >= 0.99) {
    drawSparkle(ctx, target.x - 34, 446, 7, COLORS.gold, 0.9);
    drawSparkle(ctx, target.x + 38, 470, 5, COLORS.green, 0.9);
    drawText(ctx, '到站啦', target.x, 438, 11, COLORS.coralDark, { align: 'center', weight: 900 });
  }
}

function drawDrawer(ctx, target, time, highlight) {
  const progress = target.progress;
  const cabinetX = target.startX - 6;
  const frontX = target.x - 6;
  const y = target.y;

  ctx.save();
  ctx.fillStyle = 'rgba(91, 61, 69, 0.13)';
  ctx.beginPath();
  ctx.ellipse(cabinetX + 30, 501, 36, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  fillRoundRect(ctx, cabinetX, y - 26, 58, 64, 10, '#F3D9C4', '#C49776', 2.5);
  fillRoundRect(ctx, cabinetX - 4, y - 32, 66, 10, 5, COLORS.woodLight, COLORS.woodDark, 2);
  fillRoundRect(ctx, cabinetX + 4, y + 16, 50, 18, 7, '#FFE7D6', '#C49776', 2);
  ctx.beginPath();
  ctx.arc(cabinetX + 29, y + 25, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.coral;
  ctx.fill();

  fillRoundRect(ctx, frontX, y - 20, 58, 30, 8, '#FFE7D6', '#C49776', 2.5);
  ctx.fillStyle = 'rgba(214, 153, 133, 0.28)';
  roundedRect(ctx, frontX + 4, y - 16, 50, 8, 4);
  ctx.fill();
  drawTargetLoop(ctx, target, time, highlight);
  ctx.restore();

  if (progress >= 0.99) {
    drawSparkle(ctx, frontX - 6, y - 28, 7, COLORS.gold, 0.9);
    drawSparkle(ctx, cabinetX + 62, y - 4, 5, COLORS.green, 0.9);
    drawText(ctx, '拉开啦', cabinetX + 30, y - 42, 11, COLORS.coralDark, { align: 'center', weight: 900 });
  }
}

function drawMusicBox(ctx, target, time, highlight) {
  const x = target.x;
  const y = target.y;
  const progress = target.progress;
  const playing = target.latched;

  ctx.save();
  ctx.fillStyle = 'rgba(91, 61, 69, 0.13)';
  ctx.beginPath();
  ctx.ellipse(x + 6, 501, 38, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  fillRoundRect(ctx, x - 24, y + 18, 60, 52, 12, '#FFE3EE', '#D58CA6', 2.5);
  ctx.fillStyle = '#F9C6D8';
  roundedRect(ctx, x - 24, y + 40, 60, 9, 0);
  ctx.fill();
  drawSparkle(ctx, x + 6, y + 29, 6, '#FFFFFF', 0.85);
  for (const footX of [x - 16, x + 28]) {
    fillRoundRect(ctx, footX - 5, y + 68, 10, 6, 3, '#D58CA6', null);
  }

  const openAmount = playing ? 1 : progress * 0.3;
  ctx.save();
  ctx.translate(x + 36, y + 18);
  ctx.rotate(openAmount * 1.7);
  fillRoundRect(ctx, -60, -11, 60, 11, 5, '#F7B3CB', '#D58CA6', 2);
  ctx.restore();

  ctx.strokeStyle = '#B78662';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y + 9);
  ctx.lineTo(x, y + 19);
  ctx.stroke();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(progress * Math.PI * 3 + (playing ? time * 0.004 : 0));
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 8, 0, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFE9A8';
    ctx.fill();
    ctx.strokeStyle = '#B98034';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();

  drawTargetLoop(ctx, target, time, highlight);
  ctx.restore();

  if (playing) {
    for (let index = 0; index < 3; index += 1) {
      const cycle = ((time * 0.00045 + index * 0.33) % 1 + 1) % 1;
      const noteX = x + 44 + index * 12 + Math.sin(cycle * Math.PI * 2 + index) * 5;
      const noteY = y + 8 - cycle * 54;
      drawText(ctx, index % 2 ? '♫' : '♪', noteX, noteY, 15, COLORS.coralDark, {
        align: 'center',
        weight: 900
      });
    }
    drawSparkle(ctx, x - 30, y + 8, 6, COLORS.gold, 0.9);
  }
}

function drawTargets(ctx, state, time) {
  const draggingLoose = state.interaction?.type === 'looseEnd';
  const draggingPlush = draggingLoose
    ? state.plushies.find((plush) => plush.id === state.interaction.plushId)
    : null;
  const loosePoint = draggingPlush?.looseEnd || null;

  const minX = state.barrier ? state.barrier.x + state.barrier.w + 6 : 0;
  for (const target of state.targets) {
    let highlight = null;
    if (
      draggingLoose &&
      loosePoint &&
      Math.hypot(loosePoint.x - target.x, loosePoint.y - target.y) <= TIE_RADIUS
    ) {
      const requiredPegs = target.requiredPegs || [];
      const hasRoute = requiredPegs.every((pegId) => draggingPlush.route.includes(pegId));
      highlight = hasRoute && !target.blocked ? 'ok' : 'blocked';
    }
    if (target.type === 'cookieBox') {
      drawCookieBox(ctx, target, time, highlight, minX);
    } else if (target.type === 'bell') {
      if (target.variant === 'wall') drawWallBell(ctx, target, time, highlight, minX);
      else drawStandBell(ctx, target, time, highlight, minX);
    } else if (target.type === 'drawer') {
      drawDrawer(ctx, target, time, highlight);
    } else if (target.type === 'musicBox') {
      drawMusicBox(ctx, target, time, highlight);
    } else {
      drawCart(ctx, target, time, highlight);
    }
  }
}

// ---------------------------------------------------------------------------
// 毛线
// ---------------------------------------------------------------------------

function threadOrigin(plush) {
  return { x: plush.bodyX + 24 * plush.scale, y: plush.bodyY - 2 * plush.scale };
}

function buildThreadPoints(plush, state) {
  const origin = threadOrigin(plush);
  const end = plush.tiePoint || plush.looseEnd;
  if (!end) return null;
  const pegPoints = plush.route
    .map((pegId) => state.pegs.find((peg) => peg.id === pegId))
    .filter(Boolean);
  const rawPoints = [origin, ...pegPoints, end];
  const points = [rawPoints[0]];

  for (let index = 1; index < rawPoints.length; index += 1) {
    const start = rawPoints[index - 1];
    const finish = rawPoints[index];
    for (const other of state.plushies) {
      if (other.id === plush.id) continue;
      if (Math.hypot(finish.x - other.loop.x, finish.y - other.loop.y) < 24) continue;
      const dx = finish.x - start.x;
      const dy = finish.y - start.y;
      const lengthSquared = dx * dx + dy * dy || 1;
      const ratio = clamp(
        ((other.bodyX - start.x) * dx + (other.bodyY - start.y) * dy) / lengthSquared,
        0,
        1
      );
      const nearest = { x: start.x + dx * ratio, y: start.y + dy * ratio };
      if (Math.hypot(other.bodyX - nearest.x, other.bodyY - nearest.y) < other.radius + 12) {
        points.push({ x: other.bodyX, y: other.bodyY - other.radius - 18 });
        break;
      }
    }
    points.push(finish);
  }

  if (!plush.tiedTo && points.length === 2) {
    const [start, finish] = points;
    const sag = Math.max(18, Math.abs(finish.x - start.x) * 0.12);
    return sampleQuadratic(
      start,
      { x: (start.x + finish.x) / 2, y: Math.max(start.y, finish.y) + sag },
      finish,
      14
    );
  }
  return points;
}

function tracePolyline(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) {
    ctx.lineTo(points[index].x, points[index].y);
  }
}

function drawTwistTicks(ctx, points, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  let carry = 4;
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const finish = points[index];
    const length = Math.hypot(finish.x - start.x, finish.y - start.y);
    if (length < 0.001) continue;
    const ux = (finish.x - start.x) / length;
    const uy = (finish.y - start.y) / length;
    const nx = -uy;
    const ny = ux;
    let distance = carry;
    while (distance < length) {
      const px = start.x + ux * distance;
      const py = start.y + uy * distance;
      ctx.beginPath();
      ctx.moveTo(px - ux * 2.2 + nx * 2.6, py - uy * 2.2 + ny * 2.6);
      ctx.lineTo(px + ux * 2.2 - nx * 2.6, py + uy * 2.2 - ny * 2.6);
      ctx.stroke();
      distance += 8;
    }
    carry = distance - length;
  }
  ctx.restore();
}

function drawThread(ctx, plush, state) {
  const palette = paletteFor(plush.color);
  const points = buildThreadPoints(plush, state);
  if (!points) return;
  const pegPoints = plush.route
    .map((pegId) => state.pegs.find((peg) => peg.id === pegId))
    .filter(Boolean);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  tracePolyline(ctx, points);
  ctx.strokeStyle = 'rgba(83, 61, 73, 0.22)';
  ctx.lineWidth = 9;
  ctx.stroke();
  tracePolyline(ctx, points);
  ctx.strokeStyle = palette.dark;
  ctx.lineWidth = 6.5;
  ctx.stroke();
  tracePolyline(ctx, points);
  ctx.strokeStyle = palette.base;
  ctx.lineWidth = 4;
  ctx.stroke();
  drawTwistTicks(ctx, points, 'rgba(255, 255, 255, 0.72)');

  for (const peg of pegPoints) {
    ctx.strokeStyle = palette.dark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, 18, -0.6, Math.PI * 1.45);
    ctx.stroke();
    ctx.strokeStyle = palette.base;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, 18, -0.6, Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.restore();
}

function drawKnot(ctx, plush, state, time) {
  if (!plush.tiedTo || !plush.tiePoint) return;
  const palette = paletteFor(plush.color);
  const knot = plush.tiePoint;
  const needsUntie =
    state.goalType === 'latchAllAndUntie' &&
    state.targets.every((target) => target.latched) &&
    state.status === 'playing';

  ctx.save();
  if (needsUntie) {
    const pulse = 15 + Math.sin(time * 0.008) * 3;
    ctx.strokeStyle = 'rgba(239, 143, 143, 0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(knot.x, knot.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = palette.dark;
  ctx.beginPath();
  ctx.arc(knot.x, knot.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.base;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(knot.x - 8, knot.y - 5, 8, 5, -0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(knot.x + 8, knot.y - 5, 8, 5, 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawUntieCue(ctx, point, time) {
  const pulse = 17 + Math.sin(time * 0.007) * 3;
  ctx.save();
  ctx.strokeStyle = 'rgba(215, 110, 115, 0.92)';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(point.x, point.y, pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  const label = '先解开';
  const width = measureText(ctx, label, 10, 800) + 16;
  const labelY = point.y - 44;
  ctx.shadowColor = 'rgba(88, 57, 68, 0.16)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  fillRoundRect(
    ctx,
    point.x - width / 2,
    labelY,
    width,
    18,
    9,
    'rgba(255, 255, 255, 0.96)',
    '#EFC2B8',
    1.5
  );
  ctx.shadowColor = 'transparent';
  drawText(ctx, label, point.x, labelY + 9.5, 10, COLORS.coralDark, {
    align: 'center',
    weight: 800
  });
  ctx.restore();
}

function drawGuide(ctx, plush, state, game, time, cueDrawn) {
  if (plush.tiedTo || !plush.looseEnd || state.status !== 'playing') return;
  if (state.interaction?.type === 'looseEnd' && state.interaction.plushId === plush.id) return;
  const target = game.targets.find(
    (item) => !item.latched && !(item.blockedBy && !game.isGateOpen(item.blockedBy))
  );
  if (!target) return;
  const blockingPeg = (target.requiredPegs || []).find((pegId) => game.pegIsFull(pegId, plush.id));
  if (blockingPeg) {
    for (const other of state.plushies) {
      if (!other.tiedTo || !other.route.includes(blockingPeg) || !other.tiePoint) continue;
      if (cueDrawn.has(other.id)) continue;
      cueDrawn.add(other.id);
      drawUntieCue(ctx, other.tiePoint, time);
    }
    return;
  }
  const geometry = game.getTargetGeometry(target);
  const pegPoints = (target.requiredPegs || [])
    .map((pegId) => state.pegs.find((peg) => peg.id === pegId))
    .filter(Boolean);
  const points = [plush.looseEnd, ...pegPoints, { x: geometry.x, y: geometry.y }];
  const palette = paletteFor(plush.color);

  ctx.save();
  ctx.strokeStyle = palette.dark;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.setLineDash([3, 9]);
  ctx.lineDashOffset = -(time * 0.02);
  tracePolyline(ctx, points);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawLooseEnd(ctx, plush, state, time) {
  if (plush.tiedTo || !plush.looseEnd) return;
  const palette = paletteFor(plush.color);
  const dragging = state.interaction?.type === 'looseEnd' && state.interaction.plushId === plush.id;
  const pulse = dragging ? 5 : 2.5;
  const halo = 16 + Math.sin(time * 0.007) * pulse;
  ctx.save();
  ctx.beginPath();
  ctx.arc(plush.looseEnd.x, plush.looseEnd.y, halo, 0, Math.PI * 2);
  ctx.fillStyle = dragging ? 'rgba(255, 208, 157, 0.55)' : 'rgba(255, 255, 255, 0.62)';
  ctx.fill();
  ctx.strokeStyle = dragging ? COLORS.coral : palette.dark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(plush.looseEnd.x, plush.looseEnd.y, 9, 0, Math.PI * 2);
  ctx.fillStyle = palette.base;
  ctx.fill();
  ctx.strokeStyle = palette.dark;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(plush.looseEnd.x - 2.5, plush.looseEnd.y - 2.5, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fill();
  ctx.strokeStyle = palette.dark;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(plush.looseEnd.x + 6, plush.looseEnd.y + 7);
  ctx.quadraticCurveTo(
    plush.looseEnd.x + 14,
    plush.looseEnd.y + 11,
    plush.looseEnd.x + 17,
    plush.looseEnd.y + 4
  );
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 绒绒
// ---------------------------------------------------------------------------

function drawEars(ctx, species, bodyX, bodyY, radius, palette, stretch) {
  const flatten = clamp(stretch, 0, 1) * 0.22;
  for (const side of [-1, 1]) {
    ctx.save();
    if (species === 'bunny') {
      ctx.translate(bodyX + side * radius * 0.36, bodyY - radius * 0.74);
      ctx.rotate(side * (0.16 + flatten));
      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.34, radius * 0.16, radius * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = palette.base;
      ctx.fill();
      ctx.strokeStyle = palette.dark;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.32, radius * 0.07, radius * 0.27, 0, 0, Math.PI * 2);
      ctx.fillStyle = palette.light;
      ctx.fill();
    } else if (species === 'cat') {
      ctx.translate(bodyX + side * radius * 0.5, bodyY - radius * 0.62);
      ctx.rotate(side * flatten * 1.4);
      ctx.beginPath();
      ctx.moveTo(-side * radius * 0.32, radius * 0.1);
      ctx.lineTo(side * radius * 0.28, radius * 0.16);
      ctx.lineTo(side * radius * 0.26, -radius * 0.44);
      ctx.closePath();
      ctx.fillStyle = palette.base;
      ctx.fill();
      ctx.strokeStyle = palette.dark;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-side * radius * 0.14, radius * 0.04);
      ctx.lineTo(side * radius * 0.18, radius * 0.08);
      ctx.lineTo(side * radius * 0.17, -radius * 0.22);
      ctx.closePath();
      ctx.fillStyle = palette.light;
      ctx.fill();
    } else {
      ctx.translate(bodyX + side * radius * 0.62, bodyY - radius * 0.7);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = palette.base;
      ctx.fill();
      ctx.strokeStyle = palette.dark;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 1, radius * 0.15, 0, Math.PI * 2);
      ctx.fillStyle = palette.light;
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFace(ctx, plush, palette, radius, stretch, time, index) {
  const bodyX = plush.bodyX;
  const bodyY = plush.bodyY;
  const worried = stretch > 0.72;
  const happy = plush.happy;
  const eyeY = bodyY - radius * 0.08;
  const eyeOffset = radius * 0.28;
  const blinkCycle = 3600;
  const blinking = ((time + index * 830) % blinkCycle) < 150;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 2.2;

  for (const dx of [-eyeOffset, eyeOffset]) {
    const x = bodyX + dx;
    if (happy) {
      ctx.beginPath();
      ctx.arc(x, eyeY + 2, 4.2, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (blinking) {
      ctx.beginPath();
      ctx.moveTo(x - 4, eyeY);
      ctx.lineTo(x + 4, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = COLORS.ink;
      ctx.beginPath();
      ctx.arc(x, eyeY, worried ? 3.1 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(x - 1.2, eyeY - 1.3, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (worried && !happy) {
    ctx.beginPath();
    ctx.moveTo(bodyX - eyeOffset - 6, eyeY - 9);
    ctx.lineTo(bodyX - eyeOffset + 5, eyeY - 6);
    ctx.moveTo(bodyX + eyeOffset + 6, eyeY - 9);
    ctx.lineTo(bodyX + eyeOffset - 5, eyeY - 6);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(244, 137, 137, 0.42)';
  for (const dx of [-radius * 0.54, radius * 0.54]) {
    ctx.beginPath();
    ctx.ellipse(bodyX + dx, bodyY + radius * 0.2, radius * 0.16, radius * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (plush.species === 'bear') {
    ctx.fillStyle = COLORS.ink;
    ctx.beginPath();
    ctx.ellipse(bodyX, bodyY + radius * 0.12, 4.2, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  if (worried && !happy) {
    ctx.ellipse(bodyX, bodyY + radius * 0.26, 4.5, 3.5, 0, 0, Math.PI * 2);
  } else {
    ctx.arc(bodyX, bodyY + radius * 0.14, radius * 0.2, 0.18, Math.PI - 0.18);
  }
  ctx.stroke();

  if (plush.species === 'cat') {
    ctx.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(bodyX + side * radius * 0.5, bodyY + radius * 0.12);
      ctx.lineTo(bodyX + side * radius * 0.86, bodyY + radius * 0.06);
      ctx.moveTo(bodyX + side * radius * 0.5, bodyY + radius * 0.22);
      ctx.lineTo(bodyX + side * radius * 0.86, bodyY + radius * 0.26);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPlush(ctx, plush, state, time, index, levelPlush, canPull) {
  const palette = paletteFor(plush.color);
  const scale = plush.scale;
  const baseX = plush.x;
  const baseY = plush.baseY;
  const bodyX = plush.bodyX;
  const bodyY = plush.bodyY;
  const radius = plush.radius;
  const stretch = clamp(plush.stretch, 0, 1.2);
  const idle = stretch < 0.02 && state.status === 'playing';
  const breathe = idle ? 1 + Math.sin(time * 0.0028 + index * 1.7) * 0.02 : 1;

  ctx.save();
  ctx.fillStyle = 'rgba(91, 61, 69, 0.12)';
  ctx.beginPath();
  ctx.ellipse(baseX, baseY + 3, 34 * scale, 9 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  fillRoundRect(ctx, baseX - 27 * scale, baseY - 14 * scale, 54 * scale, 20 * scale, 9 * scale, '#E9D4C3', '#C7A58B', 2);
  ctx.beginPath();
  ctx.arc(baseX, baseY - 10 * scale, 10 * scale, 0, Math.PI * 2);
  ctx.fillStyle = palette.dark;
  ctx.fill();
  ctx.restore();

  if (plush.unraveled) {
    ctx.save();
    ctx.strokeStyle = palette.dark;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const [dx, dy, rx, ry, start] of [
      [-14, -12, 25, 14, 0.2],
      [12, -18, 24, 15, 2.2],
      [0, -28, 26, 14, 4.2]
    ]) {
      ctx.beginPath();
      ctx.ellipse(baseX + dx * scale, baseY + dy * scale, rx * scale, ry * scale, -0.2, start, start + Math.PI * 1.55);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFF9F1';
    ctx.beginPath();
    ctx.arc(baseX, baseY - 17 * scale, 19 * scale, 0, Math.PI * 2);
    ctx.fill();
    drawText(ctx, '×  ×', baseX, baseY - 20 * scale, 11, COLORS.ink, { align: 'center', weight: 900 });
    drawText(ctx, '散了', baseX, baseY - 4 * scale, 10, COLORS.red, { align: 'center', weight: 900 });
    ctx.restore();
    return;
  }

  if (stretch > 0.02) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(83, 61, 73, 0.24)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY - 18 * scale);
    ctx.quadraticCurveTo(
      (baseX + bodyX) / 2 - 10,
      (baseY - 18 * scale + bodyY) / 2 + 8,
      bodyX + 6,
      bodyY + radius * 0.35
    );
    ctx.stroke();
    ctx.strokeStyle = palette.dark;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = palette.base;
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.setLineDash([2, 8]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.save();
  drawEars(ctx, plush.species, bodyX, bodyY, radius, palette, stretch);

  for (const dx of [-radius * 0.92, radius * 0.92]) {
    ctx.beginPath();
    ctx.ellipse(bodyX + dx, bodyY + radius * 0.18, radius * 0.2, radius * 0.13, dx < 0 ? 0.4 : -0.4, 0, Math.PI * 2);
    ctx.fillStyle = palette.base;
    ctx.fill();
    ctx.strokeStyle = palette.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const gradient = ctx.createRadialGradient(
    bodyX - radius * 0.35,
    bodyY - radius * 0.4,
    radius * 0.12,
    bodyX,
    bodyY,
    radius
  );
  gradient.addColorStop(0, palette.light);
  gradient.addColorStop(0.55, palette.base);
  gradient.addColorStop(1, palette.base);
  ctx.beginPath();
  ctx.ellipse(
    bodyX,
    bodyY,
    radius * (1 - stretch * 0.08) * breathe,
    radius * (1 + stretch * 0.04) * (2 - breathe),
    0,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = palette.dark;
  ctx.lineWidth = 2.8;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(bodyX - radius * 0.32, bodyY - radius * 0.38, radius * 0.24, radius * 0.14, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.beginPath();
  ctx.ellipse(bodyX, bodyY + radius * 0.46, radius * 0.42, radius * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.dark;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([3, 3]);
  ctx.stroke();
  ctx.restore();

  drawFace(ctx, plush, palette, radius, stretch, time, index);

  if (stretch > 0.72) {
    ctx.fillStyle = '#8AD9F0';
    ctx.beginPath();
    ctx.moveTo(bodyX + radius * 0.62, bodyY - radius * 0.72);
    ctx.quadraticCurveTo(bodyX + radius * 0.8, bodyY - radius * 0.45, bodyX + radius * 0.62, bodyY - radius * 0.38);
    ctx.quadraticCurveTo(bodyX + radius * 0.46, bodyY - radius * 0.48, bodyX + radius * 0.62, bodyY - radius * 0.72);
    ctx.fill();
  }

  if (stretch > 0.86) {
    ctx.strokeStyle = 'rgba(233, 107, 107, 0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bodyX, bodyY, radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    drawText(ctx, '!', bodyX + radius + 15, bodyY - radius - 8, 18, COLORS.red, {
      align: 'center',
      weight: 900
    });
  }
  ctx.restore();

  ctx.save();
  const remaining = 1 - clamp(stretch, 0, 1);
  for (let dot = 0; dot < 5; dot += 1) {
    const x = baseX - 22 * scale + dot * 11 * scale;
    const y = baseY + 30;
    ctx.beginPath();
    ctx.arc(x, y, 3.2 * scale + 0.4, 0, Math.PI * 2);
    ctx.fillStyle = dot < Math.ceil(remaining * 5) ? COLORS.green : '#E7D4C8';
    ctx.fill();
  }
  ctx.restore();

  if (state.plushies.length > 1) {
    const near =
      state.interaction?.type === 'looseEnd' &&
      state.interaction.plushId !== plush.id &&
      (() => {
        const dragging = state.plushies.find((item) => item.id === state.interaction.plushId);
        return (
          dragging?.looseEnd &&
          Math.hypot(dragging.looseEnd.x - plush.loop.x, dragging.looseEnd.y - plush.loop.y) <= TIE_RADIUS
        );
      })();
    ctx.save();
    ctx.beginPath();
    ctx.arc(plush.loop.x, plush.loop.y, 8.5 * scale + 1, 0, Math.PI * 2);
    ctx.fillStyle = palette.light;
    ctx.fill();
    ctx.strokeStyle = COLORS.woodDark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(plush.loop.x, plush.loop.y, 3.5 * scale + 0.5, 0, Math.PI * 2);
    ctx.fillStyle = palette.base;
    ctx.fill();
    if (near) {
      ctx.strokeStyle = COLORS.green;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(plush.loop.x, plush.loop.y, 17 + Math.sin(time * 0.009) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (levelPlush && canPull && state.status === 'playing') {
    const axis = pullAxisVector(levelPlush);
    const pulse = 0.55 + Math.sin(time * 0.006) * 0.2;
    ctx.save();
    ctx.strokeStyle = `rgba(239, 143, 143, ${pulse})`;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let chevron = 0; chevron < 3; chevron += 1) {
      const cx = clamp(bodyX + axis.x * (radius + 20 + chevron * 11), 18, LOGICAL_WIDTH - 18);
      const cy = clamp(bodyY + axis.y * (radius + 20 + chevron * 11), 110, 495);
      ctx.beginPath();
      ctx.moveTo(cx - axis.x * 5 - axis.y * 7, cy - axis.y * 5 + axis.x * 7);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx - axis.x * 5 + axis.y * 7, cy - axis.y * 5 - axis.x * 7);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function drawYarnIcon(ctx, x, y, radius, color, dark) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (const offset of [-0.45, 0, 0.45]) {
    ctx.beginPath();
    ctx.ellipse(x, y + offset * radius, radius * 0.92, radius * 0.34, -0.5, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHintPill(ctx, state) {
  ctx.save();
  ctx.shadowColor = 'rgba(88, 57, 68, 0.14)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  fillRoundRect(ctx, 20, 16, 350, 46, 23, 'rgba(255, 255, 255, 0.95)', '#F0D8C7', 2);
  ctx.restore();
  drawYarnIcon(ctx, 45, 39, 13, COLORS.coral, COLORS.coralDark);
  drawText(ctx, state.hint, 212, 40, 14, COLORS.ink, {
    align: 'center',
    maxWidth: 278,
    minSize: 10,
    weight: 800
  });

  const label = `第 ${state.levelIndex + 1} 关 · ${state.title}`;
  const width = measureText(ctx, label, 11, 800) + 28;
  fillRoundRect(ctx, 24, 76, width, 24, 12, 'rgba(255, 255, 255, 0.78)', '#F0D8C7', 1.5);
  drawText(ctx, label, 38, 88, 11, COLORS.muted, { weight: 800 });
}

function drawGoalCard(ctx, state, level) {
  const targets = state.targets;
  const total = targets.length;
  const doneCount = targets.filter((target) => target.latched || target.progress >= 1).length;
  const overall = total
    ? targets.reduce((sum, target) => sum + (target.latched ? 1 : target.progress), 0) / total
    : 0;
  const needsUntie = state.goalType === 'latchAllAndUntie';
  const untied = state.plushies.filter((plush) => !plush.tiedTo).length;

  ctx.save();
  ctx.shadowColor = 'rgba(88, 57, 68, 0.10)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  fillRoundRect(ctx, 22, 548, 346, 78, 20, 'rgba(255, 255, 255, 0.9)', '#EAD4C4', 2);
  ctx.restore();
  drawText(ctx, '本关目标', 40, 568, 10, COLORS.muted, { weight: 800 });
  drawText(ctx, level.goalText || '把机关拉到位', 40, 594, 14, COLORS.ink, {
    maxWidth: 190,
    minSize: 11,
    weight: 900
  });

  drawText(ctx, `机关 ${doneCount}/${total}`, 350, 568, 11, COLORS.muted, {
    align: 'right',
    weight: 800
  });
  fillRoundRect(ctx, 246, 580, 104, 12, 6, '#F0DFD2');
  if (overall > 0) {
    fillRoundRect(
      ctx,
      246,
      580,
      Math.max(12, overall * 104),
      12,
      6,
      overall >= 0.99 ? COLORS.green : COLORS.coral
    );
  }
  if (needsUntie) {
    drawText(ctx, `解线 ${untied}/${state.plushies.length}`, 350, 606, 11, COLORS.muted, {
      align: 'right',
      weight: 800
    });
  } else {
    drawText(ctx, `进度 ${Math.round(overall * 100)}%`, 350, 606, 11, COLORS.muted, {
      align: 'right',
      weight: 800
    });
  }
}

function drawSuccessSparkles(ctx, state, time) {
  if (state.status !== 'success') return;
  for (const target of state.targets) {
    const points = [
      [-48, -48],
      [48, -56],
      [-36, 22],
      [54, 12],
      [0, -74]
    ];
    points.forEach(([dx, dy], index) => {
      const pulse = 4 + Math.sin(time * 0.006 + index * 1.3) * 2;
      drawSparkle(
        ctx,
        target.x + dx,
        target.y + dy,
        pulse,
        index % 2 ? COLORS.green : COLORS.gold,
        0.9
      );
    });
  }
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

export function renderGame(ctx, game, time = 0, options = {}) {
  const { visual = null, effects = null } = options;
  const state = game.getSnapshot();
  const level = game.level;

  let dt = 0;
  if (visual) {
    dt = visual.lastTime == null ? 0 : clamp((time - visual.lastTime) / 1000, 0, 0.05);
    visual.lastTime = time;
    visual.fade = ease(visual.fade, 0, dt, 6);
    for (const gate of state.gates) {
      const open = gate.open ? 1 : 0;
      visual.gates[gate.id] = ease(visual.gates[gate.id] ?? open, open, dt, 5);
    }
    for (const target of state.targets) {
      visual.targets[target.id] = ease(visual.targets[target.id] ?? target.x, target.x, dt, 14);
      target.x = visual.targets[target.id];
    }
  }
  if (effects) effects.update(dt);

  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  drawBackground(ctx, time);
  drawBarrier(ctx, state.barrier);
  drawPegs(ctx, state, time);
  drawTargets(ctx, state, time);
  for (const gate of state.gates) {
    drawGate(ctx, gate, visual ? (visual.gates[gate.id] ?? (gate.open ? 1 : 0)) : gate.open ? 1 : 0);
  }

  for (const plush of state.plushies) {
    drawThread(ctx, plush, state);
  }
  const cueDrawn = new Set();
  for (const plush of state.plushies) {
    drawGuide(ctx, plush, state, game, time, cueDrawn);
  }
  state.plushies.forEach((plush, index) => {
    const levelPlush = level.plushies.find((item) => item.id === plush.id) || null;
    const pulledTarget = plush.tiedTo ? game.getTargetForPlush(plush.id) : null;
    const canPull = Boolean(pulledTarget && !pulledTarget.latched && pulledTarget.progress < 1);
    plush.happy = state.status === 'success';
    drawPlush(ctx, plush, state, time, index, levelPlush, canPull);
  });
  for (const plush of state.plushies) {
    drawKnot(ctx, plush, state, time);
  }
  for (const plush of state.plushies) {
    drawLooseEnd(ctx, plush, state, time);
  }

  drawSuccessSparkles(ctx, state, time);
  if (effects) effects.draw(ctx);
  drawVignette(ctx);
  drawHintPill(ctx, state);
  drawGoalCard(ctx, state, level);

  if (visual && visual.fade > 0.01) {
    ctx.save();
    ctx.globalAlpha = clamp(visual.fade, 0, 1);
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.restore();
  }
}
