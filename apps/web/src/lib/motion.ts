import type { Transition, Variants } from 'framer-motion';

/**
 * One motion vocabulary, per docs/brand-guidelines.md §8. Springs, not linear
 * fades — motion should explain where a thing came from.
 *
 * `MotionConfig reducedMotion="user"` in `App.tsx` disables all of it for
 * `prefers-reduced-motion`, so nothing below needs its own check.
 */
export const SPRING: Transition = { type: 'spring', stiffness: 320, damping: 30, mass: 0.8 };

/** For things that should settle fast and not wobble — chips, dots, counters. */
export const SPRING_TIGHT: Transition = { type: 'spring', stiffness: 460, damping: 34 };

const EASE_OUT: Transition['ease'] = [0.16, 1, 0.3, 1];

export const listContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.04, delayChildren: 0.02 } },
};

export const listItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: SPRING },
};

/** A card that rises into place and lifts toward the cursor. */
export const cardItem: Variants = {
  hidden: { opacity: 0, y: 12, scale: 0.985 },
  show: { opacity: 1, y: 0, scale: 1, transition: SPRING },
};

/** A panel, form, or sheet that mounts/unmounts — pair with `AnimatePresence`. */
export const panelVariants: Variants = {
  hidden: { opacity: 0, y: -6, scale: 0.99 },
  show: { opacity: 1, y: 0, scale: 1, transition: SPRING },
  exit: { opacity: 0, y: -6, scale: 0.99, transition: { duration: 0.14, ease: EASE_OUT } },
};

/** A dialog that floats above the page — the one place scale reads as depth. */
export const dialogVariants: Variants = {
  hidden: { opacity: 0, scale: 0.94, y: 16 },
  show: { opacity: 1, scale: 1, y: 0, transition: SPRING },
  exit: { opacity: 0, scale: 0.96, y: 8, transition: { duration: 0.13, ease: EASE_OUT } },
};

export const backdropVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.18 } },
  exit: { opacity: 0, transition: { duration: 0.12 } },
};

/** The active view, keyed by route so `AnimatePresence` sees it change. */
export const pageVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.24, ease: EASE_OUT } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.12, ease: EASE_OUT } },
};

/** Hover/press feedback for anything clickable and card-shaped. */
export const liftOnHover = {
  whileHover: { y: -3, transition: SPRING },
  whileTap: { scale: 0.985, y: -1, transition: SPRING_TIGHT },
} as const;

/** Hover/press feedback for buttons, which lift less than cards do. */
export const pressable = {
  whileHover: { y: -1, transition: SPRING_TIGHT },
  whileTap: { scale: 0.97, y: 0, transition: SPRING_TIGHT },
} as const;
