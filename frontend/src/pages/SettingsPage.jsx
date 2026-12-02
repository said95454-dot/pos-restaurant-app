import React, { useState, useEffect } from 'react';
import { businessApi } from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { authApi, devicesApi } from '@/utils/api';
import { getDeviceId, thisDevice, deviceTypeLabel } from '@/utils/device';
import { roleLabel, DeviceIcon, deviceTitle } from '@/pages/DeviceSetupPage';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, Upload, X, Save, LogOut, Smartphone, QrCode, ExternalLink, Copy, Volume2, VolumeX, Percent, Languages, Zap, Landmark } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { QRCodeCanvas } from 'qrcode.react';
import { getMuted, setMuted, playCheckout } from '@/utils/sound';
import { getLiteMode, setLiteMode } from '@/utils/liteMode';
import { TAX_PRESETS, guessCountry } from '@/utils/tax';
import { CURRENCIES, formatMoney } from '@/utils/currency';

const SettingsPage = () => {
  const navigate = useNavigate();
  const { restaurant, logout } = useAuth();
  const [business, setBusiness] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [muted, setMutedState] = useState(getMuted());

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) playCheckout(); // play a sample when re-enabling
  };

  const load = async () => {
    setLoading(true);
    try {
      const b = await businessApi.get();
      // First time: suggest country + tax from the device (saved only when the owner taps Save)
      if (!b.country) {
        const c = guessCountry();
        Object.assign(b, { country: c, ...TAX_PRESETS[c], tax_suggested: true });
        if (!TAX_PRESETS[c].currency) b.currency = b.currency || 'USD';
      }
      setBusiness(b);
    }
    catch { toast.error('Error al cargar'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const handleLogo = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024 * 2) { toast.error('Imagen máx 2MB'); return; }
    const reader = new FileReader();
    reader.onload = () => setBusiness(b => ({ ...b, logo: reader.result }));
    reader.readAsDataURL(file);
  };

  const save = async () => {
    if (business.country === 'CUSTOM' && !(business.country_name || '').trim()) {
      toast.error('Escribe el nombre del país');
      return;
    }
    setSaving(true);
    try {
      await businessApi.update({
        name: business.name,
        logo: business.logo,
        logo_size: business.logo_size || 'md',
        qr_url: business.qr_url || '',
        qr_label: business.qr_label || '',
        default_tip_percent: parseFloat(business.default_tip_percent) || 0,
        country: business.country || 'OTHER',
        country_name: business.country === 'CUSTOM' ? (business.country_name || '').trim() : null,
        currency: business.currency || 'USD',
        tax_mode: business.tax_mode || 'none',
        tax_rate: parseFloat(business.tax_rate) || 0,
        tax_label: business.tax_label || 'Tax',
      });
      setBusiness(b => ({ ...b, tax_suggested: false }));
      toast.success('Cambios guardados');
    } catch { toast.error('Error al guardar'); }
    finally { setSaving(false); }
  };

  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone;

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-32 md:pb-6" data-testid="settings-page">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6">
          <p className="text-xs font-semibold tracking-wider text-foreground/50 uppercase">Configuración</p>
          <h1 className="font-heading text-3xl font-bold text-foreground">Ajustes</h1>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64"><Loader2 className="h-8 w-8 animate-spin text-primary-500" /></div>
        ) : (
          <div className="space-y-4">
            <div className="glass rounded-3xl p-5">
              <h3 className="font-heading text-lg font-bold mb-4">Restaurante</h3>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-semibold text-foreground">Logo</label>
                  <label className="block mt-1 cursor-pointer">
                    <div className="aspect-video bg-ink-800/60 border border-white/5 rounded-2xl overflow-hidden flex items-center justify-center relative max-w-xs">
                      {business?.logo ? (
                        <>
                          <img src={business.logo} alt="" className="w-full h-full object-contain" />
                          <button type="button" onClick={(e) => { e.preventDefault(); setBusiness(b => ({ ...b, logo: null })); }} className="absolute top-2 right-2 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center" data-testid="remove-logo-button">
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        <div className="text-center">
                          <Upload className="h-8 w-8 text-foreground/50 mx-auto mb-2" />
                          <p className="text-sm text-foreground/50">Subir logo</p>
                        </div>
                      )}
                    </div>
                    <input type="file" accept="image/*" onChange={handleLogo} className="hidden" data-testid="logo-input" />
                  </label>
                </div>

                {business?.logo && (
                  <div>
                    <label className="text-sm font-semibold text-foreground">Tamaño del logo en el POS</label>
                    <p className="text-xs text-foreground/50 mb-2">Elige cómo se verá el logo arriba del Punto de Venta</p>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { id: 'sm', label: 'Pequeño', size: 32 },
                        { id: 'md', label: 'Mediano', size: 48 },
                        { id: 'lg', label: 'Grande', size: 64 },
                        { id: 'xl', label: 'Enorme', size: 80 },
                      ].map(opt => {
                        const isActive = (business?.logo_size || 'md') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBusiness({ ...business, logo_size: opt.id })}
                            data-testid={`logo-size-${opt.id}`}
                            className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all ios-press ${
                              isActive
                                ? 'border-primary-500 bg-primary-500/10 text-primary-500 shadow-neon-cyan'
                                : 'border-white/10 bg-white/5 text-foreground hover:bg-white/10'
                            }`}
                          >
                            <div className="bg-ink-900 rounded-xl overflow-hidden border border-white/10 flex items-center justify-center" style={{ width: opt.size, height: opt.size }}>
                              <img src={business.logo} alt="" className="w-full h-full object-contain" />
                            </div>
                            <span className="text-xs font-bold">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-sm font-semibold text-foreground">Nombre del restaurante</label>
                  <Input value={business?.name || ''} onChange={(e) => setBusiness({ ...business, name: e.target.value })} className="mt-1 h-12 rounded-2xl bg-ink-800/60 border border-white/10" data-testid="business-name-input" />
                </div>
                <Button onClick={save} className="h-12 rounded-2xl bg-primary-500 hover:bg-primary-400 text-ink-950 font-bold shadow-neon-cyan px-5" disabled={saving} data-testid="save-business-button">
                  {saving ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />} Guardar cambios
                </Button>
              </div>
            </div>

            {/* QR on receipts */}
            <div className="glass rounded-3xl p-5" data-testid="qr-config-card">
              <div className="flex items-start gap-3 mb-4">
                <div className="h-10 w-10 rounded-2xl bg-amber/15 border border-amber/30 text-amber flex items-center justify-center flex-shrink-0">
                  <QrCode className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-foreground">QR en cada ticket</h3>
                  <p className="text-sm text-foreground/50">Imprime un QR único en cada nota para que tu cliente deje propina, reseña o vea tu menú.</p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-sm font-semibold text-foreground">URL del QR</label>
                  <p className="text-xs text-foreground/50 mb-1">Pega aquí tu link de Google Reviews, Instagram, WhatsApp, menú online, etc.</p>
                  <Input
                    value={business?.qr_url || ''}
                    onChange={(e) => setBusiness({ ...business, qr_url: e.target.value })}
                    placeholder="https://g.page/r/tu-restaurante/review"
                    className="mt-1 h-12 rounded-2xl bg-ink-800 border-white/10 focus:border-primary-500 text-foreground"
                    data-testid="qr-url-input"
                  />
                </div>
                <div>
                  <label className="text-sm font-semibold text-foreground">Texto sobre el QR (opcional)</label>
                  <Input
                    value={business?.qr_label || ''}
                    onChange={(e) => setBusiness({ ...business, qr_label: e.target.value })}
                    placeholder="¡Déjanos tu reseña!"
                    maxLength={32}
                    className="mt-1 h-12 rounded-2xl bg-ink-800 border-white/10 focus:border-primary-500 text-foreground"
                    data-testid="qr-label-input"
                  />
                </div>

                {business?.qr_url && (
                  <div className="bg-ink-800/60 border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-4" data-testid="qr-preview">
                    <div className="bg-white p-3 rounded-2xl flex-shrink-0">
                      <QRCodeCanvas value={business.qr_url} size={120} level="M" />
                    </div>
                    <div className="flex-1 min-w-0 text-center sm:text-left">
                      {business?.qr_label && (
                        <p className="font-bold text-foreground mb-1">{business.qr_label}</p>
                      )}
                      <p className="text-xs text-foreground/50 break-all">{business.qr_url}</p>
                      <div className="flex gap-2 mt-3 flex-wrap justify-center sm:justify-start">
                        <a href={business.qr_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-primary-500 hover:text-glow-cyan">
                          <ExternalLink className="h-3 w-3" /> Probar
                        </a>
                        <button
                          onClick={() => { navigator.clipboard.writeText(business.qr_url); toast.success('Copiado'); }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-foreground/60 hover:text-foreground"
                        >
                          <Copy className="h-3 w-3" /> Copiar
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="bg-amber/5 border border-amber/20 rounded-2xl p-3 text-xs text-foreground/70 leading-relaxed">
                  <b className="text-amber">💡 Tip:</b> Para Google Reviews, ve a <b>Google Business Profile → Pedir reseñas → Compartir formulario</b>. Para Instagram, usa <code className="text-primary-500">https://instagram.com/tu_negocio</code>. Para WhatsApp, <code className="text-primary-500">https://wa.me/52TUTELÉFONO</code>.
                </div>

                <Button onClick={save} className="h-12 rounded-2xl bg-amber hover:bg-amber/90 text-ink-950 font-bold px-5" disabled={saving} data-testid="save-qr-button">
                  {saving ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : <QrCode className="h-4 w-4 mr-2" />} Guardar QR
                </Button>
              </div>
            </div>

            {/* Language selector */}
            <LanguageCard />

            {/* Devices (iPad / iPhone) connected to this account */}
            <DevicesCard />

            {/* Lite effects mode (per device) */}
            <LiteModeCard />

            {/* Taxes by country */}
            <TaxCard business={business} setBusiness={setBusiness} save={save} saving={saving} />

            {/* Tips configuration */}
            <div className="glass rounded-3xl p-5" data-testid="tips-config-card">
              <div className="flex items-start gap-3 mb-4">
                <div className="h-10 w-10 rounded-2xl bg-success/15 border border-success/30 text-success flex items-center justify-center flex-shrink-0">
                  <Percent className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-foreground">Propinas sugeridas</h3>
                  <p className="text-sm text-foreground/50">Define el % por defecto. Cada cajero puede sobreescribir el suyo.</p>
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-semibold text-foreground">% sugerido por defecto</label>
                  <p className="text-xs text-foreground/50 mb-1">Se aplica automáticamente en el checkout (0 = sin sugerencia)</p>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={business?.default_tip_percent ?? 0}
                      onChange={(e) => setBusiness({ ...business, default_tip_percent: e.target.value })}
                      className="mt-1 h-12 rounded-2xl bg-ink-800 border-white/10 focus:border-success text-foreground w-40"
                      data-testid="default-tip-input"
                    />
                    <span className="text-foreground/60 font-semibold">%</span>
                    <div className="flex gap-1 ml-2">
                      {[0, 10, 15, 20].map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setBusiness({ ...business, default_tip_percent: p })}
                          className="text-xs font-bold px-2 py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-success/15 hover:border-success/40 hover:text-success transition"
                          data-testid={`tip-preset-${p}`}
                        >{p}%</button>
                      ))}
                    </div>
                  </div>
                </div>
                <Button onClick={save} className="h-12 rounded-2xl bg-success hover:bg-success/90 text-ink-950 font-bold px-5" disabled={saving} data-testid="save-tip-button">
                  {saving ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : <Percent className="h-4 w-4 mr-2" />} Guardar propina
                </Button>
              </div>
            </div>

            {/* Sound preferences */}
            <div className="glass rounded-3xl p-5" data-testid="sound-card">
              <div className="flex items-start gap-3 mb-3">
                <div className={`h-10 w-10 rounded-2xl border flex items-center justify-center flex-shrink-0 ${muted ? 'bg-ink-700 border-white/10 text-foreground/40' : 'bg-primary-500/15 border-primary-500/30 text-primary-500'}`}>
                  {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                </div>
                <div className="flex-1">
                  <h3 className="font-heading text-lg font-bold text-foreground">Sonidos</h3>
                  <p className="text-sm text-foreground/50">Sonido "cha-ching" al cobrar y celebración al cerrar caja sin diferencias</p>
                </div>
                <button
                  onClick={toggleSound}
                  className={`relative h-7 w-12 rounded-full transition-colors flex-shrink-0 ${muted ? 'bg-ink-700' : 'bg-primary-500 shadow-neon-cyan'}`}
                  data-testid="sound-toggle"
                  aria-label={muted ? 'Activar sonidos' : 'Desactivar sonidos'}
                >
                  <span className={`absolute top-0.5 h-6 w-6 bg-white rounded-full shadow transition-transform ${muted ? 'translate-x-0.5' : 'translate-x-5'}`} />
                </button>
              </div>
              <button
                onClick={() => { if (muted) { toast.error('Activa los sonidos primero'); return; } playCheckout(); }}
                className="text-xs font-bold uppercase tracking-wider text-primary-500 hover:text-glow-cyan"
                data-testid="test-sound-btn"
              >
                ▶ Probar sonido de cobro
              </button>
            </div>

            <div className="glass rounded-3xl p-5">
              <h3 className="font-heading text-lg font-bold mb-3">Cuenta</h3>
              <div className="space-y-1 mb-4">
                <Row label="Email" value={restaurant?.email} />
                <Row label="Restaurante" value={restaurant?.restaurant_name} />
                <Row label="ID" value={restaurant?.id?.slice(0, 8) + '…'} />
              </div>
              <Button variant="outline" onClick={() => { logout(); navigate('/login'); }} className="h-12 rounded-2xl text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive" data-testid="settings-logout-button">
                <LogOut className="h-4 w-4 mr-2" /> Cerrar sesión
              </Button>
              <DeleteAccountSection onDeleted={() => { logout(); navigate('/login', { replace: true }); }} />
            </div>

            <div className="glass rounded-3xl border border-primary-500/30 shadow-neon-cyan p-5" data-testid="install-pwa-card">
              <div className="flex items-start gap-3 mb-3">
                <div className="h-10 w-10 rounded-2xl bg-primary-500 text-white flex items-center justify-center flex-shrink-0">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold">Instala como app en tu Apple</h3>
                  <p className="text-sm text-foreground/50">Funciona en iPhone, iPad y Mac sin App Store</p>
                </div>
              </div>
              {isStandalone ? (
                <div className="bg-success/10 text-success border border-success/20 rounded-2xl p-3 text-sm font-semibold" data-testid="pwa-installed-msg">
                  ✓ App instalada — estás usándola en modo nativo
                </div>
              ) : (
                <ol className="space-y-2 text-sm text-foreground">
                  <li className="flex gap-2"><span className="font-bold text-primary-500">1.</span> Abre esta página en <b>Safari</b> en tu iPhone, iPad o Mac.</li>
                  <li className="flex gap-2"><span className="font-bold text-primary-500">2.</span> Toca el botón <b>Compartir</b> (cuadrado con flecha).</li>
                  <li className="flex gap-2"><span className="font-bold text-primary-500">3.</span> Selecciona <b>"Añadir a pantalla de inicio"</b> (iOS) o <b>"Añadir al Dock"</b> (Mac).</li>
                  <li className="flex gap-2"><span className="font-bold text-primary-500">4.</span> ¡Listo! Tu POS aparece como app nativa.</li>
                </ol>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const Row = ({ label, value }) => (
  <div className="flex items-center justify-between py-2 border-b last:border-0 border-white/5">
    <span className="text-sm text-foreground/50">{label}</span>
    <span className="text-sm font-semibold text-foreground">{value}</span>
  </div>
);

export default SettingsPage;

// Language selector card
function LanguageCard() {
  const { t, i18n } = useTranslation();
  const current = i18n.language?.startsWith('en') ? 'en' : 'es';
  const setLang = (l) => { i18n.changeLanguage(l); localStorage.setItem('pos_lang', l); };
  return (
    <div className="glass rounded-3xl p-5" data-testid="language-card">
      <div className="flex items-start gap-3 mb-4">
        <div className="h-10 w-10 rounded-2xl bg-primary-500/15 border border-primary-500/30 text-primary-500 flex items-center justify-center flex-shrink-0">
          <Languages className="h-5 w-5" />
        </div>
        <div>
          <h3 className="font-heading text-lg font-bold text-foreground">{t('settings.language')}</h3>
          <p className="text-sm text-foreground/50">{t('settings.language_desc')}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setLang('es')}
          className={`h-12 rounded-2xl border font-bold text-sm transition-all ${current === 'es' ? 'bg-primary-500/15 border-primary-500 text-primary-500 shadow-neon-cyan' : 'bg-white/5 border-white/10 text-foreground/70 hover:bg-white/10'}`}
          data-testid="lang-es"
        >
          🇪🇸 {t('settings.spanish')}
        </button>
        <button
          type="button"
          onClick={() => setLang('en')}
          className={`h-12 rounded-2xl border font-bold text-sm transition-all ${current === 'en' ? 'bg-primary-500/15 border-primary-500 text-primary-500 shadow-neon-cyan' : 'bg-white/5 border-white/10 text-foreground/70 hover:bg-white/10'}`}
          data-testid="lang-en"
        >
          🇺🇸 {t('settings.english')}
        </button>
      </div>
    </div>
  );
}


// Lite effects toggle — saved on this device only
function LiteModeCard() {
  const { t } = useTranslation();
  const [on, setOn] = useState(getLiteMode());
  const toggle = () => {
    setLiteMode(!on);
    setOn(!on);
    toast.success(!on ? t('settings.lite_on') : t('settings.lite_off'));
  };
  return (
    <div className="glass rounded-3xl p-5" data-testid="lite-mode-card">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-2xl bg-amber/15 border border-amber/30 text-amber flex items-center justify-center flex-shrink-0">
          <Zap className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-heading text-lg font-bold text-foreground">{t('settings.lite_title')}</h3>
          <p className="text-sm text-foreground/50">{t('settings.lite_desc')}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={toggle}
          className={`relative h-8 w-14 flex-shrink-0 rounded-full border transition-colors ${on ? 'bg-amber border-amber' : 'bg-white/10 border-white/15'}`}
          data-testid="lite-mode-toggle"
        >
          <span className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : ''}`} />
        </button>
      </div>
    </div>
  );
}

