import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import CrossedUtensils from '@/components/CrossedUtensils';
import { businessApi } from '@/utils/api';
import { getLiteMode } from '@/utils/liteMode';

const EVENT = 'pos:welcome';
const DURATION = 3000;
const LITE_DURATION = 1600;

// name = null → first visit after sign-up: show the banner without a restaurant name
export const showWelcome = (name) => window.dispatchEvent(new CustomEvent(EVENT, { detail: { name } }));

const ease = [0.22, 1, 0.36, 1];

const Letters = ({ text }) => (
  <span className="inline-flex" aria-label={text}>
    {text.split('').map((ch, i) => (
      <motion.span
        key={i}
        initial={{ opacity: 0, y: 30, filter: 'blur(14px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ delay: 0.45 + i * 0.06, duration: 0.7, ease }}
        className="inline-block"
      >
        {ch === ' ' ? '\u00A0' : ch}
      </motion.span>
    ))}
  </span>
);

export const WelcomeSplash = () => {
  const [name, setName] = useState(null);

  useEffect(() => {
    let timer;
    const onWelcome = (e) => {
      const withName = e.detail?.name !== null;
      setName(withName ? (e.detail?.name || '') : '');
      if (withName) businessApi.get().then(b => b?.name && setName(prev => (prev === null ? null : b.name))).catch(() => {});
      clearTimeout(timer);
      timer = setTimeout(() => setName(null), getLiteMode() ? LITE_DURATION : DURATION);
    };
    window.addEventListener(EVENT, onWelcome);
    return () => { window.removeEventListener(EVENT, onWelcome); clearTimeout(timer); };
  }, []);

  if (getLiteMode()) return <LiteWelcome name={name} onClose={() => setName(null)} />;

  return (
    <AnimatePresence>
      {name !== null && (
        <motion.div
          key="welcome"
          className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden bg-ink-950/85 backdrop-blur-2xl"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, filter: 'blur(24px)', scale: 1.08 }}
          transition={{ duration: 0.9, ease }}
          onClick={() => setName(null)}
          data-testid="welcome-splash"
        >
          {/* Expanding light burst */}
          <motion.div
            className="absolute h-[60vmax] w-[60vmax] rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(255,40,60,0.55) 0%, rgba(184,80,255,0.25) 35%, rgba(0,240,255,0.12) 55%, transparent 70%)' }}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: [0, 1.6, 1.2], opacity: [0, 1, 0.75] }}
            transition={{ duration: 1.6, ease }}
          />
          {/* Pulsing ring */}
          <motion.div
            className="absolute h-72 w-72 rounded-full border-2 border-[rgba(255,40,60,0.8)]"
            style={{ boxShadow: '0 0 80px rgba(255,40,60,0.7), inset 0 0 60px rgba(255,40,60,0.4)' }}
            initial={{ scale: 0.2, opacity: 0 }}
            animate={{ scale: [0.2, 2.6], opacity: [0, 1, 0] }}
            transition={{ duration: 1.8, ease: 'easeOut', delay: 0.2 }}
          />
          {/* Light sweep */}
          <motion.div
            className="absolute inset-y-0 w-1/3 -skew-x-12"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.12), transparent)' }}
            initial={{ x: '-150%' }}
            animate={{ x: '350%' }}
            transition={{ duration: 1.6, delay: 0.9, ease: 'easeInOut' }}
          />

          <div className="relative text-center px-6">
            <motion.div
              initial={{ scale: 0.3, rotate: -25, opacity: 0, filter: 'blur(20px)' }}
              animate={{ scale: 1, rotate: 0, opacity: 1, filter: 'blur(0px)' }}
              transition={{ duration: 0.9, ease }}
              className="mx-auto mb-8 h-28 w-28 rounded-[2rem] flex items-center justify-center bg-ink-900/70 border border-white/10"
              style={{ boxShadow: '0 0 60px rgba(255,40,60,0.6), 0 0 140px rgba(255,40,60,0.3)' }}
            >
              <CrossedUtensils size={68} />
            </motion.div>
            <h1 className="font-heading font-black text-5xl sm:text-6xl lg:text-7xl tracking-tight text-gradient" data-testid="welcome-splash-title">
              <Letters text="Bienvenido" />
            </h1>
            <motion.div
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ delay: 1.1, duration: 0.8, ease }}
              className="mx-auto mt-5 h-[2px] w-64 bg-gradient-to-r from-transparent via-[rgba(255,40,60,0.9)] to-transparent"
            />
            {name && (
              <motion.p
                initial={{ opacity: 0, y: 14, filter: 'blur(10px)', letterSpacing: '0.6em' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)', letterSpacing: '0.25em' }}
                transition={{ delay: 1.25, duration: 0.9, ease }}
                className="mt-5 text-sm sm:text-base font-bold uppercase text-foreground/80"
                data-testid="welcome-splash-name"
              >
                {name}
              </motion.p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// Simple fade version for lite mode (no blur, no bursts)
const LiteWelcome = ({ name, onClose }) => (
  <AnimatePresence>
    {name !== null && (
      <motion.div
        key="welcome-lite"
        className="fixed inset-0 z-[200] flex items-center justify-center bg-ink-950"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.4 }}
        onClick={onClose}
        data-testid="welcome-splash"
      >
        <div className="text-center px-6">
          <h1 className="font-heading font-black text-5xl sm:text-6xl tracking-tight text-gradient" data-testid="welcome-splash-title">Bienvenido</h1>
          {name && <p className="mt-5 text-sm font-bold uppercase tracking-[0.25em] text-foreground/80" data-testid="welcome-splash-name">{name}</p>}
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);

export default WelcomeSplash;
