import { useEffect, useRef, useState } from 'react';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

// One digit as a rolling strip: the value only sets a target, and a long,
// soft ease carries the strip there, so changes drift in rather than tick.
// Higher places get longer glides, so the figure settles from right to left.
function Digit({ value, lag }) {
  return (
    <span className="sw-digit" style={{ '--d': value, '--lag': lag }} aria-hidden="true">
      <span className="sw-strip">
        {DIGITS.map((n) => <span key={n}>{n}</span>)}
      </span>
    </span>
  );
}

export default function PitLoader({ progress, ready, isDark, onDone }) {
  const [displayPct, setDisplayPct] = useState(0);
  const [exiting, setExiting] = useState(false);
  const targetRef = useRef(0);
  const readyRef = useRef(false);
  const onDoneRef = useRef(onDone);
  targetRef.current = progress;
  readyRef.current = ready;
  onDoneRef.current = onDone;

  useEffect(() => {
    let raf = 0;
    let holdTimer = 0;
    let doneTimer = 0;
    let current = 0;
    let finished = false;
    const started = performance.now();
    // Even a cached load takes a slow, unhurried count rather than flashing to 100.
    const MIN_MS = 1800;

    const tick = (now) => {
      const elapsed = now - started;
      const cap = readyRef.current ? 100 : Math.min(94, targetRef.current + (elapsed > 250 ? Math.min(18, (elapsed - 250) / 140) : 0));
      const timeCap = readyRef.current ? Math.min(100, (elapsed / MIN_MS) * 100) : cap;
      const goal = readyRef.current ? Math.max(current, Math.min(100, timeCap)) : Math.min(94, Math.max(targetRef.current, cap));

      // Lazy follow: the count trails the real progress and eases into it.
      current += (goal - current) * (readyRef.current ? 0.07 : 0.045);
      if (readyRef.current && elapsed >= MIN_MS && 100 - current < 0.6) {
        current = 100;
      }

      const rounded = Math.min(100, Math.round(current));
      setDisplayPct((prev) => (prev === rounded ? prev : rounded));

      if (rounded >= 100 && readyRef.current && !finished) {
        finished = true;
        holdTimer = window.setTimeout(() => {
          setExiting(true);
          doneTimer = window.setTimeout(() => onDoneRef.current?.(), 900);
        }, 900);
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(holdTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div
      className={`sw-loader ${isDark ? 'is-dark' : 'is-light'} ${exiting ? 'is-exiting' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`Loading: ${displayPct}%`}
    >
      <div className="sw-panel" aria-hidden="true" />

      <span className="sw-pct">
        {[...String(displayPct).padStart(3, '0')].map((d, k) => (
          <Digit key={k} value={Number(d)} lag={2 - k} />
        ))}
        <sup>%</sup>
      </span>
    </div>
  );
}
