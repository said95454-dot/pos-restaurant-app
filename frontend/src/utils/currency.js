// Restaurant currency (set from Business settings, cached per device for instant first paint)
const KEY = 'pos_currency';

export const CURRENCIES = [
  { code: 'USD', label: 'Dólar (USD)' },
  { code: 'MXN', label: 'Peso mexicano (MXN)' },
  { code: 'COP', label: 'Peso colombiano (COP)' },
  { code: 'PEN', label: 'Sol peruano (PEN)' },
  { code: 'CLP', label: 'Peso chileno (CLP)' },
  { code: 'ARS', label: 'Peso argentino (ARS)' },
  { code: 'GTQ', label: 'Quetzal (GTQ)' },
  { code: 'DOP', label: 'Peso dominicano (DOP)' },
  { code: 'CRC', label: 'Colón (CRC)' },
  { code: 'CAD', label: 'Dólar canadiense (CAD)' },
  { code: 'EUR', label: 'Euro (EUR)' },
];

let current = localStorage.getItem(KEY) || 'USD';
let formatter = null;

const build = () => {
  try {
    formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: current, currencyDisplay: 'narrowSymbol' });
  } catch {
    formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  }
};
build();

export const getCurrency = () => current;

export const setCurrency = (code) => {
  if (!code || code === current) return;
  current = code;
  localStorage.setItem(KEY, code);
  build();
};

export const formatMoney = (n) => formatter.format(Number(n || 0));

export const currencySymbol = () => formatter.formatToParts(0).find(p => p.type === 'currency')?.value || '$';