const COUNTRIES = [
  { id: 'US', label: 'Estados Unidos', hint: 'Tax se suma al cobrar' },
  { id: 'MX', label: 'México', hint: 'IVA ya incluido en el precio' },
  { id: 'OTHER', label: 'Otro país', hint: 'Precio normal, sin impuesto' },
  { id: 'CUSTOM', label: 'Agregar país', hint: 'Escribe tu país y su impuesto' },
];
const TAX_MODES = [
  { id: 'added', label: 'Se suma al cobrar' },
  { id: 'included', label: 'Ya incluido en el precio' },
  { id: 'none', label: 'Sin impuesto' },
];

// Country + sales tax configuration
function TaxCard({ business, setBusiness, save, saving }) {
  const pickCountry = (id) => {
    if (id === 'CUSTOM' && business?.country === 'CUSTOM') return;
    setBusiness({ ...business, country: id, ...(TAX_PRESETS[id] || TAX_PRESETS.OTHER), tax_suggested: false });
  };
  const set = (patch) => setBusiness({ ...business, ...patch });
  const mode = business?.tax_mode || 'none';
  const example = 10 * (Number(business?.tax_rate) || 0) / 100;
  // Preview in the currency being edited (not yet saved)
  const money = (n) => {
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: business?.currency || 'USD', currencyDisplay: 'narrowSymbol' }).format(n); }
    catch { return formatMoney(n); }
  };
  return (
    <div className="glass rounded-3xl p-5" data-testid="tax-config-card">
      <div className="flex items-start gap-3 mb-4">
        <div className="h-10 w-10 rounded-2xl bg-primary-500/15 border border-primary-500/30 text-primary-500 flex items-center justify-center flex-shrink-0">
          <Landmark className="h-5 w-5" />
        </div>
        <div>
          <h3 className="font-heading text-lg font-bold text-foreground">País e impuestos</h3>
          <p className="text-sm text-foreground/50">El país define cómo se cobra el impuesto. Puedes ajustar el porcentaje a tu ciudad.</p>
        </div>
      </div>
      {business?.tax_suggested && (
        <p className="text-xs text-amber mb-3 font-semibold" data-testid="tax-suggested-hint">Sugerido según tu dispositivo — revisa y guarda.</p>
      )}
      <div className="grid grid-cols-2 gap-2 mb-4">
        {COUNTRIES.map(c => (
          <button
            key={c.id}
            type="button"
            onClick={() => pickCountry(c.id)}
            className={`text-left rounded-2xl border px-3 py-2.5 transition-colors ${business?.country === c.id ? 'border-primary-500/60 bg-primary-500/10' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
            data-testid={`tax-country-${c.id}`}
          >
            <span className={`block text-sm font-bold ${business?.country === c.id ? 'text-primary-500' : 'text-foreground'}`}>
              {c.id === 'CUSTOM' && business?.country === 'CUSTOM' && business?.country_name ? business.country_name : c.label}
            </span>
            <span className="block text-[11px] text-foreground/50">{c.hint}</span>
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {business?.country === 'CUSTOM' && (
          <div>
            <label className="text-sm font-semibold text-foreground">Nombre del país</label>
            <Input
              value={business?.country_name || ''}
              onChange={(e) => set({ country_name: e.target.value })}
              maxLength={40}
              placeholder="Ej. Colombia"
              className="mt-1 h-12 rounded-2xl bg-ink-800 border-white/10 text-foreground max-w-xs"
              data-testid="tax-country-name-input"
            />
          </div>
        )}
        <div>
          <label className="text-sm font-semibold text-foreground">Moneda</label>
          <select
            value={business?.currency || 'USD'}
            onChange={(e) => set({ currency: e.target.value })}
            className="mt-1 block h-12 w-full max-w-xs rounded-2xl bg-ink-800 border border-white/10 px-3 text-foreground"
            data-testid="currency-select"
          >
            {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TAX_MODES.map(m => (
            <button
              key={m.id}
              type="button"
              onClick={() => set({ tax_mode: m.id })}
              className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition-colors ${mode === m.id ? 'border-primary-500/60 bg-primary-500/15 text-primary-500' : 'border-white/10 bg-white/5 text-foreground/70 hover:bg-white/10'}`}
              data-testid={`tax-mode-${m.id}`}
            >{m.label}</button>
          ))}
        </div>
        {mode !== 'none' && (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="text-sm font-semibold text-foreground">Porcentaje</label>
              <div className="flex items-center gap-2">
                <Input type="number" min={0} max={50} step={0.001} value={business?.tax_rate ?? 0} onChange={(e) => set({ tax_rate: e.target.value })} className="mt-1 h-12 rounded-2xl bg-ink-800 border-white/10 text-foreground w-32" data-testid="tax-rate-input" />
                <span className="text-foreground/60 font-semibold">%</span>
              </div>
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Nombre en el ticket</label>
              <Input value={business?.tax_label || ''} onChange={(e) => set({ tax_label: e.target.value })} maxLength={12} className="mt-1 h-12 rounded-2xl bg-ink-800 border-white/10 text-foreground w-36" data-testid="tax-label-input" />
            </div>
          </div>
        )}
        <p className="text-xs text-foreground/50" data-testid="tax-example">
          {mode === 'added' && `Ejemplo: consumo ${money(10)} + ${business?.tax_label || 'Tax'} ${money(example)} = ${money(10 + example)}`}
          {mode === 'included' && `Ejemplo: precio ${money(10)} (incluye ${business?.tax_label || 'IVA'} ${money(10 - 10 / (1 + (Number(business?.tax_rate) || 0) / 100))}) — el total no cambia`}
          {mode === 'none' && 'Se cobra el precio tal cual, sin impuesto.'}
        </p>
        <Button onClick={save} className="h-12 rounded-2xl bg-primary-500 hover:bg-primary-500/90 text-ink-950 font-bold px-5" disabled={saving} data-testid="save-tax-button">
          Guardar impuestos
        </Button>
      </div>
    </div>
  );
}

