import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { SPRING, liftOnHover, pressable } from '../lib/motion';

/**
 * Shared surface styling, so pages do not each invent their own card.
 *
 * Depth is real here, per docs/brand-guidelines.md §5: a card rests on a soft
 * shadow and a light-catching hairline, and lifts into a bloomed one when it
 * is something you can open.
 */
export function Card({
  children,
  className = '',
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  /** Set on cards that are themselves a target — adds the hover lift. */
  interactive?: boolean;
}) {
  return (
    <motion.section
      {...(interactive ? liftOnHover : {})}
      className={`rounded-xl border border-slate-200/80 bg-white p-6 shadow-soft transition-shadow dark:border-slate-800 dark:bg-slate-900 ${
        interactive ? 'cursor-pointer hover:shadow-lift' : ''
      } ${className}`}
    >
      {children}
    </motion.section>
  );
}

export function Button({
  children,
  onClick,
  type = 'button',
  variant = 'primary',
  size = 'md',
  disabled = false,
  icon: Icon,
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  variant?: 'primary' | 'ghost' | 'danger' | 'quiet';
  size?: 'sm' | 'md';
  disabled?: boolean;
  /** Lucide icon rendered before the label. */
  icon?: LucideIcon;
  className?: string;
}) {
  // The gradient fills exactly one control — the primary action — and carries
  // a brand glow so the main thing to do on a screen is unmistakable.
  const styles = {
    primary: 'brand-gradient text-white shadow-glow hover:shadow-glow-lg',
    ghost:
      'border border-slate-200 bg-white text-slate-700 shadow-soft hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-white',
    quiet:
      'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white',
    danger:
      'border border-rose-200 bg-rose-50 text-rose-600 hover:border-rose-300 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-400',
  }[variant];

  const sizing = size === 'sm' ? 'px-3 py-1.5 text-2xs gap-1.5' : 'px-4 py-2.5 text-xs gap-2';

  return (
    <motion.button
      {...(disabled ? {} : pressable)}
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex cursor-pointer items-center justify-center rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${sizing} ${styles} ${className}`}
    >
      {Icon && <Icon aria-hidden="true" size={size === 'sm' ? 13 : 15} strokeWidth={2.25} />}
      {children}
    </motion.button>
  );
}

/**
 * Role and status are information, not brand: they read as a tinted chip in
 * their own colour rather than borrowing the gradient.
 */
const ROLE_STYLES: Record<string, string> = {
  ADMIN: 'bg-violet-500/10 text-violet-700 ring-violet-500/25 dark:text-violet-300',
  BROKER: 'bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300',
  OWNER: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-300',
  CLIENT: 'bg-teal-500/10 text-teal-700 ring-teal-500/25 dark:text-teal-300',
};

export function RoleBadge({ role }: { role: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-2xs font-medium tracking-wide ring-1 ring-inset ${
        ROLE_STYLES[role] ?? 'bg-slate-500/10 text-slate-600 ring-slate-500/25 dark:text-slate-300'
      }`}
    >
      {role}
    </span>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <motion.p
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING}
      role="alert"
      className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
    >
      {message}
    </motion.p>
  );
}

/** One input look: 1px border, 10px radius, brand focus ring. */
export const fieldClass =
  'rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

/** A labelled control. The label is the accessible name, not a floating hint. */
export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="text-2xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-2xs text-slate-400">{hint}</span>}
    </label>
  );
}

export function SectionHeading({
  children,
  action,
  icon: Icon,
}: {
  children: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
        {Icon && (
          <span className="grid h-7 w-7 place-items-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Icon aria-hidden="true" size={15} strokeWidth={2.25} />
          </span>
        )}
        {children}
      </h2>
      {action}
    </div>
  );
}

/**
 * An empty list is a state worth designing: it says what would be here and
 * what to do about it, rather than leaving a blank panel that reads as broken.
 */
export function EmptyState({
  title,
  children,
  action,
  icon: Icon,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING}
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/40"
    >
      {Icon && (
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Icon aria-hidden="true" size={22} strokeWidth={1.75} />
        </span>
      )}
      <p className="text-base font-bold text-slate-900 dark:text-white">{title}</p>
      {children && (
        <p className="max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {children}
        </p>
      )}
      {action && <div className="mt-1">{action}</div>}
    </motion.div>
  );
}

/** Placeholder blocks sized like the content they stand in for. */
export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`shimmer rounded-lg bg-slate-200/70 dark:bg-slate-800 ${className}`}
    />
  );
}

