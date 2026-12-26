import type { ReactNode } from 'react'

export function Card({
  title,
  aside,
  children,
  className = '',
}: {
  title?: ReactNode
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`card p-5 ${className}`}>
      {(title || aside) && (
        <header className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          {title && <h2 className="label">{title}</h2>}
          {aside && <div className="text-[12.5px] text-ink-3">{aside}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

export type Tone = 'neutral' | 'good' | 'bad' | 'warn' | 'accent'

const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-ink',
  good: 'text-good',
  bad: 'text-bad',
  warn: 'text-warn',
  accent: 'text-accent',
}

export function StatTile({
  label,
  value,
  sub,
  tone = 'neutral',
  spark,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  tone?: Tone
  /** optional mini-visual rendered under the figure (sparkline, meter…) */
  spark?: ReactNode
}) {
  return (
    <div className="card px-5 py-4">
      <div className="label mb-2.5">{label}</div>
      <div className={`num text-[22px] leading-tight font-semibold ${TONE_TEXT[tone]}`}>{value}</div>
      {spark && <div className="mt-2.5">{spark}</div>}
      {sub && <div className="mt-1.5 text-[12.5px] leading-relaxed text-ink-3">{sub}</div>}
    </div>
  )
}

/** ▲/▼ signed delta chip — mint up, rose down. */
export function Delta({ value, children }: { value: number; children?: ReactNode }) {
  const up = value >= 0
  return (
    <span className={`num inline-flex items-center gap-1 text-[12.5px] ${up ? 'text-good' : 'text-bad'}`}>
      <span aria-hidden className="text-[9px]">{up ? '▲' : '▼'}</span>
      {children}
    </span>
  )
}

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return (
    <span
      className="inline-block shrink-0 rounded-full"
      style={{ backgroundColor: color, width: size, height: size }}
      aria-hidden
    />
  )
}

export function LegendRow({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-2">
          <Dot color={it.color} />
          {it.label}
        </span>
      ))}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-2.5 px-8 py-16 text-center">
      <div
        aria-hidden
        className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-raised text-lg text-accent"
      >
        ∅
      </div>
      <div className="text-base font-semibold text-ink">{title}</div>
      {children && <div className="max-w-md text-[13px] leading-relaxed text-ink-3">{children}</div>}
    </div>
  )
}

/** Shared Recharts tooltip shell — raised surface, hairline ring, deep shadow. */
export function TooltipShell({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line-strong bg-raised px-3 py-2 text-xs shadow-[0_12px_32px_rgba(0,0,0,0.6)]">
      {children}
    </div>
  )
}

export function ProgressBar({
  ratio,
  color = '#3ce8ae',
  height = 6,
}: {
  ratio: number
  color?: string
  height?: number
}) {
  return (
    <div className="w-full overflow-hidden rounded-full bg-inset" style={{ height }}>
      <div
        className="h-full rounded-full transition-[width] duration-700"
        style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%`, backgroundColor: color }}
      />
    </div>
  )
}

export interface Segment {
  key: string
  label: string
  value: number
  color: string
}

/** Horizontal 100 %-stacked segment bar with 2px surface gaps between fills. */
export function SegmentBar({
  segments,
  height = 12,
  ariaLabel,
}: {
  segments: Segment[]
  height?: number
  ariaLabel?: string
}) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0)
  const drawn = segments.filter((s) => s.value / (total || 1) > 0.004)
  return (
    <div
      className="flex w-full gap-[2px] overflow-hidden rounded-full"
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
    >
      {drawn.map((s) => (
        <div
          key={s.key}
          className="h-full rounded-[3px] transition-[flex-grow] duration-700 first:rounded-l-full last:rounded-r-full"
          style={{ flexGrow: s.value, flexBasis: 0, backgroundColor: s.color }}
          title={s.label}
        />
      ))}
    </div>
  )
}
