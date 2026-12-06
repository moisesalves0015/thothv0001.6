import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence, PanInfo } from 'framer-motion';
import { Calendar, ArrowRight, Loader2, MapPin, MoreVertical, Bookmark, Share2, EyeOff, X, ExternalLink } from 'lucide-react';
import { collection, query, orderBy, limit, getDocs, where } from 'firebase/firestore';
import { db } from '../../../firebase';
import { ThothEvent } from '../../../types';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import KineticCard from '../../../components/shared/KineticCard';

const EventSuggestionsBox: React.FC = () => {
    const navigate = useNavigate();
    const scrollRef = useRef<HTMLDivElement>(null);
    const [openDrawerId, setOpenDrawerId] = useState<string | null>(null);
    const [savedIds, setSavedIds] = useState<string[]>([]);
    const [hiddenIds, setHiddenIds] = useState<string[]>([]);
    const mockupEvents = [
        {
            id: 'mock-1',
            title: 'Congresso de Inovação',
            location: 'Auditório Principal',
            date: '2026-10-15T14:00:00Z',
            coverImage: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=400&auto=format&fit=crop&q=80'
        },
        {
            id: 'mock-2',
            title: 'Workshop de Design UI/UX',
            location: 'Laboratório de Design',
            date: '2026-10-22T09:00:00Z',
            coverImage: 'https://images.unsplash.com/photo-1515187029135-18ee286d815b?w=400&auto=format&fit=crop&q=80'
        },
        {
            id: 'mock-3',
            title: 'Hackathon Universitário',
            location: 'Hub de Computação',
            date: '2026-11-05T18:00:00Z',
            coverImage: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=400&auto=format&fit=crop&q=80'
        }
    ];

    const [events, setEvents] = useState<any[]>(mockupEvents);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchEvents = async () => {
            try {
                const q = query(
                    collection(db, 'events'),
                    where('date', '>=', new Date().toISOString()), // Future events only
                    orderBy('date', 'asc'),
                    limit(4)
                );

                const snapshot = await getDocs(q);
                const fetchedEvents = snapshot.docs.map(doc => {
                    const data = doc.data();
                    const dateStr = data.date && typeof data.date.toDate === 'function'
                        ? data.date.toDate().toISOString()
                        : data.date;
                    return { id: doc.id, ...data, date: dateStr } as any;
                });

                if (fetchedEvents.length > 0) {
                    setEvents(fetchedEvents);
                } else {
                    setEvents(mockupEvents);
                }
            } catch (error) {
                console.error("Error fetching event suggestions:", error);
                setEvents(mockupEvents);
            } finally {
                setLoading(false);
            }
        };

        fetchEvents();
    }, []);

    const formatEventDate = (dateVal: any) => {
        try {
            const d = new Date(dateVal);
            const m = d.toLocaleString('default', { month: 'short' }).replace('.', '');
            const day = d.getDate();
            return `${day} ${m.toUpperCase()}`;
        } catch {
            return "Em breve";
        }
    };

    const visibleEvents = events.filter(ev => !hiddenIds.includes(ev.id));

    const handlePanEnd = (id: string) => (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        if (Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.25) {
            if (info.offset.x < -45) {
                setOpenDrawerId(id);
            } else if (info.offset.x > 35 && openDrawerId === id) {
                setOpenDrawerId(null);
            }
        }
    };

    const toggleSaveEvent = (id: string, title: string) => {
        setSavedIds(prev => {
            const exists = prev.includes(id);
            toast.success(exists ? `"${title}" removido dos salvos` : `"${title}" salvo nos seus eventos!`);
            return exists ? prev.filter(x => x !== id) : [...prev, id];
        });
    };

    const shareEvent = async (ev: any) => {
        const url = `${window.location.origin}/eventos/${ev.id}`;
        try {
            if (navigator.share) {
                await navigator.share({ title: ev.title, url });
            } else {
                await navigator.clipboard.writeText(url);
                toast.success('Link do evento copiado!');
            }
        } catch {
            // cancelled
        }
        setOpenDrawerId(null);
    };

    return (
        <div className="w-full liquid-glass rounded-[24px] flex flex-col px-0 pt-3 pb-0 shadow-xl relative overflow-hidden border border-white/40 dark:border-white/10 transition-all duration-500 group min-h-[212px]">
            <div className="flex items-center justify-between gap-2 px-3 pb-2">
                <div className="flex flex-col">
                    <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">Eventos em Destaque</h3>
                    <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                        Não perca as novidades
                    </span>
                </div>
                <button
                    onClick={() => navigate('/eventos')}
                    className="w-8 h-8 flex items-center justify-center rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all shadow-sm active:scale-95"
                    title="Ver todos os eventos"
                >
                    <ArrowRight size={15} strokeWidth={1.75} />
                </button>
            </div>

            <div className="flex-1 flex flex-col min-h-0">
                {loading ? (
                    <div className="flex-1 flex items-center justify-center pb-3">
                        <Loader2 className="animate-spin text-[#006c55] dark:text-emerald-400" size={22} />
                    </div>
                ) : visibleEvents.length > 0 ? (
                    <div
                        ref={scrollRef}
                        className="relative flex items-center gap-2.5 overflow-x-auto no-scrollbar pl-3 pr-0 pt-1.5 pb-3 scroll-pl-3 snap-x snap-mandatory scroll-smooth"
                    >
                        {visibleEvents.map((event, idx) => {
                            const isSaved = savedIds.includes(event.id);
                            const isDrawerOpen = openDrawerId === event.id;
                            return (
                                <KineticCard
                                    key={event.id}
                                    scrollContainerRef={scrollRef}
                                    axis="x"
                                    index={idx}
                                    accent="emerald"
                                    elevated={isDrawerOpen}
                                    className="snap-start flex-shrink-0 w-[198px] rounded-[18px]"
                                >
                                    <motion.div
                                        onPanEnd={handlePanEnd(event.id)}
                                        onClick={() => !isDrawerOpen && navigate(`/eventos/${event.id}`)}
                                        className="thoth-card-surface thoth-sheen-sweep relative w-full h-[156px] rounded-[18px] overflow-hidden cursor-pointer border border-white/30 dark:border-white/10 ring-1 ring-inset ring-white/20 group/card flex flex-col justify-between p-2.5"
                                    >
                                        {/* Full-bleed Cover */}
                                        <img
                                            src={event.coverImage || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=400&auto=format&fit=crop&q=80'}
                                            alt={event.title}
                                            className="absolute inset-0 w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-700 ease-out"
                                        />
                                        {/* Editorial Scrim */}
                                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/50 to-slate-950/20 group-hover/card:from-slate-950 transition-all duration-500" />

                                        {/* Top Row: Frosted Date Pill + Quick Menu */}
                                        <div className="relative z-10 flex items-center justify-between gap-1.5">
                                            <span className="px-2 py-0.5 rounded-full bg-slate-950/55 backdrop-blur-md text-white text-[9.5px] font-semibold tracking-wide tabular-nums shadow-sm border border-white/25">
                                                {formatEventDate(event.date)}
                                            </span>
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setOpenDrawerId(isDrawerOpen ? null : event.id);
                                                }}
                                                className="w-6 h-6 rounded-full bg-slate-950/50 hover:bg-white text-white hover:text-slate-900 backdrop-blur-md border border-white/25 flex items-center justify-center transition-all duration-200"
                                                title="Opções do evento"
                                            >
                                                <MoreVertical size={11} />
                                            </button>
                                        </div>

                                        {/* Bottom Editorial Caption */}
                                        <div className="relative z-10 min-w-0 group-hover/card:-translate-y-0.5 transition-transform duration-300">
                                            <h4 className="text-[12.5px] font-semibold text-white tracking-[-0.015em] leading-snug truncate drop-shadow-sm">
                                                {event.title}
                                            </h4>
                                            <div className="flex items-center gap-1 text-white/95 mt-0.5">
                                                <MapPin size={10} className="shrink-0 text-emerald-300" />
                                                <span className="truncate text-[10px] font-medium text-white/95 drop-shadow-sm">{event.location}</span>
                                            </div>
                                        </div>

                                        {/* Swipe-Left / Menu Quick Config Overlay */}
                                        <AnimatePresence>
                                            {isDrawerOpen && (
                                                <motion.div
                                                    initial={{ x: '100%', opacity: 0.6 }}
                                                    animate={{ x: 0, opacity: 1 }}
                                                    exit={{ x: '100%', opacity: 0.6 }}
                                                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="absolute inset-0 z-20 bg-slate-950/85 backdrop-blur-xl p-2.5 flex flex-col justify-between"
                                                >
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[9.5px] font-bold uppercase tracking-wider text-white/85">Configurações</span>
                                                        <button
                                                            onClick={() => setOpenDrawerId(null)}
                                                            className="w-5 h-5 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center"
                                                        >
                                                            <X size={10} />
                                                        </button>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-1.5">
                                                        <button
                                                            onClick={() => toggleSaveEvent(event.id, event.title)}
                                                            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-[10px] font-semibold transition-colors ${isSaved ? 'bg-[#006c55] text-white' : 'bg-white/15 hover:bg-white/25 text-white'}`}
                                                        >
                                                            <Bookmark size={10} fill={isSaved ? 'currentColor' : 'none'} />
                                                            {isSaved ? 'Salvo' : 'Salvar'}
                                                        </button>
                                                        <button
                                                            onClick={() => shareEvent(event)}
                                                            className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-semibold transition-colors"
                                                        >
                                                            <Share2 size={10} /> Enviar
                                                        </button>
                                                        <button
                                                            onClick={() => navigate(`/eventos/${event.id}`)}
                                                            className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-white text-slate-900 hover:bg-emerald-50 text-[10px] font-semibold transition-colors"
                                                        >
                                                            <ExternalLink size={10} /> Abrir
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                setHiddenIds(prev => [...prev, event.id]);
                                                                setOpenDrawerId(null);
                                                                toast.info('Evento ocultado.');
                                                            }}
                                                            className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-100 text-[10px] font-semibold transition-colors"
                                                        >
                                                            <EyeOff size={10} /> Ocultar
                                                        </button>
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </motion.div>
                                </KineticCard>
                            );
                        })}
                        <div className="flex-shrink-0 w-1"></div>
                    </div>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-3 pb-3 opacity-70">
                        <Calendar size={22} className="text-slate-400 dark:text-slate-500 mb-1" />
                        <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">Nenhum evento próximo</p>
                    </div>
                )}
            </div>
            <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
        </div>
    );
};

export default EventSuggestionsBox;
