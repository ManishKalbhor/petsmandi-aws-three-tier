// Respect the "reduce motion" accessibility setting on phones and computers.
export function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

// True for devices with a real mouse (hover effects only make sense there).
export function canHover() {
  try {
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  } catch {
    return false;
  }
}

// Lightweight confetti (no library): a short-lived canvas over the page.
const COLORS = ['#259b80', '#48b79a', '#f96d2a', '#ffc9a8', '#fbbf24', '#ffffff'];

export function fireConfetti({ count = 140, duration = 2600 } = {}) {
  if (typeof document === 'undefined' || prefersReducedMotion()) return;

  const canvas = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  Object.assign(canvas.style, {
    position: 'fixed', inset: '0', width: `${width}px`, height: `${height}px`,
    pointerEvents: 'none', zIndex: '9999'
  });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  // Two bursts from the lower corners, angled up and inwards.
  const particles = Array.from({ length: count }, (_, i) => {
    const fromLeft = i % 2 === 0;
    const angle = (fromLeft ? -60 : -120) + (Math.random() * 40 - 20);
    const speed = 9 + Math.random() * 9;
    return {
      x: fromLeft ? width * 0.1 : width * 0.9,
      y: height * 0.85,
      vx: Math.cos((angle * Math.PI) / 180) * speed,
      vy: Math.sin((angle * Math.PI) / 180) * speed,
      size: 5 + Math.random() * 6,
      color: COLORS[i % COLORS.length],
      rotation: Math.random() * 360,
      spin: (Math.random() - 0.5) * 14,
      wobble: Math.random() * 10
    };
  });

  const start = performance.now();
  const frame = (now) => {
    const elapsed = now - start;
    ctx.clearRect(0, 0, width, height);
    const fade = Math.max(0, 1 - Math.max(0, elapsed - duration * 0.6) / (duration * 0.4));
    for (const p of particles) {
      p.vy += 0.32;            // gravity
      p.vx *= 0.99;            // air resistance
      p.x += p.vx + Math.sin((elapsed / 120) + p.wobble) * 0.6;
      p.y += p.vy;
      p.rotation += p.spin;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    if (elapsed < duration) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
