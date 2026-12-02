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