/** A small fact about a listing — bedrooms, area, furnishing. */
export function Chip({ children, icon: Icon }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-sm bg-slate-100 px-2 py-1 text-2xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      {Icon && <Icon aria-hidden="true" size={11} strokeWidth={2.25} />}
      {children}
    </span>
  );
}

/** A keyboard hint, surfaced next to the thing it triggers. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-sm border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-2xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
      {children}
    </kbd>
  );
}

/**
 * State, worn as a chip tinted with its own meaning.
 *
 * Deliberately not the brand gradient: the gradient is for actions, and a grid
 * of listings each shouting in violet would spend it on nothing. These five
 * tones are semantic — they say what happened, not who made the product.
 */
export type Tone = 'positive' | 'pending' | 'active' | 'negative' | 'neutral';

const TONE_STYLES: Record<Tone, string> = {
  positive: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300',
  pending: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-300',
  active: 'bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300',
  negative: 'bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300',
  neutral: 'bg-slate-500/10 text-slate-600 ring-slate-500/25 dark:text-slate-300',
};

const TONE_DOTS: Record<Tone, string> = {
  positive: 'bg-emerald-500',
  pending: 'bg-amber-500',
  active: 'bg-sky-500',
  negative: 'bg-rose-500',
  neutral: 'bg-slate-400',
};

/**
 * The dot and label crossfade to their new tone instead of snapping — a deal
 * or invoice changing stage is state the eye should catch, not miss between
 * renders. `layout` lets the chip's width ease to a longer label.
 */
export function StatusChip({ label, tone }: { label: string; tone: Tone }) {
  return (
    <motion.span
      layout
      transition={SPRING}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-2xs font-semibold ring-1 ring-inset ${TONE_STYLES[tone]}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={tone}
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.3, opacity: 0 }}
          transition={SPRING}
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE_DOTS[tone]}`}
        />
      </AnimatePresence>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={label}
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 6 }}
          transition={SPRING}
        >
          {label}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

/**
 * A figure that springs up from zero on first paint rather than appearing
 * fully formed. Counting is the point: it draws the eye to the number.
 */
export function AnimatedNumber({
  value,
  format,
  className = '',
}: {
  value: number;
  /** Defaults to Indian digit grouping, which is what every figure here uses. */
  format?: (value: number) => string;
  className?: string;
}) {
  const motionValue = useMotionValue(0);
  const spring = useSpring(motionValue, { stiffness: 90, damping: 22, mass: 1 });
  // Rounded before formatting, not after: a spring passes through fractional
  // values, and a counter that flashes "1,22,192.8" on the way up reads as a
  // rendering bug rather than as motion.
  const text = useTransform(spring, (latest: number) => {
    const rounded = Math.round(latest);
    return format ? format(rounded) : rounded.toLocaleString('en-IN');
  });

  useEffect(() => motionValue.set(value), [motionValue, value]);

  return <motion.span className={`tnum ${className}`}>{text}</motion.span>;
}

/**
 * A headline figure with its icon and, when there is one, the trend beside it.
 * The icon tile carries the brand gradient; the figure carries the weight.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'brand',
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: LucideIcon;
  tone?: 'brand' | 'cyan' | 'amber' | 'emerald';
}) {
  const tiles = {
    brand: 'brand-gradient text-white shadow-glow',
    cyan: 'bg-cyan-500 text-white',
    amber: 'bg-amber-500 text-white',
    emerald: 'bg-emerald-500 text-white',
  };

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 12, scale: 0.985 },
        show: { opacity: 1, y: 0, scale: 1, transition: SPRING },
      }}
      whileHover={{ y: -3, transition: SPRING }}
      className="group relative overflow-hidden rounded-xl border border-slate-200/80 bg-white p-5 shadow-soft transition-shadow hover:shadow-lift dark:border-slate-800 dark:bg-slate-900"
    >
      {/* A wash of brand that only shows on hover, so a grid of tiles is calm
          until you point at one. */}
      <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-emerald-500/0 blur-2xl transition-colors duration-300 group-hover:bg-emerald-500/20" />
      <div className="flex items-start justify-between gap-3">
        <p className="text-2xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-md ${tiles[tone]}`}>
          <Icon aria-hidden="true" size={17} strokeWidth={2.25} />
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
        {value}
      </p>
      {hint && <p className="mt-1 text-2xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </motion.div>
  );
}
