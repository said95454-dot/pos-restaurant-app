import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatMoney } from '@/utils/currency';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  Users, UtensilsCrossed, Clock, Plus, Trash2, Pencil, CheckCircle2,
  CalendarClock, X, Receipt, ChefHat, ShoppingBag, ArrowRightLeft
} from 'lucide-react';
import { tablesApi, cashiersApi } from '@/utils/api';
import { onRealtime } from '@/utils/useRealtime';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const statusMeta = (t) => ({
  free:     { label: t('tables.free'),        colorClass: 'bg-success/10 border-success/30 text-success',        dot: 'bg-success',      icon: CheckCircle2 },
  occupied: { label: t('tables.occupied'),    colorClass: 'bg-amber/10 border-amber/40 text-amber',              dot: 'bg-amber',        icon: UtensilsCrossed },
  billed:   { label: t('tables.billed'),      colorClass: 'bg-primary-500/10 border-primary-500/40 text-primary-500', dot: 'bg-primary-500', icon: Receipt },
  reserved: { label: t('tables.reserved'),    colorClass: 'bg-violet-400/10 border-violet-400/40 text-violet-400', dot: 'bg-violet-400', icon: CalendarClock },
});

// Backend stores naive UTC datetimes — treat strings without timezone as UTC
const minutesSince = (value) => {
  if (!value) return null;
  const str = String(value);
  const ts = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(str) ? str : `${str}Z`).getTime();
  return Math.max(0, Math.floor((Date.now() - ts) / 60000));
};
const formatDuration = (mins) => (mins >= 60 ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m` : `${mins}m`);

const TableTimes = ({ table }) => {
  const { t } = useTranslation();
  const openMins = minutesSince(table.opened_at);
  const lastMins = minutesSince(table.last_order_at);
  return (
    <div className="grid grid-cols-2 gap-2 mb-3" data-testid={`table-times-${table.id}`}>
      <div className="min-w-0 rounded-xl bg-white/5 border border-white/5 px-2.5 py-1.5">
        <p className="text-[9px] font-bold uppercase tracking-widest text-foreground/40">{t('tables.open_for')}</p>
        <p className="font-mono font-black text-sm text-foreground flex items-center gap-1 whitespace-nowrap" data-testid={`table-open-time-${table.id}`}>
          <Clock className="h-3 w-3 text-foreground/40" /> {openMins == null ? '—' : formatDuration(openMins)}
        </p>
      </div>
      <div className="min-w-0 rounded-xl bg-white/5 border border-white/5 px-2.5 py-1.5">
        <p className="text-[9px] font-bold uppercase tracking-widest text-foreground/40">{t('tables.last_order')}</p>
        <p className="font-mono font-black text-sm text-foreground whitespace-nowrap truncate" data-testid={`table-last-order-${table.id}`}>
          {lastMins == null ? t('tables.no_orders_yet') : t('tables.ago', { time: formatDuration(lastMins) })}
        </p>
      </div>
    </div>
  );
};

const TableCard = ({ table, onOpen, onClose, onMove, onReserve, onUnreserve, onEdit, onDelete }) => {
  const { t } = useTranslation();
  const meta = statusMeta(t)[table.status] || statusMeta(t).free;
  const Icon = meta.icon;
  const [, tick] = useState(0);
  useEffect(() => {
    if (table.status !== 'occupied' && table.status !== 'billed') return;
    const iv = setInterval(() => tick(v => v + 1), 30000);
    return () => clearInterval(iv);
  }, [table.status]);
  const isOpen = table.status === 'occupied' || table.status === 'billed';

  const canDelete = table.status === 'free' || table.status === 'reserved';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ y: -2 }}
      transition={{ type: 'spring', stiffness: 240, damping: 20 }}
      className={`glass rounded-3xl p-5 border ${meta.colorClass} relative overflow-hidden group cursor-pointer`}
      data-testid={`table-card-${table.id}`}
      onClick={() => {
        if (table.status === 'free' || table.status === 'reserved') onOpen(table);
        else if (table.status === 'occupied' || table.status === 'billed') onOpen(table); // continue existing
      }}
    >
      <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => onEdit(table)}
          className="h-8 w-8 rounded-lg bg-white/5 hover:bg-white/10 text-foreground/50 hover:text-foreground flex items-center justify-center"
          data-testid={`table-edit-${table.id}`}
          title={t('common.edit')}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        {canDelete && (
          <button
            type="button"
            onClick={() => onDelete(table)}
            className="h-8 w-8 rounded-lg bg-destructive/10 hover:bg-destructive/20 text-destructive flex items-center justify-center"
            data-testid={`table-delete-${table.id}`}
            title={t('common.delete')}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`h-14 w-14 rounded-2xl border-2 flex items-center justify-center ${meta.colorClass}`}>
            <span className="font-mono font-black text-2xl">{table.number}</span>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-foreground/40">{t('tables.table')}</p>
            <div className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${meta.colorClass} mt-1`}>
              <Icon className="h-3 w-3" /> {meta.label}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4 text-xs text-foreground/60 mb-4">
        <div className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {table.capacity}</div>
      </div>

      {isOpen && <TableTimes table={table} />}

      {table.waiter_name && (
        <p className="text-xs text-foreground/50 mb-3">
          {t('tables.waiter')} <span className="font-bold text-foreground">{table.waiter_name}</span>
        </p>
      )}
      {table.status === 'reserved' && table.reserved_for && (
        <p className="text-xs text-foreground/60 mb-3">{t('tables.reserve')}: <span className="font-bold text-foreground">{table.reserved_for}</span></p>
      )}

      {/* Live ticket preview — shows what has been added while the table is being used */}
      {(table.status === 'occupied' || table.status === 'billed') && table.open_ticket && table.open_ticket.item_count > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-ink-800/70 border border-white/5 p-3 mb-3 space-y-1.5"
          data-testid={`table-ticket-preview-${table.id}`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase tracking-widest text-primary-500">{t('tables.live_ticket', { count: table.open_ticket.item_count })}</span>
            <span className="font-mono font-black text-primary-500 text-sm">{formatMoney(table.open_ticket.subtotal)}</span>
          </div>
          <div className="max-h-24 overflow-y-auto space-y-1">
            {(table.open_ticket.items || []).slice(0, 4).map((it, i) => (
              <div key={i} className="flex items-center gap-2 text-[11px]" data-testid={`table-ticket-item-${table.id}-${i}`}>
                <span className="font-mono font-bold text-primary-500/70 flex-shrink-0 w-6 text-right">×{it.quantity}</span>
                <span className="flex-1 truncate text-foreground/70">{it.product_name}</span>
                <span className="font-mono text-foreground/60 flex-shrink-0">{formatMoney(it.subtotal)}</span>
              </div>
            ))}
            {(table.open_ticket.items || []).length > 4 && (
              <p className="text-[10px] text-foreground/40 italic">{t('tables.more_items', { count: table.open_ticket.items.length - 4 })}</p>
            )}
          </div>
        </motion.div>
      )}

      <div className="flex flex-wrap gap-2 mt-3" onClick={(e) => e.stopPropagation()}>
        {table.status === 'free' && (
          <>
            <Button onClick={() => onOpen(table)} className="h-9 flex-1 rounded-xl bg-success hover:bg-success/90 text-ink-950 font-bold text-xs" data-testid={`table-open-${table.id}`}>
              {t('tables.open')}
            </Button>
            <Button variant="outline" onClick={() => onReserve(table)} className="h-9 rounded-xl border-violet-400/40 bg-violet-400/10 hover:bg-violet-400/20 text-violet-400 text-xs" data-testid={`table-reserve-${table.id}`}>
              {t('tables.reserve')}
            </Button>
          </>
        )}
        {(table.status === 'occupied' || table.status === 'billed') && (
          <>
            <Button onClick={() => onOpen(table)} className="h-9 flex-1 rounded-xl bg-primary-500 hover:bg-primary-500/90 text-ink-950 font-bold text-xs" data-testid={`table-continue-${table.id}`}>
              <ShoppingBag className="h-3.5 w-3.5 mr-1" /> {t('tables.continue_table')}
            </Button>
            <Button variant="outline" onClick={() => onMove(table)} className="h-9 w-9 p-0 rounded-xl border-white/10 bg-white/5 hover:bg-white/10 text-foreground" data-testid={`table-move-${table.id}`} title={t('tables.move')}>
              <ArrowRightLeft className="h-3.5 w-3.5" />
            </Button>
            <Button variant="outline" onClick={() => onClose(table)} className="h-9 rounded-xl border-white/10 bg-white/5 hover:bg-white/10 text-foreground text-xs" data-testid={`table-free-${table.id}`}>
              {table.open_ticket?.item_count > 0 ? t('tables.charge_and_free') : t('tables.free_table')}
            </Button>
          </>
        )}
        {table.status === 'reserved' && (
          <>
            <Button onClick={() => onOpen(table)} className="h-9 flex-1 rounded-xl bg-success hover:bg-success/90 text-ink-950 font-bold text-xs" data-testid={`table-open-${table.id}`}>
              {t('tables.sit')}
            </Button>
            <Button variant="outline" onClick={() => onUnreserve(table)} className="h-9 rounded-xl border-white/10 bg-white/5 hover:bg-white/10 text-foreground text-xs" data-testid={`table-unreserve-${table.id}`}>
              {t('common.cancel')}
            </Button>
          </>
        )}
      </div>
    </motion.div>
  );
};

