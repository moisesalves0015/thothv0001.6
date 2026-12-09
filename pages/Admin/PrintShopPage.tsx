import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Printer,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Share2,
  MapPin,
  Phone,
  Mail,
  Globe,
  Instagram,
  Facebook,
  Linkedin,
  MessageCircle,
  Heart,
  Star,
  Package,
  Sparkles,
  ShoppingBag,
  Search,
  Download,
  Copy,
  Sun,
  Moon,
  ArrowLeft,
  Info,
  CreditCard,
  Truck,
  Zap,
  Loader2,
  FileText,
  XCircle,
  ExternalLink,
  Settings2,
  Send,
  ShieldCheck,
  Tag,
  ChevronRight,
  LogIn,
  Eye,
  EyeOff,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PrinterService,
  PrinterStation,
  ServiceItem,
  ServiceCategory,
  DEFAULT_SCHEDULE,
  DEFAULT_FINISHING_PRICES,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_DELIVERY_OPTIONS,
  createDefaultServices,
} from '../../modules/print/printer.service';
import { PrintService } from '../../modules/print/print.service';
import { PrintChatService } from '../../modules/print/print-chat.service';
import { generatePrintReceiptPdf } from '../../modules/print/print-receipt.pdf';
import { PrintRequest, PrintRequestMessage } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import OrderConfiguratorModal from '../Printers/components/OrderConfiguratorModal';

const CATEGORY_LABELS: Record<'all' | ServiceCategory, string> = {
  all: 'Todos',
  impressao: 'Impressão',
  encadernacao: 'Encadernação',
  papelaria: 'Papelaria',
  grande_formato: 'Pôsteres & Banners',
  fotografia: 'Fotografia',
  personalizados: 'Personalizados',
};

const DAY_LABELS: { key: keyof typeof DEFAULT_SCHEDULE; label: string; dayIndex: number }[] = [
  { key: 'monday', label: 'Segunda-feira', dayIndex: 1 },
  { key: 'tuesday', label: 'Terça-feira', dayIndex: 2 },
  { key: 'wednesday', label: 'Quarta-feira', dayIndex: 3 },
  { key: 'thursday', label: 'Quinta-feira', dayIndex: 4 },
  { key: 'friday', label: 'Sexta-feira', dayIndex: 5 },
  { key: 'saturday', label: 'Sábado', dayIndex: 6 },
  { key: 'sunday', label: 'Domingo', dayIndex: 0 },
];

const PAYMENT_LABELS: Record<string, string> = {
  pix: 'PIX',
  credit: 'Cartão de Crédito',
  debit: 'Cartão de Débito',
  cash: 'Dinheiro',
  boleto: 'Boleto',
};

const DELIVERY_LABELS: Record<string, string> = {
  pickup: 'Retirada no Balcão',
  delivery: 'Entrega no Campus',
  express: 'Produção Expressa',
};

const DEFAULT_COVER =
  'https://images.unsplash.com/photo-1586281380349-632531db7ed4?w=1400&q=80';

