const GRAVITY = 300;
const MAX_PARTICLES = 280;

const DEFAULT_COUNT = {
  confetti: 34,
  fluff: 16,
  sparkle: 7,
  puff: 6,
  ring: 1
};

const DEFAULT_COLORS = {
  confetti: ['#EF8F8F', '#F3BE55', '#5FBD98', '#C9B6FF', '#FFB9AA', '#8AD9F0'],
  fluff: ['#FFFFFF', '#F6EEFF', '#FFF1EA', '#ECFFF6'],
  sparkle: ['#F3BE55', '#FFE9A8', '#FFFFFF'],
  puff: ['#FFFFFF', '#F3E6DC'],
  ring: ['#F3BE55']
};

const rand = (min, max) => min + Math.random() * (max - min);

function starPath(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + size * 0.18, y - size * 0.18, x + size, y);
  ctx.quadraticCurveTo(x + size * 0.18, y + size * 0.18, x, y + size);
  ctx.quadraticCurveTo(x - size * 0.18, y + size * 0.18, x - size, y);
  ctx.quadraticCurveTo(x - size * 0.18, y - size * 0.18, x, y - size);
  ctx.closePath();
}

export function createEffects() {
  const particles = [];

  function spawn(particle) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push(particle);
  }

  function burst(type, x, y, options = {}) {
    const count = options.count ?? DEFAULT_COUNT[type] ?? 8;
    const colors = options.colors ?? DEFAULT_COLORS[type] ?? DEFAULT_COLORS.sparkle;
    const spread = options.spread ?? 1;

    for (let index = 0; index < count; index += 1) {
      const angle = rand(0, Math.PI * 2);
      const color = colors[index % colors.length];
      if (type === 'confetti') {
        const speed = rand(90, 240) * spread;
        spawn({
          shape: 'rect',
          x: x + rand(-14, 14),
          y: y + rand(-10, 10),
          vx: Math.cos(angle) * speed * 0.75,
          vy: -Math.abs(Math.sin(angle) * speed) - rand(40, 120),
          gravity: GRAVITY,
          drag: 1.4,
          size: rand(4, 7),
          rotation: rand(0, Math.PI * 2),
          spin: rand(-9, 9),
          life: 0,
          maxLife: rand(1.1, 1.9),
          color
        });
      } else if (type === 'fluff') {
        const speed = rand(20, 80) * spread;
        spawn({
          shape: 'circle',
          x: x + rand(-16, 16),
          y: y + rand(-16, 16),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - rand(10, 40),
          gravity: -24,
          drag: 2.2,
          size: rand(5, 11),
          rotation: 0,
          spin: 0,
          life: 0,
          maxLife: rand(0.9, 1.6),
          color
        });
      } else if (type === 'ring') {
        spawn({
          shape: 'ring',
          x,
          y,
          vx: 0,
          vy: 0,
          gravity: 0,
          drag: 0,
          size: options.size ?? 12,
          rotation: 0,
          spin: 0,
          life: 0,
          maxLife: options.life ?? 0.55,
          color
        });
      } else if (type === 'puff') {
        const speed = rand(30, 90) * spread;
        spawn({
          shape: 'circle',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 0,
          drag: 3,
          size: rand(3, 6),
          rotation: 0,
          spin: 0,
          life: 0,
          maxLife: rand(0.35, 0.6),
          color
        });
      } else {
        const speed = rand(40, 130) * spread;
        spawn({
          shape: 'star',
          x: x + rand(-6, 6),
          y: y + rand(-6, 6),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 40,
          drag: 2.6,
          size: rand(3.5, 7),
          rotation: 0,
          spin: 0,
          life: 0,
          maxLife: rand(0.45, 0.8),
          color
        });
      }
    }
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const particle = particles[index];
      particle.life += dt;
      if (particle.life >= particle.maxLife) {
        particles.splice(index, 1);
        continue;
      }
      const damping = Math.exp(-particle.drag * dt);
      particle.vx *= damping;
      particle.vy = particle.vy * damping + particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.rotation += particle.spin * dt;
    }
  }

  function draw(ctx) {
    for (const particle of particles) {
      const ratio = particle.life / particle.maxLife;
      const alpha = ratio < 0.7 ? 1 : Math.max(0, (1 - ratio) / 0.3);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (particle.shape === 'rect') {
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation);
        ctx.scale(1, Math.abs(Math.cos(particle.rotation * 1.7)) * 0.8 + 0.2);
        ctx.fillStyle = particle.color;
        ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.7);
      } else if (particle.shape === 'circle') {
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size * (0.7 + ratio * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (particle.shape === 'ring') {
        ctx.strokeStyle = particle.color;
        ctx.lineWidth = 3 * (1 - ratio) + 0.5;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size + ratio * 26, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = particle.color;
        starPath(ctx, particle.x, particle.y, particle.size * (1.15 - ratio * 0.5));
        ctx.fill();
      }
      ctx.restore();
    }
  }

  return {
    burst,
    update,
    draw,
    clear() {
      particles.length = 0;
    },
    get size() {
      return particles.length;
    }
  };
}
