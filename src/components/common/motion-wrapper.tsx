'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { SUBTLE_FADE_UP } from '@/lib/motion';

interface MotionWrapperProps {
  children: ReactNode;
  className?: string;
}

export function MotionWrapper({ children, className }: MotionWrapperProps) {
  return (
    <motion.div
      initial={SUBTLE_FADE_UP.initial}
      animate={SUBTLE_FADE_UP.animate}
      transition={SUBTLE_FADE_UP.transition}
      className={className}
    >
      {children}
    </motion.div>
  );
}
