import { motion, useInView, animate } from 'framer-motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function FadeIn({
  children,
  className,
  delay = 0,
  y = 18,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.12 }}
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.09, delayChildren: 0.04 } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 20, scale: 0.985 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedNumber({ value, suffix }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, value, {
      duration: 1.2,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: setDisplay,
    });
    return () => controls.stop();
  }, [inView, value]);

  return (
    <span ref={ref} className="tabular-nums">
      {Math.round(display)}
      {suffix}
    </span>
  );
}

export function GradientOrb({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute rounded-full bg-primary/20 blur-[100px]',
        className,
      )}
    />
  );
}

export function NetworkVisual({ className }: { className?: string }) {
  return (
    <div
      className={cn('relative mx-auto aspect-square w-full max-w-[560px]', className)}
      aria-hidden="true"
    >
      <div className="absolute inset-8 rounded-full bg-gradient-to-br from-primary/20 via-transparent to-secondary/20 blur-2xl" />
      <svg viewBox="0 0 520 520" className="absolute inset-0 size-full overflow-visible">
        <defs>
          <linearGradient
            id="line"
            x1="80"
            y1="80"
            x2="440"
            y2="440"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#818CF8" stopOpacity="0.7" />
            <stop offset="1" stopColor="#22D3EE" stopOpacity="0.25" />
          </linearGradient>
          <radialGradient id="node">
            <stop stopColor="#C7D2FE" />
            <stop offset="1" stopColor="#4F46E5" />
          </radialGradient>
        </defs>
        <g stroke="url(#line)" strokeWidth="1.2" fill="none">
          <path d="M260 90 124 184 108 340 260 430 412 340 396 184Z" />
          <path d="M124 184 260 260 396 184M260 90v170l-152 80M260 260v170M260 260l152 80" />
          <path d="m108 340 152-80M260 260 396 184" opacity="0.5" />
        </g>
        <g>
          {[
            [260, 90, 15],
            [124, 184, 11],
            [396, 184, 11],
            [108, 340, 10],
            [260, 260, 24],
            [412, 340, 12],
            [260, 430, 14],
          ].map(([x, y, r], index) => (
            <g key={index} className="animate-float" style={{ animationDelay: `${index * 0.7}s` }}>
              <circle cx={x} cy={y} r={Number(r) * 1.8} fill="#818CF8" opacity="0.12" />
              <circle
                cx={x}
                cy={y}
                r={r}
                fill={index === 4 ? 'url(#node)' : '#111827'}
                stroke="#818CF8"
                strokeWidth="2"
              />
              <circle cx={x} cy={y} r={Number(r) / 3} fill="#A5B4FC" opacity="0.8" />
            </g>
          ))}
        </g>
      </svg>
      <motion.div
        className="absolute left-[8%] top-[16%] rounded-xl border border-indigo-400/20 bg-card/80 px-3 py-2 font-mono text-[10px] text-indigo-300 shadow-lg backdrop-blur-sm sm:text-xs"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
      >
        &lt;buildTogether /&gt;
      </motion.div>
      <motion.div
        className="absolute bottom-[18%] right-[4%] rounded-xl border border-cyan-400/20 bg-card/80 px-3 py-2 font-mono text-[10px] text-cyan-300 shadow-lg backdrop-blur-sm sm:text-xs"
        animate={{ y: [0, 9, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
      >
        git push origin future
      </motion.div>
      <div className="absolute bottom-[8%] left-[18%] rounded-full border border-border bg-card/80 px-3 py-1.5 text-[10px] font-semibold text-muted-foreground shadow-lg backdrop-blur-sm sm:text-xs">
        JiT · Jimma
      </div>
    </div>
  );
}