const OpenTableModal = ({ table, cashiers, onCancel, onConfirm }) => {
  const { t } = useTranslation();
  const [waiterId, setWaiterId] = useState('');
  const active = cashiers.filter(c => c.active !== false);
  const selected = active.find(c => c.id === waiterId);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onCancel}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="glass rounded-3xl p-6 max-w-md w-full"
        data-testid="open-table-modal"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-success">{t('tables.open_table')}</p>
            <h2 className="font-heading text-2xl font-black text-foreground">{t('tables.table')} {table.number} — {table.capacity} {t('tables.people')}</h2>
          </div>
          <button onClick={onCancel} className="h-9 w-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center" data-testid="open-table-close"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-sm font-semibold text-foreground">{t('tables.waiter')} <span className="text-foreground/50 text-xs">(opcional)</span></label>
            <select
              value={waiterId}
              onChange={(e) => setWaiterId(e.target.value)}
              className="mt-1 w-full h-12 rounded-2xl bg-ink-800/60 border border-white/10 px-3 text-foreground"
              data-testid="open-table-waiter-select"
            >
              <option value="">{t('tables.unassigned')}</option>
              {active.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <Button
            onClick={() => onConfirm({ waiter_id: waiterId || null, waiter_name: selected?.name || null })}
            className="w-full h-12 rounded-2xl bg-success hover:bg-success/90 text-ink-950 font-bold"
            data-testid="open-table-confirm"
          >
            {t('tables.open_table')} <UtensilsCrossed className="h-4 w-4 ml-2" />
          </Button>
        </div>
      </motion.div>
    </div>
  );
};

