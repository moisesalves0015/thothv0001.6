import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Printer,
  Clock,
  CheckCircle2,
  FileText,
  ChevronLeft,
  Search,
  ShieldCheck,
  LogOut,
  X,
  Play,
  Users,
  Send,
  Download,
  DollarSign,
  TrendingUp,
  BarChart3,
  Package,
  MessageSquare,
  Layers,
  Copy,
  ExternalLink,
  Sun,
  Moon,
  Droplets,
  Inbox,
  Power,
  Store,
  ShoppingBag,
  Phone,
  Archive,
  XCircle,
  Eye,
  Zap,
  Loader2,
  MessageCircle,
  FileDown,
} from 'lucide-react';
import { PrintService } from '../../modules/print/print.service';
import { PrintChatService } from '../../modules/print/print-chat.service';
import { PrinterService, PrinterStation } from '../../modules/print/printer.service';
import { generatePrintReceiptPdf } from '../../modules/print/print-receipt.pdf';
import { PrintRequest, PrintRequestMessage } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { toast } from 'sonner';
import ShopStorefrontEditor from './components/ShopStorefrontEditor';
import ShopCatalogManager from './components/ShopCatalogManager';

type CrmTab = 'kanban' | 'catalog' | 'storefront' | 'clients' | 'analytics';

interface CustomerSummary {
  key: string;
  name: string;
  phone?: string;
  email?: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: number;
  isGuest: boolean;
}

const PrinterDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user: authUser, userProfile, loading } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();

  // Active CRM navigation tab
  const [activeTab, setActiveTab] = useState<CrmTab>('kanban');

  // Station & Orders state
  const [stationId, setStationId] = useState<string>('');
  const [currentStation, setCurrentStation] = useState<PrinterStation | null>(null);
  const [requests, setRequests] = useState<PrintRequest[]>([]);
  const [loadingStation, setLoadingStation] = useState(true);

  // Filters for Kanban
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'urgent' | 'normal'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);

  // Modals
  const [detailOrder, setDetailOrder] = useState<PrintRequest | null>(null);
  const [verifyOrder, setVerifyOrder] = useState<PrintRequest | null>(null);
  const [verifyCode, setVerifyCode] = useState('');

  // CRM Clients & Chat
  const [clientSearch, setClientSearch] = useState('');
  const [activeChat, setActiveChat] = useState<PrintRequest | null>(null);
  const [chatMessages, setChatMessages] = useState<PrintRequestMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Apply Thoth Home background (`auth-bg`) for consistent glassmorphism
  useEffect(() => {
    document.body.classList.add('auth-bg');
    return () => document.body.classList.remove('auth-bg');
  }, []);

  // Load current station & subscribe to its real-time orders
  useEffect(() => {
    const savedStationId = localStorage.getItem('thoth_station_id');
    if (!savedStationId) {
      navigate('/printers/login');
      return;
    }
    setStationId(savedStationId);

    let unsubOrders: (() => void) | null = null;
    const unsubStation = PrinterService.subscribeToStationByExternalId(
      savedStationId,
      (station) => {
        setCurrentStation(station);
        setLoadingStation(false);

        if (station && !unsubOrders) {
          const isAdmin = userProfile?.role?.toLowerCase() === 'admin';
          unsubOrders = PrintService.subscribeToShopOrders(
            station.stationId,
            station.ownerEmail,
            isAdmin,
            setRequests
          );
        }
      },
      () => setLoadingStation(false)
    );

    return () => {
      unsubStation();
      if (unsubOrders) unsubOrders();
    };
  }, [navigate, userProfile, loading]);

  // Subscribe to chat messages for selected order
  useEffect(() => {
    if (!activeChat) return;
    const unsub = PrintChatService.subscribeToMessages(activeChat.id, setChatMessages);
    return () => unsub();
  }, [activeChat]);

  // Subscribe to unread counts across active requests
  useEffect(() => {
    if (!authUser || requests.length === 0) return;
    const activeReqs = requests.filter((r) => !r.archived).slice(0, 30);
    const unsubs = activeReqs.map((req) =>
      PrintChatService.subscribeToUnreadCount(req.id, authUser.uid, (count) => {
        setUnreadCounts((prev) => ({ ...prev, [req.id]: count }));
      })
    );
    return () => unsubs.forEach((u) => u());
  }, [authUser, requests]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const totalUnread = useMemo(
    () => (Object.values(unreadCounts) as number[]).reduce((acc, n) => acc + (n || 0), 0),
    [unreadCounts]
  );

  // Actions
  const moveRequest = async (id: string, newStatus: PrintRequest['status']) => {
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status: newStatus } : r)));
    try {
      await PrintService.updateStatus(id, newStatus);
      const label =
        newStatus === 'printing'
          ? 'Pedido movido para Imprimindo'
          : newStatus === 'ready'
            ? 'Pedido pronto para retirada!'
            : newStatus === 'cancelled'
              ? 'Pedido cancelado'
              : 'Pedido retornado à fila';
      toast.success(label);
    } catch (err) {
      console.error('Erro ao mover pedido:', err);
      toast.error('Erro ao atualizar status do pedido.');
    }
  };

  const toggleShopStatus = async () => {
    if (!currentStation) return;
    const nextOpen = !currentStation.isOpen;
    try {
      await PrinterService.updateStation(currentStation.id, { isOpen: nextOpen });
      toast.success(nextOpen ? 'Gráfica ABERTA para novos pedidos!' : 'Gráfica fechada temporariamente.');
    } catch (err) {
      console.error('Erro ao alterar status da gráfica:', err);
      toast.error('Não foi possível alterar o status.');
    }
  };

  const handleConfirmDelivery = async () => {
    if (!verifyOrder) return;
    if (verifyCode.trim() !== String(verifyOrder.pickupCode || '').trim()) {
      toast.error('Código de retirada inválido. Confirme os 4 dígitos com o cliente.');
      return;
    }
    try {
      await PrintService.toggleArchive(verifyOrder.id, true);
      setVerifyOrder(null);
      setVerifyCode('');
      toast.success('Retirada validada e pedido concluído!');
    } catch {
      toast.error('Erro ao arquivar pedido.');
    }
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || !activeChat) return;
    try {
      await PrintChatService.sendMessage(activeChat.id, chatInput.trim(), 'shop');
      setChatInput('');
    } catch {
      toast.error('Erro ao enviar mensagem.');
    }
  };

  const getQueuePosition = (req: PrintRequest): number => {
    if (req.status !== 'pending') return 0;
    return PrintService.calculateQueuePosition(requests, req);
  };

  // Filtered Orders for Kanban
  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests
      .filter((r) => {
        const matchesArchive = showArchived ? Boolean(r.archived) : !r.archived;
        const matchesPriority = priorityFilter === 'all' || r.priority === priorityFilter;
        const matchesSearch =
          !q ||
          (r.fileName || '').toLowerCase().includes(q) ||
          (r.customerName || '').toLowerCase().includes(q) ||
          (r.pickupCode || '').toLowerCase().includes(q) ||
          (r.serviceName || '').toLowerCase().includes(q);
        return matchesArchive && matchesPriority && matchesSearch;
      })
      .sort((a, b) => {
        if (a.priority === 'urgent' && b.priority !== 'urgent') return -1;
        if (a.priority !== 'urgent' && b.priority === 'urgent') return 1;
        return (a.timestamp || 0) - (b.timestamp || 0);
      });
  }, [requests, searchQuery, priorityFilter, showArchived]);

  // Real KPIs & Analytics
  const stats = useMemo(() => {
    const now = new Date();
    const validCompleted = requests.filter((r) => r.status === 'ready');
    const dailyCompleted = validCompleted.filter((r) => {
      const d = new Date(r.timestamp);
      return (
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear()
      );
    });
    const monthlyCompleted = validCompleted.filter((r) => {
      const d = new Date(r.timestamp);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });

    const totalRevenue = validCompleted.reduce((acc, r) => acc + (r.totalPrice || 0), 0);
    const dailyRevenue = dailyCompleted.reduce((acc, r) => acc + (r.totalPrice || 0), 0);
    const monthlyRevenue = monthlyCompleted.reduce((acc, r) => acc + (r.totalPrice || 0), 0);
    const activeRequests = requests.filter((r) => !r.archived);

    return {
      dailyRevenue,
      monthlyRevenue,
      totalRevenue,
      pendingJobs: activeRequests.filter((r) => r.status === 'pending').length,
      printingJobs: activeRequests.filter((r) => r.status === 'printing').length,
      readyJobs: activeRequests.filter((r) => r.status === 'ready').length,
      completedToday: dailyCompleted.length,
      completedTotal: validCompleted.length,
      avgOrderValue: validCompleted.length > 0 ? totalRevenue / validCompleted.length : 0,
      completionRate: requests.length > 0 ? (validCompleted.length / requests.length) * 100 : 0,
      commissionRate: currentStation?.commissionRate ?? 0,
    };
  }, [requests, currentStation?.commissionRate]);

  // 7-Day Real Revenue Series & Breakdown
  const analyticsData = useMemo(() => {
    const today = new Date();
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const key = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const dayOrders = requests.filter((r) => {
        if (r.status !== 'ready') return false;
        return new Date(r.timestamp).toISOString().split('T')[0] === key;
      });
      const revenue = dayOrders.reduce((acc, r) => acc + (r.totalPrice || 0), 0);
      return { key, label, count: dayOrders.length, revenue };
    });

    const maxRevenue = Math.max(1, ...days.map((d) => d.revenue));

    // Demand by service name
    const byServiceMap: Record<string, { name: string; count: number; revenue: number }> = {};
    requests
      .filter((r) => r.status !== 'cancelled')
      .forEach((r) => {
        const key = r.serviceName || 'Impressão Padrão';
        if (!byServiceMap[key]) byServiceMap[key] = { name: key, count: 0, revenue: 0 };
        byServiceMap[key].count += 1;
        byServiceMap[key].revenue += r.totalPrice || 0;
      });

    const byService = Object.values(byServiceMap).sort((a, b) => b.count - a.count);
    const onlineCount = requests.filter((r) => r.paymentMethod === 'paid').length;
    const pickupCount = requests.filter((r) => r.paymentMethod !== 'paid').length;

    return { days, maxRevenue, byService, onlineCount, pickupCount };
  }, [requests]);

  // Real Customer Directory aggregated from Orders (CRM)
  const customers: CustomerSummary[] = useMemo(() => {
    const map: Record<string, CustomerSummary> = {};
    requests.forEach((r) => {
      const key =
        r.customerId && r.customerId !== 'guest' && r.customerId !== 'anonymous'
          ? r.customerId
          : `${(r.customerName || 'Visitante').toLowerCase()}_${(r.customerPhone || '').replace(/\D/g, '')}`;

      if (!map[key]) {
        map[key] = {
          key,
          name: r.customerName || 'Cliente',
          phone: r.customerPhone,
          email: r.customerEmail,
          ordersCount: 0,
          totalSpent: 0,
          lastOrderAt: r.timestamp || 0,
          isGuest: !r.customerId || r.customerId === 'guest' || r.customerId === 'anonymous',
        };
      }
      map[key].ordersCount += 1;
      if (r.status !== 'cancelled') map[key].totalSpent += r.totalPrice || 0;
      if ((r.timestamp || 0) > map[key].lastOrderAt) map[key].lastOrderAt = r.timestamp || 0;
      if (r.customerPhone && !map[key].phone) map[key].phone = r.customerPhone;
      if (r.customerEmail && !map[key].email) map[key].email = r.customerEmail;
    });

    const q = clientSearch.trim().toLowerCase();
    return Object.values(map)
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.lastOrderAt - a.lastOrderAt);
  }, [requests, clientSearch]);

  const handleExportCsv = () => {
    const headers = ['ID', 'Data', 'Cliente', 'Telefone', 'Servico', 'Arquivo', 'Paginas', 'Copias', 'Valor', 'Pagamento', 'Status'];
    const rows = requests.map((r) => [
      r.id.slice(-8).toUpperCase(),
      new Date(r.timestamp).toLocaleString('pt-BR'),
      `"${(r.customerName || '').replace(/"/g, '""')}"`,
      `"${(r.customerPhone || '').replace(/"/g, '""')}"`,
      `"${(r.serviceName || 'Impressão').replace(/"/g, '""')}"`,
      `"${(r.fileName || '').replace(/"/g, '""')}"`,
      r.pages,
      r.copies || 1,
      (r.totalPrice || 0).toFixed(2),
      r.paymentMethod === 'paid' ? 'PIX/Online' : 'Balcão',
      r.status,
    ]);
    const csv = [headers.join(';'), ...rows.map((row) => row.join(';'))].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_${currentStation?.stationId || 'grafica'}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Relatório CSV exportado!');
  };

  const openWhatsAppClient = (phone?: string, customerName?: string, order?: PrintRequest) => {
    const raw = (phone || '').replace(/\D/g, '');
    if (!raw) {
      toast.info('Este cliente não informou telefone/WhatsApp.');
      return;
    }
    const clean = raw.startsWith('55') ? raw : `55${raw}`;
    const text = encodeURIComponent(
      order
        ? `Olá ${customerName || ''}! Aqui é da ${currentStation?.name}. Sobre seu pedido (${order.fileName}, cód. ${order.pickupCode}): `
        : `Olá ${customerName || ''}! Aqui é da ${currentStation?.name}.`
    );
    window.open(`https://wa.me/${clean}?text=${text}`, '_blank');
  };

  if (loadingStation) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="liquid-glass rounded-[24px] p-8 text-center max-w-sm w-full">
          <Loader2 className="w-10 h-10 text-[#006c55] dark:text-emerald-400 animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">Carregando CRM da Gráfica...</p>
        </div>
      </div>
    );
  }

  const publicShopUrl = currentStation ? `${window.location.origin}/#/pd/${currentStation.stationId}` : '';

  return (
    <div className="min-h-screen w-full flex flex-col items-center px-3 sm:px-6 pt-3 sm:pt-5 pb-12 selection:bg-[#006c55]/25">
      <div className="w-full max-w-[1220px] flex flex-col gap-5 animate-in fade-in duration-500">
        {/* TOPBAR CRM EM LIQUID GLASS */}
        <header className="sticky top-3 z-40 liquid-glass rounded-[22px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/home')}
              className="w-9 h-9 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#006c55] transition-all active:scale-95"
              title="Voltar ao Thoth"
            >
              <ChevronLeft size={18} />
            </button>

            <div className="w-10 h-10 rounded-2xl bg-[#006c55]/12 border border-[#006c55]/20 overflow-hidden flex items-center justify-center text-[#006c55] dark:text-emerald-400 flex-shrink-0">
              {currentStation?.logoUrl ? (
                <img src={currentStation.logoUrl} alt={currentStation.name} className="w-full h-full object-cover" />
              ) : (
                <Printer size={19} />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-[-0.02em] truncate">
                  {currentStation?.name || 'CRM da Gráfica'}
                </h1>
                <span className="hidden sm:inline text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-900/5 dark:bg-white/10 text-slate-500 dark:text-slate-300">
                  {currentStation?.stationId || stationId}
                </span>
              </div>
              <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#006c55] dark:text-emerald-400">
                crm & gestão da vitrine
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle Status Aberta/Fechada */}
            <button
              type="button"
              onClick={toggleShopStatus}
              className={`h-9 px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all active:scale-95 ${
                currentStation?.isOpen
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-[#006c55] dark:text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-600 dark:text-rose-300'
              }`}
              title="Alternar status da gráfica na vitrine pública"
            >
              <Power size={13} />
              <span>{currentStation?.isOpen ? 'Aberta' : 'Fechada'}</span>
            </button>

            {publicShopUrl && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(publicShopUrl);
                    toast.success('Link público da vitrine copiado!');
                  }}
                  className="h-9 px-3 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 hover:border-[#006c55] transition-all"
                  title="Copiar link público da gráfica"
                >
                  <Copy size={13} />
                  <span className="hidden md:inline">Copiar Link</span>
                </button>
                <a
                  href={publicShopUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="h-9 px-3 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-all"
                >
                  <ExternalLink size={13} />
                  <span>Vitrine Pública</span>
                </a>
              </>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:text-[#006c55]"
              title="Alternar Tema"
            >
              {isDarkMode ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('thoth_station_id');
                navigate('/printers/login');
              }}
              className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-all"
              title="Sair do Terminal"
            >
              <LogOut size={15} />
            </button>
          </div>
        </header>

        {/* NAVEGAÇÃO PRINCIPAL DO CRM EM PÍLULAS LIQUID GLASS */}
        <nav className="liquid-glass rounded-[20px] p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {[
            { id: 'kanban' as const, label: 'Fila & Pedidos', icon: Package, badge: stats.pendingJobs + stats.printingJobs },
            { id: 'catalog' as const, label: 'Catálogo & Produtos', icon: ShoppingBag, badge: currentStation?.services?.length || 0 },
            { id: 'storefront' as const, label: 'Editar Vitrine Pública', icon: Store },
            { id: 'clients' as const, label: 'Clientes & Chat', icon: Users, badge: totalUnread > 0 ? totalUnread : undefined, highlight: totalUnread > 0 },
            { id: 'analytics' as const, label: 'Financeiro & Relatórios', icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#006c55] text-white shadow-md shadow-[#006c55]/20'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : tab.highlight
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* CONTEÚDO DAS ABAS */}
        <AnimatePresence mode="wait">
          {/* ABA 1 — FILA & OPERAÇÃO (KANBAN) */}
          {activeTab === 'kanban' && (
            <motion.div
              key="kanban"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-5"
            >
              {/* KPI Strip em Liquid Glass */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  {
                    label: 'Receita Hoje',
                    value: `R$ ${stats.dailyRevenue.toFixed(2).replace('.', ',')}`,
                    sub: `${stats.completedToday} entregas hoje`,
                    icon: DollarSign,
                    accent: 'text-[#006c55] dark:text-emerald-400',
                  },
                  {
                    label: 'Receita do Mês',
                    value: `R$ ${stats.monthlyRevenue.toFixed(2).replace('.', ',')}`,
                    sub: `Ticket médio R$ ${stats.avgOrderValue.toFixed(2).replace('.', ',')}`,
                    icon: TrendingUp,
                    accent: 'text-sky-600 dark:text-sky-400',
                  },
                  {
                    label: 'Fila Ativa',
                    value: `${stats.pendingJobs + stats.printingJobs}`,
                    sub: `${stats.pendingJobs} pendentes · ${stats.printingJobs} imprimindo`,
                    icon: Clock,
                    accent: 'text-amber-600 dark:text-amber-400',
                  },
                  {
                    label: 'Prontos p/ Retirada',
                    value: `${stats.readyJobs}`,
                    sub: `${stats.completedTotal} concluídos no total`,
                    icon: CheckCircle2,
                    accent: 'text-emerald-600 dark:text-emerald-400',
                  },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div key={kpi.label} className="liquid-glass rounded-[22px] p-4 flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400 block">
                          {kpi.label}
                        </span>
                        <div className={`text-xl sm:text-2xl font-bold mt-1 tabular-nums ${kpi.accent}`}>
                          {kpi.value}
                        </div>
                        <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block mt-0.5">
                          {kpi.sub}
                        </span>
                      </div>
                      <div className="w-9 h-9 rounded-2xl bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-500">
                        <Icon size={16} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Barra de Busca e Filtros */}
              <div className="liquid-glass rounded-[20px] p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-[220px]">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar por cliente, arquivo, serviço ou código de retirada..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  {(['all', 'urgent', 'normal'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriorityFilter(p)}
                      className={`h-9 px-3 rounded-xl text-[11px] font-semibold border transition-all ${
                        priorityFilter === p
                          ? 'bg-[#006c55] text-white border-[#006c55]'
                          : 'bg-white/75 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {p === 'all' ? 'Todos' : p === 'urgent' ? 'Urgentes' : 'Normal'}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setShowArchived(!showArchived)}
                    className={`h-9 px-3 rounded-xl text-[11px] font-semibold border flex items-center gap-1.5 transition-all ${
                      showArchived
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                        : 'bg-white/75 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Archive size={13} />
                    {showArchived ? 'Vendo Entregues/Arquivados' : 'Ver Arquivados'}
                  </button>
                </div>
              </div>

              {/* KANBAN 3 COLUNAS EM LIQUID GLASS */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                {(
                  [
                    { id: 'pending', label: 'Na Fila (Pendentes)', dot: 'bg-amber-400' },
                    { id: 'printing', label: 'Em Produção', dot: 'bg-blue-500 animate-pulse' },
                    { id: 'ready', label: 'Prontos p/ Retirada', dot: 'bg-emerald-500' },
                  ] as const
                ).map((col) => {
                  const colOrders = filteredRequests.filter((r) => r.status === col.id);
                  return (
                    <div
                      key={col.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverColumn(col.id);
                      }}
                      onDragLeave={() => setDragOverColumn(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        const orderId = e.dataTransfer.getData('requestId');
                        if (orderId) moveRequest(orderId, col.id);
                        setDragOverColumn(null);
                      }}
                      className={`liquid-glass rounded-[24px] p-3.5 min-h-[420px] flex flex-col gap-3 transition-all ${
                        dragOverColumn === col.id ? 'ring-2 ring-[#006c55]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-200/60 dark:border-white/10">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                            {col.label}
                          </h3>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                          {colOrders.length}
                        </span>
                      </div>

                      <div className="space-y-2.5 flex-1 max-h-[62vh] overflow-y-auto no-scrollbar pr-0.5">
                        {colOrders.length === 0 ? (
                          <div className="h-32 rounded-2xl border border-dashed border-slate-300/70 dark:border-white/10 flex flex-col items-center justify-center text-slate-400">
                            <Inbox size={20} className="mb-1 opacity-60" />
                            <span className="text-[10px] font-semibold uppercase tracking-widest">Sem pedidos</span>
                          </div>
                        ) : (
                          colOrders.map((req) => (
                            <div
                              key={req.id}
                              draggable
                              onDragStart={(e) => e.dataTransfer.setData('requestId', req.id)}
                              className={`thoth-card-surface rounded-2xl bg-white dark:bg-slate-900 border p-3 space-y-2.5 cursor-grab active:cursor-grabbing ${
                                req.priority === 'urgent'
                                  ? 'border-amber-400/80 ring-1 ring-amber-400/30'
                                  : 'border-slate-200/85 dark:border-white/10'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    {req.priority === 'urgent' && (
                                      <Zap size={12} className="text-amber-500 flex-shrink-0" />
                                    )}
                                    <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate" title={req.fileName}>
                                      {req.fileName}
                                    </h4>
                                  </div>
                                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate mt-0.5">
                                    {req.customerName || 'Cliente'} {req.source === 'public_storefront' && '· Vitrine'}
                                  </p>
                                  <p className="text-[10px] text-slate-400 truncate">
                                    {req.serviceName || 'Impressão'} · {req.pages} pgs · {req.copies || 1}x
                                  </p>
                                </div>

                                <div className="text-right flex-shrink-0">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums block">
                                    R$ {(req.totalPrice || 0).toFixed(2).replace('.', ',')}
                                  </span>
                                  <span
                                    className={`text-[9.5px] font-bold ${
                                      req.paymentMethod === 'paid' ? 'text-[#006c55] dark:text-emerald-400' : 'text-amber-600'
                                    }`}
                                  >
                                    {req.paymentMethod === 'paid' ? 'PIX / Pago' : 'Balcão'}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-2 border-t border-dashed border-slate-200/80 dark:border-white/10 gap-1">
                                <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                                  {col.id === 'pending' && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 font-bold tabular-nums">
                                      #{getQueuePosition(req)}
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-0.5">
                                    <Droplets size={11} className={req.isColor ? 'text-sky-500' : 'text-slate-400'} />
                                    {req.isColor ? 'Cor' : 'P&B'}
                                  </span>
                                  {req.isDuplex && (
                                    <span className="inline-flex items-center gap-0.5 text-indigo-500">
                                      <Layers size={11} /> F/V
                                    </span>
                                  )}
                                  {req.pickupCode && (
                                    <span className="font-mono font-bold text-[#006c55] dark:text-emerald-400">
                                      {req.pickupCode}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setDetailOrder(req)}
                                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                                    title="Ver Detalhes Completos"
                                  >
                                    <Eye size={12} />
                                  </button>

                                  {req.fileUrl && (
                                    <a
                                      href={req.fileUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                                      title="Baixar Arquivo"
                                    >
                                      <Download size={12} />
                                    </a>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveChat(req);
                                      setActiveTab('clients');
                                    }}
                                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] relative"
                                    title="Chat do Pedido"
                                  >
                                    <MessageSquare size={12} />
                                    {(unreadCounts[req.id] || 0) > 0 && (
                                      <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-rose-500 text-white text-[8px] font-bold flex items-center justify-center">
                                        {unreadCounts[req.id]}
                                      </span>
                                    )}
                                  </button>

                                  {col.id === 'pending' && (
                                    <button
                                      type="button"
                                      onClick={() => moveRequest(req.id, 'printing')}
                                      className="p-1.5 rounded-lg bg-blue-500 text-white hover:bg-blue-600"
                                      title="Iniciar Produção"
                                    >
                                      <Play size={12} />
                                    </button>
                                  )}
                                  {col.id === 'printing' && (
                                    <button
                                      type="button"
                                      onClick={() => moveRequest(req.id, 'ready')}
                                      className="p-1.5 rounded-lg bg-[#006c55] text-white hover:bg-[#005a46]"
                                      title="Marcar como Pronto"
                                    >
                                      <CheckCircle2 size={12} />
                                    </button>
                                  )}
                                  {col.id === 'ready' && !req.archived && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setVerifyOrder(req);
                                        setVerifyCode('');
                                      }}
                                      className="p-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                                      title="Validar Código e Entregar"
                                    >
                                      <ShieldCheck size={12} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* ABA 2 — CATÁLOGO & PRODUTOS */}
          {activeTab === 'catalog' && currentStation && (
            <motion.div
              key="catalog"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <ShopCatalogManager station={currentStation} />
            </motion.div>
          )}

          {/* ABA 3 — EDITOR DA VITRINE PÚBLICA */}
          {activeTab === 'storefront' && currentStation && (
            <motion.div
              key="storefront"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <ShopStorefrontEditor station={currentStation} />
            </motion.div>
          )}

          {/* ABA 4 — CLIENTES & CHAT EM TEMPO REAL (CRM) */}
          {activeTab === 'clients' && (
            <motion.div
              key="clients"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
            >
              {/* Diretório de Clientes (5 cols) */}
              <div className="lg:col-span-5 liquid-glass rounded-[24px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white leading-none">
                      Base de Clientes ({customers.length})
                    </h3>
                    <span className="text-[9.5px] uppercase tracking-[0.2em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                      histórico consolidado de pedidos
                    </span>
                  </div>
                </div>

                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar cliente por nome, telefone ou e-mail..."
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                  />
                </div>

                <div className="space-y-2 max-h-[520px] overflow-y-auto no-scrollbar">
                  {customers.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">
                      Nenhum cliente registrado ainda.
                    </div>
                  ) : (
                    customers.map((c) => (
                      <div
                        key={c.key}
                        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.name}</span>
                            <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500">
                              {c.isGuest ? 'Vitrine' : 'Thoth'}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {c.ordersCount} {c.ordersCount === 1 ? 'pedido' : 'pedidos'} · LTV{' '}
                            <strong className="text-[#006c55] dark:text-emerald-400">
                              R$ {c.totalSpent.toFixed(2).replace('.', ',')}
                            </strong>
                          </p>
                          {(c.phone || c.email) && (
                            <p className="text-[10px] text-slate-400 truncate">
                              {c.phone || c.email}
                            </p>
                          )}
                        </div>

                        {c.phone && (
                          <button
                            type="button"
                            onClick={() => openWhatsAppClient(c.phone, c.name)}
                            className="h-8 px-2.5 rounded-xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 hover:bg-[#006c55] hover:text-white text-[11px] font-semibold flex items-center gap-1 flex-shrink-0 transition-all"
                          >
                            <MessageCircle size={12} /> Zap
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Central de Chat por Pedido (7 cols) */}
              <div className="lg:col-span-7 liquid-glass rounded-[24px] overflow-hidden flex flex-col h-[580px]">
                <div className="p-4 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between">
                  <div>
                    <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white leading-none">
                      {activeChat ? `Chat · ${activeChat.customerName}` : 'Central de Atendimento'}
                    </h3>
                    <span className="text-[9.5px] uppercase tracking-[0.2em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                      {activeChat ? `${activeChat.fileName} (Cód. ${activeChat.pickupCode || '----'})` : 'selecione um pedido para conversar'}
                    </span>
                  </div>

                  {activeChat && (
                    <button
                      type="button"
                      onClick={() => setActiveChat(null)}
                      className="h-8 px-3 rounded-xl bg-white/80 dark:bg-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Voltar à lista
                    </button>
                  )}
                </div>

                {!activeChat ? (
                  <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-2">
                    {requests.filter((r) => !r.archived).length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs">
                        <MessageSquare size={26} className="mb-2 opacity-50" />
                        Nenhum pedido ativo para chat.
                      </div>
                    ) : (
                      requests
                        .filter((r) => !r.archived)
                        .map((req) => (
                          <button
                            key={req.id}
                            type="button"
                            onClick={() => setActiveChat(req)}
                            className="w-full text-left rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 hover:border-[#006c55] p-3.5 flex items-center justify-between gap-3 transition-all"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {req.customerName || 'Cliente'}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {req.fileName} · Cód. {req.pickupCode || '----'}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {(unreadCounts[req.id] || 0) > 0 && (
                                <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                                  {unreadCounts[req.id]}
                                </span>
                              )}
                              <span className="text-[10px] text-slate-400">
                                {new Date(req.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                          </button>
                        ))
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-2.5">
                      {chatMessages.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-slate-400">
                          Nenhuma mensagem neste pedido ainda.
                        </div>
                      ) : (
                        chatMessages.map((msg) => {
                          const isShop = msg.senderRole === 'shop';
                          return (
                            <div key={msg.id} className={`flex ${isShop ? 'justify-end' : 'justify-start'}`}>
                              <div
                                className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl text-xs ${
                                  isShop
                                    ? 'bg-[#006c55] text-white rounded-br-sm'
                                    : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/70 dark:border-white/10 rounded-bl-sm'
                                }`}
                              >
                                <p className="break-words">{msg.text}</p>
                                <span className="text-[9px] opacity-70 mt-1 block">
                                  {new Date(msg.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={chatEndRef} />
                    </div>

                    <div className="p-3 border-t border-slate-200/60 dark:border-white/10 flex items-center gap-2">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                        placeholder="Digite uma resposta para o cliente..."
                        className="flex-1 h-10 px-3.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                      />
                      <button
                        type="button"
                        onClick={handleSendMessage}
                        className="w-10 h-10 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white flex items-center justify-center transition-all"
                      >
                        <Send size={15} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          )}

          {/* ABA 5 — FINANCEIRO & RELATÓRIOS */}
          {activeTab === 'analytics' && (
            <motion.div
              key="analytics"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-5"
            >
              {/* Resumo Financeiro Real */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="liquid-glass rounded-[22px] p-4">
                  <span className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-slate-500">Faturamento Bruto</span>
                  <div className="text-2xl font-bold text-[#006c55] dark:text-emerald-400 mt-1 tabular-nums">
                    R$ {stats.totalRevenue.toFixed(2).replace('.', ',')}
                  </div>
                </div>
                <div className="liquid-glass rounded-[22px] p-4">
                  <span className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-slate-500">Ticket Médio</span>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    R$ {stats.avgOrderValue.toFixed(2).replace('.', ',')}
                  </div>
                </div>
                <div className="liquid-glass rounded-[22px] p-4">
                  <span className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-slate-500">Taxa de Conclusão</span>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {stats.completionRate.toFixed(1)}%
                  </div>
                </div>
                <div className="liquid-glass rounded-[22px] p-4">
                  <span className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Líquido Estimado ({100 - stats.commissionRate}%)
                  </span>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                    R$ {(stats.totalRevenue * (1 - stats.commissionRate / 100)).toFixed(2).replace('.', ',')}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Gráfico 7 dias */}
                <div className="lg:col-span-7 liquid-glass rounded-[24px] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                        Receita dos Últimos 7 Dias
                      </h3>
                      <span className="text-[10px] text-slate-500">Pedidos concluídos por data</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="h-8 px-3 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-[11px] font-semibold flex items-center gap-1.5"
                    >
                      <FileDown size={13} /> Exportar CSV
                    </button>
                  </div>

                  <div className="h-52 flex items-end justify-between gap-2 pt-4">
                    {analyticsData.days.map((d) => {
                      const heightPct = Math.max(6, Math.round((d.revenue / analyticsData.maxRevenue) * 100));
                      return (
                        <div key={d.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                          <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                            {d.revenue > 0 ? `R$${d.revenue.toFixed(0)}` : '—'}
                          </span>
                          <div className="w-full max-w-[44px] bg-slate-200/60 dark:bg-white/5 rounded-t-xl h-36 flex items-end overflow-hidden">
                            <div
                              style={{ height: `${heightPct}%` }}
                              className="w-full bg-gradient-to-t from-[#006c55] to-emerald-400 rounded-t-xl transition-all duration-500"
                              title={`${d.label}: R$ ${d.revenue.toFixed(2)} (${d.count} pedidos)`}
                            />
                          </div>
                          <span className="text-[10px] font-semibold text-slate-500 tabular-nums">{d.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Demanda por Serviço + Meio de Pagamento */}
                <div className="lg:col-span-5 liquid-glass rounded-[24px] p-5 space-y-4">
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                    Demanda por Serviço
                  </h3>

                  <div className="space-y-3">
                    {analyticsData.byService.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">Sem dados de serviços ainda.</p>
                    ) : (
                      analyticsData.byService.slice(0, 6).map((item) => {
                        const pct = Math.round((item.count / Math.max(1, requests.length)) * 100);
                        return (
                          <div key={item.name} className="space-y-1">
                            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                              <span className="truncate">{item.name}</span>
                              <span className="tabular-nums text-[#006c55] dark:text-emerald-400">
                                {item.count} · R$ {item.revenue.toFixed(2)}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                              <div className="h-full bg-[#006c55] rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200/60 dark:border-white/10 grid grid-cols-2 gap-2.5 text-center">
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/60 p-3">
                      <span className="text-[10px] font-semibold uppercase text-slate-400 block">PIX / Online</span>
                      <span className="text-lg font-bold text-[#006c55] dark:text-emerald-400 tabular-nums">
                        {analyticsData.onlineCount}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/60 p-3">
                      <span className="text-[10px] font-semibold uppercase text-slate-400 block">No Balcão</span>
                      <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                        {analyticsData.pickupCount}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* MODAL DETALHES COMPLETOS DO PEDIDO */}
      <AnimatePresence>
        {detailOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setDetailOrder(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[26px] border border-white/70 dark:border-white/10 p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/10">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {detailOrder.fileName}
                  </h3>
                  <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#006c55] dark:text-emerald-400">
                    Pedido #{detailOrder.id.slice(-8).toUpperCase()} · Código {detailOrder.pickupCode || '----'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailOrder(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase block">Cliente</span>
                  <strong className="text-slate-900 dark:text-white">{detailOrder.customerName || 'Visitante'}</strong>
                  {detailOrder.customerPhone && (
                    <span className="text-[11px] text-slate-500 block">{detailOrder.customerPhone}</span>
                  )}
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase block">Serviço & Valor</span>
                  <strong className="text-[#006c55] dark:text-emerald-400">
                    R$ {(detailOrder.totalPrice || 0).toFixed(2).replace('.', ',')}
                  </strong>
                  <span className="text-[11px] text-slate-500 block">{detailOrder.serviceName || 'Impressão'}</span>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase block">Especificações</span>
                  <strong className="text-slate-900 dark:text-white">
                    {detailOrder.pages} pgs · {detailOrder.copies || 1}x · {detailOrder.isColor ? 'Colorido' : 'P&B'}
                  </strong>
                  <span className="text-[11px] text-slate-500 block">
                    {detailOrder.isDuplex ? 'Frente/Verso' : 'Frente Única'} · {detailOrder.nUp || 1} pág/folha
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase block">Papel & Acabamento</span>
                  <strong className="text-slate-900 dark:text-white">
                    {detailOrder.paperSize || 'A4'} · {detailOrder.paperType || 'Sulfite'}
                  </strong>
                  <span className="text-[11px] text-slate-500 block">
                    Encad.: {detailOrder.binding || 'none'}
                  </span>
                </div>
              </div>

              {detailOrder.notes && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-800 dark:text-amber-200">
                  <strong>Observação do cliente:</strong> {detailOrder.notes}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-1.5">
                  {detailOrder.fileUrl && (
                    <a
                      href={detailOrder.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-xl bg-[#006c55] text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Download size={13} /> Baixar Arquivo
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      generatePrintReceiptPdf(detailOrder, {
                        customerName: detailOrder.customerName,
                        customerEmail: detailOrder.customerEmail || detailOrder.customerPhone,
                        stationAddress: currentStation?.address,
                        isCover: false,
                      });
                    }}
                    className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <FileText size={13} /> Comprovante
                  </button>
                  {detailOrder.customerPhone && (
                    <button
                      type="button"
                      onClick={() => openWhatsAppClient(detailOrder.customerPhone, detailOrder.customerName, detailOrder)}
                      className="h-9 px-3 rounded-xl bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Phone size={13} /> WhatsApp
                    </button>
                  )}
                </div>

                {detailOrder.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await moveRequest(detailOrder.id, 'cancelled');
                      setDetailOrder(null);
                    }}
                    className="h-9 px-3 rounded-xl bg-rose-500/10 text-rose-600 text-xs font-semibold flex items-center gap-1 hover:bg-rose-500 hover:text-white transition-all"
                  >
                    <XCircle size={13} /> Cancelar
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL VALIDAR RETIRADA (4 DÍGITOS) */}
      <AnimatePresence>
        {verifyOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setVerifyOrder(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[28px] border border-white/70 dark:border-white/10 p-6 shadow-2xl text-center space-y-5"
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#006c55]/15 text-[#006c55] dark:text-emerald-400 flex items-center justify-center">
                <ShieldCheck size={28} />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Validar Retirada</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Peça ao cliente <strong>{verifyOrder.customerName}</strong> o código de 4 dígitos.
                </p>
              </div>
              <input
                type="text"
                maxLength={4}
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                placeholder="0000"
                className="w-full h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 border-2 border-slate-200 dark:border-white/10 text-center text-3xl font-black font-mono tracking-[0.45em] text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setVerifyOrder(null)}
                  className="flex-1 h-11 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelivery}
                  className="flex-1 h-11 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold shadow-md"
                >
                  Confirmar Entrega
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PrinterDashboard;
