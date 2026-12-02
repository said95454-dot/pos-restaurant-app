import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { ShoppingCart, ChefHat, Monitor, Loader2, Tablet, Smartphone, Laptop, X } from 'lucide-react';
import Aurora from '@/components/Aurora';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { devicesApi } from '@/utils/api';
import { getDeviceId, getDeviceRole, setDeviceRole, ROLE_HOME, detectDeviceType, thisDevice, deviceTypeLabel } from '@/utils/device';
import { useAuth } from '@/contexts/AuthContext';

export const ROLES = [
  { id: 'pos', label: 'Caja', desc: 'Vender, mesas, cobrar y administrar', icon: ShoppingCart, color: 'text-primary-500 border-primary-500/40 bg-primary-500/10' },
  { id: 'kitchen', label: 'Cocina', desc: 'Pantalla de comandas para la cocina', icon: ChefHat, color: 'text-amber border-amber/40 bg-amber/10' },
  { id: 'display', label: 'Pantalla del cliente', desc: 'El cliente ve su pedido y el total', icon: Monitor, color: 'text-accent-500 border-accent-500/40 bg-accent-500/10' },
];
export const roleLabel = (id) => ROLES.find(r => r.id === id)?.label || id;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const DeviceIcon = ({ type, className }) => {
  const Icon = ['iphone', 'phone'].includes(type) ? Smartphone : type === 'computer' ? Laptop : Tablet;
  return <Icon className={className} />;
};
export const deviceTitle = (d) => d.name || `${cap(deviceTypeLabel(d.device_type))} · ${roleLabel(d.role)}`;

// Shown when the account already has the maximum number of iPads
const LimitPanel = ({ devices, max, onRemove, removing }) => (
  <div className="mt-6 rounded-3xl border border-destructive/30 bg-destructive/5 p-5" data-testid="device-limit-panel">
    <p className="font-heading font-bold text-destructive">Ya tienes {max} dispositivos conectados</p>
    <p className="text-sm text-foreground/60 mb-4">Desconecta uno para usar {thisDevice()}.</p>
    <div className="space-y-2">
      {devices.map(d => (
        <div key={d.id} className="flex items-center gap-3 rounded-2xl bg-white/5 border border-white/10 px-3 py-2">
          <DeviceIcon type={d.device_type} className="h-4 w-4 text-foreground/50" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-foreground truncate">{deviceTitle(d)}</p>
            <p className="text-[11px] text-foreground/50">{cap(deviceTypeLabel(d.device_type))} · {roleLabel(d.role)}</p>
          </div>
          <Button size="sm" variant="outline" disabled={removing === d.id} onClick={() => onRemove(d.id)} className="rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10" data-testid={`device-limit-remove-${d.id}`}>
            {removing === d.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <><X className="h-3.5 w-3.5 mr-1" /> Desconectar</>}
          </Button>
        </div>
      ))}
    </div>
  </div>
);

export default function DeviceSetupPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [role, setRole] = useState(getDeviceRole() || 'pos');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(null);
  const [removing, setRemoving] = useState(null);

  useEffect(() => {
    devicesApi.list().then(r => {
      const me = r.devices.find(d => d.id === getDeviceId());
      if (me) { setRole(me.role); setName(me.name || ''); }
    }).catch(() => {});
  }, []);

  const submit = async () => {
    setBusy(true);
    try {
      await devicesApi.register({ device_id: getDeviceId(), role, name: name.trim() || null, device_type: detectDeviceType() });
      setDeviceRole(role);
      toast.success(`${cap(thisDevice())} ahora es: ${roleLabel(role)}`);
      navigate(ROLE_HOME[role], { replace: true });
    } catch (e) {
      if (e.response?.data?.detail === 'device_limit') {
        const r = await devicesApi.list();
        setLimit(r);
      } else {
        toast.error(e.response?.data?.detail === 'device_in_other_account' ? `${cap(thisDevice())} está ligado a otra cuenta` : 'No se pudo configurar el dispositivo');
      }
    } finally { setBusy(false); }
  };

  const removeDevice = async (id) => {
    setRemoving(id);
    try {
      await devicesApi.remove(id);
      setLimit(null);
      toast.success(`Dispositivo desconectado — ya puedes usar ${thisDevice()}`);
    } catch { toast.error('No se pudo desconectar'); }
    finally { setRemoving(null); }
  };

  return (
    <div className="h-screen relative overflow-y-auto" data-testid="device-setup-page">
      <div className="fixed inset-0 pointer-events-none"><Aurora /></div>
      <div className="relative z-10 max-w-3xl mx-auto px-5 py-12">
        <p className="text-[10px] font-bold uppercase tracking-widest text-primary-500 mb-2">Configurar {thisDevice()}</p>
        <h1 className="font-heading text-4xl sm:text-5xl font-black text-gradient mb-2">¿Qué será {thisDevice()}?</h1>
        <p className="text-sm text-foreground/60 mb-8">Lo recordará siempre. Cocina y Pantalla del cliente quedan fijas en su pantalla.</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {ROLES.map((r, i) => {
            const Icon = r.icon;
            const active = role === r.id;
            return (
              <motion.button
                key={r.id}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                onClick={() => setRole(r.id)}
                className={`text-left rounded-3xl border p-5 transition-colors ${active ? r.color : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
                data-testid={`device-role-${r.id}`}
              >
                <Icon className={`h-8 w-8 mb-3 ${active ? '' : 'text-foreground/50'}`} />
                <p className={`font-heading text-xl font-black ${active ? '' : 'text-foreground'}`}>{r.label}</p>
                <p className="text-xs text-foreground/60 mt-1">{r.desc}</p>
              </motion.button>
            );
          })}
        </div>

        <div className="mt-6 max-w-sm">
          <label className="text-sm font-semibold text-foreground">Nombre de {thisDevice()} (opcional)</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={`Ej. ${roleLabel(role)} principal`} className="mt-1 h-12 rounded-2xl bg-ink-800/70 border-white/10" data-testid="device-name-input" />
        </div>

        {limit && <LimitPanel devices={limit.devices} max={limit.max} onRemove={removeDevice} removing={removing} />}

        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={submit} disabled={busy} className="h-14 px-8 rounded-2xl bg-primary-500 hover:bg-primary-500/90 text-ink-950 font-black text-base" data-testid="device-setup-submit">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : `Usar ${thisDevice()}`}
          </Button>
          <Button variant="outline" onClick={() => { logout(); navigate('/login', { replace: true }); }} className="h-14 rounded-2xl border-white/10" data-testid="device-setup-logout">
            Cerrar sesión
          </Button>
        </div>
      </div>
    </div>
  );
}
