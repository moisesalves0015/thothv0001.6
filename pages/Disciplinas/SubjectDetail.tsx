import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  FileText,
  Download,
  MessageCircle,
  Send,
  ChevronDown,
  ChevronUp,
  Smile,
  Meh,
  Frown,
  Angry,
  PlayCircle,
  CheckCircle,
  CheckCircle2,
  Paperclip,
  Users,
  BookOpen,
  Plus,
  Target,
  UserPlus,
  StickyNote,
  HelpCircle,
  Globe,
  Lock,
  Heart,
  ThumbsUp,
  Settings2,
} from 'lucide-react';
import { toast } from 'sonner';
import { DisciplineService } from '../../modules/discipline/discipline.service';
import {
  calculateMoodDistribution,
  filterVisibleFaqs,
  MoodType,
  MoodVoteRecord,
} from '../../modules/discipline/discipline-interaction.utils';
import { ChatService } from '../../modules/chat/chat.service';
import { useAuth } from '../../contexts/AuthContext';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';
import {
  Discipline,
  Author,
  DisciplineLesson,
  DisciplineMaterial,
  DisciplineFAQ,
  DisciplineEvaluation,
  ChatMessage,
} from '../../types';
import AppLoadingPage from '../../components/AppLoadingPage';
import ConnectionCard from '../../components/shared/ConnectionCard';
import DisciplineSocialCard from './components/DisciplineSocialCard';
import RoadmapManager from './components/RoadmapManager';
import UnifiedScheduler from './components/UnifiedScheduler';
import CRMView from './components/CRMView';
import DisciplineAutoRemindersBox from './components/DisciplineAutoRemindersBox';
import DisciplineAnnouncementsBox from './components/DisciplineAnnouncementsBox';
import ItemInteractionDrawer from './components/ItemInteractionDrawer';

