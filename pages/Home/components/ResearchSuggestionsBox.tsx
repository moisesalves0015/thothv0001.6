import React, { useRef, useState } from 'react';
import { motion, AnimatePresence, PanInfo } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Search, ArrowRight, BookOpen, FlaskConical, MoreVertical, Bookmark, Share2, EyeOff, X, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import KineticCard from '../../../components/shared/KineticCard';

const ResearchSuggestionsBox: React.FC = () => {
    const navigate = useNavigate();
    const scrollRef = useRef<HTMLDivElement>(null);
    const [openDrawerId, setOpenDrawerId] = useState<number | null>(null);
    const [savedIds, setSavedIds] = useState<number[]>([]);
    const [hiddenIds, setHiddenIds] = useState<number[]>([]);
    // Placeholder data since Pesquisas is "Coming Soon"
    const researches = [
        { 
            id: 1, 
            title: 'Inteligência Artificial na Educação', 
            category: 'Tecnologia',
            imageUrl: 'https://images.unsplash.com/photo-1507668077129-56e32842fceb?w=400&auto=format&fit=crop&q=80'
        },
        { 
            id: 2, 
            title: 'Sustentabilidade Urbana', 
            category: 'Meio Ambiente',
            imageUrl: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=400&auto=format&fit=crop&q=80'
        },
        { 
            id: 3, 
            title: 'Data Science & Humanidades', 
            category: 'Ciência de Dados',
            imageUrl: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=400&auto=format&fit=crop&q=80'
        },
        { 
            id: 4, 
            title: 'Exploração Espacial e Sensores', 
            category: 'Astronomia',
            imageUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400&auto=format&fit=crop&q=80'
        }
    ];

    const visibleResearches = researches.filter(item => !hiddenIds.includes(item.id));

    const handlePanEnd = (id: number) => (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        if (Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.25) {
            if (info.offset.x < -45) {
                setOpenDrawerId(id);
            } else if (info.offset.x > 35 && openDrawerId === id) {
                setOpenDrawerId(null);
            }
        }
    };

    const toggleSaveResearch = (id: number, title: string) => {
        setSavedIds(prev => {
            const exists = prev.includes(id);
            toast.success(exists ? `"${title}" removido dos salvos` : `"${title}" salvo para leitura!`);
            return exists ? prev.filter(x => x !== id) : [...prev, id];
        });
    };

    const shareResearch = async (item: { id: number; title: string }) => {
        const url = `${window.location.origin}/pesquisas`;
        try {
            if (navigator.share) {
                await navigator.share({ title: item.title, url });
            } else {
                await navigator.clipboard.writeText(`${item.title} — ${url}`);
                toast.success('Link da pesquisa copiado!');
            }
        } catch {
            // cancelled
        }
        setOpenDrawerId(null);
    };

    return (
        <div className="w-full liquid-glass rounded-[24px] flex flex-col px-0 pt-3 pb-0 shadow-xl relative overflow-hidden transition-all duration-500 group min-h-[180px]">
            <div className="flex items-center justify-between gap-2 px-3 pb-2">
                <div className="flex flex-col">
                    <h3 className="text-lg font-black text-slate-900 dark:text-white leading-none">Pesquisas Recentes</h3>
                    <span className="text-[10px] uppercase tracking-[0.2em] font-black text-[#006c55] dark:text-emerald-400 mt-0.5">
                        Expanda seu conhecimento
                    </span>
                </div>
                <button
                    onClick={() => navigate('/pesquisas')}
                    className="w-8 h-8 flex items-center justify-center rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/15 text-slate-600 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all shadow-sm"
                    title="Ver todas as pesquisas"
                >
                    <ArrowRight size={15} />
                </button>
            </div>

            <div className="flex-1 flex flex-col min-h-0">
                <div
                    ref={scrollRef}
                    className="relative flex items-center gap-2.5 overflow-x-auto no-scrollbar pl-3 pr-0 pt-1.5 pb-3 scroll-pl-3 snap-x snap-mandatory scroll-smooth"
                >
                    {visibleResearches.map((item, idx) => {
                        const isSaved = savedIds.includes(item.id);
                        const isDrawerOpen = openDrawerId === item.id;
                        return (
                            <KineticCard
                                key={item.id}
                                scrollContainerRef={scrollRef}
                                axis="x"
                                index={idx}
                                accent="emerald"
                                elevated={isDrawerOpen}
                                className="snap-start flex-shrink-0 w-[198px] rounded-[18px]"
                            >
                                <motion.div
                                    onPanEnd={handlePanEnd(item.id)}
                                    onClick={() => !isDrawerOpen && navigate('/pesquisas')}
                                    className="thoth-card-surface thoth-sheen-sweep relative w-full h-[126px] rounded-[18px] overflow-hidden cursor-pointer border border-white/30 dark:border-white/10 ring-1 ring-inset ring-white/20 group/card flex flex-col justify-between p-1.5"
                                >
                                    {/* Full-bleed Atmospheric Cover */}
                                    <img
                                        src={item.imageUrl}
                                        alt={item.title}
                                        className="absolute inset-0 w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-700 ease-out"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/15 to-slate-950/25 transition-opacity duration-500" />

                                    {/* Top Eyebrow Chip + Quick Menu */}
                                    <div className="relative z-10 flex items-center justify-between px-1 pt-1 gap-1.5">
                                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950/50 backdrop-blur-md border border-white/20 text-[9px] font-medium tracking-wide text-white/95 truncate">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                            <span className="truncate">{item.category}</span>
                                        </span>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setOpenDrawerId(isDrawerOpen ? null : item.id);
                                            }}
                                            className="w-6 h-6 rounded-full bg-slate-950/40 hover:bg-white text-white hover:text-slate-900 backdrop-blur-md border border-white/25 flex items-center justify-center transition-all duration-200 shrink-0"
                                            title="Opções da pesquisa"
                                        >
                                            <MoreVertical size={11} />
                                        </button>
                                    </div>

                                    {/* Floating Frosted Editorial Plate */}
                                    <div className="relative z-10 px-2.5 py-1.5 rounded-xl bg-white/92 dark:bg-slate-900/88 group-hover/card:bg-white dark:group-hover/card:bg-slate-900 backdrop-blur-md border border-white/80 dark:border-white/15 shadow-sm group-hover/card:-translate-y-0.5 transition-all duration-300">
                                        <h4 className="text-[11.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.01em] truncate leading-snug">
                                            {item.title}
                                        </h4>
                                        <div className="flex items-center justify-between gap-1 mt-0.5">
                                            <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300 min-w-0">
                                                <BookOpen size={9.5} className="shrink-0 text-[#006c55] dark:text-emerald-400" />
                                                <span className="truncate text-[9.5px] font-medium">Artigo & Estudo</span>
                                            </div>
                                            <ArrowRight size={10} className="text-slate-400 group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-400 group-hover/card:translate-x-0.5 transition-all shrink-0" />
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
                                                className="absolute inset-0 z-20 bg-slate-950/84 backdrop-blur-xl p-2 flex flex-col justify-between"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[9.5px] font-bold uppercase tracking-wider text-white/80">Configurações</span>
                                                    <button
                                                        onClick={() => setOpenDrawerId(null)}
                                                        className="w-5 h-5 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center"
                                                    >
                                                        <X size={10} />
                                                    </button>
                                                </div>
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    <button
                                                        onClick={() => toggleSaveResearch(item.id, item.title)}
                                                        className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-semibold transition-colors ${isSaved ? 'bg-[#006c55] text-white' : 'bg-white/12 hover:bg-white/22 text-white'}`}
                                                    >
                                                        <Bookmark size={10} fill={isSaved ? 'currentColor' : 'none'} />
                                                        {isSaved ? 'Salvo' : 'Salvar'}
                                                    </button>
                                                    <button
                                                        onClick={() => shareResearch(item)}
                                                        className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white/12 hover:bg-white/22 text-white text-[10px] font-semibold transition-colors"
                                                    >
                                                        <Share2 size={10} /> Enviar
                                                    </button>
                                                    <button
                                                        onClick={() => navigate('/pesquisas')}
                                                        className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white text-slate-900 hover:bg-emerald-50 text-[10px] font-semibold transition-colors"
                                                    >
                                                        <ExternalLink size={10} /> Abrir
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            setHiddenIds(prev => [...prev, item.id]);
                                                            setOpenDrawerId(null);
                                                            toast.info('Pesquisa ocultada.');
                                                        }}
                                                        className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-[10px] font-semibold transition-colors"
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
            </div>
            <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
        </div>
    );
};

export default ResearchSuggestionsBox;
