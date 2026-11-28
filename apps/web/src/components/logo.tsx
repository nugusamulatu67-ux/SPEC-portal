import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-primary/30 bg-gradient-to-br from-indigo-500/25 to-cyan-400/10 shadow-[0_0_28px_-10px_hsl(var(--primary)/0.9)]',
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="size-8">
        <path d="M9 9h8l5 11 5-11h6l-9 22h-6L9 9Z" fill="url(#spec-logo-gradient)" />
        <defs>
          <linearGradient
            id="spec-logo-gradient"
            x1="8"
            y1="8"
            x2="32"
            y2="32"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#A5B4FC" />
            <stop offset="1" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
      </svg>
    </span>
  );
}

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-3', className)}>
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-lg font-bold tracking-tight">SPEC</span>
          <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Software & Engineering Club
          </span>
        </span>
      )}
    </span>
  );
}
