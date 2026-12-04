const KEY = 'pos_lite_fx';

export const getLiteMode = () => localStorage.getItem(KEY) === '1';

export const applyLiteMode = (on = getLiteMode()) => {
  document.documentElement.classList.toggle('lite-fx', on);
};

export const setLiteMode = (on) => {
  localStorage.setItem(KEY, on ? '1' : '0');
  applyLiteMode(on);
};

// First run on a device: measure real frame rate; slow screens (older iPads) switch to lite automatically.
export const autoDetectLiteMode = () => {
  if (localStorage.getItem(KEY) !== null) return;
  setTimeout(() => {
    let frames = 0;
    const start = performance.now();
    const step = (now) => {
      frames += 1;
      if (now - start < 1500) { requestAnimationFrame(step); return; }
      if (document.hidden) return;
      const fps = (frames * 1000) / (now - start);
      setLiteMode(fps < 45);
      if (fps < 45) localStorage.setItem('pos_lite_fx_auto', '1');
    };
    requestAnimationFrame(step);
  }, 3000);
};
