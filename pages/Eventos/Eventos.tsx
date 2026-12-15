import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  CalendarCheck,
  Search,
  Plus,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Bookmark,
  Award,
  Download,
  ShieldCheck,
  Clock,
  MapPin,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  doc,
  getDoc,
} from 'firebase/firestore';
import { db, auth } from '../../firebase';
import { ThothEvent } from '../../types';
import EventCard from './components/EventCard';
import CreateEventModal from './components/CreateEventModal';
import PlatformAdSlot from '../../components/shared/PlatformAdSlot';
import BoxOverlayAd from '../../components/shared/BoxOverlayAd';
import { useProgressiveList } from '../../hooks/useProgressiveList';
import { LoadMoreTrigger } from '../../components/shared/LoadMoreTrigger';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  generateCertificatePdfBlob,
  triggerPdfDownload,
} from '../../modules/events/certificate.pdf';
import type { EventModality } from '../../modules/events/event-certificate.utils';

type EventFilter = 'all' | 'workshop' | 'palestra' | 'social' | 'estudo';
type FeedTab = 'discover' | 'my-events' | 'created' | 'past';

interface UserCertificateItem {
  id: string;
  eventId: string;
  eventTitle: string;
  participantName?: string;
  verificationCode?: string;
  workloadHours?: number;
  pdfUrl?: string;
  date?: any;
  status?: 'valid' | 'revoked';
  template?: any;
}