const MoveTableModal = ({ table, tables, onCancel, onConfirm }) => {
  const { t } = useTranslation();
  const targets = tables.filter(x => x.id !== table.id && (x.status === 'free' || x.status === 'reserved'));
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onCancel}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="glass rounded-3xl p-6 max-w-md w-full"
        data-testid="move-table-modal"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-primary-500">{t('tables.move')}</p>
            <h2 className="font-heading text-2xl font-black text-foreground">{t('tables.move_title', { number: table.number })}</h2>
          </div>
          <button onClick={onCancel} className="h-9 w-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center" data-testid="move-table-close"><X className="h-4 w-4" /></button>
        </div>
        {targets.length === 0 ? (
          <p className="text-sm text-foreground/50 text-center py-6" data-testid="move-table-empty">{t('tables.no_free_tables')}</p>
        ) : (
          <div className="grid grid-cols-3 gap-2 max-h-72 overflow-y-auto">
            {targets.map(x => (
              <button
                key={x.id}
                type="button"
                onClick={() => onConfirm(x)}
                className={`rounded-2xl border p-3 text-center transition-transform hover:-translate-y-0.5 ${x.status === 'reserved' ? 'border-violet-400/40 bg-violet-400/10 text-violet-400' : 'border-success/30 bg-success/10 text-success'}`}
                data-testid={`move-target-${x.id}`}
              >
                <span className="block font-mono font-black text-2xl">{x.number}</span>
                <span className="block text-[10px] font-bold uppercase tracking-wider">{x.status === 'reserved' ? t('tables.reserved') : t('tables.free')} · {x.capacity}p</span>
              </button>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
};

const ReserveTableModal = ({ table, onCancel, onConfirm }) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onCancel}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="glass rounded-3xl p-6 max-w-md w-full"
        data-testid="reserve-table-modal"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-violet-400">{t('tables.reserve')}</p>
            <h2 className="font-heading text-2xl font-black text-foreground">{t('tables.table')} {table.number}</h2>
          </div>
          <button onClick={onCancel} className="h-9 w-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center"><X className="h-4 w-4" /></button>
        </div>
        <label className="text-sm font-semibold text-foreground">{t('tables.reserve_name')}</label>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Familia López — 20:00" className="mt-1 h-12 rounded-2xl bg-ink-800/60 border-white/10" data-testid="reserve-name-input" />
        <Button onClick={() => onConfirm({ reserved_for: name.trim() || null })} className="w-full mt-4 h-12 rounded-2xl bg-violet-400 hover:bg-violet-400/90 text-ink-950 font-bold" data-testid="reserve-confirm">
          {t('tables.reserve_table_button')}
        </Button>
      </motion.div>
    </div>
  );
};

const EditTableModal = ({ table, onCancel, onConfirm }) => {
  const { t } = useTranslation();
  const isNew = !table.id;
  const [number, setNumber] = useState(table.number ?? '');
  const [capacity, setCapacity] = useState(table.capacity ?? 4);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onCancel}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="glass rounded-3xl p-6 max-w-md w-full"
        data-testid={isNew ? 'add-table-modal' : 'edit-table-modal'}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-heading text-2xl font-black text-foreground">{isNew ? t('tables.add_table') : `${t('common.edit')} ${t('tables.table').toLowerCase()} ${table.number}`}</h2>
          <button onClick={onCancel} className="h-9 w-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-sm font-semibold text-foreground">{t('tables.table_number')}</label>
            <Input type="number" min={1} value={number} onChange={(e) => setNumber(e.target.value)} className="mt-1 h-12 rounded-2xl bg-ink-800/60 border-white/10" data-testid="table-number-input" />
          </div>
          <div>
            <label className="text-sm font-semibold text-foreground">{t('tables.capacity')}</label>
            <Input type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} className="mt-1 h-12 rounded-2xl bg-ink-800/60 border-white/10" data-testid="table-capacity-input" />
          </div>
          <Button
            onClick={() => onConfirm({ number: parseInt(number), capacity: parseInt(capacity) })}
            disabled={!number || !capacity || parseInt(number) <= 0 || parseInt(capacity) <= 0}
            className="w-full h-12 rounded-2xl bg-primary-500 hover:bg-primary-500/90 text-ink-950 font-bold"
            data-testid="table-save-button"
          >
            {isNew ? t('tables.create_table') : t('tables.save_changes')}
          </Button>
        </div>
      </motion.div>
    </div>
  );
};

const TablesPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { cashier } = useAuth();
  const [tables, setTables] = useState([]);
  const [cashiers, setCashiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openingTable, setOpeningTable] = useState(null);
  const [reservingTable, setReservingTable] = useState(null);
  const [editingTable, setEditingTable] = useState(null);
  const [movingTable, setMovingTable] = useState(null);

  const load = useCallback(async () => {
    try {
      const [tbls, cshrs] = await Promise.all([tablesApi.list(), cashiersApi.list()]);
      setTables(tbls);
      setCashiers(cshrs);
    } catch { toast.error(t('common.error')); }
    finally { setLoading(false); }
  }, [t]);

  useEffect(() => { load(); }, [load]);

  // Realtime refresh
  useEffect(() => {
    const events = ['table.created', 'table.updated', 'table.deleted', 'table.opened', 'table.closed', 'table.billed', 'table.reserved', 'table.unreserved', 'table.ticket_updated', 'table.moved', 'order.created'];
    const offs = events.map(e => onRealtime(e, load));
    return () => offs.forEach(fn => fn && fn());
  }, [load]);

  const handleOpen = (table) => {
    if (table.status === 'occupied' || table.status === 'billed') {
      // Continue existing table — go to POS with table context
      navigate(`/pos?table=${table.id}`);
      return;
    }
    setOpeningTable(table);
  };

  const confirmOpen = async (payload) => {
    try {
      // If no waiter selected but a cashier is active, use cashier as waiter
      const finalPayload = (!payload.waiter_id && cashier)
        ? { waiter_id: cashier.id, waiter_name: cashier.name }
        : payload;
      const opened = await tablesApi.open(openingTable.id, finalPayload);
      setOpeningTable(null);
      toast.success(`${t('tables.table')} ${opened.number} · ${t('tables.open')}`);
      navigate(`/pos?table=${opened.id}`);
    } catch (e) { toast.error(e.response?.data?.detail || t('common.error')); }
  };

  const handleClose = async (table) => {
    // Table with consumption → must be charged first (checkout frees it automatically)
    if (table.open_ticket?.item_count > 0) {
      navigate(`/pos?table=${table.id}&checkout=1`);
      return;
    }
    if (!window.confirm(`${t('tables.free_table')} ${t('tables.table').toLowerCase()} ${table.number}?`)) return;
    try {
      await tablesApi.close(table.id);
      toast.success(`${t('tables.table')} ${table.number} · ${t('tables.free')}`);
      load();
    } catch (e) { toast.error(e.response?.data?.detail || t('common.error')); }
  };

  const confirmMove = async (target) => {
    try {
      await tablesApi.move(movingTable.id, target.id);
      toast.success(t('tables.moved', { from: movingTable.number, to: target.number }));
      setMovingTable(null);
      load();
    } catch (e) { toast.error(e.response?.data?.detail || t('common.error')); }
  };

  const handleReserve = (tbl) => setReservingTable(tbl);
  const confirmReserve = async (payload) => {
    try {
      await tablesApi.reserve(reservingTable.id, payload);
      setReservingTable(null);
      toast.success(`${t('tables.table')} ${reservingTable.number} · ${t('tables.reserved')}`);
      load();
    } catch (e) { toast.error(e.response?.data?.detail || t('common.error')); }
  };

  const handleUnreserve = async (tbl) => {
    try {
      await tablesApi.unreserve(tbl.id);
      toast.success(t('common.confirm'));
      load();
    } catch (e) { toast.error(e.response?.data?.detail || t('common.error')); }
  };

  const handleEdit = (tbl) => setEditingTable(tbl);
  const handleAdd = () => {
    const next = (tables.reduce((m, tbl) => Math.max(m, tbl.number), 0) || 0) + 1;
    setEditingTable({ number: next, capacity: 4 });
  };
  const confirmEdit = async (payload) => {
    try {
      if (editingTable.id) {
        await tablesApi.update(editingTable.id, payload);
        toast.success(t('settings.changes_saved'));
      } else {
        await tablesApi.create(payload);
        toast.success(t('tables.create_table'));
      }
      setEditingTable(null);
      load();
    } catch (e) { toast.error(e.response?.data?.detail || t('common.error')); }
  };

  const handleDelete = async (tbl) => {
    if (!window.confirm(`${t('common.delete')} ${t('tables.table').toLowerCase()} ${tbl.number}?`)) return;
    try {
      await tablesApi.remove(tbl.id);
      toast.success(t('common.delete'));
      load();
    } catch (e) { toast.error(e.response?.data?.detail || t('common.error')); }
  };

  const stats = useMemo(() => ({
    free: tables.filter(tbl => tbl.status === 'free').length,
    occupied: tables.filter(tbl => tbl.status === 'occupied').length,
    billed: tables.filter(tbl => tbl.status === 'billed').length,
    reserved: tables.filter(tbl => tbl.status === 'reserved').length,
  }), [tables]);

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6" data-testid="tables-page">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="h-10 w-10 rounded-2xl bg-primary-500/15 border border-primary-500/30 text-primary-500 flex items-center justify-center">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <h1 className="font-heading text-2xl md:text-3xl font-black text-foreground">{t('tables.title')}</h1>
          </div>
          <p className="text-xs text-foreground/50 ml-12">{t('tables.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button onClick={() => navigate('/pos?walk=1')} variant="outline" className="h-11 rounded-2xl border-white/10 bg-white/5 text-foreground" data-testid="pos-walkin-button">
            <ShoppingBag className="h-4 w-4 mr-2" /> {t('tables.walk_in')}
          </Button>
          <Button onClick={handleAdd} className="h-11 rounded-2xl bg-primary-500 hover:bg-primary-500/90 text-ink-950 font-bold" data-testid="add-table-button">
            <Plus className="h-4 w-4 mr-2" /> {t('tables.add_table')}
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { key: 'free', label: t('tables.libres'), value: stats.free, cls: 'text-success bg-success/10 border-success/20' },
          { key: 'occupied', label: t('tables.ocupadas'), value: stats.occupied, cls: 'text-amber bg-amber/10 border-amber/20' },
          { key: 'billed', label: t('tables.cuenta'), value: stats.billed, cls: 'text-primary-500 bg-primary-500/10 border-primary-500/20' },
          { key: 'reserved', label: t('tables.reservadas'), value: stats.reserved, cls: 'text-violet-400 bg-violet-400/10 border-violet-400/20' },
        ].map(s => (
          <div key={s.key} className={`glass rounded-2xl p-4 border ${s.cls}`} data-testid={`stat-${s.key}`}>
            <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">{s.label}</p>
            <p className="font-mono font-black text-3xl mt-1">{s.value}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="text-center text-foreground/40 py-16">{t('common.loading')}</div>
      ) : tables.length === 0 ? (
        <div className="glass rounded-3xl p-12 text-center border border-white/5" data-testid="tables-empty">
          <ChefHat className="h-14 w-14 text-primary-500/50 mx-auto mb-3" />
          <h3 className="font-heading text-xl font-bold text-foreground mb-1">{t('tables.no_tables')}</h3>
          <p className="text-sm text-foreground/50 mb-4">{t('tables.subtitle')}</p>
          <Button onClick={handleAdd} className="h-11 rounded-2xl bg-primary-500 hover:bg-primary-500/90 text-ink-950 font-bold">
            <Plus className="h-4 w-4 mr-2" /> {t('tables.create_first')}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4" data-testid="tables-grid">
          <AnimatePresence mode="popLayout">
            {tables.map(tbl => (
              <TableCard
                key={tbl.id}
                table={tbl}
                onOpen={handleOpen}
                onClose={handleClose}
                onMove={setMovingTable}
                onReserve={handleReserve}
                onUnreserve={handleUnreserve}
                onEdit={handleEdit}
                onDelete={handleDelete}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      <AnimatePresence>
        {openingTable && <OpenTableModal table={openingTable} cashiers={cashiers} onCancel={() => setOpeningTable(null)} onConfirm={confirmOpen} />}
        {reservingTable && <ReserveTableModal table={reservingTable} onCancel={() => setReservingTable(null)} onConfirm={confirmReserve} />}
        {movingTable && <MoveTableModal table={movingTable} tables={tables} onCancel={() => setMovingTable(null)} onConfirm={confirmMove} />}
        {editingTable && <EditTableModal table={editingTable} onCancel={() => setEditingTable(null)} onConfirm={confirmEdit} />}
      </AnimatePresence>
    </div>
  );
};

export default TablesPage;
