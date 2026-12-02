import React, { useState, useEffect } from 'react';
import { ordersApi, businessApi } from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { onRealtime } from '@/utils/useRealtime';
import { Input } from '@/components/ui/input';
import { Loader2, Receipt as ReceiptIcon, Banknote, CreditCard, ArrowRightLeft, User, Calendar, Printer, Download } from 'lucide-react';
import { toast } from 'sonner';
import ReceiptComp, { printOrder } from '@/components/Receipt';
import { downloadCsv } from '@/utils/csv';

const formatMoney = (n) => `$${Number(n || 0).toFixed(2)}`;
const today = () => new Date().toISOString().slice(0, 10);

const PM_ICONS = { cash: Banknote, card: CreditCard, transfer: ArrowRightLeft };
const PM_LABELS = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' };

const OrdersPage = () => {
  const { restaurant } = useAuth();
  const [date, setDate] = useState(today());
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [business, setBusiness] = useState(null);
  const [printing, setPrinting] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [list, b] = await Promise.all([ordersApi.list({ date_filter: date }), businessApi.get()]);
      setOrders(list);
      setBusiness(b);
    } catch { toast.error('Error al cargar órdenes'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [date]);

  // Realtime: refresh on new orders for today
  useEffect(() => {
    const off = onRealtime('order.created', () => { if (date === today()) load(); });
    return off;
  }, [date]);

  const handlePrint = (order) => {
    setPrinting(order);
    setTimeout(() => printOrder(), 50);
  };

  const exportCsv = () => {
    if (orders.length === 0) { toast.error('Sin órdenes para exportar'); return; }
    const rows = orders.map(o => ({
      folio: o.id?.slice(0, 8).toUpperCase(),
      fecha: new Date(o.created_at).toLocaleString('es-MX'),
      cliente: o.customer_name,
      cajero: o.cashier_name || '',
      items: o.items?.map(it => `${it.quantity}x ${it.product_name}`).join(' | '),
      subtotal: (o.subtotal ?? (o.total - (o.tip || 0)))?.toFixed(2),
      impuesto: (o.tax || 0).toFixed(2),
      propina: (o.tip || 0).toFixed(2),
      total: o.total?.toFixed(2),
      metodo_pago: PM_LABELS[o.payment_method] || o.payment_method,
      recibido: o.amount_received?.toFixed(2) || '',
      cambio: o.change?.toFixed(2) || '',
    }));
    downloadCsv(`ordenes_${date}.csv`, rows);
    toast.success('CSV descargado');
  };

  const total = orders.reduce((s, o) => s + (o.total || 0), 0);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-32 md:pb-6" data-testid="orders-page">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
          <div>
            <p className="text-xs font-semibold tracking-wider text-foreground/50 uppercase">Historial</p>
            <h1 className="font-heading text-3xl font-bold text-foreground">Órdenes</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={exportCsv}
              className="h-11 px-4 rounded-2xl bg-amber/15 border border-amber/30 text-amber hover:bg-amber/25 inline-flex items-center gap-2 font-bold text-sm"
              data-testid="export-orders-csv-btn"
              title="Exportar CSV"
            >
              <Download className="h-4 w-4" /> CSV
            </button>
            <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-2xl px-4 py-2">
              <Calendar className="h-4 w-4 text-foreground/50" />
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="border-0 bg-transparent h-9 p-0 focus-visible:ring-0 w-36 text-foreground"
                data-testid="orders-date-filter"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
          <Stat label="Órdenes" value={orders.length} accent="primary" testId="stat-orders-count" />
          <Stat label="Ventas totales" value={formatMoney(total)} accent="success" testId="stat-orders-total" />
          <Stat label="Promedio" value={orders.length > 0 ? formatMoney(total / orders.length) : '$0.00'} accent="accent" testId="stat-orders-avg" />
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64"><Loader2 className="h-8 w-8 animate-spin text-primary-500" /></div>
        ) : orders.length === 0 ? (
          <div className="glass rounded-3xl p-12 text-center" data-testid="orders-empty">
            <ReceiptIcon className="h-12 w-12 text-foreground/30 mx-auto mb-3" />
            <h3 className="font-heading text-xl font-bold text-foreground">Sin órdenes este día</h3>
            <p className="text-foreground/50">Las ventas aparecerán aquí</p>
          </div>
        ) : (
          <div className="glass rounded-3xl overflow-hidden divide-y divide-white/5">
            {orders.map((o, i) => {
              const Icon = PM_ICONS[o.payment_method] || Banknote;
              return (
                <div
                  key={o.id}
                  className="w-full p-4 flex items-center gap-3 text-left hover:bg-ink-800/60 border-b border-white/5 transition-colors"
                  data-testid={`order-${i}`}
                >
                  <button
                    onClick={() => setSelected(selected === o.id ? null : o.id)}
                    className="flex-1 flex items-center gap-4 text-left min-w-0"
                  >
                    <div className="h-12 w-12 rounded-2xl bg-primary-500/10 text-primary-500 border border-primary-500/20 flex items-center justify-center flex-shrink-0">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-foreground truncate">{o.customer_name}</p>
                        <span className="font-heading font-bold text-foreground text-lg">{formatMoney(o.total)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-foreground/50 mt-0.5 flex-wrap">
                        <span>{PM_LABELS[o.payment_method]}</span>
                        <span>•</span>
                        <span>{o.items?.length || 0} item(s)</span>
                        {o.cashier_name && <><span>•</span><span className="flex items-center gap-1"><User className="h-3 w-3" />{o.cashier_name}</span></>}
                        <span>•</span>
                        <span>{new Date(o.created_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      {selected === o.id && (
                        <div className="mt-3 space-y-1.5 animate-fade-in">
                          {o.items?.map((it, idx) => (
                            <div key={idx} className="flex justify-between text-sm bg-ink-800/60 border border-white/5 rounded-xl p-2">
                              <span>
                                <span className="font-semibold">{it.quantity}x</span> {it.product_name}
                                {it.selected_options?.length > 0 && <span className="text-primary-500 ml-1">({it.selected_options.join(', ')})</span>}
                              </span>
                              <span className="font-semibold">{formatMoney(it.subtotal)}</span>
                            </div>
                          ))}
                          {o.payment_method === 'cash' && o.amount_received != null && (
                            <div className="flex justify-between text-sm pt-1">
                              <span className="text-foreground/50">Recibido / Cambio</span>
                              <span>{formatMoney(o.amount_received)} / <span className="text-success font-semibold">{formatMoney(o.change)}</span></span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); handlePrint(o); }}
                    className="h-10 w-10 rounded-2xl bg-amber/15 border border-amber/30 text-amber hover:bg-amber/25 flex items-center justify-center flex-shrink-0"
                    title="Imprimir ticket"
                    data-testid={`print-order-${i}`}
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {printing && <ReceiptComp order={printing} business={business} restaurant={restaurant} />}
    </div>
  );
};

const Stat = ({ label, value, accent = 'primary', testId }) => {
  const colors = {
    primary: 'text-primary-500',
    success: 'text-success',
    accent: 'text-accent-500',
  };
  return (
    <div className="glass rounded-3xl p-4" data-testid={testId}>
      <p className="text-xs font-semibold tracking-wider text-foreground/50 uppercase">{label}</p>
      <p className={`font-heading font-bold text-2xl mt-1 ${colors[accent]}`}>{value}</p>
    </div>
  );
};

export default OrdersPage;