const Eventos: React.FC = () => {
  const navigate = useNavigate();
  const [events, setEvents] = useState<ThothEvent[]>([]);
  const [eventQueryLimit, setEventQueryLimit] = useState(18);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<EventFilter>('all');
  const [modalityFilter, setModalityFilter] = useState<'all' | EventModality>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FeedTab>('discover');

  // Certificados reais do usuário
  const [myCertificates, setMyCertificates] = useState<UserCertificateItem[]>([]);
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<any | null>(null);

  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);
    const q = query(collection(db, 'events'), orderBy('date', 'asc'), limit(eventQueryLimit));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as ThothEvent));
        setEvents(list);
        setLoading(false);
      },
      (err) => {
        console.error('[Eventos] Error loading events:', err);
        setErrorMsg('Não foi possível carregar os eventos no momento.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [eventQueryLimit]);

  // Assina certificados reais do usuário autenticado
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setMyCertificates([]);
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'users', uid, 'certificates'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) } as UserCertificateItem))
          .filter((c) => c.status !== 'revoked');
        setMyCertificates(list);
      },
      () => {}
    );
    return () => unsub();
  }, [auth.currentUser?.uid]);

  const nowMs = Date.now();
  const uid = auth.currentUser?.uid;

  const getEventMs = (ev: ThothEvent): number => {
    if (!ev.date) return 0;
    if (typeof (ev.date as any).toMillis === 'function') return (ev.date as any).toMillis();
    if (typeof (ev.date as any).toDate === 'function') return (ev.date as any).toDate().getTime();
    return new Date(ev.date as any).getTime() || 0;
  };

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const evMs = getEventMs(ev);
      const isPast = evMs > 0 && evMs < nowMs - 6 * 60 * 60 * 1000;

      if (activeTab === 'discover' && isPast) return false;
      if (activeTab === 'past' && !isPast) return false;
      if (activeTab === 'my-events' && (!uid || !(ev.participants || []).includes(uid))) return false;
      if (activeTab === 'created' && (!uid || ev.creatorId !== uid)) return false;

      if (filter !== 'all' && ev.type !== filter) return false;

      const evModality: EventModality = (ev as any).modality || 'presencial';
      if (modalityFilter !== 'all' && evModality !== modalityFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [ev.title, ev.location, ev.description, ev.type]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [events, activeTab, filter, modalityFilter, searchQuery, uid, nowMs]);

  const {
    visibleItems: visibleEvents,
    hasMore: hasMoreVisibleEvents,
    remainingCount: remainingVisibleEvents,
    loadMore: loadMoreVisibleEvents,
    sentinelRef: eventsSentinelRef,
  } = useProgressiveList(filteredEvents, {
    initialCount: 6,
    step: 6,
    resetKey: `${activeTab}_${filter}_${modalityFilter}_${searchQuery}`,
  });

  const canFetchMoreFromServer = events.length >= eventQueryLimit;
  const handleLoadMoreEvents = () => {
    if (hasMoreVisibleEvents) {
      loadMoreVisibleEvents();
    } else if (canFetchMoreFromServer) {
      setEventQueryLimit((prev) => prev + 18);
    }
  };

  const featuredEvents = useMemo(() => {
    const upcoming = events.filter((ev) => getEventMs(ev) >= nowMs - 2 * 60 * 60 * 1000);
    return (upcoming.length > 0 ? upcoming : events).slice(0, 5);
  }, [events, nowMs]);

  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [featuredPaused, setFeaturedPaused] = useState(false);

  useEffect(() => {
    if (featuredIndex >= featuredEvents.length) setFeaturedIndex(0);
  }, [featuredEvents.length, featuredIndex]);

  useEffect(() => {
    if (featuredEvents.length <= 1 || featuredPaused) return;
    const t = window.setInterval(() => {
      setFeaturedIndex((prev) => (prev + 1) % featuredEvents.length);
    }, 6000);
    return () => window.clearInterval(t);
  }, [featuredEvents.length, featuredPaused]);

  const activeFeatured = featuredEvents[featuredIndex] || null;

  const handleDownloadCertificate = (cert: UserCertificateItem) => {
    if (cert.pdfUrl) {
      window.open(cert.pdfUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const dateStr = cert.date?.toDate
      ? cert.date.toDate().toLocaleDateString('pt-BR')
      : new Date().toLocaleDateString('pt-BR');
    const blob = generateCertificatePdfBlob({
      participantName: cert.participantName || auth.currentUser?.displayName || 'Participante',
      eventTitle: cert.eventTitle || 'Evento THOTH',
      eventDateFormatted: dateStr,
      verificationCode: cert.verificationCode || cert.id,
      template: {
        ...(cert.template || {}),
        workloadHours: cert.workloadHours ?? cert.template?.workloadHours ?? 4,
      },
    });
    triggerPdfDownload(blob, `certificado-${cert.verificationCode || cert.id}.pdf`);
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = verifyCodeInput.trim().toUpperCase();
    if (!code) return;
    setVerifying(true);
    setVerifyResult(null);
    try {
      const snap = await getDoc(doc(db, 'certificateVerifications', code));
      if (snap.exists()) {
        setVerifyResult({ found: true, ...(snap.data() as any) });
      } else {
        setVerifyResult({ found: false });
      }
    } catch {
      toast.error('Erro ao consultar autenticidade do certificado.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="flex flex-col gap-[20px] mt-0 animate-in fade-in duration-500 pb-20">
      {/* Header Editorial Padronizado com a Home (fora das caixas) */}
      <div className="thoth-page-header flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex flex-col">
          <h1 className="text-[28px] md:text-[31px] font-semibold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.75)] dark:drop-shadow-none">
            Eventos
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm font-normal drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] dark:drop-shadow-none">
            Descubra encontros acadêmicos, inscreva-se e emita certificados reais.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateModalOpen(true)}
          className="self-start sm:self-auto h-10 px-4 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-lg shadow-[#006c55]/20 active:scale-95 transition-all"
        >
          <Plus size={16} />
          <span>Criar Evento</span>
        </button>
      </div>

      {/* Anúncio Contextual de Eventos (fora das caixas, igual à Home) */}
      <PlatformAdSlot placement="events_inline" />

      {errorMsg && (
        <div className="liquid-glass rounded-2xl p-4 border border-rose-200 dark:border-rose-500/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-rose-700 dark:text-rose-300">
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-8 px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw size={12} /> Recarregar
          </button>
        </div>
      )}

      {/* Layout Principal em Caixas estilo Home */}
      <div className="flex flex-col lg:flex-row gap-[24px] w-full items-start">
        {/* Coluna Principal (Caixa de Eventos + Filtros) */}
        <section className="relative flex-1 w-full liquid-glass rounded-[24px] border border-white/40 dark:border-white/10 shadow-2xl overflow-hidden">
          <BoxOverlayAd placement="box_overlay_events" />
          {/* Cabeçalho da Caixa */}
          <div className="px-4 pt-4 pb-3 border-b border-slate-200/60 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col">
              <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                Agenda de Eventos
              </h2>
              <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                {filteredEvents.length} {filteredEvents.length === 1 ? 'evento encontrado' : 'eventos encontrados'}
              </span>
            </div>

            {/* Abas */}
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/60 dark:border-white/10 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'discover', label: 'Próximos', icon: Compass },
                  { id: 'my-events', label: 'Vou ir', icon: Bookmark },
                  { id: 'created', label: 'Criados', icon: CalendarCheck },
                  { id: 'past', label: 'Encerrados', icon: Clock },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
                    activeTab === tab.id
                      ? 'bg-white dark:bg-slate-900 text-[#006c55] dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <tab.icon size={12} />
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Busca + Filtros de Categoria e Modalidade */}
          <div className="p-4 border-b border-slate-200/60 dark:border-white/10 bg-white/40 dark:bg-slate-900/30 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  size={15}
                />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por título, tema ou local..."
                  className="w-full h-10 bg-white/85 dark:bg-slate-900/80 border border-slate-200/75 dark:border-white/10 focus:border-[#006c55]/50 rounded-xl pl-10 pr-3 text-xs font-medium text-slate-900 dark:text-white outline-none transition-all"
                />
              </div>
              <select
                aria-label="Filtrar por modalidade"
                value={modalityFilter}
                onChange={(e) => setModalityFilter(e.target.value as any)}
                className="h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/75 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none"
              >
                <option value="all">Todas modalidades</option>
                <option value="presencial">Presencial</option>
                <option value="online">Online</option>
                <option value="hibrido">Híbrido</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['all', 'workshop', 'palestra', 'social', 'estudo'] as EventFilter[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilter(t)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold capitalize whitespace-nowrap border transition-all ${
                    filter === t
                      ? 'bg-[#006c55] text-white border-[#006c55]'
                      : 'bg-white/75 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/10 hover:border-[#006c55]/40'
                  }`}
                >
                  {t === 'all' ? 'Todos' : t}
                </button>
              ))}
            </div>
          </div>

          {/* Grid de Cards */}
          <div className="p-4">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-60 rounded-2xl bg-slate-100/80 dark:bg-white/5 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredEvents.length > 0 ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleEvents.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>
                <LoadMoreTrigger
                  hasMore={hasMoreVisibleEvents || canFetchMoreFromServer}
                  remainingCount={hasMoreVisibleEvents ? remainingVisibleEvents : undefined}
                  onLoadMore={handleLoadMoreEvents}
                  sentinelRef={eventsSentinelRef}
                  label="Ver mais eventos"
                />
              </>
            ) : (
              <div className="py-14 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
                <Calendar size={28} className="mx-auto text-slate-300 dark:text-slate-600 mb-2.5" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Nenhum evento encontrado
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                  Ajuste os filtros ou crie um novo encontro acadêmico para sua turma.
                </p>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="mt-4 h-9 px-4 rounded-xl bg-[#006c55] text-white text-xs font-semibold hover:bg-[#005845] transition-colors"
                >
                  Criar Evento
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Coluna Lateral (315px no Desktop — igual à Home) */}
        <aside className="w-full lg:w-[315px] flex flex-col gap-[20px] shrink-0">
          {/* Caixa Lateral 1: Carrossel de Próximos Destaques com Bolinhas */}
          <div
            className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl"
            onMouseEnter={() => setFeaturedPaused(true)}
            onMouseLeave={() => setFeaturedPaused(false)}
          >
            <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                  Próximos Destaques
                </h3>
                <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                  em breve na rede
                </span>
              </div>
              {featuredEvents.length > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Destaque anterior"
                    onClick={() =>
                      setFeaturedIndex(
                        (prev) => (prev - 1 + featuredEvents.length) % featuredEvents.length
                      )
                    }
                    className="w-7 h-7 rounded-full bg-white/80 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-colors"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo destaque"
                    onClick={() =>
                      setFeaturedIndex((prev) => (prev + 1) % featuredEvents.length)
                    }
                    className="w-7 h-7 rounded-full bg-white/80 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-colors"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>
            <div className="p-4">
              {activeFeatured ? (
                <div key={activeFeatured.id} className="space-y-3 animate-in fade-in duration-300">
                  {(activeFeatured.imageUrl || activeFeatured.coverImage) && (
                    <img
                      src={activeFeatured.imageUrl || activeFeatured.coverImage}
                      alt={activeFeatured.title}
                      className="w-full h-32 object-cover rounded-xl border border-slate-200/70 dark:border-white/10"
                    />
                  )}
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-full bg-[#006c55]/12 text-[#006c55] dark:text-emerald-300 text-[10px] font-semibold capitalize">
                      {activeFeatured.type}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1.5 leading-snug line-clamp-2">
                      {activeFeatured.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                      <MapPin size={11} />
                      <span className="truncate">{activeFeatured.location || 'Online'}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/eventos/${activeFeatured.id}`)}
                    className="w-full h-9 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Ver detalhes</span>
                    <ArrowRight size={13} />
                  </button>

                  {/* Bolinhas indicadoras de slide */}
                  {featuredEvents.length > 1 && (
                    <div className="flex items-center justify-center gap-1.5 pt-1" role="tablist" aria-label="Destaques">
                      {featuredEvents.map((ev, idx) => (
                        <button
                          key={ev.id}
                          type="button"
                          role="tab"
                          aria-selected={idx === featuredIndex}
                          aria-label={`Ver destaque ${idx + 1}: ${ev.title}`}
                          onClick={() => setFeaturedIndex(idx)}
                          className={`h-1.5 rounded-full transition-all duration-300 ${
                            idx === featuredIndex
                              ? 'w-5 bg-[#006c55] dark:bg-emerald-400'
                              : 'w-1.5 bg-slate-300 dark:bg-slate-600 hover:bg-slate-400'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-6">
                  Nenhum evento agendado ainda.
                </p>
              )}
            </div>
          </div>

          {/* Caixa Lateral 2: Meus Certificados Reais + Verificador */}
          <div className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
            <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                  Meus Certificados
                </h3>
                <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                  {myCertificates.length} emitido(s)
                </span>
              </div>
              <Award size={18} className="text-[#006c55] dark:text-emerald-400" />
            </div>

            <div className="p-4 space-y-3">
              {myCertificates.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-white/5 border border-dashed border-slate-200 dark:border-white/10 text-center">
                  <Award size={22} className="mx-auto text-slate-300 dark:text-slate-600 mb-1.5" />
                  <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
                    Seus certificados em PDF aparecerão aqui após emissão pelo organizador.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[240px] overflow-y-auto no-scrollbar">
                  {myCertificates.map((cert) => (
                    <div
                      key={cert.id}
                      className="p-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {cert.eventTitle}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
                          {cert.verificationCode || cert.id.slice(0, 10)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadCertificate(cert)}
                        title="Baixar PDF"
                        className="h-8 px-2.5 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0"
                      >
                        <Download size={12} />
                        PDF
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Verificador de Autenticidade */}
              <form
                onSubmit={handleVerifyCode}
                className="pt-3 border-t border-slate-200/60 dark:border-white/10 space-y-2"
              >
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <ShieldCheck size={12} className="text-[#006c55]" />
                  Verificar Autenticidade
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={verifyCodeInput}
                    onChange={(e) => setVerifyCodeInput(e.target.value)}
                    placeholder="Código THOTH-..."
                    className="flex-1 h-8 px-2.5 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-900 dark:text-white outline-none"
                  />
                  <button
                    type="submit"
                    disabled={verifying || !verifyCodeInput.trim()}
                    className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10.5px] font-semibold disabled:opacity-45"
                  >
                    Validar
                  </button>
                </div>
                {verifyResult && (
                  <div
                    className={`p-2.5 rounded-xl text-[11px] border ${
                      verifyResult.found && verifyResult.status !== 'revoked'
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {verifyResult.found ? (
                      <div className="space-y-0.5">
                        <p className="font-bold">
                          {verifyResult.status === 'revoked'
                            ? 'Certificado Revogado'
                            : 'Certificado Válido'}
                        </p>
                        <p>Participante: {verifyResult.participantName}</p>
                        <p>Evento: {verifyResult.eventTitle}</p>
                        {verifyResult.workloadHours > 0 && (
                          <p>Carga horária declarada: {verifyResult.workloadHours}h</p>
                        )}
                      </div>
                    ) : (
                      <p>Código não encontrado nos registros do THOTH.</p>
                    )}
                  </div>
                )}
              </form>
            </div>
          </div>
        </aside>
      </div>

      {/* Modal de Criação de Evento */}
      <CreateEventModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreated={(eventId) => {
          if (eventId) {
            navigate(`/eventos/${eventId}`);
          }
        }}
      />
    </div>
  );
};

export default Eventos;