const SubjectDetail: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [chatMsg, setChatMsg] = useState('');
  const [feedback, setFeedback] = useState<MoodType | null>(null);
  const [moodVotes, setMoodVotes] = useState<MoodVoteRecord[]>([]);
  const [autoRemindersRefreshKey, setAutoRemindersRefreshKey] = useState(0);

  // Interações Sociais (Curtidas, Ciente, Útil e Contagem de Comentários em TODOS os cards)
  const [itemReactions, setItemReactions] = useState<Record<string, Record<string, string[]>>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});

  // Refs para navegação horizontal suave padronizada em todas as caixas
  const lessonsScrollRef = useRef<HTMLDivElement>(null);
  const assignmentsScrollRef = useRef<HTMLDivElement>(null);
  const membersScrollRef = useRef<HTMLDivElement>(null);
  const materialsScrollRef = useRef<HTMLDivElement>(null);
  const evaluationsScrollRef = useRef<HTMLDivElement>(null);
  const faqsScrollRef = useRef<HTMLDivElement>(null);
  const [replyingFaqId, setReplyingFaqId] = useState<string | null>(null);

  const scrollHorizontal = (ref: React.RefObject<HTMLDivElement | null>, dir: 'left' | 'right') => {
    if (!ref.current) return;
    ref.current.scrollBy({ left: dir === 'left' ? -295 : 295, behavior: 'smooth' });
  };

  // Interação em Aulas / Materiais / Trabalhos / Avaliações / FAQs (Comentários + Nota Pessoal Privada)
  const [activeInteraction, setActiveInteraction] = useState<{
    itemId: string;
    itemType: 'material' | 'lesson' | 'announcement' | 'assignment' | 'evaluation' | 'faq' | 'reminder';
    itemTitle: string;
    initialTab: 'comments' | 'note';
  } | null>(null);

  const currentUserAuthor = useMemo<Author | undefined>(() => {
    if (!user) return undefined;
    const name = userProfile?.fullName || userProfile?.name || user.displayName || 'Estudante';
    return {
      id: user.uid,
      name,
      username: userProfile?.username || '',
      avatar: resolveUserAvatar(userProfile?.photoURL || user.photoURL, name),
      course: userProfile?.course || '',
      university: userProfile?.university || '',
      verified: Boolean(userProfile?.verified),
    };
  }, [user, userProfile]);

  // FAQ Interativo (Aluno pergunta / Professor responde e define visibilidade)
  const [isAskingFaq, setIsAskingFaq] = useState(false);
  const [newFaqQuestion, setNewFaqQuestion] = useState('');
  const [submittingFaq, setSubmittingFaq] = useState(false);
  const [faqAnswerDrafts, setFaqAnswerDrafts] = useState<Record<string, { answer: string; isPublic: boolean }>>({});

  // Dynamic Data States
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState<Discipline | null>(null);
  const [lessons, setLessons] = useState<DisciplineLesson[]>([]);
  const [materials, setMaterials] = useState<DisciplineMaterial[]>([]);
  const [faqs, setFaqs] = useState<DisciplineFAQ[]>([]);
  const [evaluations, setEvaluations] = useState<DisciplineEvaluation[]>([]);
  const [members, setMembers] = useState<Author[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [isManagementOpen, setIsManagementOpen] = useState(false);
  const [initialManagerTab, setInitialManagerTab] = useState<any>('lesson');
  const [viewMode, setViewMode] = useState<'professor' | 'student' | 'crm'>('professor');

  // 1. Fetch Core Data
  useEffect(() => {
    if (!id) return;

    const fetchData = async () => {
      setLoading(true);
      try {
        const sub = await DisciplineService.getDiscipline(id);

        if (sub) {
          setSubject(sub);

          DisciplineService.getDisciplineMembers(sub.members || [])
            .then(setMembers)
            .catch(err => console.error('Error fetching members:', err));

          DisciplineService.getLessons(id)
            .then(setLessons)
            .catch(err => console.warn('Could not fetch lessons:', err));

          DisciplineService.getMaterials(id)
            .then(setMaterials)
            .catch(err => console.warn('Could not fetch materials:', err));

          DisciplineService.getFAQs(id)
            .then(setFaqs)
            .catch(err => console.warn('Could not fetch FAQs:', err));

          DisciplineService.getEvaluations(id)
            .then(setEvaluations)
            .catch(err => console.warn('Could not fetch evaluations:', err));

          DisciplineService.getAssignments(id)
            .then(setAssignments)
            .catch(err => console.warn('Could not fetch assignments:', err));

          DisciplineService.getMoodVotes(id)
            .then((votes) => {
              setMoodVotes(votes);
              if (user?.uid) {
                const mine = votes.find((v) => v.userId === user.uid);
                if (mine) setFeedback(mine.mood);
              }
            })
            .catch(err => console.warn('Could not fetch mood votes:', err));

          DisciplineService.getAllItemReactions(id)
            .then(setItemReactions)
            .catch(() => {});

          DisciplineService.getItemCommentCounts(id)
            .then(setCommentCounts)
            .catch(() => {});
        }
      } catch (error) {
        console.error('Error fetching subject details:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  // 2. Chat Real-time Subscription
  useEffect(() => {
    if (!subject?.chatId) return;

    const unsubscribe = ChatService.subscribeToMessages(subject.chatId, (msgs) => {
      setMessages(msgs);
    });

    return () => unsubscribe();
  }, [subject?.chatId]);

  const handleSendMessage = async () => {
    if (!chatMsg.trim() || !subject?.chatId || !user) return;

    try {
      await ChatService.sendMessage(subject.chatId, {
        senderId: user.uid,
        text: chatMsg.trim(),
        status: 'sent',
        type: 'text',
      });
      setChatMsg('');
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  // 3. Handle View Mode Toggles
  useEffect(() => {
    const handleSetView = (ev: any) => {
      const newMode = ev.detail as 'professor' | 'student' | 'crm';
      setViewMode(newMode);
    };

    window.addEventListener('thoth:subject-set-view', handleSetView);
    return () => window.removeEventListener('thoth:subject-set-view', handleSetView);
  }, []);

  const handleSubmitMood = async (mood: MoodType) => {
    if (!id || !user) return;
    setFeedback(mood);
    try {
      await DisciplineService.submitMoodVote(id, user.uid, mood);
      setMoodVotes((prev) => {
        const filtered = prev.filter((v) => v.userId !== user.uid);
        return [...filtered, { userId: user.uid, mood, updatedAt: Date.now() }];
      });
      toast.success('Resposta registrada no termômetro da turma!');
    } catch {
      toast.error('Não foi possível registrar seu sentimento.');
    }
  };

  const handleAskFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !user || !newFaqQuestion.trim() || submittingFaq) return;
    setSubmittingFaq(true);
    try {
      const name = user.displayName || 'Aluno';
      const newId = await DisciplineService.askStudentFAQ(id, newFaqQuestion.trim(), {
        uid: user.uid,
        name,
      });
      setFaqs((prev) => [
        {
          id: newId,
          question: newFaqQuestion.trim(),
          answer: '',
          status: 'pending',
          isPublic: false,
          askedByUid: user.uid,
          askedByName: name,
        } as any,
        ...prev,
      ]);
      setNewFaqQuestion('');
      setIsAskingFaq(false);
      toast.success('Pergunta enviada ao professor!');
    } catch {
      toast.error('Não foi possível enviar sua pergunta.');
    } finally {
      setSubmittingFaq(false);
    }
  };

  const handleAnswerFaq = async (faqId: string) => {
    if (!id) return;
    const draft = faqAnswerDrafts[faqId];
    if (!draft?.answer?.trim()) {
      toast.error('Escreva uma resposta antes de salvar.');
      return;
    }
    try {
      await DisciplineService.answerFAQ(id, faqId, draft.answer.trim(), draft.isPublic);
      setFaqs((prev) =>
        prev.map((f) =>
          f.id === faqId
            ? ({ ...f, answer: draft.answer.trim(), isPublic: draft.isPublic, status: 'answered' } as any)
            : f
        )
      );
      toast.success(
        draft.isPublic
          ? 'Resposta publicada para toda a turma!'
          : 'Resposta enviada privadamente ao aluno!'
      );
    } catch {
      toast.error('Erro ao salvar resposta.');
    }
  };

  const handleToggleItemReaction = async (
    itemId: string,
    key: 'like' | 'acknowledged' | 'useful' | 'question'
  ) => {
    if (!id || !user?.uid) return;
    setItemReactions((prev) => {
      const current = prev[itemId] || {};
      const list = Array.isArray(current[key]) ? current[key] : [];
      const exists = list.includes(user.uid);
      return {
        ...prev,
        [itemId]: {
          ...current,
          [key]: exists ? list.filter((u) => u !== user.uid) : [...list, user.uid],
        },
      };
    });
    try {
      const updated = await DisciplineService.toggleItemReaction(id, itemId, user.uid, key);
      setItemReactions((prev) => ({ ...prev, [itemId]: updated }));
    } catch {
      toast.error('Não foi possível salvar sua reação.');
    }
  };

  const handleCommentAdded = (itemId: string) => {
    setCommentCounts((prev) => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
  };

  const moodStats = calculateMoodDistribution(moodVotes);

  if (loading) return <AppLoadingPage />;
  if (!subject) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center animate-in fade-in duration-500">
        <div className="w-16 h-16 bg-white/80 dark:bg-slate-800/80 rounded-2xl flex items-center justify-center text-slate-400 mb-4 border border-slate-200/70 dark:border-white/10 shadow-sm">
          <BookOpen size={28} strokeWidth={1.5} />
        </div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em] mb-1.5">
          Disciplina não encontrada
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 max-w-xs">
          Não conseguimos localizar os dados desta disciplina. Verifique o link ou suas permissões.
        </p>
        <button
          onClick={() => navigate('/disciplinas')}
          className="h-10 px-6 bg-[#006c55] hover:bg-[#005a46] text-white rounded-full text-xs font-semibold transition-all active:scale-95 shadow-md"
        >
          Voltar para Disciplinas
        </button>
      </div>
    );
  }

  const isTeacher = subject.teacherId === user?.uid;
  const canManage = isTeacher && viewMode === 'professor';

  return (
    <div className="flex flex-col gap-[20px] pb-16 animate-in fade-in duration-500">
      {/* 1. CABEÇALHO PRINCIPAL DA DISCIPLINA */}
      <section className="w-full liquid-glass rounded-[24px] overflow-hidden shadow-2xl border border-white/40 dark:border-white/10 transition-all">
        <div
          className={`relative transition-all duration-300 ${viewMode === 'crm' ? 'h-16' : 'h-24'}`}
          style={{
            background: `linear-gradient(135deg, ${subject.themeColor || '#006c55'}, #0f172a)`,
          }}
        >
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(white 1px, transparent 1px)',
              backgroundSize: '12px 12px',
            }}
          />

          <button
            type="button"
            onClick={() => navigate('/disciplinas')}
            className="absolute top-1/2 -translate-y-1/2 left-4 w-8 h-8 bg-slate-950/40 hover:bg-white text-white hover:text-slate-900 backdrop-blur-md border border-white/20 rounded-full flex items-center justify-center transition-all active:scale-95"
            title="Voltar para Disciplinas"
          >
            <ChevronLeft size={16} strokeWidth={1.75} />
          </button>

          {viewMode === 'crm' ? (
            <div className="absolute top-1/2 -translate-y-1/2 left-16 flex items-center gap-3 pr-4">
              <h1 className="text-[16px] font-semibold text-white tracking-[-0.015em] leading-none truncate">
                {subject.name}
              </h1>
              <span className="h-3.5 w-px bg-white/30" />
              <p className="text-[10px] font-medium uppercase text-emerald-200 tracking-[0.18em] shrink-0">
                {subject.code} · {subject.semester}
              </p>
            </div>
          ) : (
            <div className="absolute top-3 right-4">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/45 backdrop-blur-md border border-white/20 text-white text-[10px] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {subject.status === 'active' ? 'Em andamento' : 'Arquivada'}
              </span>
            </div>
          )}
        </div>

        {viewMode !== 'crm' ? (
          <div className="p-4 md:p-5 flex flex-col md:flex-row gap-4 md:gap-6 items-start">
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#006c55] dark:text-emerald-400">
                {subject.code}{subject.semester ? ` · ${subject.semester}` : ''}
              </span>
              <h1 className="text-[22px] md:text-[26px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-tight mt-0.5 mb-2">
                {subject.name}
              </h1>
              {subject.description && (
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed mb-4 max-w-xl">
                  {subject.description}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2.5 pr-3 py-1 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10">
                  <img
                    src={
                      subject.teacherAvatar ||
                      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(subject.teacherName || 'Prof')}`
                    }
                    className="w-8 h-8 rounded-full object-cover border border-white dark:border-slate-700"
                    alt={subject.teacherName}
                  />
                  <div>
                    <p className="text-[9px] font-medium uppercase tracking-[0.14em] text-slate-400 leading-none">
                      Responsável
                    </p>
                    <p className="text-[12px] font-semibold text-slate-900 dark:text-white leading-tight mt-0.5">
                      {subject.teacherName}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    if (!user) return;
                    const resolvedChatId = await ChatService.ensureUserInDisciplineChat(subject, user.uid);
                    if (resolvedChatId) navigate(`/mensagens?chatId=${resolvedChatId}`);
                  }}
                  className="h-9 px-3.5 rounded-full bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[11.5px] font-semibold flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
                >
                  <MessageCircle size={13} strokeWidth={1.85} />
                  <span>Abrir Grupo no Chat</span>
                </button>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setInitialManagerTab('lesson');
                      setIsManagementOpen(true);
                    }}
                    className="h-9 px-3.5 rounded-full bg-white/85 dark:bg-slate-800/90 hover:bg-slate-900 hover:text-white dark:hover:bg-white dark:hover:text-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 text-[11.5px] font-semibold flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
                  >
                    <Settings2 size={13} strokeWidth={1.85} />
                    <span>Gerenciar Disciplina</span>
                  </button>
                )}
              </div>
            </div>

            {/* Bloco de Informações Rápidas */}
            <div className="w-full md:w-[270px] shrink-0 bg-white/75 dark:bg-slate-900/60 rounded-2xl p-3.5 border border-slate-200/70 dark:border-white/10 space-y-2">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Horários e Sala
              </p>
              <div className="flex items-center gap-2 text-[12px] font-medium text-slate-700 dark:text-slate-200">
                <CalendarIcon size={13} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                <span className="truncate">
                  {subject.schedule?.map((s) => s.day).join(' · ') || 'Dias a definir'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[12px] font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                <Clock size={13} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                <span className="truncate">
                  {subject.schedule?.[0]?.time || 'Horário a definir'} · {subject.room || 'Sala a definir'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[12px] font-medium text-slate-700 dark:text-slate-200">
                <Users size={13} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                <span className="tabular-nums">{members.length} participantes</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="px-5 py-3 flex items-center justify-between bg-white/60 dark:bg-slate-900/60 border-t border-slate-200/60 dark:border-white/10">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <img
                  src={subject.teacherAvatar || `https://api.dicebear.com/7.x/initials/svg?seed=${subject.teacherId}`}
                  className="w-7 h-7 rounded-full object-cover border border-white dark:border-slate-700"
                  alt="Professor"
                />
                <span className="text-[12px] font-semibold text-slate-800 dark:text-slate-100">
                  {subject.teacherName}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {members.length} alunos
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[10px] font-semibold">
              Gestão Ativa
            </span>
          </div>
        )}
      </section>

      {viewMode === 'crm' ? (
        <CRMView
          disciplineId={id!}
          members={members}
          lessons={lessons}
          materials={materials}
          evaluations={evaluations}
          assignments={assignments}
          faqs={faqs}
          onAction={(tab) => {
            setInitialManagerTab(tab);
            setIsManagementOpen(true);
          }}
        />
      ) : (
        <div className="flex flex-col lg:flex-row gap-[30px] w-full items-start">
          {/* COLUNA ESQUERDA PRINCIPAL (660px no Desktop — igual à Home) */}
          <div className="w-full lg:w-[660px] flex flex-col gap-[20px]">
            {/* CHAT DA DISCIPLINA */}
            <div className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl flex flex-col h-[380px]">
              <div className="px-3.5 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
                <div className="flex flex-col">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Chat da Disciplina
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    conversa da turma
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!user) return;
                    const resolvedChatId = await ChatService.ensureUserInDisciplineChat(subject, user.uid);
                    if (resolvedChatId) navigate(`/mensagens?chatId=${resolvedChatId}`);
                  }}
                  className="h-8 px-3 rounded-full bg-[#006c55]/10 hover:bg-[#006c55] text-[#006c55] hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500 dark:hover:text-slate-950 text-[10.5px] font-semibold transition-all flex items-center gap-1.5"
                  title="Abrir grupo completo em Mensagens"
                >
                  <MessageCircle size={12} strokeWidth={1.85} />
                  <span>Abrir Completo</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 no-scrollbar bg-slate-50/40 dark:bg-slate-950/20">
                {messages.length > 0 ? (
                  messages.map((msg) => {
                    const isOwn = msg.senderId === user?.uid;
                    const sender = members.find((m) => m.id === msg.senderId);
                    return (
                      <div key={msg.id} className={`flex items-end gap-2 ${isOwn ? 'justify-end' : ''}`}>
                        {!isOwn && (
                          <img
                            src={sender?.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${msg.senderId}`}
                            className="w-7 h-7 rounded-full object-cover border border-white dark:border-slate-800 shrink-0"
                            alt="Avatar"
                          />
                        )}
                        <div
                          className={`px-3 py-2 rounded-2xl max-w-[80%] text-[12.5px] shadow-sm ${
                            isOwn
                              ? 'bg-[#006c55] dark:bg-emerald-600 text-white rounded-br-sm'
                              : 'bg-white/95 dark:bg-slate-800/95 text-slate-800 dark:text-slate-100 border border-slate-200/75 dark:border-white/10 rounded-bl-sm'
                          }`}
                        >
                          {!isOwn && (
                            <p className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-400 mb-0.5">
                              {sender?.name || msg.senderName || 'Colega'}
                            </p>
                          )}
                          <p className="leading-snug">{msg.text}</p>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
                    <MessageCircle size={22} strokeWidth={1.5} className="mb-1.5 opacity-60" />
                    <p className="text-[11.5px] font-medium">Inicie a conversa com a turma</p>
                  </div>
                )}
              </div>

              <div className="p-2.5 bg-white/80 dark:bg-slate-900/80 border-t border-slate-200/60 dark:border-white/10 flex items-center gap-2">
                <input
                  value={chatMsg}
                  onChange={(e) => setChatMsg(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                  type="text"
                  placeholder="Enviar mensagem para a turma..."
                  className="flex-1 h-10 px-3 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 focus:outline-none focus:border-[#006c55] dark:focus:border-emerald-400 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={handleSendMessage}
                  disabled={!chatMsg.trim()}
                  className="w-9 h-9 bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 rounded-full flex items-center justify-center transition-all disabled:opacity-40 active:scale-95"
                >
                  <Send size={14} strokeWidth={1.85} />
                </button>
              </div>
            </div>

            {/* CRONOGRAMA INDIVIDUAL DA DISCIPLINA */}
            <UnifiedScheduler filterDisciplineId={id} />

            {/* ROTEIRO DE AULAS — CARROSSEL SOCIAL PADRONIZADO (ESTILO HOME) */}
            <section className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Roteiro de Aulas
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    plano de ensino · {lessons.length} {lessons.length === 1 ? 'aula' : 'aulas'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {lessons.length > 1 && (
                    <div className="hidden sm:flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(lessonsScrollRef, 'left')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                        title="Anterior"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(lessonsScrollRef, 'right')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                        title="Próxima"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setInitialManagerTab('lesson');
                        setIsManagementOpen(true);
                      }}
                      className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
                      title="Adicionar aula"
                    >
                      <Plus size={16} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>

              <div
                ref={lessonsScrollRef}
                className="px-3.5 pb-4 pt-1 flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar"
              >
                {lessons.length > 0 ? (
                  lessons.map((lesson, idx) => {
                    const r = itemReactions[lesson.id] || {};
                    const likes = r.like || [];
                    const acks = r.acknowledged || [];
                    return (
                      <DisciplineSocialCard
                        key={lesson.id}
                        size="wide"
                        leading={
                          <img
                            src={resolveUserAvatar(subject.teacherAvatar, subject.teacherName || 'Prof')}
                            alt={subject.teacherName}
                            className="w-8 h-8 rounded-full object-cover border border-white dark:border-slate-700"
                          />
                        }
                        metaTop={subject.teacherName || 'Professor'}
                        metaSub={`Aula ${String(idx + 1).padStart(2, '0')} · ${lesson.date || 'A definir'}`}
                        statusLabel={lesson.watched ? 'Concluída' : 'Roteiro'}
                        statusTone={lesson.watched ? 'emerald' : 'neutral'}
                        title={lesson.title}
                        likeCount={likes.length}
                        isLiked={Boolean(user?.uid && likes.includes(user.uid))}
                        onLike={() => handleToggleItemReaction(lesson.id, 'like')}
                        ackCount={acks.length}
                        isAck={Boolean(user?.uid && acks.includes(user.uid))}
                        onAck={() => handleToggleItemReaction(lesson.id, 'acknowledged')}
                        commentCount={commentCounts[lesson.id] || 0}
                        onComment={() =>
                          setActiveInteraction({
                            itemId: lesson.id,
                            itemType: 'lesson',
                            itemTitle: lesson.title,
                            initialTab: 'comments',
                          })
                        }
                        onNote={() =>
                          setActiveInteraction({
                            itemId: lesson.id,
                            itemType: 'lesson',
                            itemTitle: lesson.title,
                            initialTab: 'note',
                          })
                        }
                        noteLabel="Minha nota desta aula"
                      />
                    );
                  })
                ) : (
                  <div className="w-full py-8 text-center text-[11.5px] font-medium text-slate-400 dark:text-slate-500">
                    Nenhuma aula registrada ainda.
                  </div>
                )}
              </div>
            </section>

            {/* ENTREGAS DE TRABALHO — CARROSSEL SOCIAL PADRONIZADO (ESTILO HOME) */}
            <section className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Entregas de Trabalho
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    trabalhos e projetos · {assignments.length}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {assignments.length > 1 && (
                    <div className="hidden sm:flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(assignmentsScrollRef, 'left')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(assignmentsScrollRef, 'right')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setInitialManagerTab('assignment');
                        setIsManagementOpen(true);
                      }}
                      className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
                      title="Adicionar trabalho"
                    >
                      <Plus size={16} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>

              <div
                ref={assignmentsScrollRef}
                className="px-3.5 pb-4 pt-1 flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar"
              >
                {assignments.length > 0 ? (
                  assignments.map((assignment) => {
                    const r = itemReactions[assignment.id] || {};
                    const likes = r.like || [];
                    const acks = r.acknowledged || [];
                    const formattedDue = assignment.dueDate
                      ? assignment.dueDate.split('-').reverse().join('/')
                      : 'Sem prazo';
                    const metaSub = [
                      `Prazo ${formattedDue}${assignment.dueTime ? ` às ${assignment.dueTime}` : ''}`,
                      Number(assignment.points) > 0 ? `${assignment.points} pts` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <DisciplineSocialCard
                        key={assignment.id}
                        size="wide"
                        leading={
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                            <Target size={15} strokeWidth={1.85} />
                          </div>
                        }
                        metaTop="Entrega de Trabalho"
                        metaSub={metaSub}
                        statusLabel={assignment.status || 'Aberto'}
                        statusTone={assignment.status === 'Entregue' ? 'emerald' : 'amber'}
                        title={assignment.title}
                        description={assignment.description}
                        likeCount={likes.length}
                        isLiked={Boolean(user?.uid && likes.includes(user.uid))}
                        onLike={() => handleToggleItemReaction(assignment.id, 'like')}
                        ackCount={acks.length}
                        isAck={Boolean(user?.uid && acks.includes(user.uid))}
                        onAck={() => handleToggleItemReaction(assignment.id, 'acknowledged')}
                        commentCount={commentCounts[assignment.id] || 0}
                        onComment={() =>
                          setActiveInteraction({
                            itemId: assignment.id,
                            itemType: 'assignment',
                            itemTitle: assignment.title,
                            initialTab: 'comments',
                          })
                        }
                        onNote={() =>
                          setActiveInteraction({
                            itemId: assignment.id,
                            itemType: 'assignment',
                            itemTitle: assignment.title,
                            initialTab: 'note',
                          })
                        }
                        noteLabel="Minhas anotações para este trabalho"
                      />
                    );
                  })
                ) : (
                  <div className="w-full py-8 text-center text-[11.5px] font-medium text-slate-400 dark:text-slate-500">
                    Nenhum trabalho pendente.
                  </div>
                )}
              </div>
            </section>

            {/* PARTICIPANTES — CARROSSEL COM O MESMO CONNECTIONCARD DA REDE */}
            <div className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-3.5 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Participantes
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 tabular-nums">
                    {members.length} integrantes · conecte-se com a turma
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {members.length > 2 && (
                    <div className="hidden sm:flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(membersScrollRef, 'left')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(membersScrollRef, 'right')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setInitialManagerTab('member');
                        setIsManagementOpen(true);
                      }}
                      className="h-8 px-3 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold flex items-center gap-1.5 transition-all active:scale-95"
                    >
                      <UserPlus size={13} strokeWidth={1.75} />
                      <span>Convidar</span>
                    </button>
                  )}
                </div>
              </div>

              <div
                ref={membersScrollRef}
                className="flex items-stretch gap-3.5 overflow-x-auto p-3.5 snap-x no-scrollbar"
              >
                {members.length > 0 ? (
                  members.map((student) => (
                    <div key={student.id} className="snap-start shrink-0">
                      <ConnectionCard
                        author={student}
                        currentUid={user?.uid}
                        currentUserData={currentUserAuthor}
                        showRemoveOption={false}
                      />
                    </div>
                  ))
                ) : (
                  <p className="w-full py-6 text-center text-[11.5px] font-medium text-slate-400 dark:text-slate-500">
                    Nenhum participante matriculado ainda.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* COLUNA DIREITA LATERAL (315px no Desktop — igual à Home e ao Exemplo Anexado) */}
          <div className="w-full lg:w-[315px] flex flex-col gap-[20px]">
            {/* LEMBRETES AUTOMÁTICOS INDIVIDUALIZADOS DESTA DISCIPLINA */}
            <DisciplineAutoRemindersBox
              key={`auto-${autoRemindersRefreshKey}`}
              discipline={subject}
              className="min-h-[255px]"
            />

            {/* AVISOS INDIVIDUALIZADOS DESTA DISCIPLINA */}
            <DisciplineAnnouncementsBox
              discipline={subject}
              canCreate={canManage}
              onAnnouncementCreated={() => setAutoRemindersRefreshKey((k) => k + 1)}
              className="min-h-[255px]"
            />

            {/* MATERIAIS — CARROSSEL SOCIAL PADRONIZADO */}
            <section className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Materiais
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    arquivos da turma · {materials.length}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {materials.length > 1 && (
                    <div className="hidden sm:flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(materialsScrollRef, 'left')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(materialsScrollRef, 'right')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setInitialManagerTab('material');
                        setIsManagementOpen(true);
                      }}
                      className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
                      title="Adicionar material"
                    >
                      <Plus size={16} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>
              <div
                ref={materialsScrollRef}
                className="px-3.5 pb-4 pt-1 flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar"
              >
                {materials.length > 0 ? (
                  materials.map((file) => {
                    const r = itemReactions[file.id] || {};
                    const likes = r.like || [];
                    return (
                      <DisciplineSocialCard
                        key={file.id}
                        size="compact"
                        leading={
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                            {file.type === 'Slides' ? (
                              <Paperclip size={14} strokeWidth={1.85} />
                            ) : (
                              <FileText size={14} strokeWidth={1.85} />
                            )}
                          </div>
                        }
                        metaTop={file.type || 'Arquivo'}
                        metaSub={file.date || 'Disponível'}
                        topRightAction={
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(file.url, '_blank');
                            }}
                            className="w-7 h-7 rounded-full bg-slate-100/80 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 text-slate-500 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-colors"
                            title="Baixar arquivo"
                          >
                            <Download size={13} strokeWidth={1.85} />
                          </button>
                        }
                        title={file.name}
                        likeCount={likes.length}
                        isLiked={Boolean(user?.uid && likes.includes(user.uid))}
                        onLike={() => handleToggleItemReaction(file.id, 'like')}
                        commentCount={commentCounts[file.id] || 0}
                        onComment={() =>
                          setActiveInteraction({
                            itemId: file.id,
                            itemType: 'material',
                            itemTitle: file.name,
                            initialTab: 'comments',
                          })
                        }
                        onNote={() =>
                          setActiveInteraction({
                            itemId: file.id,
                            itemType: 'material',
                            itemTitle: file.name,
                            initialTab: 'note',
                          })
                        }
                        noteLabel="Abrir fichamento privado"
                      />
                    );
                  })
                ) : (
                  <p className="w-full py-6 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    Nenhum material disponível.
                  </p>
                )}
              </div>
            </section>

            {/* AVALIAÇÕES — CARROSSEL SOCIAL PADRONIZADO */}
            <section className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Avaliações
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    próximas datas · {evaluations.length}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {evaluations.length > 1 && (
                    <div className="hidden sm:flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(evaluationsScrollRef, 'left')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollHorizontal(evaluationsScrollRef, 'right')}
                        className="w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center transition-all"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setInitialManagerTab('evaluation');
                        setIsManagementOpen(true);
                      }}
                      className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
                      title="Adicionar avaliação"
                    >
                      <Plus size={16} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>
              <div
                ref={evaluationsScrollRef}
                className="px-3.5 pb-4 pt-1 flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar"
              >
                {evaluations.length > 0 ? (
                  evaluations.map((evalItem) => {
                    const r = itemReactions[evalItem.id] || {};
                    const acks = r.acknowledged || [];
                    return (
                      <DisciplineSocialCard
                        key={evalItem.id}
                        size="compact"
                        leading={
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                            <CalendarIcon size={14} strokeWidth={1.85} />
                          </div>
                        }
                        metaTop="Avaliação"
                        metaSub={evalItem.date || 'Data a definir'}
                        statusLabel={evalItem.status || 'Agendada'}
                        statusTone={evalItem.status === 'Concluída' ? 'emerald' : 'neutral'}
                        title={evalItem.title}
                        ackCount={acks.length}
                        isAck={Boolean(user?.uid && acks.includes(user.uid))}
                        onAck={() => handleToggleItemReaction(evalItem.id, 'acknowledged')}
                        commentCount={commentCounts[evalItem.id] || 0}
                        onComment={() =>
                          setActiveInteraction({
                            itemId: evalItem.id,
                            itemType: 'evaluation',
                            itemTitle: evalItem.title,
                            initialTab: 'comments',
                          })
                        }
                        onNote={() =>
                          setActiveInteraction({
                            itemId: evalItem.id,
                            itemType: 'evaluation',
                            itemTitle: evalItem.title,
                            initialTab: 'note',
                          })
                        }
                        noteLabel="Plano de estudo privado"
                      />
                    );
                  })
                ) : (
                  <p className="w-full py-6 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    Sem avaliações agendadas.
                  </p>
                )}
              </div>
            </section>

            {/* FEEDBACK SEMANAL (Aluno responde | Professor visualiza dados e %) */}
            <div className="liquid-glass rounded-[24px] p-3.5 border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Smile size={14} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400" />
                  <h3 className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400 tracking-[0.16em]">
                    Termômetro Semanal
                  </h3>
                </div>
                {canManage && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 tabular-nums">
                    {moodStats.total} {moodStats.total === 1 ? 'resposta' : 'respostas'}
                  </span>
                )}
              </div>

              {canManage ? (
                <>
                  <p className="text-[11.5px] font-medium text-slate-600 dark:text-slate-300 leading-snug mb-3">
                    Retorno consolidado de como a turma está se sentindo:
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { icon: Smile, label: 'Bem', type: 'happy' as MoodType, color: 'text-emerald-500', bar: 'bg-emerald-500' },
                        { icon: Meh, label: 'Neutro', type: 'neutral' as MoodType, color: 'text-amber-500', bar: 'bg-amber-500' },
                        { icon: Frown, label: 'Desmot.', type: 'unmotivated' as MoodType, color: 'text-sky-500', bar: 'bg-sky-500' },
                        { icon: Angry, label: 'Difícil', type: 'frustrated' as MoodType, color: 'text-rose-500', bar: 'bg-rose-500' },
                      ]
                    ).map((item) => {
                      const stat = moodStats.items[item.type];
                      return (
                        <div
                          key={item.type}
                          className="flex flex-col items-center gap-1 p-2 rounded-xl border bg-white/75 dark:bg-slate-900/60 border-slate-200/70 dark:border-white/10"
                          title={`${stat.count} aluno(s) (${stat.percentage}%)`}
                        >
                          <item.icon size={17} strokeWidth={1.75} className={item.color} />
                          <span className="text-[11px] font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                            {stat.percentage}%
                          </span>
                          <div className="w-full h-1 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${item.bar} transition-all duration-300`}
                              style={{ width: `${stat.percentage}%` }}
                            />
                          </div>
                          <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
                            {item.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <p className="text-[12px] font-medium text-slate-700 dark:text-slate-200 leading-snug mb-3">
                    Como você está se sentindo nesta disciplina hoje?
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { icon: Smile, label: 'Bem', type: 'happy' as MoodType, color: 'text-emerald-500' },
                        { icon: Meh, label: 'Neutro', type: 'neutral' as MoodType, color: 'text-amber-500' },
                        { icon: Frown, label: 'Desmot.', type: 'unmotivated' as MoodType, color: 'text-sky-500' },
                        { icon: Angry, label: 'Difícil', type: 'frustrated' as MoodType, color: 'text-rose-500' },
                      ]
                    ).map((item) => (
                      <button
                        type="button"
                        key={item.type}
                        onClick={() => handleSubmitMood(item.type)}
                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition-all ${
                          feedback === item.type
                            ? 'bg-white dark:bg-slate-800 border-[#006c55] dark:border-emerald-400 shadow-sm'
                            : 'bg-white/60 dark:bg-slate-900/50 border-slate-200/70 dark:border-white/10 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <item.icon size={17} strokeWidth={1.75} className={item.color} />
                        <span className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">
                          {item.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* FAQ / DÚVIDAS — CARROSSEL SOCIAL PADRONIZADO */}
            <section className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Dúvidas
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    perguntas frequentes
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!canManage && (
                    <button
                      type="button"
                      onClick={() => setIsAskingFaq((v) => !v)}
                      className="h-8 px-3 rounded-full bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-all active:scale-95"
                    >
                      <HelpCircle size={12} />
                      <span>Perguntar</span>
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setInitialManagerTab('faq');
                        setIsManagementOpen(true);
                      }}
                      className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
                      title="Adicionar FAQ"
                    >
                      <Plus size={16} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>

              {isAskingFaq && !canManage && (
                <form
                  onSubmit={handleAskFaq}
                  className="mx-3.5 mb-3 p-3 rounded-2xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/10 space-y-2"
                >
                  <textarea
                    rows={2}
                    value={newFaqQuestion}
                    onChange={(e) => setNewFaqQuestion(e.target.value)}
                    placeholder="Escreva sua dúvida para o professor..."
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#006c55]/30 resize-none"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsAskingFaq(false)}
                      className="h-8 px-3 rounded-full text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={!newFaqQuestion.trim() || submittingFaq}
                      className="h-8 px-3.5 rounded-full bg-[#006c55] text-white text-[11px] font-semibold disabled:opacity-45"
                    >
                      Enviar dúvida
                    </button>
                  </div>
                </form>
              )}

              <div
                ref={faqsScrollRef}
                className="px-3.5 pb-4 pt-1 flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar"
              >
                {(() => {
                  const visibleFaqs = filterVisibleFaqs(faqs as any[], user?.uid, canManage);
                  if (visibleFaqs.length === 0) {
                    return (
                      <p className="w-full py-6 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                        Nenhuma dúvida registrada.
                      </p>
                    );
                  }
                  return visibleFaqs.map((item: any) => {
                    const isPending = item.status === 'pending' || !item.answer;
                    const r = itemReactions[item.id] || {};
                    const useful = r.useful || [];
                    return (
                      <DisciplineSocialCard
                        key={item.id}
                        size="compact"
                        leading={
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                            <HelpCircle size={14} strokeWidth={1.85} />
                          </div>
                        }
                        metaTop={item.askedByName || 'Dúvida da Turma'}
                        metaSub={item.isPublic === false ? 'Privada' : 'Pública para a turma'}
                        statusLabel={isPending ? 'Pendente' : 'Respondida'}
                        statusTone={isPending ? 'amber' : 'emerald'}
                        title={item.question}
                        description={
                          item.answer ||
                          (canManage
                            ? 'Toque abaixo para responder e escolher se fica visível para a turma.'
                            : 'Sua dúvida foi enviada e aguarda resposta do professor.')
                        }
                        extraContent={
                          canManage ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReplyingFaqId(replyingFaqId === item.id ? null : item.id);
                              }}
                              className="mt-1 text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                            >
                              {replyingFaqId === item.id
                                ? 'Fechar resposta'
                                : item.answer
                                ? 'Editar resposta'
                                : 'Responder aluno'}
                            </button>
                          ) : undefined
                        }
                        usefulCount={useful.length}
                        isUseful={Boolean(user?.uid && useful.includes(user.uid))}
                        onUseful={() => handleToggleItemReaction(item.id, 'useful')}
                        commentCount={commentCounts[item.id] || 0}
                        onComment={() =>
                          setActiveInteraction({
                            itemId: item.id,
                            itemType: 'faq',
                            itemTitle: item.question,
                            initialTab: 'comments',
                          })
                        }
                      />
                    );
                  });
                })()}
              </div>

              {/* Editor rápido de resposta do professor (fora do card para manter altura uniforme) */}
              {canManage && replyingFaqId && (() => {
                const targetFaq: any = faqs.find((f) => f.id === replyingFaqId);
                if (!targetFaq) return null;
                const draft = faqAnswerDrafts[targetFaq.id] || {
                  answer: targetFaq.answer || '',
                  isPublic: targetFaq.isPublic !== false,
                };
                return (
                  <div className="mx-3.5 mb-3.5 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/75 dark:border-white/10 space-y-2">
                    <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 line-clamp-1">
                      Respondendo: {targetFaq.question}
                    </p>
                    <textarea
                      rows={2}
                      value={draft.answer}
                      onChange={(e) =>
                        setFaqAnswerDrafts((prev) => ({
                          ...prev,
                          [targetFaq.id]: { ...draft, answer: e.target.value },
                        }))
                      }
                      placeholder="Escreva a resposta oficial..."
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none resize-none"
                    />
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.isPublic}
                          onChange={(e) =>
                            setFaqAnswerDrafts((prev) => ({
                              ...prev,
                              [targetFaq.id]: { ...draft, isPublic: e.target.checked },
                            }))
                          }
                          className="rounded accent-[#006c55]"
                        />
                        <Globe size={11} />
                        Visível para todos
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          await handleAnswerFaq(targetFaq.id);
                          setReplyingFaqId(null);
                        }}
                        className="h-8 px-3.5 rounded-full bg-[#006c55] text-white text-[11px] font-semibold hover:bg-[#005845]"
                      >
                        Salvar resposta
                      </button>
                    </div>
                  </div>
                );
              })()}
            </section>
          </div>
        </div>
      )}

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* MODAL DE GERENCIAMENTO RESPONSIVO */}
      {isManagementOpen && (
        <RoadmapManager
          disciplineId={id!}
          subject={subject}
          lessons={lessons}
          assignments={assignments}
          evaluations={evaluations}
          materials={materials}
          faqs={faqs}
          members={members}
          initialTab={initialManagerTab}
          onClose={() => setIsManagementOpen(false)}
          onSuccess={() => window.location.reload()}
        />
      )}

      {/* PAINEL DE COMENTÁRIOS E NOTA PESSOAL PRIVADA */}
      {activeInteraction && id && (
        <ItemInteractionDrawer
          disciplineId={id}
          itemId={activeInteraction.itemId}
          itemType={activeInteraction.itemType}
          itemTitle={activeInteraction.itemTitle}
          initialTab={activeInteraction.initialTab}
          isTeacher={canManage}
          onCommentAdded={handleCommentAdded}
          onClose={() => setActiveInteraction(null)}
        />
      )}
    </div>
  );
};

export default SubjectDetail;
