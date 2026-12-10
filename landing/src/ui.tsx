import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

export const asset = (file: string) => `/assets/${encodeURIComponent(file)}`;

export function Reveal({ children, className, delay = 0, onLoad = false }: {
  children: ReactNode;
  className?: string;
  delay?: number;
  onLoad?: boolean;
}) {
  const reduced = useReducedMotion();
  const visible = { opacity: 1, y: 0 };
  return (
    <motion.div
      className={className ? `reveal ${className}` : 'reveal'}
      initial={reduced ? false : { opacity: 0, y: onLoad ? 22 : 14 }}
      animate={onLoad || reduced ? visible : undefined}
      whileInView={onLoad || reduced ? undefined : visible}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: reduced ? 0 : onLoad ? 0.8 : 0.46, delay: reduced ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