const PrintShopPage: React.FC = () => {
  const { stationId } = useParams<{ stationId: string }>();
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();

  // Core station state (live Firestore subscription - works without Thoth login!)
  const [station, setStation] = useState<PrinterStation | null>(null);
  const [loadingStation, setLoadingStation] = useState(true);
  const [stationError, setStationError] = useState<string | null>(null);

  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<'catalog' | 'orders' | 'about' | 'reviews'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | ServiceCategory>('all');
  const [configuringService, setConfiguringService] = useState<ServiceItem | null>(null);

  // Follow state (local persisted + Firestore counter)
  const [isFollowing, setIsFollowing] = useState(false);

  // Orders state (works for both logged-in Thoth users AND guest visitors via localStorage order IDs)
  const [orders, setOrders] = useState<PrintRequest[]>([]);
  const [guestOrderIds, setGuestOrderIds] = useState<string[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [revealedCodes, setRevealedCodes] = useState<Record<string, boolean>>({});

  // Order Chat modal (for logged-in users)
  const [chatOrder, setChatOrder] = useState<PrintRequest | null>(null);
  const [chatMessages, setChatMessages] = useState<PrintRequestMessage[]>([]);
  const [chatInput, setChatInput] = useState('');

  // New Review Form
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Apply Thoth Home background (`auth-bg`) so `liquid-glass` transparency & blur look identical to Home
  useEffect(() => {
    document.body.classList.add('auth-bg');
    return () => document.body.classList.remove('auth-bg');
  }, []);

  // Load follow preference & guest order IDs from localStorage
  useEffect(() => {
    if (!stationId) return;
    setIsFollowing(localStorage.getItem(`thoth_follow_shop_${stationId}`) === '1');
    try {
      const saved = JSON.parse(localStorage.getItem(`thoth_guest_orders_${stationId}`) || '[]');
      if (Array.isArray(saved)) setGuestOrderIds(saved);
    } catch {
      setGuestOrderIds([]);
    }
  }, [stationId]);

  useEffect(() => {
    if (userProfile?.fullName || user?.displayName) {
      setReviewAuthor(userProfile?.fullName || user?.displayName || '');
    }
  }, [user, userProfile]);

  // Subscribe to the real station in Firestore by :stationId
  useEffect(() => {
    if (!stationId) {
      setStationError('Identificador da gráfica não informado na URL.');
      setLoadingStation(false);
      return;
    }

    setLoadingStation(true);
    setStationError(null);

    const unsub = PrinterService.subscribeToStationByExternalId(
      stationId,
      (loaded) => {
        if (loaded) {
          setStation(loaded);
          setStationError(null);
        } else {
          setStation(null);
          setStationError('Esta gráfica não foi encontrada ou está temporariamente desativada.');
        }
        setLoadingStation(false);
      },
      () => {
        setStationError('Não foi possível carregar os dados da gráfica. Verifique sua conexão.');
        setLoadingStation(false);
      }
    );

    return () => unsub();
  }, [stationId]);

  // Subscribe to Orders: logged-in user orders for this station OR guest orders saved in localStorage
  useEffect(() => {
    if (!station) return;

    if (user) {
      setLoadingOrders(true);
      const unsub = PrintService.subscribeToUserRequests(user.uid, (allUserOrders) => {
        const shopOrders = allUserOrders.filter((o) => o.stationId === station.stationId);
        setOrders(shopOrders);
        setLoadingOrders(false);
      });
      return () => unsub();
    }

    // Guest mode (no Thoth login): subscribe to each order ID created in this browser
    if (guestOrderIds.length === 0) {
      setOrders([]);
      return;
    }

    setLoadingOrders(true);
    const mapById: Record<string, PrintRequest> = {};
    const unsubs = guestOrderIds.map((id) =>
      PrintService.subscribeToOrderById(id, (order) => {
        if (order && order.stationId === station.stationId) {
          mapById[order.id] = order;
        }
        const list = Object.values(mapById).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setOrders(list);
        setLoadingOrders(false);
      })
    );

    return () => unsubs.forEach((u) => u());
  }, [station, user, guestOrderIds]);

  // Order chat subscription (for authenticated users)
  useEffect(() => {
    if (!chatOrder || !user) return;
    const unsub = PrintChatService.subscribeToMessages(chatOrder.id, setChatMessages);
    return () => unsub();
  }, [chatOrder, user]);

  // Compute active catalog services (from Firestore CRM or smart defaults based on station real prices)
  const catalogServices: ServiceItem[] = useMemo(() => {
    if (!station) return [];
    const configured = Array.isArray(station.services) && station.services.length > 0
      ? station.services.filter((s) => s.isActive !== false)
      : createDefaultServices(station.prices);
    return configured;
  }, [station]);

  const filteredServices = useMemo(() => {
    return catalogServices.filter((svc) => {
      const cat = svc.category || (svc.type === 'poster' || svc.type === 'banner' ? 'grande_formato' : svc.type === 'photo' ? 'fotografia' : 'impressao');
      const matchesCat = selectedCategory === 'all' || cat === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        svc.name.toLowerCase().includes(q) ||
        (svc.description || '').toLowerCase().includes(q) ||
        (svc.specifications || []).some((spec) => spec.toLowerCase().includes(q));
      return matchesCat && matchesSearch;
    });
  }, [catalogServices, selectedCategory, searchQuery]);

  const schedule = useMemo(
    () => ({ ...DEFAULT_SCHEDULE, ...(station?.schedule || {}) }),
    [station?.schedule]
  );

  const finishingPrices = useMemo(
    () => ({ ...DEFAULT_FINISHING_PRICES, ...(station?.finishingPrices || {}) }),
    [station?.finishingPrices]
  );

  const paymentMethods = station?.paymentMethods?.length
    ? station.paymentMethods
    : DEFAULT_PAYMENT_METHODS;

  const deliveryOptions = station?.deliveryOptions?.length
    ? station.deliveryOptions
    : DEFAULT_DELIVERY_OPTIONS;

  const todayKey = useMemo(() => {
    const dayIdx = new Date().getDay();
    return DAY_LABELS.find((d) => d.dayIndex === dayIdx)?.key || 'monday';
  }, []);

  const isManagerOrAdmin = useMemo(() => {
    if (!user || !station) return false;
    const isAdmin = userProfile?.role?.toLowerCase() === 'admin';
    const isOwner =
      user.email?.toLowerCase() === station.ownerEmail?.toLowerCase();
    return isAdmin || isOwner;
  }, [user, userProfile, station]);

  const handleShare = async () => {
    if (!station) return;
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${station.name} · Thoth Print`,
          text: station.slogan || `Envie suas impressões online para ${station.name}`,
          url,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(url);
    toast.success('Link da vitrine copiado!');
  };

  const handleToggleFollow = async () => {
    if (!station || !stationId) return;
    const next = !isFollowing;
    setIsFollowing(next);
    localStorage.setItem(`thoth_follow_shop_${stationId}`, next ? '1' : '0');
    try {
      await PrinterService.incrementFollowers(station.id, station.followersCount || 0, next ? 1 : -1);
      toast.success(next ? `Você está seguindo ${station.name}!` : 'Deixou de seguir a gráfica.');
    } catch {
      // keep optimistic local state
    }
  };

  const handleWhatsApp = (customText?: string) => {
    const raw = (station?.whatsapp || station?.phoneNumber || '').replace(/\D/g, '');
    if (!raw) {
      toast.info('Esta gráfica ainda não cadastrou um número de WhatsApp.');
      return;
    }
    const phone = raw.startsWith('55') ? raw : `55${raw}`;
    const msg = encodeURIComponent(
      customText || `Olá ${station?.name}! Vim pela sua página no Thoth Print e gostaria de tirar uma dúvida.`
    );
    window.open(`https://wa.me/${phone}?text=${msg}`, '_blank');
  };

  const handleOrderCreated = (newOrder: PrintRequest) => {
    setOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);
    if (!user && stationId) {
      const updatedIds = [newOrder.id, ...guestOrderIds.filter((id) => id !== newOrder.id)].slice(0, 20);
      setGuestOrderIds(updatedIds);
      localStorage.setItem(`thoth_guest_orders_${stationId}`, JSON.stringify(updatedIds));
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!station) return;
    if (!reviewComment.trim()) {
      toast.error('Escreva um breve comentário sobre sua experiência.');
      return;
    }
    setSubmittingReview(true);
    try {
      await PrinterService.addReview(station.id, {
        authorName: reviewAuthor.trim() || 'Cliente Thoth Print',
        authorAvatar: user?.photoURL || undefined,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviewComment('');
      setReviewRating(5);
      toast.success('Avaliação publicada! Obrigado pelo feedback.');
    } catch (err) {
      console.error('Erro ao publicar avaliação:', err);
      toast.error('Não foi possível salvar sua avaliação agora.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSendChatMessage = async () => {
    if (!chatOrder || !chatInput.trim() || !user) return;
    try {
      await PrintChatService.sendMessage(chatOrder.id, chatInput.trim(), 'customer');
      setChatInput('');
    } catch {
      toast.error('Erro ao enviar mensagem.');
    }
  };

  const getStatusBadge = (status: PrintRequest['status']) => {
    switch (status) {
      case 'ready':
        return {
          label: 'Pronto p/ Retirada',
          dot: 'bg-emerald-500',
          cls: 'bg-emerald-500/12 text-[#006c55] dark:text-emerald-300 border-emerald-500/25',
        };
      case 'printing':
        return {
          label: 'Imprimindo',
          dot: 'bg-blue-500 animate-pulse',
          cls: 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/25',
        };
      case 'cancelled':
        return {
          label: 'Cancelado',
          dot: 'bg-rose-500',
          cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
        };
      default:
        return {
          label: 'Na Fila',
          dot: 'bg-amber-400',
          cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
        };
    }
  };

  // Loading Screen (Glassmorphism)
  if (loadingStation) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="liquid-glass rounded-[24px] p-8 flex flex-col items-center text-center max-w-sm w-full">
          <Loader2 className="w-10 h-10 text-[#006c55] dark:text-emerald-400 animate-spin mb-3" />
          <h2 className="text-[16px] font-semibold text-slate-900 dark:text-white">
            Carregando vitrine da gráfica...
          </h2>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#006c55] dark:text-emerald-400 mt-1">
            thoth print
          </p>
        </div>
      </div>
    );
  }

  // Error / Not Found Screen
  if (stationError || !station) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="liquid-glass rounded-[24px] p-8 max-w-md w-full text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <AlertTriangle size={28} />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Gráfica não encontrada
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {stationError || 'Verifique se o link da gráfica está correto ou tente novamente.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              onClick={() => navigate(user ? '/home' : '/')}
              className="h-10 px-5 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold transition-all"
            >
              Ir para o Início
            </button>
            <button
              onClick={() => navigate('/printers/login')}
              className="h-10 px-4 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold"
            >
              Sou Gráfica
            </button>
          </div>
        </div>
      </div>
    );
  }

  const quickPrintService = catalogServices[0];
  const reviewsList = Array.isArray(station.reviews) ? station.reviews : [];
  const ratingAvg = station.rating ?? (reviewsList.length > 0 ? Number((reviewsList.reduce((a, r) => a + r.rating, 0) / reviewsList.length).toFixed(1)) : 5.0);

  return (
    <div className="min-h-screen w-full flex flex-col items-center pb-14 px-3 sm:px-6 pt-3 sm:pt-5 selection:bg-[#006c55]/25">
      {/* Container principal com a MESMA largura da página Home (1005px) */}
      <div className="w-full lg:w-[1005px] flex flex-col gap-[20px] animate-in fade-in duration-500">
        {/* TOPBAR FLUTUANTE EM LIQUID GLASS */}
        <header className="sticky top-3 z-40 liquid-glass rounded-[20px] px-3.5 sm:px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate(user ? '/home' : '/')}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 transition-all active:scale-95 flex-shrink-0"
              title={user ? 'Voltar para Home' : 'Início Thoth'}
            >
              <ArrowLeft size={15} />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-xl bg-[#006c55] text-white flex items-center justify-center shadow-sm flex-shrink-0">
                <Printer size={14} />
              </div>
              <div className="leading-none truncate">
                <span className="text-[15px] font-black tracking-tight text-slate-900 dark:text-white">
                  thoth <span className="text-[#006c55] dark:text-emerald-400">print</span>
                </span>
                <span className="hidden sm:inline text-[11px] font-medium text-slate-500 dark:text-slate-400 ml-2">
                  / {station.stationId}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                station.isOpen
                  ? 'bg-emerald-500/12 text-[#006c55] dark:text-emerald-300 border-emerald-500/25'
                  : 'bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/25'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${station.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              {station.isOpen ? 'Aberta agora' : 'Fechada no momento'}
            </span>

            {isManagerOrAdmin && (
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem('thoth_station_id', station.stationId);
                  navigate('/printers/dashboard');
                }}
                className="h-8 px-3 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold flex items-center gap-1.5 hover:opacity-90 transition-all"
                title="Abrir CRM desta gráfica"
              >
                <Settings2 size={13} />
                <span className="hidden sm:inline">Gerenciar CRM</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
              title={isDarkMode ? 'Modo Claro' : 'Modo Escuro'}
            >
              {isDarkMode ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
              title="Compartilhar vitrine"
            >
              <Share2 size={14} />
            </button>

            {!user && (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="h-8 px-3 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white text-[11px] font-semibold flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
              >
                <LogIn size={13} />
                <span>Entrar</span>
              </button>
            )}
          </div>
        </header>

        {/* AVISO / ANÚNCIO RÁPIDO CONFIGURÁVEL NO CRM */}
        {station.announcement && (
          <div className="liquid-glass rounded-[18px] px-4 py-2.5 flex items-center justify-between gap-3 border border-[#006c55]/25">
            <div className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-100">
              <span className="w-6 h-6 rounded-full bg-[#006c55]/15 text-[#006c55] dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                <Sparkles size={13} />
              </span>
              <span>{station.announcement}</span>
            </div>
            {station.discounts?.active && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#006c55] text-white text-[10px] font-bold whitespace-nowrap">
                {station.discounts.percentage}% OFF
              </span>
            )}
          </div>
        )}

        {/* CAIXA 1 — HERO DO PERFIL DA GRÁFICA (LIQUID GLASS) */}
        <section className="liquid-glass rounded-[24px] overflow-hidden">
          {/* Capa */}
          <div className="relative h-36 sm:h-48 w-full overflow-hidden">
            <img
              src={station.coverImageUrl || DEFAULT_COVER}
              alt={`Capa ${station.name}`}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent" />

            {/* Badges sobre a capa */}
            <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/45 backdrop-blur-md text-white text-[10px] font-semibold border border-white/15">
                <ShieldCheck size={12} className="text-emerald-400" />
                Gráfica Parceira Verificada
              </span>

              {station.discounts?.active && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold shadow-lg">
                  <Tag size={11} />
                  {station.discounts.label || 'Promoção'}: {station.discounts.percentage}% OFF
                </span>
              )}
            </div>
          </div>

          {/* Informações do Perfil */}
          <div className="px-4 sm:px-6 pb-5 pt-0">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-10 sm:-mt-12 relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-end gap-3.5">
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] bg-white dark:bg-slate-900 p-1.5 shadow-xl border border-white/80 dark:border-white/15 flex-shrink-0">
                  {station.logoUrl ? (
                    <img
                      src={station.logoUrl}
                      alt={station.name}
                      className="w-full h-full rounded-[16px] object-cover"
                    />
                  ) : (
                    <div className="w-full h-full rounded-[16px] bg-[#006c55]/10 dark:bg-emerald-500/15 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                      <Printer size={32} />
                    </div>
                  )}
                  <span
                    className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center text-white ${
                      station.isOpen ? 'bg-[#006c55]' : 'bg-rose-500'
                    }`}
                    title={station.isOpen ? 'Aberta' : 'Fechada'}
                  >
                    <CheckCircle2 size={13} />
                  </span>
                </div>

                <div className="pt-1 sm:pb-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl sm:text-[26px] font-bold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight">
                      {station.name}
                    </h1>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] px-2 py-0.5 rounded-full bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                      {station.stationId}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13.5px] text-slate-600 dark:text-slate-300 max-w-xl">
                    {station.slogan || 'Impressão rápida e acabamento profissional para seus materiais acadêmicos.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11.5px] font-medium text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Star size={13} className="text-amber-400 fill-amber-400" />
                      <strong className="text-slate-900 dark:text-white">{ratingAvg.toFixed(1)}</strong>
                      <span className="opacity-70">({station.reviewsCount ?? reviewsList.length} avaliações)</span>
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={13} className="text-[#006c55] dark:text-emerald-400" />
                      Resposta {station.averageResponseTime || '~10 min'}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={13} className="text-[#006c55] dark:text-emerald-400" />
                      <span className="truncate max-w-[220px]">{station.address || 'Campus'}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Ações do Hero */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {quickPrintService && (
                  <button
                    type="button"
                    disabled={!station.isOpen}
                    onClick={() => setConfiguringService(quickPrintService)}
                    className="h-10 px-4 rounded-xl bg-[#006c55] hover:bg-[#005a46] disabled:opacity-45 text-white text-xs font-semibold shadow-lg shadow-[#006c55]/20 flex items-center gap-2 transition-all active:scale-95"
                  >
                    <Zap size={15} />
                    Enviar Arquivo Agora
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleWhatsApp()}
                  className="h-10 px-3.5 rounded-xl bg-white/85 dark:bg-slate-800/85 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 hover:border-[#006c55] text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
                >
                  <MessageCircle size={15} className="text-[#006c55] dark:text-emerald-400" />
                  WhatsApp
                </button>

                <button
                  type="button"
                  onClick={handleToggleFollow}
                  className={`h-10 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 ${
                    isFollowing
                      ? 'bg-rose-500/12 border-rose-500/35 text-rose-600 dark:text-rose-300'
                      : 'bg-white/85 dark:bg-slate-800/85 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-rose-400'
                  }`}
                >
                  <Heart size={14} className={isFollowing ? 'fill-current' : ''} />
                  <span>{isFollowing ? 'Seguindo' : 'Seguir'}</span>
                  {(station.followersCount || 0) > 0 && (
                    <span className="text-[10px] opacity-75 tabular-nums">({station.followersCount})</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* LAYOUT EM DUAS COLUNAS INSPIRADO NA HOME (660px + 315px, gap 30px) */}
        <div className="flex flex-col lg:flex-row gap-[24px] lg:gap-[30px] w-full items-start">
          {/* COLUNA PRINCIPAL (ESQUERDA - 660px no Desktop) */}
          <div className="w-full lg:w-[660px] flex flex-col gap-[20px]">
            {/* CAIXA DE ABAS + CONTEÚDO PRINCIPAL EM LIQUID GLASS */}
            <section className="liquid-glass rounded-[24px] p-4 sm:p-5 flex flex-col gap-4">
              {/* Cabeçalho + Abas estilo Thoth */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/60 dark:border-white/10">
                <div>
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    {activeTab === 'catalog' && 'Catálogo de Serviços'}
                    {activeTab === 'orders' && 'Meus Pedidos'}
                    {activeTab === 'about' && 'Sobre a Gráfica'}
                    {activeTab === 'reviews' && 'Avaliações de Clientes'}
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                    {activeTab === 'catalog' && `${catalogServices.length} serviços disponíveis`}
                    {activeTab === 'orders' && (user ? 'sincronizado com sua conta' : 'pedidos feitos neste dispositivo')}
                    {activeTab === 'about' && 'horários, endereço e diferenciais'}
                    {activeTab === 'reviews' && 'opinião de quem imprime aqui'}
                  </span>
                </div>

                {/* Pills de Navegação */}
                <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-900/5 dark:bg-white/[0.06] overflow-x-auto no-scrollbar">
                  {[
                    { id: 'catalog', label: 'Catálogo', icon: ShoppingBag },
                    { id: 'orders', label: `Pedidos${orders.length ? ` (${orders.length})` : ''}`, icon: Package },
                    { id: 'about', label: 'Sobre', icon: Info },
                    { id: 'reviews', label: 'Avaliações', icon: Star },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id as any)}
                        className={`px-3 py-1.5 rounded-xl text-[11.5px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                          active
                            ? 'bg-[#006c55] text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon size={13} />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <AnimatePresence mode="wait">
                {/* ABA 1 — CATÁLOGO DE PRODUTOS E SERVIÇOS */}
                {activeTab === 'catalog' && (
                  <motion.div
                    key="catalog"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-4"
                  >
                    {/* Busca + Filtro de Categoria */}
                    <div className="space-y-2.5">
                      <div className="relative">
                        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Buscar impressão, encadernação, banner, cartão..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full h-10 pl-10 pr-4 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55] transition-all"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {(Object.keys(CATEGORY_LABELS) as ('all' | ServiceCategory)[]).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategory(cat)}
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-all ${
                              selectedCategory === cat
                                ? 'bg-[#006c55]/12 dark:bg-emerald-500/20 border-[#006c55] text-[#006c55] dark:text-emerald-300'
                                : 'bg-white/60 dark:bg-slate-800/50 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                            }`}
                          >
                            {CATEGORY_LABELS[cat]}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Grid de Cards de Produtos (thoth-card-surface) */}
                    {filteredServices.length === 0 ? (
                      <div className="py-10 text-center space-y-2">
                        <ShoppingBag size={28} className="mx-auto text-slate-400" />
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                          Nenhum serviço encontrado
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Tente limpar os filtros ou buscar por outro termo.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {filteredServices.map((svc) => (
                          <div
                            key={svc.id}
                            onClick={() => setConfiguringService(svc)}
                            className="thoth-card-surface group/card rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-white/[0.1] hover:border-[#006c55]/45 dark:hover:border-emerald-400/40 overflow-hidden flex flex-col cursor-pointer"
                          >
                            {/* Imagem do Produto */}
                            <div className="relative h-36 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                              {svc.imageUrl ? (
                                <img
                                  src={svc.imageUrl}
                                  alt={svc.name}
                                  className="w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-500"
                                />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-[#006c55]/15 to-emerald-500/5 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                                  <Printer size={36} />
                                </div>
                              )}
                              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />

                              {svc.popular && (
                                <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9.5px] font-bold uppercase tracking-wider flex items-center gap-1 shadow">
                                  <Zap size={10} /> Popular
                                </span>
                              )}

                              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-md text-white text-[9.5px] font-semibold flex items-center gap-1">
                                <Clock size={10} /> ~{svc.turnaroundTime || 1}h
                              </span>

                              <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2 text-white">
                                <h3 className="text-sm font-bold leading-snug line-clamp-1">
                                  {svc.name}
                                </h3>
                                <span className="text-xs font-bold bg-[#006c55] px-2 py-0.5 rounded-lg whitespace-nowrap tabular-nums">
                                  R$ {(svc.basePrice || svc.pricePerPage || 0).toFixed(2).replace('.', ',')}
                                </span>
                              </div>
                            </div>

                            {/* Corpo do Card */}
                            <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                              <div className="space-y-2">
                                <p className="text-[11.5px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                                  {svc.description || 'Serviço gráfico profissional com acabamento de alta qualidade.'}
                                </p>

                                {svc.specifications && svc.specifications.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {svc.specifications.slice(0, 3).map((spec, idx) => (
                                      <span
                                        key={idx}
                                        className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"
                                      >
                                        {spec}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="pt-2.5 border-t border-dashed border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
                                <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                                  {svc.unitLabel || (svc.pricePerPage > 0 ? 'por página' : 'por unidade')}
                                  {svc.minCopies && svc.minCopies > 1 ? ` · mín. ${svc.minCopies}` : ''}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 group-hover/card:translate-x-0.5 transition-transform">
                                  Configurar <ChevronRight size={13} />
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}

                {/* ABA 2 — MEUS PEDIDOS (LOGADO OU VISITANTE) */}
                {activeTab === 'orders' && (
                  <motion.div
                    key="orders"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-3"
                  >
                    {loadingOrders ? (
                      <div className="py-12 flex flex-col items-center text-slate-500">
                        <Loader2 size={24} className="animate-spin text-[#006c55] mb-2" />
                        <span className="text-xs font-medium">Atualizando seus pedidos...</span>
                      </div>
                    ) : orders.length === 0 ? (
                      <div className="py-10 text-center space-y-3">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-400">
                          <Package size={22} />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Nenhum pedido nesta gráfica ainda
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                            Escolha um serviço no catálogo, envie seu arquivo e acompanhe tudo por aqui — mesmo sem conta Thoth.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('catalog')}
                          className="h-9 px-4 rounded-xl bg-[#006c55] text-white text-xs font-semibold"
                        >
                          Explorar Catálogo
                        </button>
                      </div>
                    ) : (
                      orders.map((ord) => {
                        const badge = getStatusBadge(ord.status);
                        return (
                          <div
                            key={ord.id}
                            className="thoth-card-surface rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-white/10 p-3.5 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                                  <FileText size={18} />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[230px]">
                                      {ord.fileName}
                                    </h4>
                                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.cls}`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                                      {badge.label}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {ord.serviceName || 'Impressão'} · {ord.pages} pgs · {ord.copies || 1}x ·{' '}
                                    {new Date(ord.timestamp).toLocaleString('pt-BR', {
                                      day: '2-digit',
                                      month: '2-digit',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right flex-shrink-0">
                                <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                                  R$ {(ord.totalPrice || 0).toFixed(2).replace('.', ',')}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedCodes((prev) => ({
                                      ...prev,
                                      [ord.id]: !prev[ord.id],
                                    }))
                                  }
                                  className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#006c55]/10 dark:bg-emerald-500/15 hover:bg-[#006c55]/20 text-[10px] font-semibold text-[#006c55] dark:text-emerald-300 transition-colors"
                                  title={revealedCodes[ord.id] ? 'Ocultar código de retirada' : 'Ver código de retirada'}
                                >
                                  {revealedCodes[ord.id] ? (
                                    <>
                                      <EyeOff size={11} />
                                      <span className="font-mono font-bold tracking-wider">
                                        {ord.pickupCode || '----'}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye size={11} />
                                      <span>Ver código</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            <div className="pt-2.5 border-t border-dashed border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                                {ord.paymentMethod === 'paid' ? 'Pagamento via PIX' : 'Pagar no Balcão'}
                              </span>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    generatePrintReceiptPdf(ord, {
                                      customerName: ord.customerName,
                                      customerEmail: ord.customerEmail || ord.customerPhone,
                                      stationAddress: station.address,
                                      isCover: false,
                                    });
                                    toast.success('Comprovante PDF baixado!');
                                  }}
                                  className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-[#006c55] hover:text-white text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center gap-1.5 transition-all"
                                >
                                  <Download size={12} /> Comprovante
                                </button>

                                {user ? (
                                  <button
                                    type="button"
                                    onClick={() => setChatOrder(ord)}
                                    className="h-8 px-2.5 rounded-xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 hover:bg-[#006c55] hover:text-white text-[11px] font-semibold flex items-center gap-1.5 transition-all"
                                  >
                                    <MessageCircle size={12} /> Chat
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleWhatsApp(
                                        `Olá ${station.name}! Gostaria de acompanhar meu pedido #${ord.id.slice(-6).toUpperCase()} (${ord.fileName}).`
                                      )
                                    }
                                    className="h-8 px-2.5 rounded-xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 hover:bg-[#006c55] hover:text-white text-[11px] font-semibold flex items-center gap-1.5 transition-all"
                                  >
                                    <MessageCircle size={12} /> WhatsApp
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </motion.div>
                )}

                {/* ABA 3 — SOBRE A GRÁFICA & HORÁRIOS */}
                {activeTab === 'about' && (
                  <motion.div
                    key="about"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-4"
                  >
                    <div className="rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 p-4 space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#006c55] dark:text-emerald-400">
                        Nossa História & Diferenciais
                      </h3>
                      <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                        {station.description ||
                          'Gráfica parceira Thoth especializada em atendimento rápido para estudantes, professores e projetos acadêmicos.'}
                      </p>
                      {station.features && station.features.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-2">
                          {station.features.map((feat, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[10.5px] font-semibold"
                            >
                              <CheckCircle2 size={11} /> {feat}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Horários */}
                    <div className="rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 p-4 space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#006c55] dark:text-emerald-400 flex items-center gap-1.5">
                        <Clock size={13} /> Horário de Funcionamento
                      </h3>
                      <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                        {DAY_LABELS.map(({ key, label }) => {
                          const isToday = key === todayKey;
                          return (
                            <div
                              key={key}
                              className={`flex items-center justify-between py-2 text-xs ${
                                isToday ? 'font-bold text-[#006c55] dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <span className="flex items-center gap-1.5">
                                {label}
                                {isToday && (
                                  <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-[#006c55] text-white">
                                    Hoje
                                  </span>
                                )}
                              </span>
                              <span className="tabular-nums">{schedule[key] || 'Fechado'}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pagamentos & Entregas */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 p-4 space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#006c55] dark:text-emerald-400 flex items-center gap-1.5">
                          <CreditCard size={13} /> Pagamento
                        </h3>
                        <div className="flex flex-wrap gap-1.5">
                          {paymentMethods.map((pm) => (
                            <span
                              key={pm}
                              className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-white/[0.08] text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                            >
                              {PAYMENT_LABELS[pm] || pm}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 p-4 space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#006c55] dark:text-emerald-400 flex items-center gap-1.5">
                          <Truck size={13} /> Retirada & Entrega
                        </h3>
                        <div className="flex flex-wrap gap-1.5">
                          {deliveryOptions.map((opt) => (
                            <span
                              key={opt}
                              className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-white/[0.08] text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                            >
                              {DELIVERY_LABELS[opt] || opt}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ABA 4 — AVALIAÇÕES REAIS */}
                {activeTab === 'reviews' && (
                  <motion.div
                    key="reviews"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-4"
                  >
                    {/* Resumo + Formulário */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                      <div className="sm:col-span-4 rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 p-4 flex flex-col items-center justify-center text-center">
                        <span className="text-4xl font-black text-[#006c55] dark:text-emerald-400 tabular-nums">
                          {ratingAvg.toFixed(1)}
                        </span>
                        <div className="flex items-center gap-0.5 my-1.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              size={14}
                              className={s <= Math.round(ratingAvg) ? 'text-amber-400 fill-amber-400' : 'text-slate-300 dark:text-slate-600'}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {reviewsList.length} {reviewsList.length === 1 ? 'avaliação' : 'avaliações'}
                        </span>
                      </div>

                      <form
                        onSubmit={handleSubmitReview}
                        className="sm:col-span-8 rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            Avalie sua experiência
                          </span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setReviewRating(s)}
                                className="p-0.5 transition-transform hover:scale-110"
                              >
                                <Star
                                  size={16}
                                  className={s <= reviewRating ? 'text-amber-400 fill-amber-400' : 'text-slate-300 dark:text-slate-600'}
                                />
                              </button>
                            ))}
                          </div>
                        </div>

                        <input
                          type="text"
                          placeholder="Seu nome"
                          value={reviewAuthor}
                          onChange={(e) => setReviewAuthor(e.target.value)}
                          className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                        />
                        <textarea
                          placeholder="Conte como foi o atendimento, a qualidade e a rapidez..."
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          rows={2}
                          className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
                        />
                        <button
                          type="submit"
                          disabled={submittingReview}
                          className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005a46] disabled:opacity-50 text-white text-xs font-semibold transition-all"
                        >
                          {submittingReview ? 'Enviando...' : 'Publicar Avaliação'}
                        </button>
                      </form>
                    </div>

                    {/* Lista de Avaliações */}
                    <div className="space-y-2.5">
                      {reviewsList.length === 0 ? (
                        <div className="text-center py-6 text-xs text-slate-500 dark:text-slate-400">
                          Seja o primeiro a avaliar <strong>{station.name}</strong>!
                        </div>
                      ) : (
                        reviewsList.map((rev) => (
                          <div
                            key={rev.id}
                            className="rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/75 dark:border-white/10 p-3.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-[#006c55]/15 text-[#006c55] dark:text-emerald-300 font-bold text-xs flex items-center justify-center">
                                  {rev.authorName.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                    {rev.authorName}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {new Date(rev.createdAt).toLocaleDateString('pt-BR')}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star
                                    key={s}
                                    size={12}
                                    className={s <= rev.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-300 dark:text-slate-600'}
                                  />
                                ))}
                              </div>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {rev.comment}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </div>

          {/* COLUNA LATERAL (DIREITA - 315px, padrão exato das caixas da Home) */}
          <aside className="w-full lg:w-[315px] flex flex-col gap-[20px] lg:sticky lg:top-20">
            {/* CAIXA LATERAL 1 — TABELA DE PREÇOS & ATALHO */}
            <div className="liquid-glass rounded-[24px] p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Tabela Rápida
                  </h3>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                    valores atualizados
                  </span>
                </div>
                <div className="w-8 h-8 rounded-full bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center">
                  <Tag size={15} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="thoth-card-surface rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 p-3">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                    P&B (página)
                  </span>
                  <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                    R$ {(station.prices?.pb ?? 0.15).toFixed(2).replace('.', ',')}
                  </span>
                </div>
                <div className="thoth-card-surface rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 p-3">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Color (página)
                  </span>
                  <span className="text-lg font-bold text-[#006c55] dark:text-emerald-400 tabular-nums mt-0.5 block">
                    R$ {(station.prices?.color ?? 1.0).toFixed(2).replace('.', ',')}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 p-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Encadernação Espiral</span>
                  <strong className="tabular-nums text-slate-900 dark:text-white">
                    R$ {finishingPrices.spiral.toFixed(2).replace('.', ',')}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Capa Dura</span>
                  <strong className="tabular-nums text-slate-900 dark:text-white">
                    R$ {finishingPrices.hardcover.toFixed(2).replace('.', ',')}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-[#006c55] dark:text-emerald-400 font-medium">
                  <span>Frente e Verso</span>
                  <strong>5% OFF</strong>
                </div>
              </div>

              {quickPrintService && (
                <button
                  type="button"
                  disabled={!station.isOpen}
                  onClick={() => setConfiguringService(quickPrintService)}
                  className="w-full h-10 rounded-xl bg-[#006c55] hover:bg-[#005a46] disabled:opacity-45 text-white text-xs font-semibold shadow-md shadow-[#006c55]/20 flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                  <Printer size={14} />
                  {station.isOpen ? 'Iniciar Impressão Rápida' : 'Gráfica Fechada'}
                </button>
              )}
            </div>

            {/* CAIXA LATERAL 2 — CONTATO, LOCAL & REDES */}
            <div className="liquid-glass rounded-[24px] p-4 space-y-3">
              <div>
                <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                  Atendimento
                </h3>
                <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                  localização e canais
                </span>
              </div>

              <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                <div className="flex items-start gap-2.5">
                  <MapPin size={15} className="text-[#006c55] dark:text-emerald-400 mt-0.5 flex-shrink-0" />
                  <span>{station.address || 'Endereço não informado'}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Clock size={15} className="text-[#006c55] dark:text-emerald-400 flex-shrink-0" />
                  <span>Hoje: <strong>{schedule[todayKey] || station.workingHours || '08:00 - 18:00'}</strong></span>
                </div>
                {(station.whatsapp || station.phoneNumber) && (
                  <div className="flex items-center gap-2.5">
                    <Phone size={15} className="text-[#006c55] dark:text-emerald-400 flex-shrink-0" />
                    <span>{station.whatsapp || station.phoneNumber}</span>
                  </div>
                )}
                {(station.publicEmail || station.ownerEmail) && (
                  <div className="flex items-center gap-2.5">
                    <Mail size={15} className="text-[#006c55] dark:text-emerald-400 flex-shrink-0" />
                    <span className="truncate">{station.publicEmail || station.ownerEmail}</span>
                  </div>
                )}
                {station.website && (
                  <a
                    href={station.website.startsWith('http') ? station.website : `https://${station.website}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2.5 text-[#006c55] dark:text-emerald-400 hover:underline"
                  >
                    <Globe size={15} className="flex-shrink-0" />
                    <span className="truncate">{station.website}</span>
                    <ExternalLink size={11} />
                  </a>
                )}
              </div>

              {/* Redes Sociais */}
              {(station.socialMedia?.instagram || station.socialMedia?.facebook || station.socialMedia?.linkedin) && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/60 dark:border-white/10">
                  {station.socialMedia?.instagram && (
                    <a
                      href={`https://instagram.com/${station.socialMedia.instagram.replace('@', '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-pink-400"
                    >
                      <Instagram size={13} className="text-pink-500" />
                      {station.socialMedia.instagram}
                    </a>
                  )}
                  {station.socialMedia?.facebook && (
                    <a
                      href={station.socialMedia.facebook.startsWith('http') ? station.socialMedia.facebook : `https://facebook.com/${station.socialMedia.facebook.replace(/^\//, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <Facebook size={13} className="text-blue-600" />
                      Facebook
                    </a>
                  )}
                  {station.socialMedia?.linkedin && (
                    <a
                      href={station.socialMedia.linkedin.startsWith('http') ? station.socialMedia.linkedin : `https://linkedin.com/${station.socialMedia.linkedin.replace(/^\//, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <Linkedin size={13} className="text-sky-600" />
                      LinkedIn
                    </a>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="w-full h-9 rounded-xl bg-white/80 dark:bg-slate-800/70 border border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55] text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-all"
              >
                <Copy size={13} /> Copiar link desta gráfica
              </button>
            </div>

            {/* CAIXA LATERAL 3 — CONVITE THOTH PARA VISITANTES SEM LOGIN */}
            {!user && (
              <div className="liquid-glass rounded-[24px] p-4 space-y-2.5 border border-[#006c55]/25">
                <span className="text-[9.5px] uppercase tracking-[0.22em] font-semibold text-[#006c55] dark:text-emerald-400">
                  ecossistema thoth
                </span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  Crie sua conta grátis no Thoth
                </h4>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Salve seu histórico de impressões, converse em tempo real com a gráfica e organize sua rotina acadêmica.
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('/signup')}
                    className="flex-1 h-9 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold transition-all"
                  >
                    Criar Conta
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="h-9 px-3 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                  >
                    Entrar
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>

        <footer className="text-center py-6">
          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">
            {station.name} · Powered by Thoth Print
          </p>
        </footer>
      </div>

      {/* MODAL CONFIGURADOR DE PEDIDO */}
      <AnimatePresence>
        {configuringService && (
          <OrderConfiguratorModal
            station={station}
            service={configuringService}
            user={user}
            userProfile={userProfile}
            onClose={() => setConfiguringService(null)}
            onOrderCreated={handleOrderCreated}
          />
        )}
      </AnimatePresence>

      {/* MODAL DE CHAT DO PEDIDO (USUÁRIOS AUTENTICADOS) */}
      <AnimatePresence>
        {chatOrder && user && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] bg-slate-950/55 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setChatOrder(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-[480px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[24px] border border-white/70 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    Chat · {station.name}
                  </h4>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate block">
                    Pedido: {chatOrder.fileName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setChatOrder(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500"
                >
                  <XCircle size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-2.5">
                {chatMessages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Envie uma mensagem para a gráfica sobre este pedido.
                  </div>
                ) : (
                  chatMessages.map((m) => {
                    const isMe = m.senderRole === 'customer';
                    return (
                      <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-xs ${
                            isMe
                              ? 'bg-[#006c55] text-white rounded-br-sm'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white rounded-bl-sm'
                          }`}
                        >
                          <p>{m.text}</p>
                          <span className={`text-[9px] mt-1 block opacity-70`}>
                            {new Date(m.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-3 border-t border-slate-200/70 dark:border-white/10 flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendChatMessage()}
                  placeholder="Escreva sua mensagem..."
                  className="flex-1 h-10 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none"
                />
                <button
                  type="button"
                  onClick={handleSendChatMessage}
                  className="w-10 h-10 rounded-xl bg-[#006c55] text-white flex items-center justify-center hover:bg-[#005a46]"
                >
                  <Send size={15} />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PrintShopPage;
