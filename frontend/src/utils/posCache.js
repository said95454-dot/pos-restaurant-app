import { productsApi, businessApi } from '@/utils/api';

// Products + business kept in memory so the POS paints instantly after the cashier PIN
let cache = null;
let inflight = null;

export const getPosCache = () => cache;

export const loadPosData = () => {
  if (!inflight) {
    inflight = Promise.all([productsApi.list(), businessApi.get()])
      .then(([products, business]) => { cache = { products, business }; return cache; })
      .finally(() => { inflight = null; });
  }
  return inflight;
};
