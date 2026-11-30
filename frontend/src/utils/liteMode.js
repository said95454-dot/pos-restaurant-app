const KEY = 'pos_lite_fx';

export const getLiteMode = () => localStorage.getItem(KEY) === '1';

export const applyLiteMode = (on = getLiteMode()) => {
  document.documentElement.classList.toggle('lite-fx', on);
};

export const setLiteMode = (on) => {
  localStorage.setItem(KEY, on ? '1' : '0');
  applyLiteMode(on);
};
