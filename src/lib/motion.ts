import type { Transition } from 'framer-motion';

export const CLINICAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const PAGE_TRANSITION: Transition = {
  duration: 0.22,
  ease: CLINICAL_EASE,
};

export const SUBTLE_FADE_UP = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  transition: PAGE_TRANSITION,
};
