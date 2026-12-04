import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { computeTax } from '@/utils/tax';
import { detectDeviceType } from '@/utils/device';
import { getPosCache, loadPosData } from '@/utils/posCache';
import { productsApi, ordersApi, businessApi, tablesApi } from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Plus, Minus, Search, ShoppingBag, Utensils, Coffee, Banknote, CreditCard, ArrowRightLeft, Loader2, X, Check, Receipt as ReceiptIcon, Sparkles, Printer, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import AnimatedNumber from '@/components/AnimatedNumber';
import CashierGate from '@/components/CashierGate';
import Receipt, { printOrder } from '@/components/Receipt';
import { playCheckout, playError, playTap } from '@/utils/sound';
import { enqueueOrder } from '@/utils/offlineQueue';
import { onRealtime, sendRealtime } from '@/utils/useRealtime';
import { formatMoney, currencySymbol } from '@/utils/currency';


const TaxLine = ({ info, className = 'text-xs', testId = 'checkout-tax' }) => {
  if (info.mode === 'none' || !info.tax) return null;
  const included = info.mode === 'included';
  return (
    <div className={`flex items-center justify-between ${className} ${included ? 'text-foreground/50' : 'text-amber'}`} data-testid={`${testId}-line`}>
      <span className="font-bold">{included ? `${info.label} ${info.rate}% (incl.)` : `+ ${info.label} ${info.rate}%`}</span>
      <span className="font-mono font-bold" data-testid={testId}>{formatMoney(info.tax)}</span>
    </div>
  );
};

const TicketSaveStatus = ({ state }) => {
  const { t } = useTranslation();
  if (state === 'idle') return null;
  const cls = state === 'error' ? 'text-destructive' : state === 'saving' ? 'text-foreground/50' : 'text-success';
  return (
    <p className={`mt-1 text-[11px] font-semibold flex items-center gap-1 ${cls}`} data-testid="pos-ticket-save-status" data-state={state}>
      {state === 'saving' && <Loader2 className="h-3 w-3 animate-spin" />}
      {state === 'saved' && <Check className="h-3 w-3" />}
      {t(`pos.ticket_${state}`)}
    </p>
  );
};

const POSPage = () => {
  return (
    <CashierGate>
      <POSContent />
    </CashierGate>
  );
};

