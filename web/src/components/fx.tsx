'use client';
// Motion components in the style of Aceternity UI (text generate, moving border, aurora)
// and React Bits (count up, shiny text, spotlight card, animated list), written for this app.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { animate, AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/cn';

/** React Bits "Count Up": eases a number into place when it scrolls into view. */
export function CountUp({ value, decimals = 0, prefix = '', suffix = '', duration = 1.1, className }: {
  value: number; decimals?: number; prefix?: string; suffix?: string; duration?: number; className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const last = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;
    const fmt = (n: number) => prefix + n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
    if (reduce) { el.textContent = fmt(value); return; }
    if (last.current === value) { el.textContent = fmt(value); return; }
    // track progress so a re-run (StrictMode, new value) continues from where the number is now
    const c = animate(last.current, value, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: v => { last.current = v; el.textContent = fmt(v); } });
    return () => c.stop();
  }, [value, inView, decimals, prefix, suffix, duration, reduce]);
  return <span ref={ref} className={cn('tabular', className)}>{prefix}0{suffix}</span>;
}

/** React Bits "Shiny Text": a light sweep across a label. */
export function ShinyText({ children, className, base = '#6f6c66', shine = '#ffffff' }: { children: ReactNode; className?: string; base?: string; shine?: string }) {
  return (
    <span
      className={cn('bg-clip-text animate-shimmer', className)}
      style={{ backgroundImage: `linear-gradient(110deg, ${base} 38%, ${shine} 50%, ${base} 62%)`, backgroundSize: '200% 100%', WebkitTextFillColor: 'transparent', WebkitBackgroundClip: 'text' }}
    >
      {children}
    </span>
  );
}

/** React Bits "Spotlight Card": a soft light that follows the pointer. */
export function SpotlightCard({ children, className, color = 'rgba(215,243,106,.35)', style }: { children: ReactNode; className?: string; color?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  return (
    <div
      ref={ref}
      style={style}
      onMouseMove={e => { const r = ref.current!.getBoundingClientRect(); setPos({ x: e.clientX - r.left, y: e.clientY - r.top }); }}
      onMouseLeave={() => setPos(null)}
      className={cn('relative overflow-hidden', className)}
    >
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{ opacity: pos ? 1 : 0, background: pos ? `radial-gradient(420px circle at ${pos.x}px ${pos.y}px, ${color}, transparent 60%)` : undefined }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}

/** Aceternity "Background gradient animation": slow drifting colour blobs. */
export function Aurora({ className, colors = ['#ffd668', '#ffb36b', '#fff1b8', '#d7f36a'] }: { className?: string; colors?: string[] }) {
  return (
    <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden>
      {colors.map((c, i) => (
        <div
          key={i}
          className="absolute rounded-full animate-blob"
          style={{
            background: c, filter: 'blur(60px)', opacity: 0.75,
            width: `${46 + (i % 2) * 18}%`, height: `${60 + (i % 3) * 12}%`,
            left: `${[-8, 42, 12, 58][i % 4]}%`, top: `${[-20, -10, 40, 30][i % 4]}%`,
            animationDelay: `${i * -3.5}s`, animationDuration: `${14 + i * 3}s`,
          }}
        />
      ))}
    </div>
  );
}

/** Aceternity "Text Generate Effect": words appear one after another with a blur-in. */
export function TextStream({ text, className, delay = 0.035 }: { text: string; className?: string; delay?: number }) {
  return (
    <span className={className}>
      {text.split(/(\s+)/).map((w, i) => (
        <motion.span key={i} initial={{ opacity: 0, filter: 'blur(6px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 0.35, delay: (i / 2) * delay }}>
          {w}
        </motion.span>
      ))}
    </span>
  );
}

/** Aceternity "Moving Border": a light that travels around the edge while something is live. */
export function MovingBorder({ active = true, children, className, radius = 24, color = '#d7f36a' }: { active?: boolean; children: ReactNode; className?: string; radius?: number; color?: string }) {
  return (
    <div className={cn('relative p-[1.5px]', className)} style={{ borderRadius: radius }}>
      <div className="absolute inset-0 overflow-hidden" style={{ borderRadius: radius }}>
        {active && (
          <div
            className="absolute -inset-[60%] animate-spin-slow"
            style={{ background: `conic-gradient(from 0deg, transparent 0 70%, ${color} 82%, #fff 86%, transparent 92%)` }}
          />
        )}
        {!active && <div className="absolute inset-0 bg-line" />}
      </div>
      <div className="relative h-full" style={{ borderRadius: radius - 1.5 }}>{children}</div>
    </div>
  );
}

/** Magic UI "Animated List": new rows slide in at the top. */
export function AnimatedList<T extends { id: string }>({ items, render, className }: { items: T[]; render: (t: T) => ReactNode; className?: string }) {
  return (
    <div className={className}>
      <AnimatePresence initial={false}>
        {items.map(it => (
          <motion.div
            key={it.id}
            layout
            initial={{ opacity: 0, y: -14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            {render(it)}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function LiveDot({ color = '#25d366', className }: { color?: string; className?: string }) {
  return (
    <span className={cn('relative inline-flex size-2.5', className)}>
      <span className="absolute inset-0 rounded-full animate-ring" style={{ background: color }} />
      <span className="relative inline-flex size-2.5 rounded-full" style={{ background: color }} />
    </span>
  );
}

export function Waveform({ active, bars = 28, className, color = '#141414' }: { active: boolean; bars?: number; className?: string; color?: string }) {
  return (
    <div className={cn('flex h-8 items-center gap-[3px]', className)} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          className={cn('w-[3px] rounded-full', active && 'animate-wave')}
          style={{
            background: color, height: `${30 + ((i * 37) % 70)}%`, opacity: active ? 0.9 : 0.25,
            animationDelay: `${(i % 7) * -0.13}s`, animationDuration: `${0.8 + (i % 5) * 0.12}s`, transform: active ? undefined : 'scaleY(.35)',
          }}
        />
      ))}
    </div>
  );
}

/** Fade-and-rise on mount, for page sections. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </motion.div>
  );
}
