import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MessageCircle,
  Bell,
  MoreVertical,
  ChevronRight,
  BookOpen,
  Plus,
  Filter,
  X,
  Sparkles,
  Search,
  ChevronLeft
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { ChatService } from '../../../modules/chat/chat.service';
import { Discipline } from '../../../types';
import CreateDisciplineModal from './CreateDisciplineModal';
import JoinDisciplineModal from './JoinDisciplineModal';

interface MySubjectsBoxProps {
  disciplines?: Discipline[];
}

const MySubjectsBox: React.FC<MySubjectsBoxProps> = ({ disciplines: externalDisciplines }) => {
  const { user } = useAuth();
  const [filter, setFilter] = useState<'Todas' | 'Inscritas' | 'Criadas'>('Todas');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // New States for Real Logic
  const [internalDisciplines, setInternalDisciplines] = useState<Discipline[]>([]);
  const [loading, setLoading] = useState(!externalDisciplines);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);

  const disciplines = externalDisciplines ?? internalDisciplines;

  // Real-time Subscription (somente se não vierem via props da página pai)
  useEffect(() => {
    if (externalDisciplines) {
      setLoading(false);
      return;
    }
    if (!user) {
      setLoading(false);
      return;
    }

    const unsubscribe = DisciplineService.subscribeToUserDisciplines(user.uid, (data) => {
      setInternalDisciplines(data);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user, externalDisciplines]);

  // Handle click outside for filter and card menus
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setIsFilterOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setActiveMenuId(null);
      }
    };
    if (isFilterOpen || activeMenuId) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isFilterOpen, activeMenuId]);

  const filteredSubjects = disciplines
    .sort((a, b) => {
      // Use current time as fallback for pending server timestamps to keep new items at the top
      const dateA = a.createdAt?.seconds || Date.now() / 1000;
      const dateB = b.createdAt?.seconds || Date.now() / 1000;
      return dateB - dateA;
    })
    .filter(s => {
      if (filter === 'Todas') return true;
      const isTeacher = s.teacherId === user?.uid;
      if (filter === 'Criadas') return isTeacher;
      if (filter === 'Inscritas') return !isTeacher;
      return true;
    });

  // Reset scroll and trigger recurring "peek" animation
  useEffect(() => {
    if (!scrollContainerRef.current) return;

    // Reset to 0 immediately on filter/data change
    scrollContainerRef.current.scrollTo({ left: 0, behavior: 'instant' as ScrollBehavior });

    if (filteredSubjects.length <= 1) return;

    const triggerPeek = () => {
      if (scrollContainerRef.current) {
        // Peek right (increased distance to 240px to show 2nd card)
        scrollContainerRef.current.scrollTo({ left: 240, behavior: 'smooth' });
        
        // Return after a longer pause
        setTimeout(() => {
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({ left: 0, behavior: 'smooth' });
          }
        }, 1200);
      }
    };

    // Initial peek after short delay
    const initialTimer = setTimeout(triggerPeek, 1500);

    // Recurring peek every 40 seconds
    const interval = setInterval(triggerPeek, 40000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [filter, disciplines, filteredSubjects.length]);

  const handleScroll = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      const scrollAmount = 360;
      scrollContainerRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  return (
    <div className="relative w-full liquid-glass rounded-[24px] pt-3 pb-0 px-0 shadow-2xl border border-white/40 dark:border-white/10 overflow-hidden group/subjects">
      {/* Header Padronizado Estilo Home */}
      <div className="flex items-center justify-between gap-2 px-3 pb-2">
        <div className="flex flex-col">
          <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
            Minhas Disciplinas
          </h2>
          <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
            gestão de grade · {disciplines.length} {disciplines.length === 1 ? 'disciplina' : 'disciplinas'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Botão de Filtro */}
          <div className="relative" ref={filterRef}>
            <button
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                isFilterOpen || filter !== 'Todas'
                  ? 'bg-[#006c55] text-white shadow-md shadow-[#006c55]/20'
                  : 'bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/70 dark:border-white/10 shadow-sm'
              } active:scale-95`}
              title="Filtrar disciplinas"
            >
              <Filter size={15} strokeWidth={1.75} />
            </button>

            {isFilterOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-44 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/70 dark:border-white/10 rounded-2xl shadow-2xl z-50 py-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="px-3 py-1.5 border-b border-slate-100 dark:border-white/10">
                  <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Filtrar por
                  </span>
                </div>
                {['Todas', 'Inscritas', 'Criadas'].map((f) => {
                  const isActive = filter === f;
                  return (
                    <button
                      key={f}
                      onClick={() => {
                        setFilter(f as any);
                        setIsFilterOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-left transition-colors ${
                        isActive
                          ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <span className="text-[12px] font-medium">{f}</span>
                      {isActive && <div className="w-1.5 h-1.5 rounded-full bg-[#006c55] dark:bg-emerald-400" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Botão Buscar/Entrar */}
          <button
            onClick={() => setIsJoinModalOpen(true)}
            className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center"
            title="Buscar ou entrar em disciplina"
          >
            <Search size={15} strokeWidth={1.75} />
          </button>

          {/* Botão Criar */}
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="w-8 h-8 rounded-full bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 transition-all shadow-sm active:scale-95 flex items-center justify-center"
            title="Nova Disciplina"
          >
            <Plus size={16} strokeWidth={1.75} />
          </button>

          {/* Controles de Scroll (Desktop Only) */}
          <div className="hidden md:flex gap-1.5 ml-0.5">
            <button
              onClick={() => handleScroll('left')}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-[#006c55] dark:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95"
              aria-label="Rolar para esquerda"
            >
              <ChevronLeft size={15} strokeWidth={1.75} />
            </button>
            <button
              onClick={() => handleScroll('right')}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-[#006c55] dark:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95"
              aria-label="Rolar para direita"
            >
              <ChevronRight size={15} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      {/* Badge do Filtro Ativo */}
      {filter !== 'Todas' && (
        <div className="flex items-center gap-1.5 mb-2 px-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 dark:bg-slate-800/90 border border-slate-200/80 dark:border-white/15 shadow-sm">
            <Filter size={11} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              {filter}
            </span>
            <button
              onClick={() => setFilter('Todas')}
              className="ml-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X size={10} />
            </button>
          </div>
        </div>
      )}

      {/* GRID / FEED DE DISCIPLINAS */}
      <div
        ref={scrollContainerRef}
        className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pl-3 pr-3 pt-1 pb-3 scroll-pl-3 snap-x snap-mandatory scroll-smooth flex-1 min-h-0"
      >
        {loading ? (
          <div className="w-full py-16 flex justify-center items-center">
            <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-[#006c55] dark:border-emerald-400" />
          </div>
        ) : filteredSubjects.length === 0 ? (
          <div className="w-full py-12 flex flex-col items-center justify-center rounded-2xl bg-white/50 dark:bg-slate-900/40 border border-dashed border-slate-200/80 dark:border-white/10 text-center px-4">
            <BookOpen size={28} strokeWidth={1.5} className="mb-2 text-slate-400 opacity-60" />
            <p className="text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">
              Nenhuma disciplina na grade
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 mb-3">
              Busque uma turma existente ou crie uma nova disciplina.
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsJoinModalOpen(true)}
                className="h-8 px-3.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 text-[11.5px] font-medium text-slate-700 dark:text-slate-200"
              >
                Buscar Turma
              </button>
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="h-8 px-3.5 rounded-full bg-[#006c55] dark:bg-emerald-500 text-white dark:text-slate-950 text-[11.5px] font-semibold"
              >
                Criar Disciplina
              </button>
            </div>
          </div>
        ) : (
          <>
            {filteredSubjects.map((subject) => {
              return (
                <div key={subject.id} className="snap-start flex-shrink-0">
                  <div
                    className={`group h-full flex-shrink-0 w-[min(84vw,305px)] sm:w-[305px] bg-white/95 dark:bg-slate-900/95 border border-slate-200/75 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 rounded-[20px] shadow-sm hover:shadow-xl flex flex-col transition-all duration-300 overflow-hidden ${
                      activeMenuId === subject.id ? 'z-[60] relative' : 'z-10'
                    }`}
                  >
                    {/* Banner */}
                    <div className="h-20 relative overflow-hidden">
                      <div
                        className="absolute inset-0"
                        style={{
                          background: `linear-gradient(135deg, ${subject.themeColor || '#006c55'}, #0f172a)`,
                        }}
                      />
                      <div
                        className="absolute inset-0 opacity-20"
                        style={{
                          backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)',
                          backgroundSize: '12px 12px',
                        }}
                      />

                      {/* Ações rápidas do banner (Chat + Menu) */}
                      <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (!user) return;
                            const chatId = await ChatService.ensureUserInDisciplineChat(subject, user.uid);
                            if (chatId) navigate(`/mensagens?chatId=${chatId}`);
                          }}
                          className="h-7 px-2.5 rounded-full bg-slate-950/40 hover:bg-slate-950/65 backdrop-blur-md border border-white/20 text-white text-[10px] font-medium flex items-center gap-1.5 transition-all"
                          title="Abrir chat da disciplina"
                        >
                          <MessageCircle size={11} strokeWidth={1.85} />
                          <span>Chat</span>
                        </button>

                        <div className="relative" ref={activeMenuId === subject.id ? menuRef : null}>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuId(activeMenuId === subject.id ? null : subject.id);
                            }}
                            className="w-7 h-7 rounded-full bg-slate-950/40 hover:bg-white text-white hover:text-slate-900 backdrop-blur-md border border-white/20 flex items-center justify-center transition-all"
                          >
                            <MoreVertical size={13} strokeWidth={1.75} />
                          </button>
                          {activeMenuId === subject.id && (
                            <div className="absolute right-0 top-full mt-1.5 w-44 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl shadow-2xl z-[200] py-1.5 border border-slate-200/75 dark:border-white/15">
                              <button
                                onClick={() => navigate(`/disciplinas/${subject.id}`)}
                                className="w-full text-left px-3.5 py-2 text-[11.5px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                              >
                                Abrir Disciplina
                              </button>
                              <button
                                onClick={async () => {
                                  if (!user) return;
                                  const chatId = await ChatService.ensureUserInDisciplineChat(subject, user.uid);
                                  if (chatId) navigate(`/mensagens?chatId=${chatId}`);
                                }}
                                className="w-full text-left px-3.5 py-2 text-[11.5px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                              >
                                Abrir Grupo no Chat
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Conteúdo do Card */}
                    <div className="p-3.5 flex-1 flex flex-col relative">
                      <div className="flex items-start justify-between gap-2.5 mb-2.5">
                        <div className="min-w-0 flex-1">
                          <span className="inline-block text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                            {subject.code}{subject.semester ? ` · ${subject.semester}` : ''}
                          </span>
                          <h3
                            onClick={() => navigate(`/disciplinas/${subject.id}`)}
                            className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug tracking-[-0.015em] hover:text-[#006c55] dark:hover:text-emerald-400 transition-colors cursor-pointer line-clamp-2 mt-0.5"
                          >
                            {subject.name}
                          </h3>
                        </div>
                        <img
                          src={subject.teacherAvatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(subject.teacherName || 'Prof')}`}
                          className="w-10 h-10 rounded-full object-cover border border-slate-200/80 dark:border-white/15 shrink-0"
                          alt={subject.teacherName}
                          title={subject.teacherName}
                        />
                      </div>

                      {/* Horários */}
                      <div className="space-y-1 mb-3 flex-1">
                        {subject.schedule?.slice(0, 2).map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="font-medium text-slate-500 dark:text-slate-400">{item.day}</span>
                            <span className="font-semibold tabular-nums">{item.time}</span>
                          </div>
                        ))}
                        {subject.teacherName && (
                          <p className="text-[10.5px] text-slate-400 dark:text-slate-500 truncate pt-1">
                            Prof. {subject.teacherName}
                          </p>
                        )}
                      </div>

                      {/* Rodapé */}
                      <div className="pt-2.5 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2">
                        <div className="flex items-center -space-x-1.5">
                          {(subject.members || []).slice(0, 4).map((uid, idx) => (
                            <div
                              key={idx}
                              className="w-6 h-6 rounded-full overflow-hidden border border-white dark:border-slate-900 bg-slate-100 dark:bg-slate-800"
                            >
                              <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${uid}`} alt="Estudante" className="w-full h-full object-cover" />
                            </div>
                          ))}
                          {(subject.members?.length || 0) > 4 && (
                            <span className="pl-2.5 text-[10px] font-medium text-slate-400 tabular-nums">
                              +{subject.members.length - 4}
                            </span>
                          )}
                        </div>

                        <button
                          onClick={() => navigate(`/disciplinas/${subject.id}`)}
                          className="h-8 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-[#006c55] dark:hover:bg-emerald-400 text-[11px] font-semibold flex items-center gap-1 transition-all active:scale-95"
                        >
                          <span>Abrir</span>
                          <ChevronRight size={13} strokeWidth={1.85} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex-shrink-0 w-1" />
          </>
        )}
      </div>

      <CreateDisciplineModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />

      <JoinDisciplineModal
        isOpen={isJoinModalOpen}
        onClose={() => setIsJoinModalOpen(false)}
      />

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
};

export default MySubjectsBox;
