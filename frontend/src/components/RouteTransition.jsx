import React from 'react';
import { motion } from 'framer-motion';
import { getLiteMode } from '@/utils/liteMode';

const ease = [0.22, 1, 0.36, 1];
// Leave no filter/clip-path behind: they would trap fixed-position modals
const CLEAN = { filter: 'none', clipPath: 'none' };

// One signature entrance per section
const VARIANTS = {
  // Vender — "Arranque holográfico": scan line wipes the screen top → bottom
  '/pos': {
    initial: { clipPath: 'inset(0% 0% 100% 0%)', opacity: 0.4, filter: 'brightness(2) saturate(1.6)' },
    animate: { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, filter: 'brightness(1) saturate(1)', transitionEnd: CLEAN },
    transition: { duration: 0.65, ease },
    fx: 'fx-holo',
  },
  // Mesas — "Materialización en rejilla": zooms in from a blurred grid
  '/tables': {
    initial: { scale: 0.9, opacity: 0, filter: 'blur(16px)' },
    animate: { scale: 1, opacity: 1, filter: 'blur(0px)', transitionEnd: CLEAN },
    transition: { duration: 0.6, ease },
    fx: 'fx-grid',
  },
  // Productos — "Salto warp": bursts out of hyperspace
  '/products': {
    initial: { scale: 1.14, y: 40, opacity: 0, filter: 'blur(12px) brightness(1.8)' },
    animate: { scale: 1, y: 0, opacity: 1, filter: 'blur(0px) brightness(1)', transitionEnd: CLEAN },
    transition: { duration: 0.65, ease },
    fx: 'fx-warp',
  },
  // Pedidos — "Flujo de datos": streams in from the right with a skew
  '/orders': {
    initial: { x: 120, skewX: -8, opacity: 0, filter: 'blur(8px)' },
    animate: { x: 0, skewX: 0, opacity: 1, filter: 'blur(0px)', transitionEnd: CLEAN },
    transition: { duration: 0.55, ease },
    fx: 'fx-stream',
  },
  // Estadísticas — "Pulso de radar": circular reveal from the center
  '/stats': {
    initial: { clipPath: 'circle(0% at 50% 50%)', opacity: 0.6 },
    animate: { clipPath: 'circle(150% at 50% 50%)', opacity: 1, transitionEnd: CLEAN },
    transition: { duration: 0.8, ease },
    fx: 'fx-radar',
  },
  // Caja — "Bóveda": shutters open from the middle
  '/cash-register': {
    initial: { clipPath: 'inset(50% 0% 50% 0%)', opacity: 0.6 },
    animate: { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, transitionEnd: CLEAN },
    transition: { duration: 0.6, ease },
    fx: 'fx-vault',
  },
  // Cajeros — "Escaneo biométrico": violet beam sweeps left → right
  '/cashiers': {
    initial: { clipPath: 'inset(0% 100% 0% 0%)', filter: 'hue-rotate(40deg) brightness(1.6)' },
    animate: { clipPath: 'inset(0% 0% 0% 0%)', filter: 'hue-rotate(0deg) brightness(1)', transitionEnd: CLEAN },
    transition: { duration: 0.7, ease },
    fx: 'fx-bio',
  },
  // Configuración — "Reinicio de sistema": glitch jitter, then settles
  '/settings': {
    initial: { opacity: 0, x: 0 },
    animate: { opacity: [0, 1, 0.3, 1, 0.6, 1], x: [-14, 10, -6, 4, -2, 0], transitionEnd: CLEAN },
    transition: { duration: 0.55, ease: 'linear' },
    fx: 'fx-glitch',
  },
};

const FALLBACK = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.3, ease },
};

export const RouteTransition = ({ pathname, children }) => {
  const lite = getLiteMode();
  const v = lite ? FALLBACK : (VARIANTS[pathname] || FALLBACK);
  return (
    <motion.div
      initial={v.initial}
      animate={v.animate}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      transition={v.transition}
      className="flex-1 flex flex-col overflow-hidden relative"
      data-testid="route-transition"
      data-fx={v.fx || 'fade'}
    >
      {children}
      {v.fx && <div className={`route-fx ${v.fx}`} aria-hidden="true" />}
    </motion.div>
  );
};

export default RouteTransition;