const POSContent = () => {
  const { t } = useTranslation();
  const { restaurant, cashier } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const tableIdParam = searchParams.get('table');
  const checkoutParam = searchParams.get('checkout') === '1';
  const [activeTable, setActiveTable] = useState(null);
  const [products, setProducts] = useState(() => getPosCache()?.products || []);
  const [business, setBusiness] = useState(() => getPosCache()?.business || null);
  const [loading, setLoading] = useState(() => !getPosCache());
  const [activeCategory, setActiveCategory] = useState('comida');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showOptionsFor, setShowOptionsFor] = useState(null);
  const [tempOptions, setTempOptions] = useState([]);
  const [customer, setCustomer] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amountReceived, setAmountReceived] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [lastOrder, setLastOrder] = useState(null);
  const [lastSaleHidden, setLastSaleHidden] = useState(false);
  // Auto-print opens the iOS print sheet (slow) — off by default on phones
  const [autoPrint, setAutoPrint] = useState(() => {
    const saved = localStorage.getItem('auto_print_v2');
    return saved !== null ? saved === 'true' : !['iphone', 'phone'].includes(detectDeviceType());
  });
  // Tip handling — percent-driven by default, custom $ allowed
  const [tipMode, setTipMode] = useState('percent'); // 'percent' | 'custom'
  const [tipPercent, setTipPercent] = useState(0);
  const [tipCustom, setTipCustom] = useState('');
  const [ticketSave, setTicketSave] = useState('idle'); // idle | saving | saved | error
  const pendingTicketRef = useRef(null);
  const ticketChainRef = useRef(Promise.resolve());
  const skipTicketSaveRef = useRef(false);

  // Push the latest table cart to the backend (serialized; also sends new items to the kitchen)
  const flushTicket = useCallback(() => {
    ticketChainRef.current = ticketChainRef.current.then(() => {
      const pending = pendingTicketRef.current;
      if (!pending) return;
      pendingTicketRef.current = null;
      return tablesApi.updateTicket(pending.tableId, pending.payload)
        .then(() => setTicketSave(s => (pendingTicketRef.current ? s : 'saved')))
        .catch((e) => {
          if (e.response?.status === 409) {
            setTicketSave('idle');
            toast.error(t('pos.table_closed'), { id: 'table-closed' });
            return;
          }
          if (!pendingTicketRef.current) pendingTicketRef.current = pending;
          setTicketSave('error');
        });
    });
    return ticketChainRef.current;
  }, [t]);

  // Never lose a table ticket: flush when leaving the POS or when the iPad goes to background
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flushTicket(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); flushTicket(); };
  }, [flushTicket]);

  const loadProducts = async () => {
    try {
      const { products: p, business: b } = await loadPosData();
      setProducts(p);
      setBusiness(b);
    } catch { if (!getPosCache()) toast.error(t('common.error')); }
    finally { setLoading(false); }
  };
  useEffect(() => { loadProducts(); }, []);

  // Load table context when navigated with ?table=<id>
  useEffect(() => {
    if (!tableIdParam) { setActiveTable(null); return; }
    let cancelled = false;
    tablesApi.list().then((rows) => {
      if (cancelled) return;
      const tbl = rows.find(r => r.id === tableIdParam);
      if (tbl) {
        setActiveTable(tbl);
        // Hydrate cart from existing open_ticket so the cashier can continue/add/charge
        const ticket = tbl.open_ticket;
        if (ticket && Array.isArray(ticket.items) && ticket.items.length > 0) {
          const hydrated = ticket.items.map((it, idx) => ({
            id: `${it.product_id || 'legacy'}-${idx}-${Date.now()}`,
            product: {
              id: it.product_id || `legacy-${idx}`,
              name: it.product_name,
              price: it.product_price ?? (it.subtotal / Math.max(1, it.quantity)),
              image: it.image || null,
              options: [],
            },
            quantity: it.quantity,
            selected_options: it.selected_options || [],
            subtotal: it.subtotal,
          }));
          skipTicketSaveRef.current = true;
          setCart(hydrated);
          setTicketSave('saved');
          toast.info(t('pos.ticket_loaded', { count: ticket.item_count, total: formatMoney(ticket.subtotal) }), { id: `hydrate-${tbl.id}` });
          if (checkoutParam) {
            setShowCheckout(true);
            setSearchParams({ table: tbl.id }, { replace: true });
          }
        } else {
          setCart([]);
          setTicketSave('idle');
        }
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [tableIdParam]); // eslint-disable-line react-hooks/exhaustive-deps

  // Realtime: pull fresh products when another iPad edits them
  useEffect(() => {
    const offs = [
      onRealtime('product.created', loadProducts),
      onRealtime('product.updated', loadProducts),
      onRealtime('product.deleted', loadProducts),
    ];
    return () => offs.forEach(fn => fn && fn());
  }, []);

  useEffect(() => { localStorage.setItem('auto_print_v2', String(autoPrint)); }, [autoPrint]);

  // Initialize default tip % when checkout opens (cashier > global)
  useEffect(() => {
    if (showCheckout) {
      const cashierPct = cashier?.default_tip_percent;
      const globalPct = business?.default_tip_percent;
      const pct = (cashierPct != null ? cashierPct : globalPct) || 0;
      setTipMode('percent');
      setTipPercent(Number(pct) || 0);
      setTipCustom('');
      if (activeTable?.number && !customer.trim()) setCustomer(`${t('tables.table')} ${activeTable.number}`);
    }
  }, [showCheckout, cashier, business]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => products.filter(p => {
    const catMatch = p.category === activeCategory;
    const sMatch = !search || p.name.toLowerCase().includes(search.toLowerCase());
    return catMatch && sMatch;
  }), [products, activeCategory, search]);

  const subtotal = useMemo(() => cart.reduce((sum, it) => sum + it.subtotal, 0), [cart]);
  const tip = useMemo(() => {
    if (tipMode === 'percent') return Math.round(subtotal * (Number(tipPercent) || 0)) / 100;
    return Math.max(0, parseFloat(tipCustom) || 0);
  }, [tipMode, tipPercent, tipCustom, subtotal]);
  const taxInfo = useMemo(() => computeTax(subtotal, business), [subtotal, business]);
  const total = useMemo(() => Math.round((subtotal + taxInfo.extra + tip) * 100) / 100, [subtotal, taxInfo, tip]);
  const change = useMemo(() => Math.max(0, (parseFloat(amountReceived) || 0) - total), [amountReceived, total]);

  // Broadcast cart preview to the customer display screen(s) in real-time
  useEffect(() => {
    const cashReceived = paymentMethod === 'cash' ? (parseFloat(amountReceived) || 0) : 0;
    const changeDue = paymentMethod === 'cash' ? Math.max(0, cashReceived - total) : 0;
    const preview = {
      customer: customer || '',
      items: cart.map(it => ({
        product_name: it.product.name,
        product_price: it.product.price,
        quantity: it.quantity,
        subtotal: it.subtotal,
        selected_options: (it.selected_options || []).map(o => o.name || o),
        image: it.product.image || null,
      })),
      subtotal,
      tip,
      tax: taxInfo.tax,
      tax_mode: taxInfo.mode,
      tax_rate: taxInfo.rate,
      tax_label: taxInfo.label,
      total,
      payment_method: paymentMethod,
      cashier_name: cashier?.name || null,
      is_checkout_open: showCheckout,
      amount_received: cashReceived,
      change: changeDue,
    };
    // Send after tiny debounce — but only when NOT working on a table
    // (table orders shouldn't be mirrored on the customer display, only walk-in/counter sales do)
    const cartTimer = !activeTable?.id ? setTimeout(() => {
      sendRealtime({ type: 'cart.update', data: preview });
    }, 120) : null;

    return () => { if (cartTimer) clearTimeout(cartTimer); };
  }, [cart, subtotal, tip, taxInfo, total, customer, paymentMethod, amountReceived, cashier, showCheckout, activeTable]);

  // Persist the open table ticket (eat first, pay later) — debounced, flushed on exit
  useEffect(() => {
    if (!activeTable?.id) return;
    if (skipTicketSaveRef.current) { skipTicketSaveRef.current = false; return; }
    pendingTicketRef.current = {
      tableId: activeTable.id,
      payload: {
        items: cart.map(it => ({
          product_id: it.product.id,
          product_name: it.product.name,
          product_price: it.product.price,
          quantity: it.quantity,
          subtotal: it.subtotal,
          selected_options: it.selected_options || [],
          image: it.product.image || null,
        })),
        subtotal,
        item_count: cart.reduce((s, it) => s + it.quantity, 0),
      },
    };
    setTicketSave('saving');
    const timer = setTimeout(flushTicket, 400);
    return () => clearTimeout(timer);
  }, [cart, subtotal, activeTable?.id, flushTicket]);

  // When entering table mode mid-session, clear whatever the customer display is showing
  useEffect(() => {
    if (activeTable?.id) {
      sendRealtime({ type: 'cart.clear', data: {} });
    }
  }, [activeTable?.id]);

  const addToCart = (product, opts = []) => {
    setCart(prev => {
      const key = product.id + '|' + opts.join('|');
      const idx = prev.findIndex(it => (it.product.id + '|' + (it.selected_options || []).join('|')) === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1, subtotal: (next[idx].quantity + 1) * product.price };
        return next;
      }
      return [...prev, { product, quantity: 1, selected_options: opts, subtotal: product.price }];
    });
  };

  const handleProductClick = (product) => {
    if (product.custom_options?.length > 0) { setShowOptionsFor(product); setTempOptions([]); }
    else addToCart(product);
  };
  const confirmOptions = () => { addToCart(showOptionsFor, tempOptions); setShowOptionsFor(null); setTempOptions([]); };

  const updateQty = (idx, delta) => {
    setCart(prev => {
      const next = [...prev];
      const newQty = next[idx].quantity + delta;
      if (newQty <= 0) return prev.filter((_, i) => i !== idx);
      next[idx] = { ...next[idx], quantity: newQty, subtotal: newQty * next[idx].product.price };
      return next;
    });
  };
  const removeItem = (idx) => setCart(prev => prev.filter((_, i) => i !== idx));
  const clearCart = () => setCart([]);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (!customer.trim()) { toast.error(t('checkout.customer_name')); return; }
    if (paymentMethod === 'cash') {
      if ((parseFloat(amountReceived) || 0) < total) { toast.error(t('checkout.amount_received')); return; }
    }
    setSubmitting(true);
    if (activeTable?.id) await flushTicket();
    const orderPayload = {
      customer_name: customer.trim(),
      items: cart.map(it => ({
        product_id: it.product.id,
        product_name: it.product.name,
        product_price: it.product.price,
        quantity: it.quantity,
        selected_options: it.selected_options || [],
        subtotal: it.subtotal,
      })),
      subtotal,
      tip,
      tax: taxInfo.tax,
      tax_rate: taxInfo.rate,
      tax_mode: taxInfo.mode,
      tax_label: taxInfo.label,
      total,
      payment_method: paymentMethod,
      amount_received: paymentMethod === 'cash' ? parseFloat(amountReceived) : null,
      change: paymentMethod === 'cash' ? change : null,
      cashier_id: cashier?.id || null,
      cashier_name: cashier?.name || null,
      table_id: activeTable?.id || null,
      table_number: activeTable?.number || null,
    };

    // Optimistic checkout: the screen resets instantly, the sale is saved in the background
    const snapshot = { cart, customer, amountReceived, table: activeTable };
    const draftOrder = { ...orderPayload, id: `local-${Date.now()}`, created_at: new Date().toISOString() };
    toast.success(t('checkout.sale_registered', { total: formatMoney(total) }));
    playCheckout();
    setLastOrder(draftOrder);
    setLastSaleHidden(false);
    sendRealtime({ type: 'order.created', data: {
      id: draftOrder.id,
      customer_name: draftOrder.customer_name,
      subtotal: draftOrder.subtotal,
      tip: draftOrder.tip,
      tax: draftOrder.tax,
      tax_mode: draftOrder.tax_mode,
      tax_label: draftOrder.tax_label,
      total: draftOrder.total,
      payment_method: draftOrder.payment_method,
      amount_received: draftOrder.amount_received,
      change: draftOrder.change,
      cashier_name: draftOrder.cashier_name,
    }});
    setCart([]); setCustomer(''); setAmountReceived(''); setShowCheckout(false); setShowCart(false);
    setSubmitting(false);
    setTimeout(() => { document.body.style.pointerEvents = ''; }, 250);
    // let the modal close and the screen repaint before the OS print sheet appears
    if (autoPrint) printOrder(450);
    if (snapshot.table?.id) setActiveTable(null);

    const queueOffline = async () => {
      await enqueueOrder(orderPayload, localStorage.getItem('token'));
      window.dispatchEvent(new Event('pos-queue-updated'));
      toast.info(t('checkout.sale_offline', { total: formatMoney(total) }), { id: `queued-${draftOrder.id}` });
    };

    try {
      if (!navigator.onLine) { await queueOffline(); return; }
      const order = await ordersApi.create(orderPayload);
      setLastOrder(prev => (prev?.id === draftOrder.id ? order : prev));
      if (snapshot.table?.id) {
        tablesApi.close(snapshot.table.id).catch(() => {});
        setTimeout(() => navigate('/tables'), 600);
      }
    } catch (e) {
      if (!e.response) {
        try { await queueOffline(); } catch { toast.error('No se pudo registrar ni encolar la venta'); }
      } else {
        // Server rejected the sale → put the cart back so nothing is lost
        toast.error(e.response?.data?.detail || 'Error al registrar la venta — revisa y cobra de nuevo');
        setCart(snapshot.cart); setCustomer(snapshot.customer); setAmountReceived(snapshot.amountReceived);
        if (snapshot.table) setActiveTable(snapshot.table);
      }
    }
  };

  const handleManualPrint = () => {
    if (!lastOrder) { toast.error('No hay venta reciente para imprimir'); return; }
    printOrder();
  };

  const categories = [
    { id: 'comida', label: t('pos.food'), icon: Utensils },
    { id: 'bebida', label: t('pos.drink'), icon: Coffee },
  ];
  const itemCount = cart.reduce((s, it) => s + it.quantity, 0);

  const LOGO_SIZE_MAP = { sm: 48, md: 72, lg: 100, xl: 140 };
  const logoSize = LOGO_SIZE_MAP[business?.logo_size || 'md'];

  return (
    <div className="flex-1 flex h-full overflow-hidden" data-testid="pos-page">
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 pt-4 pb-3 glass-strong border-b border-white/5 relative z-10">
          {/* Centered logo + restaurant name */}
          {business?.logo && (
            <div className="flex flex-col items-center mb-3" data-testid="pos-header-logo">
              <div
                className="relative rounded-2xl overflow-hidden border border-primary-500/30 shadow-neon-cyan bg-ink-900"
                style={{ width: logoSize, height: logoSize }}
              >
                <img src={business.logo} alt="" className="w-full h-full object-contain" />
              </div>
            </div>
          )}
          {activeTable && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center justify-between gap-3 mb-3 p-3 rounded-2xl bg-amber/10 border border-amber/30"
              data-testid="pos-active-table-banner"
            >
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-amber/20 border border-amber/40 text-amber flex items-center justify-center">
                  <UtensilsCrossed className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-amber">{t('pos.active_table')}</p>
                  <p className="font-heading text-lg font-black text-foreground leading-none">{t('tables.table')} {activeTable.number} · {activeTable.capacity} {t('tables.people')}{activeTable.waiter_name ? ` · ${t('tables.waiter')}: ${activeTable.waiter_name}` : ''}</p>
                  <TicketSaveStatus state={ticketSave} />
                </div>
              </div>
              <button
                onClick={async () => { await flushTicket(); setActiveTable(null); navigate('/tables'); }}
                className="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-foreground/70 flex items-center gap-1"
                data-testid="pos-leave-table-button"
                title="Volver a la Sala (mantiene el ticket guardado en la mesa)"
              >
                <X className="h-3.5 w-3.5" /> {t('pos.exit')}
              </button>
            </motion.div>
          )}
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-widest uppercase text-foreground/40">{t('pos.title')}</p>
              <h1 className="font-heading text-2xl font-black text-gradient truncate" data-testid="pos-restaurant-name">
                {business?.name || restaurant?.restaurant_name}
              </h1>
            </div>
            <div className="relative w-full max-w-xs flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground/40" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('common.search')}
                  className="pl-11 h-11 rounded-full bg-ink-800/60 border border-white/5 focus:border-primary-500 text-foreground placeholder:text-foreground/30"
                  data-testid="pos-search-input"
                />
              </div>
            </div>
          </div>

          {/* Categories */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 snap-x-mandatory">
            {categories.map(c => {
              const Icon = c.icon;
              const isActive = activeCategory === c.id;
              return (
                <motion.button
                  key={c.id}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setActiveCategory(c.id)}
                  data-testid={`pos-category-${c.id}`}
                  className={`relative flex items-center gap-2 px-5 py-2 rounded-full text-sm font-bold whitespace-nowrap snap-start transition-colors ${
                    isActive ? 'text-ink-950' : 'text-foreground/60 bg-white/5 border border-white/5 hover:bg-white/10'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="active-cat-pill"
                      className="absolute inset-0 rounded-full bg-primary-500 shadow-neon-cyan"
                      transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                    />
                  )}
                  <Icon className="relative h-4 w-4" strokeWidth={2.2} />
                  <span className="relative">{c.label}</span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Products grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-32 lg:pb-6">
          {lastOrder && !lastSaleHidden && (
            <LastSaleBar order={lastOrder} onPrint={handleManualPrint} onClose={() => setLastSaleHidden(true)} />
          )}
          {loading ? (
            <SkeletonGrid />
          ) : filtered.length === 0 ? (
            <EmptyState empty={products.length === 0} />
          ) : (
            <motion.div
              initial="hidden"
              animate="show"
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4"
            >
              {filtered.map((p) => (
                <ProductCard key={p.id} product={p} onClick={() => handleProductClick(p)} />
              ))}
            </motion.div>
          )}
        </div>
      </div>

      {/* Cart Sidebar (desktop) */}
      <aside className="hidden lg:flex flex-col w-96 glass-strong border-l border-white/5 relative z-10">
        <CartContent cart={cart} updateQty={updateQty} removeItem={removeItem} clearCart={clearCart} total={total} taxInfo={taxInfo} onCheckout={() => setShowCheckout(true)} cashier={cashier} />
      </aside>

      {/* Mobile cart bar */}
      <AnimatePresence>
        {cart.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="lg:hidden fixed bottom-[80px] left-0 right-0 px-4 z-30 safe-bottom"
          >
            <button
              onClick={() => setShowCart(true)}
              className="w-full h-16 rounded-2xl bg-primary-500 text-ink-950 flex items-center justify-between px-5 shadow-neon-cyan ios-press"
              data-testid="mobile-cart-trigger"
            >
              <span className="flex items-center gap-3 font-bold">
                <span className="bg-ink-950 text-primary-500 rounded-full h-8 w-8 flex items-center justify-center text-sm font-black">{itemCount}</span>
                Ver {t('pos.cart').toLowerCase()}
              </span>
              <span className="font-heading font-black text-xl"><AnimatedNumber value={total} format={(v) => formatMoney(v)} /></span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile cart drawer */}
      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="lg:hidden p-0 max-w-full h-[85vh] rounded-t-3xl rounded-b-none top-auto bottom-0 translate-y-0 bg-ink-900 border-white/5" data-testid="mobile-cart-drawer">
          <DialogHeader className="sr-only">
            <DialogTitle>{t('pos.cart')}</DialogTitle>
            <DialogDescription>{t('pos.current_order')}</DialogDescription>
          </DialogHeader>
          <CartContent cart={cart} updateQty={updateQty} removeItem={removeItem} clearCart={clearCart} total={total} taxInfo={taxInfo} onCheckout={() => { setShowCart(false); setTimeout(() => { document.body.style.pointerEvents = ''; setShowCheckout(true); }, 220); }} cashier={cashier} />
        </DialogContent>
      </Dialog>

      {/* Options modal */}
      <Dialog open={!!showOptionsFor} onOpenChange={(v) => !v && setShowOptionsFor(null)}>
        <DialogContent onOpenAutoFocus={(e) => e.preventDefault()} className="rounded-3xl max-w-md max-h-[92dvh] overflow-y-auto bg-ink-900 border-white/5" data-testid="product-options-modal">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl">{showOptionsFor?.name}</DialogTitle>
            <DialogDescription className="text-foreground/50 text-sm">{t('pos.select_options')}</DialogDescription>
          </DialogHeader>
          {(showOptionsFor?.custom_options?.length || 0) > 0 && (
            <div className="flex items-center gap-2 mt-1 mb-1">
              <button
                type="button"
                onClick={() => {
                  // "Con todo" — marca todas las opciones EXCEPTO las negativas ("sin X", "no X")
                  const isNegative = (o) => /^(sin|no|without)\s+/i.test((o || '').trim());
                  setTempOptions((showOptionsFor.custom_options || []).filter(o => !isNegative(o)));
                }}
                className={`flex-1 h-10 rounded-xl border font-bold text-xs uppercase tracking-wider transition-colors bg-success/10 border-success/40 text-success hover:bg-success/20`}
                data-testid="options-select-all"
              >
                ✓ {t('pos.with_everything')}
              </button>
              <button
                type="button"
                onClick={() => setTempOptions([])}
                className="flex-1 h-10 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-foreground/70 font-bold text-xs uppercase tracking-wider transition-colors"
                data-testid="options-clear-all"
              >
                {t('pos.none')}
              </button>
            </div>
          )}
          <div className="space-y-2 my-2 max-h-72 overflow-y-auto">
            {showOptionsFor?.custom_options?.map(opt => {
              const checked = tempOptions.includes(opt);
              return (
                <motion.button
                  key={opt}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setTempOptions(prev => checked ? prev.filter(o => o !== opt) : [...prev, opt])}
                  className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-colors ${
                    checked ? 'border-primary-500 bg-primary-500/10 text-primary-500 shadow-neon-cyan' : 'border-white/10 bg-white/5 text-foreground hover:bg-white/10'
                  }`}
                  data-testid={`option-${opt}`}
                >
                  <span className="font-medium">{opt}</span>
                  {checked && <Check className="h-5 w-5" />}
                </motion.button>
              );
            })}
          </div>
          <DialogFooter className="flex-row gap-2 sm:gap-2">
            <Button variant="outline" className="flex-1 h-12 rounded-2xl bg-white/5 border-white/10 hover:bg-white/10" onClick={() => setShowOptionsFor(null)}>{t('common.cancel')}</Button>
            <Button className="flex-1 h-12 rounded-2xl bg-primary-500 hover:bg-primary-400 text-ink-950 font-bold shadow-neon-cyan" onClick={confirmOptions} data-testid="confirm-options-button">{t('pos.options_add')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Checkout modal */}
      <Dialog open={showCheckout} onOpenChange={(v) => { setShowCheckout(v); if (!v) setTimeout(() => { document.body.style.pointerEvents = ''; }, 250); }}>
        <DialogContent onOpenAutoFocus={(e) => e.preventDefault()} className="rounded-3xl max-w-md max-h-[92dvh] overflow-y-auto bg-ink-900 border-white/5" data-testid="checkout-modal">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl">{t('checkout.title')} {t('pos.title').toLowerCase()}</DialogTitle>
            <DialogDescription className="text-foreground/50 text-sm">
              {t('common.total')}: <span className="font-mono font-bold text-primary-500 text-glow-cyan">{formatMoney(total)}</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 my-2">
            <div className="space-y-2">
              <label className="text-xs font-bold tracking-widest uppercase text-foreground/60">{t('checkout.customer_name').split(' ')[0]}</label>
              <Input
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder={t('checkout.customer_name')}
                className="h-12 rounded-2xl bg-ink-800 border-white/10 focus:border-primary-500"
                data-testid="checkout-customer-input"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold tracking-widest uppercase text-foreground/60">{t('checkout.payment_method')}</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'cash', label: t('checkout.cash'), icon: Banknote },
                  { id: 'card', label: t('checkout.card'), icon: CreditCard },
                  { id: 'transfer', label: t('checkout.transfer'), icon: ArrowRightLeft },
                ].map(pm => {
                  const Icon = pm.icon;
                  const active = paymentMethod === pm.id;
                  return (
                    <motion.button
                      key={pm.id}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setPaymentMethod(pm.id)}
                      data-testid={`payment-${pm.id}`}
                      className={`relative flex flex-col items-center gap-1 p-3 rounded-2xl border transition-colors ${
                        active ? 'border-primary-500 bg-primary-500/10 text-primary-500 shadow-neon-cyan' : 'border-white/10 bg-white/5 text-foreground hover:bg-white/10'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span className="text-xs font-bold">{pm.label}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
            {/* Tip selector */}
            <div className="space-y-2" data-testid="checkout-tip-section">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold tracking-widest uppercase text-foreground/60">{t('common.tip')}</label>
                <div className="flex items-center gap-1 bg-ink-800/60 border border-white/10 rounded-xl p-0.5">
                  <button
                    type="button"
                    onClick={() => setTipMode('percent')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${tipMode === 'percent' ? 'bg-success text-ink-950' : 'text-foreground/60'}`}
                    data-testid="tip-mode-percent"
                  >%</button>
                  <button
                    type="button"
                    onClick={() => setTipMode('custom')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${tipMode === 'custom' ? 'bg-success text-ink-950' : 'text-foreground/60'}`}
                    data-testid="tip-mode-custom"
                  >{currencySymbol()}</button>
                </div>
              </div>
              {tipMode === 'percent' ? (
                <div className="grid grid-cols-5 gap-2">
                  {[0, 10, 15, 20].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setTipPercent(p)}
                      className={`h-11 rounded-xl border text-sm font-bold transition-colors ${tipPercent === p ? 'border-success bg-success/15 text-success' : 'border-white/10 bg-white/5 text-foreground hover:bg-white/10'}`}
                      data-testid={`tip-percent-${p}`}
                    >{p}%</button>
                  ))}
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={tipPercent}
                    onChange={(e) => setTipPercent(Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)))}
                    className="h-11 rounded-xl bg-ink-800 border-white/10 text-center font-bold"
                    data-testid="tip-percent-input"
                  />
                </div>
              ) : (
                <Input
                  type="number"
                  step="0.01"
                  value={tipCustom}
                  onChange={(e) => setTipCustom(e.target.value)}
                  placeholder="0.00"
                  className="h-12 rounded-2xl bg-ink-800 border-white/10 focus:border-success text-foreground text-lg font-mono font-bold text-center"
                  data-testid="tip-custom-input"
                />
              )}
              <div className="flex items-center justify-between text-xs text-foreground/60 pt-1" data-testid="checkout-totals-breakdown">
                <span>{t('common.subtotal')}</span>
                <span className="font-mono font-bold text-foreground" data-testid="checkout-subtotal">{formatMoney(subtotal)}</span>
              </div>
              <TaxLine info={taxInfo} />
              <div className="flex items-center justify-between text-xs">
                <span className="text-success font-bold">+ {t('common.tip')}</span>
                <span className="font-mono font-bold text-success" data-testid="checkout-tip">{formatMoney(tip)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-white/5 pt-2 mt-1">
                <span className="text-sm font-bold text-foreground">{t('common.total').toUpperCase()}</span>
                <span className="font-mono font-black text-primary-500 text-glow-cyan text-xl" data-testid="checkout-total">{formatMoney(total)}</span>
              </div>
            </div>

            <AnimatePresence>
              {paymentMethod === 'cash' && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="space-y-2 overflow-hidden"
                >
                  <label className="text-xs font-bold tracking-widest uppercase text-foreground/60">{t('checkout.amount_received')}</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    placeholder="0.00"
                    className="h-16 rounded-2xl bg-ink-800 border-white/10 focus:border-primary-500 text-3xl font-mono font-bold text-center text-primary-500"
                    data-testid="checkout-amount-input"
                  />
                  {amountReceived && parseFloat(amountReceived) >= total && (
                    <motion.div
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="bg-success/10 border border-success/30 rounded-2xl p-3 flex items-center justify-between"
                      data-testid="checkout-change"
                    >
                      <span className="text-sm font-bold text-success">{t('common.change')}</span>
                      <span className="font-mono font-black text-success text-2xl"><AnimatedNumber value={change} format={(v) => formatMoney(v)} /></span>
                    </motion.div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <DialogFooter className="flex-row gap-2 sm:gap-2">
            <Button variant="outline" className="flex-1 h-12 rounded-2xl bg-white/5 border-white/10 hover:bg-white/10" onClick={() => setShowCheckout(false)}>{t('common.cancel')}</Button>
            <Button className="flex-1 h-12 rounded-2xl bg-success hover:bg-success/90 text-ink-950 font-bold" onClick={handleCheckout} disabled={submitting} data-testid="confirm-checkout-button">
              {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <><ReceiptIcon className="h-4 w-4 mr-1" /> {t('pos.charge')}</>}
            </Button>
          </DialogFooter>
          <button
            type="button"
            onClick={() => setAutoPrint(!autoPrint)}
            className={`flex items-center justify-center gap-2 h-9 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors ${
              autoPrint ? 'bg-amber/15 text-amber border border-amber/30' : 'bg-white/5 text-foreground/50 border border-white/10'
            }`}
            data-testid="auto-print-toggle"
          >
            <Printer className="h-3.5 w-3.5" /> {autoPrint ? 'Imprimir automáticamente: ON' : 'Imprimir automáticamente: OFF'}
          </button>
        </DialogContent>
      </Dialog>

      {/* Hidden print receipt (rendered when there's a last order) */}
      {lastOrder && <Receipt order={lastOrder} business={business} restaurant={restaurant} />}
    </div>
  );
};

const ProductCard = ({ product, onClick }) => (
  <motion.button
    variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } }}
    whileTap={{ scale: 0.97 }}
    transition={{ duration: 0.08 }}
    onClick={onClick}
    className="group relative bg-ink-800/80 rounded-3xl overflow-hidden border border-white/5 hover:border-primary-500/40 hover:shadow-neon-cyan transition-[border-color,box-shadow] duration-150 text-left"
    data-testid={`pos-product-${product.id}`}
  >
    <div className="aspect-square bg-ink-900 relative overflow-hidden">
      {product.image ? (
        <img src={product.image} alt={product.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-ink-800 to-ink-900">
          {product.category === 'bebida'
            ? <Coffee className="h-12 w-12 text-primary-500/40" strokeWidth={1.4} />
            : <Utensils className="h-12 w-12 text-accent-500/40" strokeWidth={1.4} />}
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/40 to-transparent opacity-60 group-hover:opacity-30 transition-opacity" />
      {product.custom_options?.length > 0 && (
        <span className="absolute top-2 right-2 bg-accent-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-neon-violet">
          + opciones
        </span>
      )}
    </div>
    <div className="p-3">
      <p className="font-bold text-sm text-foreground line-clamp-1">{product.name}</p>
      <p className="font-mono font-bold text-primary-500 text-base mt-0.5 group-hover:text-glow-cyan">{formatMoney(product.price)}</p>
    </div>
  </motion.button>
);

const SkeletonGrid = () => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
    {Array.from({ length: 10 }).map((_, i) => (
      <div key={i} className="bg-ink-800/60 rounded-3xl overflow-hidden border border-white/5">
        <div className="aspect-square shimmer bg-ink-700" />
        <div className="p-3 space-y-2">
          <div className="h-3 w-3/4 shimmer bg-ink-700 rounded" />
          <div className="h-3 w-1/2 shimmer bg-ink-700 rounded" />
        </div>
      </div>
    ))}
  </div>
);

const EmptyState = ({ empty }) => (
  <div className="text-center py-16" data-testid="pos-empty-state">
    <motion.div
      animate={{ y: [0, -8, 0] }}
      transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      className="inline-flex h-24 w-24 items-center justify-center rounded-3xl bg-white/5 border border-white/5 mb-4 relative"
    >
      <div className="absolute inset-0 rounded-3xl conic-border opacity-40" />
      <ShoppingBag className="h-12 w-12 text-primary-500/60 relative" strokeWidth={1.5} />
    </motion.div>
    <h3 className="font-heading text-xl font-bold text-foreground mb-2">
      {empty ? 'Aún no tienes productos' : 'Sin resultados'}
    </h3>
    <p className="text-foreground/50 mb-6">
      {empty ? 'Agrega productos en la sección "Productos"' : 'Intenta con otra búsqueda'}
    </p>
  </div>
);

const LastSaleBar = ({ order, onPrint, onClose }) => {
  const { t } = useTranslation();
  return (
    <div className="mb-4 flex items-center gap-3 p-3 rounded-2xl bg-amber/10 border border-amber/40" data-testid="last-sale-bar">
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-bold uppercase tracking-widest text-amber">{t('checkout.last_sale')}</p>
        <p className="font-heading font-black text-foreground truncate" data-testid="last-sale-summary">
          {formatMoney(order.total)} · {order.customer_name}
        </p>
      </div>
      <button type="button" onClick={onPrint} className="h-12 px-4 rounded-2xl bg-amber text-ink-950 font-bold flex items-center gap-2 flex-shrink-0" data-testid="last-sale-print-button">
        <Printer className="h-5 w-5" /> {t('checkout.print_ticket')}
      </button>
      <button type="button" onClick={onClose} className="h-10 w-10 rounded-xl bg-white/5 border border-white/10 text-foreground/60 flex items-center justify-center flex-shrink-0" data-testid="last-sale-close-button" aria-label={t('common.close')}>
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

const CartContent = ({ cart, updateQty, removeItem, clearCart, total, taxInfo, onCheckout, cashier }) => {
  const { t } = useTranslation();
  return (
  <div className="flex flex-col h-full" data-testid="cart-content">
    <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
      <div>
        <p className="text-[10px] font-bold tracking-widest uppercase text-foreground/40">{t('pos.current_order')}</p>
        <h2 className="font-heading text-xl font-black text-foreground">{t('pos.cart')}</h2>
        {cashier && (
          <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-primary-500">
            <span className="block h-1.5 w-1.5 rounded-full bg-success pulse-dot" />
            <Sparkles className="h-3 w-3" /> {cashier.name}
          </div>
        )}
      </div>
      {cart.length > 0 && (
        <button onClick={clearCart} className="text-xs font-bold uppercase tracking-wider text-destructive hover:text-glow-violet ios-press" data-testid="cart-clear-button">
          {t('pos.clear')}
        </button>
      )}
    </div>
    <div className="flex-1 overflow-y-auto p-4 space-y-2">
      <AnimatePresence initial={false}>
        {cart.length === 0 ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-12">
            <div className="relative inline-flex h-16 w-16 items-center justify-center rounded-3xl bg-white/5 border border-white/5 mb-3">
              <ShoppingBag className="h-7 w-7 text-foreground/30" />
            </div>
            <p className="text-foreground/50 font-medium">{t('pos.empty_cart')}</p>
            <p className="text-xs text-foreground/30 mt-1">{t('pos.add_hint')}</p>
          </motion.div>
        ) : (
          cart.map((it, idx) => (
            <motion.div
              key={`${it.product.id}-${(it.selected_options || []).join(',')}`}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.15 }}
              className="bg-white/5 border border-white/5 rounded-2xl p-3"
              data-testid={`cart-item-${idx}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-foreground text-sm truncate">{it.product.name}</p>
                  <p className="text-xs text-foreground/40 font-mono">${it.product.price.toFixed(2)} c/u</p>
                  {it.selected_options?.length > 0 && (
                    <p className="text-[11px] text-accent-500 mt-1 font-medium">{it.selected_options.join(' · ')}</p>
                  )}
                </div>
                <button onClick={() => removeItem(idx)} className="text-foreground/30 hover:text-destructive ios-press" data-testid={`cart-remove-${idx}`}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center gap-1 bg-ink-900 rounded-full p-1 border border-white/5">
                  <button onClick={() => updateQty(idx, -1)} className="h-8 w-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center ios-press text-foreground" data-testid={`cart-decrease-${idx}`}>
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="font-mono font-bold text-foreground px-3 min-w-[28px] text-center">{it.quantity}</span>
                  <button onClick={() => updateQty(idx, 1)} className="h-8 w-8 rounded-full bg-primary-500 text-ink-950 flex items-center justify-center ios-press shadow-neon-cyan" data-testid={`cart-increase-${idx}`}>
                    <Plus className="h-4 w-4" strokeWidth={3} />
                  </button>
                </div>
                <span className="font-mono font-black text-foreground">${it.subtotal.toFixed(2)}</span>
              </div>
            </motion.div>
          ))
        )}
      </AnimatePresence>
    </div>
    <div className="px-5 py-4 pb-24 lg:pb-20 border-t border-white/5 space-y-3 bg-ink-900/80 safe-bottom">
      {taxInfo && <TaxLine info={taxInfo} testId="cart-tax" />}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold tracking-widest uppercase text-foreground/40">{t('common.total')}</span>
        <span className="font-mono font-black text-3xl text-primary-500 text-glow-cyan" data-testid="cart-total">
          <AnimatedNumber value={total} format={(v) => formatMoney(v)} />
        </span>
      </div>
      <motion.div whileHover={{ scale: cart.length > 0 ? 1.02 : 1 }} whileTap={{ scale: 0.98 }}>
        <Button
          className="w-full h-14 rounded-2xl bg-primary-500 hover:bg-primary-400 text-ink-950 font-black text-base shadow-neon-cyan disabled:bg-ink-700 disabled:text-foreground/30 disabled:shadow-none transition-colors"
          disabled={cart.length === 0}
          onClick={onCheckout}
          data-testid="cart-checkout-button"
        >
          {t('pos.charge')} {cart.length > 0 && formatMoney(total)}
        </Button>
      </motion.div>
    </div>
  </div>
  );
};

export default POSPage;
