import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Lock, Loader2 } from 'lucide-react';
import { onRealtime } from '@/utils/useRealtime';
import { getDeviceId, getDeviceRole, clearDeviceRole, ROLE_HOME, thisDevice } from '@/utils/device';
import { useAuth } from '@/contexts/AuthContext';
import { authApi } from '@/utils/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

// Keeps each iPad in its role: no role → setup; Cocina/Pantalla locked to their screen
export const DeviceGate = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const role = getDeviceRole();

  useEffect(() => onRealtime('device.removed', (data) => {
    if (data?.id !== getDeviceId()) return;
    clearDeviceRole();
    logout();
    toast.info(`${thisDevice().replace(/^e/, 'E')} fue desconectado de la cuenta`);
    navigate('/login', { replace: true });
  }), [logout, navigate]);

  const path = location.pathname;
  if (path === '/device-setup') return children;
  if (!role) return <Navigate to="/device-setup" replace />;
  if (role !== 'pos' && path !== ROLE_HOME[role]) return <Navigate to={ROLE_HOME[role]} replace />;
  return children;
};

// Small lock button on Cocina / Pantalla: changing the device's use requires the account password
export const ChangeDeviceRoleButton = ({ className = '' }) => {
  const navigate = useNavigate();
  const { restaurant } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await authApi.login({ email: restaurant?.email, password });
      clearDeviceRole();
      setOpen(false);
      navigate('/device-setup', { replace: true });
    } catch { toast.error('Contraseña incorrecta'); }
    finally { setBusy(false); setPassword(''); }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`h-9 w-9 rounded-xl bg-white/5 border border-white/10 text-foreground/50 hover:text-foreground flex items-center justify-center ${className}`} title={`Cambiar uso de ${thisDevice()}`} data-testid="change-device-role-button">
        <Lock className="h-4 w-4" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-3xl max-w-sm bg-ink-900 border-white/10 text-foreground" data-testid="change-device-role-modal">
          <DialogHeader>
            <DialogTitle className="font-heading text-xl">Cambiar uso de {thisDevice()}</DialogTitle>
            <DialogDescription className="text-foreground/60 text-sm">Escribe la contraseña de la cuenta para continuar.</DialogDescription>
          </DialogHeader>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && password && submit()} className="h-12 rounded-2xl bg-ink-800 border-white/10" data-testid="change-device-role-password" />
          <Button onClick={submit} disabled={!password || busy} className="h-12 rounded-2xl bg-primary-500 text-ink-950 font-bold" data-testid="change-device-role-submit">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Continuar'}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default DeviceGate;
