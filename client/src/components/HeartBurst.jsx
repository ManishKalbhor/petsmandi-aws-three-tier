// Little hearts that burst out of the save button. Re-renders (and replays)
// whenever `burstKey` changes; nothing is shown while it's 0.
const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export default function HeartBurst({ burstKey = 0, color = 'text-accent-500' }) {
  if (!burstKey) return null;
  return (
    <span key={burstKey} aria-hidden="true" className={`pointer-events-none absolute inset-0 ${color}`}>
      {ANGLES.map((angle) => (
        <span
          key={angle}
          className="heart-particle absolute left-1/2 top-1/2 text-[11px] leading-none"
          style={{ '--a': `${angle}deg` }}
        >
          ♥
        </span>
      ))}
    </span>
  );
}
