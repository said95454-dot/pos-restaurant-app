// Country presets: how each market charges sales tax at a restaurant
export const TAX_PRESETS = {
  US: { tax_mode: 'added', tax_rate: 9, tax_label: 'Tax' },
  EC: { tax_mode: 'added', tax_rate: 15, tax_label: 'IVA' },
  MX: { tax_mode: 'included', tax_rate: 16, tax_label: 'IVA' },
  OTHER: { tax_mode: 'none', tax_rate: 0, tax_label: 'Tax' },
};

// Best guess of the restaurant's country from the device (owner can change it)
export const guessCountry = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const lang = navigator.language || '';
  if (tz === 'America/Guayaquil' || tz === 'Pacific/Galapagos' || /-EC$/i.test(lang)) return 'EC';
  if (/^America\/(Mexico_City|Cancun|Merida|Monterrey|Matamoros|Chihuahua|Ciudad_Juarez|Ojinaga|Mazatlan|Bahia_Banderas|Hermosillo|Tijuana)$/.test(tz) || /-MX$/i.test(lang)) return 'MX';
  if (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise)|^Pacific\/Honolulu|^America\/(Indiana|Kentucky|North_Dakota)\//.test(tz) || /-US$/i.test(lang)) return 'US';
  return 'OTHER';
};

const round2 = (n) => Math.round(n * 100) / 100;

// Tax for a cart subtotal. "added" → charged on top; "included" → already inside the price.
export const computeTax = (subtotal, business) => {
  const mode = business?.tax_mode || 'none';
  const rate = Number(business?.tax_rate) || 0;
  const label = business?.tax_label || 'Tax';
  if (mode === 'added' && rate > 0) return { tax: round2(subtotal * rate / 100), mode, rate, label, extra: round2(subtotal * rate / 100) };
  if (mode === 'included' && rate > 0) return { tax: round2(subtotal - subtotal / (1 + rate / 100)), mode, rate, label, extra: 0 };
  return { tax: 0, mode: 'none', rate: 0, label, extra: 0 };
};
