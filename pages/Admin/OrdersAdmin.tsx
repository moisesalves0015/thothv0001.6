import React, { useState, useEffect, useMemo } from 'react';
import {
  Printer,
  Search,
  Download,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  XCircle,
  Archive,
  RotateCcw,
  FileText,
  DollarSign,
  TrendingUp,
  Filter,
  ExternalLink,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { collection, query, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../../firebase';
import { PrintRequest } from '../../types';
import { PrinterStation } from '../../modules/print/printer.service';
import { PrintService } from '../../modules/print/print.service';
import {
  computeNetworkKpis,
  filterAdminOrders,
  maskPickupCode,
  downloadCsv,
} from '../../modules/admin/admin.utils';

const STATUS_META: Record<
  PrintRequest['status'],
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  pending: {
    label: 'Na Fila',
    badgeClass:
      'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
    icon: <Clock size={11} />,
  },
  printing: {
    label: 'Imprimindo',
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    icon: <Printer size={11} />,
  },
  ready: {
    label: 'Pronto',
    badgeClass:
      'bg-emerald-500/12 text-[#006c55] dark:text-emerald-300 border-emerald-500/25',
    icon: <CheckCircle2 size={11} />,
  },
  cancelled: {
    label: 'Cancelado',
    badgeClass:
      'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
    icon: <XCircle size={11} />,
  },
};

const OrdersAdmin: React.FC = () => {
  const [orders, setOrders] = useState<PrintRequest[]>([]);
  const [stations, setStations] = useState<PrinterStation[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PrintRequest['status']>('all');
  const [stationFilter, setStationFilter] = useState<string>('all');
  const [archivedFilter, setArchivedFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [revealedCodes, setRevealedCodes] = useState<Record<string, boolean>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    const qOrders = query(
      collection(db, 'printRequests'),
      orderBy('timestamp', 'desc'),
      limit(500)
    );
    const unsubOrders = onSnapshot(qOrders, (snap) => {
      setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PrintRequest)));
      setLoading(false);
    });

    const qStations = query(collection(db, 'printerStations'));
    const unsubStations = onSnapshot(qStations, (snap) => {
      setStations(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PrinterStation)));
    });

    return () => {
      unsubOrders();
      unsubStations();
    };
  }, []);

  const kpis = useMemo(
    () => computeNetworkKpis(orders, [], stations),
    [orders, stations]
  );

  const filteredOrders = useMemo(
    () =>
      filterAdminOrders(orders, {
        search,
        status: statusFilter,
        stationId: stationFilter,
        archived: archivedFilter,
      }),
    [orders, search, statusFilter, stationFilter, archivedFilter]
  );

  const handleStatusChange = async (orderId: string, nextStatus: PrintRequest['status']) => {
    setUpdatingId(orderId);
    try {
      await PrintService.updateStatus(orderId, nextStatus);
      toast.success(`Status do pedido atualizado para ${STATUS_META[nextStatus].label}.`);
    } catch (error) {
      console.error('Erro ao atualizar status:', error);
      toast.error('Não foi possível atualizar o status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleToggleArchive = async (order: PrintRequest) => {
    setUpdatingId(order.id);
    try {
      await PrintService.toggleArchive(order.id, !order.archived);
      toast.success(order.archived ? 'Pedido restaurado para ativos.' : 'Pedido arquivado.');
    } catch (error) {
      console.error('Erro ao arquivar pedido:', error);
      toast.error('Não foi possível alterar o arquivamento.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `thoth_pedidos_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Protocolo',
        'Data',
        'Cliente',
        'Email',
        'Gráfica',
        'Estação ID',
        'Arquivo',
        'Páginas',
        'Cópias',
        'Cor',
        'Frente/Verso',
        'Pagamento',
        'Status',
        'Arquivado',
        'Valor (R$)',
      ],
      filteredOrders.map((o) => [
        `#${o.id.slice(-8).toUpperCase()}`,
        new Date(o.timestamp || Date.now()).toLocaleString('pt-BR'),
        o.customerName || 'Visitante',
        o.customerEmail || '',
        o.printerName || '',
        o.stationId || '',
        o.fileName || '',
        o.pages || '',
        o.copies || 1,
        o.isColor ? 'Colorido' : 'P&B',
        o.isDuplex ? 'Sim' : 'Não',
        o.paymentMethod === 'paid' ? 'Online/PIX' : 'Balcão',
        STATUS_META[o.status]?.label || o.status,
        o.archived ? 'Sim' : 'Não',
        (o.totalPrice || 0).toFixed(2),
      ])
    );
    toast.success(`${filteredOrders.length} pedidos exportados para CSV.`);
  };

  if (loading) {
    return (
      <div className="liquid-glass rounded-[26px] p-12 flex flex-col items-center justify-center text-slate-400">
        <Loader2 className="animate-spin text-[#006c55] dark:text-emerald-400 mb-3" size={32} />
        <span className="text-[10px] font-semibold uppercase tracking-[0.22em]">
          Carregando Pedidos da Rede...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* KPI Operational Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-1.5 text-slate-500 dark:text-slate-400">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
              Total Pedidos
            </span>
            <FileText size={15} />
          </div>
          <p className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {kpis.totalOrders}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {kpis.activeOrders} em fila/produção
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-1.5 text-slate-500 dark:text-slate-400">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
              Prontos / Entregues
            </span>
            <CheckCircle2 size={15} className="text-[#006c55] dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {kpis.readyOrders}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {kpis.cancelledOrders} cancelados
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-1.5 text-slate-500 dark:text-slate-400">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
              Receita Bruta
            </span>
            <DollarSign size={15} className="text-[#006c55] dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold tracking-tight tabular-nums text-[#006c55] dark:text-emerald-400">
            R$ {kpis.grossRevenue.toFixed(2).replace('.', ',')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Ticket médio R$ {kpis.averageTicket.toFixed(2).replace('.', ',')}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-1.5 text-slate-500 dark:text-slate-400">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
              Comissão Estimada
            </span>
            <TrendingUp size={15} className="text-[#006c55] dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
            R$ {kpis.estimatedCommission.toFixed(2).replace('.', ',')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {kpis.topStationName ? `Top: ${kpis.topStationName}` : 'Base ativa da rede'}
          </p>
        </div>
      </div>

      {/* Filters & Export Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
        <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
          <div className="relative flex-1 min-w-0">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por protocolo, cliente, arquivo, gráfica ou código..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select
                value={stationFilter}
                onChange={(e) => setStationFilter(e.target.value)}
                className="h-10 pl-3 pr-8 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:border-[#006c55] appearance-none cursor-pointer"
              >
                <option value="all">Todas as Gráficas</option>
                {stations.map((s) => (
                  <option key={s.id} value={s.stationId}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Filter
                size={12}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>

            <select
              value={archivedFilter}
              onChange={(e) => setArchivedFilter(e.target.value as any)}
              className="h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:border-[#006c55] cursor-pointer"
            >
              <option value="active">Ativos</option>
              <option value="archived">Arquivados</option>
              <option value="all">Todos</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="h-10 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
            >
              <Download size={14} />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        {/* Status Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(['all', 'pending', 'printing', 'ready', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-all ${
                statusFilter === st
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                  : 'bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/10'
              }`}
            >
              {st === 'all' ? `Todos (${orders.length})` : STATUS_META[st].label}
            </button>
          ))}
          <span className="ml-auto hidden sm:inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-400">
            <ShieldCheck size={12} className="text-[#006c55] dark:text-emerald-400" />
            Auditoria Admin: código oculto por padrão
          </span>
        </div>
      </div>

      {/* Orders List — Responsive Cards (Mobile) + Table (Desktop) */}
      {filteredOrders.length === 0 ? (
        <div className="liquid-glass rounded-[24px] p-12 text-center">
          <Printer size={28} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Nenhum pedido encontrado com esses filtros.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Cards (< lg) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
            {filteredOrders.map((order) => {
              const meta = STATUS_META[order.status] || STATUS_META.pending;
              const isRevealed = Boolean(revealedCodes[order.id]);
              return (
                <div
                  key={order.id}
                  className="liquid-glass rounded-[22px] p-4 space-y-3 border border-white/60 dark:border-white/10"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono font-bold text-[#006c55] dark:text-emerald-400">
                        #{order.id.slice(-8).toUpperCase()}
                      </span>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {order.fileName}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {order.customerName || 'Visitante'} · {order.printerName || order.stationId}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${meta.badgeClass}`}
                    >
                      {meta.icon}
                      {meta.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-dashed border-slate-200/80 dark:border-white/10">
                    <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                      R$ {(order.totalPrice || 0).toFixed(2).replace('.', ',')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedCodes((prev) => ({
                          ...prev,
                          [order.id]: !prev[order.id],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                      <span>{maskPickupCode(order.pickupCode, isRevealed)}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <select
                      value={order.status}
                      disabled={updatingId === order.id}
                      onChange={(e) =>
                        handleStatusChange(order.id, e.target.value as PrintRequest['status'])
                      }
                      className="flex-1 h-9 px-2.5 rounded-xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <option value="pending">Na Fila</option>
                      <option value="printing">Imprimindo</option>
                      <option value="ready">Pronto</option>
                      <option value="cancelled">Cancelado</option>
                    </select>

                    {order.fileUrl && (
                      <a
                        href={order.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-9 h-9 rounded-xl bg-white/85 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300"
                        title="Abrir arquivo"
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}

                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => handleToggleArchive(order)}
                      className="w-9 h-9 rounded-xl bg-white/85 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300"
                      title={order.archived ? 'Restaurar' : 'Arquivar'}
                    >
                      {order.archived ? <RotateCcw size={14} /> : <Archive size={14} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Operational Table (lg+) */}
          <div className="hidden lg:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]">
                    <th className="px-5 py-3.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                      Pedido / Arquivo
                    </th>
                    <th className="px-5 py-3.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                      Cliente & Gráfica
                    </th>
                    <th className="px-5 py-3.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                      Valor
                    </th>
                    <th className="px-5 py-3.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                      Código (Admin)
                    </th>
                    <th className="px-5 py-3.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                      Status
                    </th>
                    <th className="px-5 py-3.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 text-right">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {filteredOrders.map((order) => {
                    const isRevealed = Boolean(revealedCodes[order.id]);
                    return (
                      <tr
                        key={order.id}
                        className="hover:bg-white/60 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="px-5 py-3.5 max-w-[260px]">
                          <div className="text-[10px] font-mono font-bold text-[#006c55] dark:text-emerald-400">
                            #{order.id.slice(-8).toUpperCase()}
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {order.fileName}
                          </div>
                          <div className="text-[10.5px] text-slate-400">
                            {new Date(order.timestamp || Date.now()).toLocaleString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 max-w-[220px]">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {order.customerName || 'Visitante'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {order.printerName || order.stationId}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                            R$ {(order.totalPrice || 0).toFixed(2).replace('.', ',')}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {order.paymentMethod === 'paid' ? 'Online/PIX' : 'Balcão'}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedCodes((prev) => ({
                                ...prev,
                                [order.id]: !prev[order.id],
                              }))
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 hover:border-[#006c55] transition-colors"
                            title="Clique para revelar/ocultar código de suporte"
                          >
                            {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                            <span>{maskPickupCode(order.pickupCode, isRevealed)}</span>
                          </button>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <select
                            value={order.status}
                            disabled={updatingId === order.id}
                            onChange={(e) =>
                              handleStatusChange(order.id, e.target.value as PrintRequest['status'])
                            }
                            className="h-8 px-2.5 rounded-lg bg-white/85 dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <option value="pending">Na Fila</option>
                            <option value="printing">Imprimindo</option>
                            <option value="ready">Pronto</option>
                            <option value="cancelled">Cancelado</option>
                          </select>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {order.fileUrl && (
                              <a
                                href={order.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-8 h-8 rounded-lg bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-colors"
                                title="Abrir arquivo"
                              >
                                <ExternalLink size={13} />
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={updatingId === order.id}
                              onClick={() => handleToggleArchive(order)}
                              className="w-8 h-8 rounded-lg bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-colors"
                              title={order.archived ? 'Restaurar pedido' : 'Arquivar pedido'}
                            >
                              {order.archived ? <RotateCcw size={13} /> : <Archive size={13} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default OrdersAdmin;
