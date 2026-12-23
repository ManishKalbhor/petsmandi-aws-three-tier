import { useRef } from 'react';
import { canHover, prefersReducedMotion } from '../lib/motion';

// Tilts its content in 3D towards the mouse, with a soft light reflection.
// Mouse only: on phones it does nothing (taps should just open the card).
export default function Tilt({ children, className = '', max = 7 }) {
  const ref = useRef(null);
  const frame = useRef(0);
  const enabled = useRef(null);

  const isEnabled = () => {
    if (enabled.current === null) enabled.current = canHover() && !prefersReducedMotion();
    return enabled.current;
  };

  const onPointerMove = (event) => {
    if (event.pointerType !== 'mouse' || !isEnabled() || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.style.transform = `perspective(900px) rotateX(${(-py * max).toFixed(2)}deg) rotateY(${(px * max).toFixed(2)}deg) translateY(-2px)`;
      el.style.setProperty('--glare-x', `${(px + 0.5) * 100}%`);
      el.style.setProperty('--glare-y', `${(py + 0.5) * 100}%`);
      el.style.setProperty('--glare-o', '1');
    });
  };

  const onPointerLeave = () => {
    cancelAnimationFrame(frame.current);
    const el = ref.current;
    if (!el) return;
    el.style.transform = '';
    el.style.setProperty('--glare-o', '0');
  };

  return (
    <div
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={`relative transition-transform duration-200 ease-out [transform-style:preserve-3d] ${className}`}
    >
      {children}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 rounded-2xl transition-opacity duration-200"
        style={{
          opacity: 'var(--glare-o, 0)',
          background: 'radial-gradient(circle at var(--glare-x, 50%) var(--glare-y, 50%), rgba(255,255,255,0.28), transparent 55%)'
        }}
      />
    </div>
  );
}