const CONFIRM_WORD = 'BORRAR';

// Permanent account deletion (required by the App Store)
function DeleteAccountSection({ onDeleted }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = password.length > 0 && word.trim().toUpperCase() === CONFIRM_WORD;

  const close = () => { setOpen(false); setPassword(''); setWord(''); };
  const submit = async () => {
    setBusy(true);
    try {
      await authApi.deleteAccount(password);
      toast.success('Tu cuenta y todos sus datos fueron borrados');
      close();
      onDeleted();
    } catch (e) {
      toast.error(e.response?.data?.detail || 'No se pudo borrar la cuenta');
    } finally { setBusy(false); }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-4 block text-sm font-semibold text-destructive/80 hover:text-destructive underline-offset-4 hover:underline" data-testid="delete-account-button">
        Borrar mi cuenta
      </button>
      <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
        <DialogContent className="rounded-3xl max-w-md bg-ink-900 border-destructive/30 text-foreground" data-testid="delete-account-modal">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-destructive">Borrar cuenta</DialogTitle>
            <DialogDescription className="text-foreground/60 text-sm">
              Se borrarán para siempre tu restaurante, productos, mesas, cajeros, ventas, cortes de caja y configuración. Esto no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-semibold text-foreground">Tu contraseña</label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 h-12 rounded-2xl bg-ink-800 border-white/10" data-testid="delete-account-password" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Escribe <span className="font-mono text-destructive">{CONFIRM_WORD}</span> para confirmar</label>
              <Input value={word} onChange={(e) => setWord(e.target.value)} className="mt-1 h-12 rounded-2xl bg-ink-800 border-white/10" data-testid="delete-account-confirm" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={close} className="flex-1 h-12 rounded-2xl border-white/10" data-testid="delete-account-cancel">Cancelar</Button>
              <Button onClick={submit} disabled={!ready || busy} className="flex-1 h-12 rounded-2xl bg-destructive hover:bg-destructive/90 text-white font-bold" data-testid="delete-account-submit">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Borrar para siempre'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

const lastSeenText = (v) => {
  if (!v) return '—';
  const str = String(v);
  const mins = Math.max(0, Math.floor((Date.now() - new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(str) ? str : `${str}Z`).getTime()) / 60000));
  if (mins < 2) return 'Conectado ahora';
  if (mins < 60) return `Hace ${mins} min`;
  if (mins < 1440) return `Hace ${Math.floor(mins / 60)} h`;
  return `Hace ${Math.floor(mins / 1440)} días`;
};

// iPads linked to the account (max per account), with disconnect
function DevicesCard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [removing, setRemoving] = useState(null);
  const myId = getDeviceId();
  const load = () => devicesApi.list().then(setData).catch(() => {});
  useEffect(() => { load(); }, []);

  const remove = async (d) => {
    const mine = d.id === myId;
    if (!window.confirm(mine ? `¿Desconectar ${thisDevice().toUpperCase()}? Se cerrará la sesión aquí.` : `¿Desconectar "${deviceTitle(d)}"? Ese dispositivo cerrará sesión.`)) return;
    setRemoving(d.id);
    try { await devicesApi.remove(d.id); toast.success('Dispositivo desconectado'); load(); }
    catch { toast.error('No se pudo desconectar'); }
    finally { setRemoving(null); }
  };

  return (
    <div className="glass rounded-3xl p-5" data-testid="devices-card">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="font-heading text-lg font-bold text-foreground">Mis dispositivos</h3>
          <p className="text-sm text-foreground/50">iPad, iPhone o computadora: cada uno tiene su uso (Caja, Cocina o Pantalla del cliente).</p>
        </div>
        {data && (
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-primary-500/10 border border-primary-500/30 text-primary-500 flex-shrink-0" data-testid="devices-count">
            {data.devices.length}/{data.max}
          </span>
        )}
      </div>
      <div className="space-y-2">
        {(data?.devices || []).map(d => (
          <div key={d.id} className="flex items-center gap-3 rounded-2xl bg-white/5 border border-white/10 px-3 py-2.5" data-testid={`device-row-${d.id}`}>
            <DeviceIcon type={d.device_type} className="h-5 w-5 text-foreground/50 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-foreground truncate">
                {deviceTitle(d)}
                {d.id === myId && <span className="ml-2 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-success/15 text-success border border-success/30">{thisDevice().replace(/^e/, 'E')}</span>}
              </p>
              <p className="text-[11px] text-foreground/50"><span className="capitalize">{deviceTypeLabel(d.device_type)}</span> · {roleLabel(d.role)} · {lastSeenText(d.last_seen)}</p>
            </div>
            <Button size="sm" variant="outline" disabled={removing === d.id} onClick={() => remove(d)} className="rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10" data-testid={`device-remove-${d.id}`}>
              {removing === d.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Desconectar'}
            </Button>
          </div>
        ))}
      </div>
      <Button variant="outline" onClick={() => navigate('/device-setup')} className="mt-4 h-11 rounded-2xl border-white/10" data-testid="change-this-device-role">
        Cambiar uso de {thisDevice()}
      </Button>
    </div>
  );
}
