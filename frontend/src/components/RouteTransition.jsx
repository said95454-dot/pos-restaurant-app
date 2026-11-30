import React from 'react';
import { motion } from 'framer-motion';
import { getLiteMode } from '@/utils/liteMode';

const ease = [0.16, 1, 0.3, 1];
// Leave no filter behind: it would trap fixed-position modals
const CLEAN = { filter: 'none' };

// Soft dreamy dissolves: each section rises from a blur with its own tinted light bloom
const make = (from, bloom, at) => ({
  initial: { opacity: 0, filter: 'blur(22px) brightness(1.25)', ...from },
  animate: { opacity: 1, filter: 'blur(0px) brightness(1)', x: 0, y: 0, scale: 1, transitionEnd: CLEAN },
  transition: { duration: 0.9, ease },
  bloom,
  at,
});

const VARIANTS = {
  '/pos': make({ scale: 1.03 }, 'rgba(0,240,255,0.30)', '50% 0%'),
  '/tables': make({ scale: 0.97 }, 'rgba(0,255,168,0.26)', '50% 50%'),
  '/products': make({ y: 18 }, 'rgba(194,59,255,0.28)', '50% 100%'),
  '/orders': make({ x: 24 }, 'rgba(0,240,255,0.26)', '100% 40%'),
  '/stats': make({ scale: 1.02 }, 'rgba(120,120,255,0.28)', '50% 45%'),
  '/cash-register': make({ scale: 0.98 }, 'rgba(255,204,0,0.24)', '50% 50%'),
  '/cashiers': make({ x: -24 }, 'rgba(194,59,255,0.28)', '0% 40%'),
  '/settings': make({ y: -14 }, 'rgba(255,60,90,0.24)', '50% 0%'),
};

const FALLBACK = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  transition: { duration: 0.3 },
};

export const RouteTransition = ({ pathname, children }) => {
  const v = getLiteMode() ? FALLBACK : (VARIANTS[pathname] || FALLBACK);
  return (
    <motion.div
      initial={v.initial}
      animate={v.animate}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      transition={v.transition}
      className="flex-1 flex flex-col overflow-hidden relative"
      data-testid="route-transition"
    >
      {children}
      {v.bloom && (
        <div
          className="route-bloom"
          style={{ background: `radial-gradient(60% 60% at ${v.at}, ${v.bloom}, transparent 70%)` }}
          aria-hidden="true"
        />
      )}
    </motion.div>
  );
};

export default RouteTransition;
