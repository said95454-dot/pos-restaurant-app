// This iPad's identity and role (Caja / Cocina / Pantalla del cliente), stored on the device
const ID_KEY = 'pos_device_id';
const ROLE_KEY = 'pos_device_role';

export const ROLE_HOME = { pos: '/pos', kitchen: '/kitchen', display: '/display' };

export const getDeviceId = () => {
  let id = localStorage.getItem(ID_KEY);
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
    localStorage.setItem(ID_KEY, id);
  }
  return id;
};

export const getDeviceRole = () => localStorage.getItem(ROLE_KEY);
export const setDeviceRole = (role) => localStorage.setItem(ROLE_KEY, role);
export const clearDeviceRole = () => localStorage.removeItem(ROLE_KEY);

export const deviceHeaders = () => ({ 'X-Device-Id': getDeviceId() });

// What kind of device this is (shown in the device list)
export const detectDeviceType = () => {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPod/.test(ua)) return 'iphone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ipad';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'phone' : 'tablet';
  return 'computer';
};

export const DEVICE_TYPE_LABEL = { iphone: 'iPhone', ipad: 'iPad', phone: 'celular', tablet: 'tablet', computer: 'computadora' };
export const deviceTypeLabel = (type) => DEVICE_TYPE_LABEL[type] || 'dispositivo';
// "este iPhone" / "esta computadora"
export const thisDevice = (type = detectDeviceType()) => (['computer', 'tablet'].includes(type) ? 'esta ' : 'este ') + deviceTypeLabel(type);
