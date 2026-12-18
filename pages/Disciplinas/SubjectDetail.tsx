import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Calendar as CalendarIcon,
  Clock,
  FileText,
  Download,
  MessageCircle,
  Send,
  Smile,
  Meh,
  Frown,
  Angry,
  Paperclip,
  Users,
  BookOpen,
  Target,
  UserPlus,
  HelpCircle,
  Globe,
  Settings2,
  X,
  CheckCircle2,
  Layers,
  ExternalLink,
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
  DisciplineAnnouncement,
  ChatMessage,
} from '../../types';
import AppLoadingPage from '../../components/AppLoadingPage';
import ConnectionCard from '../../components/shared/ConnectionCard';
import DisciplineCarousel from './components/DisciplineCarousel';
import DisciplineSocialCard from './components/DisciplineSocialCard';
import RoadmapManager from './components/RoadmapManager';
import UnifiedScheduler from './components/UnifiedScheduler';
import CRMView from './components/CRMView';
import DisciplineAutoRemindersBox from './components/DisciplineAutoRemindersBox';
import DisciplineAnnouncementsBox from './components/DisciplineAnnouncementsBox';
import ItemInteractionDrawer from './components/ItemInteractionDrawer';
import {
  buildParticipationSummary,
  DISCIPLINE_UI,
  DisciplineItemType,
  PersonalNoteSummary,
} from './components/discipline-ui.tokens';

type ContentFilter =
  | 'all'
  | 'announcements'
  | 'lessons'
  | 'assignments'
  | 'evaluations'
  | 'materials'
  | 'faqs'
  | 'pending_me'
  | 'mastered';

interface DetailModalPayload {
  itemId: string;
  itemType: DisciplineItemType;
  categoryLabel: string;
  title: string;
  subtitle?: string;
  description?: string;
  url?: string;
  attachments?: Array<{ name: string; url: string }>;
}

const FILTER_OPTIONS: Array<{ id: ContentFilter; label: string }> = [
  { id: 'all', label: 'Tudo' },
  { id: 'announcements', label: 'Avisos' },
  { id: 'lessons', label: 'Aulas' },
  { id: 'assignments', label: 'Trabalhos' },
  { id: 'evaluations', label: 'Avaliações' },
  { id: 'materials', label: 'Materiais' },
  { id: 'faqs', label: 'Dúvidas' },
  { id: 'pending_me', label: 'Pendentes para mim' },
  { id: 'mastered', label: 'Dominados' },
];

const formatChatTime = (ts: any): string => {
  if (!ts) return '';
  const ms =
    typeof ts === 'number'
      ? ts
      : typeof ts?.toMillis === 'function'
      ? ts.toMillis()
      : typeof ts?.seconds === 'number'
      ? ts.seconds * 1000
      : Date.parse(String(ts));
  if (!ms || Number.isNaN(ms)) return '';
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};

const SubjectDetail: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();

  const [chatMsg, setChatMsg] = useState('');
  const [feedback, setFeedback] = useState<MoodType | null>(null);
  const [moodVotes, setMoodVotes] = useState<MoodVoteRecord[]>([]);
  const [autoRemindersRefreshKey, setAutoRemindersRefreshKey] = useState(0);
  const [activeFilter, setActiveFilter] = useState<ContentFilter>('all');

  // Reações sociais, contadores de comentários e organização pessoal privada
  const [itemReactions, setItemReactions] = useState<Record<string, Record<string, string[]>>>({});
  const [pendingReactions, setPendingReactions] = useState<Record<string, boolean>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [personalNotesMap, setPersonalNotesMap] = useState<Record<string, PersonalNoteSummary>>({});
  const [announcementsList, setAnnouncementsList] = useState<DisciplineAnnouncement[]>([]);

  // Modal de detalhes e Drawer de Discussão / Organização Pessoal
  const [detailModal, setDetailModal] = useState<DetailModalPayload | null>(null);
  const [activeInteraction, setActiveInteraction] = useState<{
    itemId: string;
    itemType: DisciplineItemType;
    itemTitle: string;
    initialTab: 'comments' | 'note';
  } | null>(null);

  // FAQ Interativo
  const [isAskingFaq, setIsAskingFaq] = useState(false);
  const [newFaqQuestion, setNewFaqQuestion] = useState('');
  const [submittingFaq, setSubmittingFaq] = useState(false);
  const [replyingFaqId, setReplyingFaqId] = useState<string | null>(null);
  const [faqAnswerDrafts, setFaqAnswerDrafts] = useState<
    Record<string, { answer: string; isPublic: boolean }>
  >({});

  // Dados da disciplina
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

  // 1. Carrega dados da disciplina e organização privada do aluno
  useEffect(() => {
    if (!id) return;
    let mounted = true;

    const fetchData = async () => {
      setLoading(true);
      try {
        const sub = await DisciplineService.getDiscipline(id);
        if (!mounted) return;

        if (sub) {
          setSubject(sub);

          DisciplineService.getDisciplineMembers(sub.members || [])
            .then((m) => mounted && setMembers(m))
            .catch((err) => console.error('Error fetching members:', err));

          DisciplineService.getLessons(id)
            .then((l) => mounted && setLessons(l))
            .catch(() => {});

          DisciplineService.getMaterials(id)
            .then((m) => mounted && setMaterials(m))
            .catch(() => {});

          DisciplineService.getFAQs(id)
            .then((f) => mounted && setFaqs(f))
            .catch(() => {});

          DisciplineService.getEvaluations(id)
            .then((ev) => mounted && setEvaluations(ev))
            .catch(() => {});

          DisciplineService.getAssignments(id)
            .then((a) => mounted && setAssignments(a))
            .catch(() => {});

          DisciplineService.getMoodVotes(id)
            .then((votes) => {
              if (!mounted) return;
              setMoodVotes(votes);
              if (user?.uid) {
                const mine = votes.find((v) => v.userId === user.uid);
                if (mine) setFeedback(mine.mood);
              }
            })
            .catch(() => {});

          DisciplineService.getAllItemReactions(id)
            .then((r) => mounted && setItemReactions(r))
            .catch(() => {});

          DisciplineService.getItemCommentCounts(id)
            .then((c) => mounted && setCommentCounts(c))
            .catch(() => {});

          if (user?.uid) {
            DisciplineService.getAllPersonalNotesForUser(id, user.uid)
              .then((notes) => mounted && setPersonalNotesMap(notes))
              .catch(() => {});
          }
        }
      } catch (error) {
        console.error('Error fetching subject details:', error);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchData();
    return () => {
      mounted = false;
    };
  }, [id, user?.uid]);

  // 2. Chat em tempo real
  useEffect(() => {
    if (!subject?.chatId) return;
    const unsubscribe = ChatService.subscribeToMessages(subject.chatId, (msgs) => {
      setMessages(msgs);
    });
    return () => unsubscribe();
  }, [subject?.chatId]);

  // 3. Alternância de visão (professor / aluno / crm)
  useEffect(() => {
    const handleSetView = (ev: any) => {
      setViewMode(ev.detail as 'professor' | 'student' | 'crm');
    };
    window.addEventListener('thoth:subject-set-view', handleSetView);
    return () => window.removeEventListener('thoth:subject-set-view', handleSetView);
  }, []);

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
    } catch {
      toast.error('Não foi possível enviar sua mensagem no chat.');
    }
  };

  const handleSubmitMood = async (mood: MoodType) => {
    if (!id || !user) return;
    const prevFeedback = feedback;
    setFeedback(mood);
    try {
      await DisciplineService.submitMoodVote(id, user.uid, mood);
      setMoodVotes((prev) => {
        const filtered = prev.filter((v) => v.userId !== user.uid);
        return [...filtered, { userId: user.uid, mood, updatedAt: Date.now() }];
      });
      toast.success('Termômetro atualizado.');
    } catch {
      setFeedback(prevFeedback);
      toast.error('Não foi possível registrar seu sentimento.');
    }
  };

  const handleAskFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !user || !newFaqQuestion.trim() || submittingFaq) return;
    setSubmittingFaq(true);
    try {
      const name = userProfile?.fullName || userProfile?.name || user.displayName || 'Aluno';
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
      toast.success('Pergunta enviada ao professor.');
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
      setReplyingFaqId(null);
      toast.success(
        draft.isPublic
          ? 'Resposta publicada para toda a turma.'
          : 'Resposta enviada privadamente ao aluno.'
      );
    } catch {
      toast.error('Erro ao salvar resposta.');
    }
  };

  /**
   * Reação otimista com proteção contra duplo clique e rollback automático se o Firebase falhar.
   * Não dispara toast ruidoso em curtidas bem-sucedidas — apenas em erro.
   */
  const handleToggleItemReaction = async (
    itemId: string,
    key: 'like' | 'acknowledged' | 'useful' | 'question'
  ) => {
    if (!id || !user?.uid) return;
    const lockKey = `${itemId}:${key}`;
    if (pendingReactions[lockKey]) return;

    const prevItemReactions = itemReactions[itemId] || {};
    const prevList = Array.isArray(prevItemReactions[key]) ? prevItemReactions[key] : [];
    const exists = prevList.includes(user.uid);
    const optimisticReactions = {
      ...prevItemReactions,
      [key]: exists ? prevList.filter((u) => u !== user.uid) : [...prevList, user.uid],
    };

    setPendingReactions((p) => ({ ...p, [lockKey]: true }));
    setItemReactions((prev) => ({ ...prev, [itemId]: optimisticReactions }));

    try {
      const updated = await DisciplineService.toggleItemReaction(id, itemId, user.uid, key);
      setItemReactions((prev) => ({ ...prev, [itemId]: updated }));
    } catch {
      // Rollback visual em caso de falha
      setItemReactions((prev) => ({ ...prev, [itemId]: prevItemReactions }));
      toast.error('Não foi possível salvar sua interação.');
    } finally {
      setPendingReactions((p) => {
        const next = { ...p };
        delete next[lockKey];
        return next;
      });
    }
  };

  const handleCommentAdded = (itemId: string) => {
    setCommentCounts((prev) => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
  };

  const handleNoteSaved = (itemId: string, summary: PersonalNoteSummary) => {
    setPersonalNotesMap((prev) => ({ ...prev, [itemId]: summary }));
  };

  const moodStats = calculateMoodDistribution(moodVotes);
  const isTeacher = Boolean(subject && subject.teacherId === user?.uid);
  const canManage = isTeacher && viewMode === 'professor';

  const visibleFaqs = useMemo(
    () => filterVisibleFaqs(faqs as any[], user?.uid, canManage),
    [faqs, user?.uid, canManage]
  );

  // Indicadores reais da faixa de resumo social e pessoal
  const summaryMetrics = useMemo(() => {
    const allStudyIds = [
      ...lessons.map((l) => l.id),
      ...assignments.map((a) => a.id),
      ...evaluations.map((e) => e.id),
      ...materials.map((m) => m.id),
      ...announcementsList.map((a) => a.id),
      ...visibleFaqs.map((f: any) => f.id),
    ];
    const totalContents = allStudyIds.length;
    const totalComments = Object.values(commentCounts).reduce((acc, n) => acc + (Number(n) || 0), 0);

    let masteredCount = 0;
    let pendingForMeCount = 0;
    for (const itemId of allStudyIds) {
      const st = personalNotesMap[itemId]?.studyStatus;
      if (st === 'mastered') masteredCount += 1;
      else if (st === 'to_study' || st === 'reviewing') pendingForMeCount += 1;
    }

    // Também conta entregas/avaliações abertas ainda não marcadas como dominadas
    for (const a of assignments) {
      const st = personalNotesMap[a.id]?.studyStatus;
      if (!st && a.status !== 'Encerrado' && a.status !== 'Entregue') {
        pendingForMeCount += 1;
      }
    }
    for (const ev of evaluations) {
      const st = personalNotesMap[ev.id]?.studyStatus;
      if (!st && ev.status !== 'Concluída') {
        pendingForMeCount += 1;
      }
    }

    const progressPct =
      totalContents > 0 ? Math.round((masteredCount / totalContents) * 100) : 0;

    return {
      totalContents,
      totalComments,
      pendingForMeCount,
      masteredCount,
      progressPct,
    };
  }, [lessons, assignments, evaluations, materials, announcementsList, visibleFaqs, commentCounts, personalNotesMap]);

  // Helpers de filtro pessoal
  const matchesPersonalFilter = (itemId: string, isNaturallyPending = false): boolean => {
    if (activeFilter === 'mastered') {
      return personalNotesMap[itemId]?.studyStatus === 'mastered';
    }
    if (activeFilter === 'pending_me') {
      const st = personalNotesMap[itemId]?.studyStatus;
      if (st === 'mastered') return false;
      return st === 'to_study' || st === 'reviewing' || (!st && isNaturallyPending);
    }
    return true;
  };

  const filteredLessons = useMemo(
    () => lessons.filter((l) => matchesPersonalFilter(l.id, !l.watched)),
    [lessons, activeFilter, personalNotesMap]
  );
  const filteredAssignments = useMemo(
    () =>
      assignments.filter((a) =>
        matchesPersonalFilter(a.id, a.status !== 'Encerrado' && a.status !== 'Entregue')
      ),
    [assignments, activeFilter, personalNotesMap]
  );
  const filteredEvaluations = useMemo(
    () => evaluations.filter((ev) => matchesPersonalFilter(ev.id, ev.status !== 'Concluída')),
    [evaluations, activeFilter, personalNotesMap]
  );
  const filteredMaterials = useMemo(
    () => materials.filter((m) => matchesPersonalFilter(m.id, false)),
    [materials, activeFilter, personalNotesMap]
  );
  const filteredFaqs = useMemo(
    () => visibleFaqs.filter((f: any) => matchesPersonalFilter(f.id, false)),
    [visibleFaqs, activeFilter, personalNotesMap]
  );

  const shouldShowSection = (section: ContentFilter) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'pending_me' || activeFilter === 'mastered') {
      if (section === 'lessons') return filteredLessons.length > 0;
      if (section === 'assignments') return filteredAssignments.length > 0;
      if (section === 'evaluations') return filteredEvaluations.length > 0;
      if (section === 'materials') return filteredMaterials.length > 0;
      if (section === 'faqs') return filteredFaqs.length > 0;
      return false;
    }
    return activeFilter === section;
  };

  const hasAnyPersonalFilterResult =
    (activeFilter !== 'pending_me' && activeFilter !== 'mastered') ||
    filteredLessons.length > 0 ||
    filteredAssignments.length > 0 ||
    filteredEvaluations.length > 0 ||
    filteredMaterials.length > 0 ||
    filteredFaqs.length > 0;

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
          type="button"
          onClick={() => navigate('/disciplinas')}
          className="h-10 px-6 bg-[#006c55] hover:bg-[#005a46] text-white rounded-full text-xs font-semibold transition-all active:scale-95 shadow-md"
        >
          Voltar para Disciplinas
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[20px] pb-16 animate-in fade-in duration-500">
      {/* 1. CABEÇALHO COMPACTO E ESCANEÁVEL DA DISCIPLINA */}
      <section className={DISCIPLINE_UI.SECTION_SHELL}>
        <div
          className={`relative transition-all duration-300 ${viewMode === 'crm' ? 'h-16' : 'h-20 sm:h-24'}`}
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
            aria-label="Voltar para Disciplinas"
            className={`absolute top-1/2 -translate-y-1/2 left-4 w-9 h-9 bg-slate-950/40 hover:bg-white text-white hover:text-slate-900 backdrop-blur-md border border-white/20 rounded-full flex items-center justify-center transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
          >
            <ChevronLeft size={16} strokeWidth={1.9} />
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
            <div className="absolute top-3 right-4 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/45 backdrop-blur-md border border-white/20 text-white text-[10px] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {subject.status === 'active' ? 'Turma ativa' : 'Arquivada'}
              </span>
            </div>
          )}
        </div>

        {viewMode !== 'crm' ? (
          <div className="p-4 md:p-5 flex flex-col md:flex-row gap-4 md:gap-6 items-start">
            <div className="flex-1 min-w-0 space-y-2.5">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#006c55] dark:text-emerald-400">
                  {subject.code}
                  {subject.semester ? ` · ${subject.semester}` : ''}
                </span>
                <h1 className="text-[20px] sm:text-[24px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-tight mt-0.5">
                  {subject.name}
                </h1>
              </div>

              {subject.description && (
                <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2 max-w-xl">
                  {subject.description}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                <div className="flex items-center gap-2 pr-3 py-1 pl-1 rounded-full bg-white/85 dark:bg-slate-800/85 border border-slate-200/70 dark:border-white/10">
                  <img
                    src={resolveUserAvatar(subject.teacherAvatar, subject.teacherName || 'Prof')}
                    className="w-7 h-7 rounded-full object-cover border border-white dark:border-slate-700"
                    alt={subject.teacherName}
                  />
                  <div className="leading-none">
                    <p className="text-[9px] font-medium uppercase tracking-[0.14em] text-slate-400">
                      Professor
                    </p>
                    <p className="text-[11.5px] font-semibold text-slate-900 dark:text-white mt-0.5">
                      {subject.teacherName}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    if (!user) return;
                    const resolvedChatId = await ChatService.ensureUserInDisciplineChat(
                      subject,
                      user.uid
                    );
                    if (resolvedChatId) navigate(`/mensagens?chatId=${resolvedChatId}`);
                  }}
                  className={`min-h-[36px] px-3.5 rounded-full bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[11.5px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
                >
                  <MessageCircle size={14} strokeWidth={1.9} />
                  <span>Abrir chat da turma</span>
                </button>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setInitialManagerTab('lesson');
                      setIsManagementOpen(true);
                    }}
                    className={`min-h-[36px] px-3.5 rounded-full bg-white/85 dark:bg-slate-800/90 hover:bg-slate-900 hover:text-white dark:hover:bg-white dark:hover:text-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 text-[11.5px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
                  >
                    <Settings2 size={14} strokeWidth={1.9} />
                    <span>Gerenciar</span>
                  </button>
                )}
              </div>
            </div>

            {/* Bloco lateral compacto de Horário/Sala + Progresso Pessoal */}
            <div className="w-full md:w-[270px] shrink-0 bg-white/80 dark:bg-slate-900/65 rounded-2xl p-3.5 border border-slate-200/70 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Turma e Horário
                </p>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  <Users size={12} className="text-[#006c55] dark:text-emerald-400" />
                  {members.length}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11.5px] font-medium text-slate-700 dark:text-slate-200">
                <CalendarIcon size={13} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                <span className="truncate">
                  {subject.schedule?.map((s) => s.day).join(' · ') || 'Dias a definir'}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11.5px] font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                <Clock size={13} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                <span className="truncate">
                  {subject.schedule?.[0]?.time || 'Horário a definir'} · {subject.room || 'Sala a definir'}
                </span>
              </div>

              {summaryMetrics.totalContents > 0 && summaryMetrics.masteredCount > 0 && (
                <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-semibold">
                    <span className="text-slate-500 dark:text-slate-400">Seu progresso privado</span>
                    <span className="text-[#006c55] dark:text-emerald-400 tabular-nums">
                      {summaryMetrics.progressPct}% dominado
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400 transition-all duration-300"
                      style={{ width: `${summaryMetrics.progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="px-5 py-3 flex items-center justify-between bg-white/60 dark:bg-slate-900/60 border-t border-slate-200/60 dark:border-white/10">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <img
                  src={resolveUserAvatar(subject.teacherAvatar, subject.teacherName || 'Prof')}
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
        <>
          {/* 2. FAIXA DE RESUMO SOCIAL E PESSOAL (DADOS REAIS) */}
          <section
            aria-label="Resumo social e pessoal da disciplina"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
          >
            {[
              {
                id: 'contents',
                label: 'Conteúdos',
                value: summaryMetrics.totalContents,
                hint: 'itens publicados',
                targetFilter: 'all' as ContentFilter,
                accent: 'text-slate-900 dark:text-white',
              },
              {
                id: 'comments',
                label: 'Comentários',
                value: summaryMetrics.totalComments,
                hint: 'interações da turma',
                targetFilter: 'all' as ContentFilter,
                accent: 'text-[#006c55] dark:text-emerald-400',
              },
              {
                id: 'pending',
                label: 'Pendentes para mim',
                value: summaryMetrics.pendingForMeCount,
                hint: 'a estudar ou abertos',
                targetFilter: 'pending_me' as ContentFilter,
                accent: 'text-amber-600 dark:text-amber-400',
              },
              {
                id: 'mastered',
                label: 'Dominados',
                value: summaryMetrics.masteredCount,
                hint: 'marcados por você',
                targetFilter: 'mastered' as ContentFilter,
                accent: 'text-[#006c55] dark:text-emerald-400',
              },
            ].map((stat) => {
              const isSelected =
                activeFilter === stat.targetFilter &&
                (stat.targetFilter === 'pending_me' || stat.targetFilter === 'mastered');
              return (
                <button
                  key={stat.id}
                  type="button"
                  onClick={() => setActiveFilter(stat.targetFilter)}
                  className={`liquid-glass rounded-[20px] px-3.5 py-3 border text-left transition-all hover:border-[#006c55]/40 active:scale-[0.99] ${DISCIPLINE_UI.FOCUS_RING} ${
                    isSelected
                      ? 'border-[#006c55] dark:border-emerald-400 bg-white/95 dark:bg-slate-800/95'
                      : 'border-white/40 dark:border-white/10'
                  }`}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 truncate">
                    {stat.label}
                  </p>
                  <p className={`text-[20px] font-bold leading-tight mt-0.5 tabular-nums ${stat.accent}`}>
                    {stat.value}
                  </p>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                    {stat.hint}
                  </p>
                </button>
              );
            })}
          </section>

          {/* BARRA DE FILTROS DE VISUALIZAÇÃO (NÃO ESCONDE O CHAT) */}
          <nav
            aria-label="Filtrar conteúdos da disciplina"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = activeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveFilter(opt.id)}
                  className={`min-h-[36px] px-3.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap border transition-all shrink-0 ${DISCIPLINE_UI.FOCUS_RING} ${
                    active
                      ? 'bg-[#006c55] text-white border-[#006c55] shadow-sm'
                      : 'bg-white/80 dark:bg-slate-900/75 text-slate-600 dark:text-slate-300 border-slate-200/75 dark:border-white/10 hover:border-[#006c55]/40 hover:text-[#006c55] dark:hover:text-emerald-300'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </nav>

          {/* CONTEÚDO PRINCIPAL (660px) + COMPANHEIRO LATERAL (315px) */}
          <div className="flex flex-col lg:flex-row gap-[24px] w-full items-start">
            {/* COLUNA PRINCIPAL — TODOS OS CARDS SOCIAIS COM LARGURA UNIFORME (320px) */}
            <div className="w-full lg:w-[660px] flex flex-col gap-[20px]">
              {!hasAnyPersonalFilterResult && (
                <section className={`${DISCIPLINE_UI.SECTION_SHELL} p-8 text-center space-y-2`}>
                  <Layers size={24} className="mx-auto text-[#006c55]/60 dark:text-emerald-400/60" />
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {activeFilter === 'mastered'
                      ? 'Nenhum conteúdo marcado como dominado ainda'
                      : 'Nenhuma pendência encontrada neste filtro'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Abra o botão <strong>Nota</strong> em qualquer card para organizar seu status pessoal de estudo.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('all')}
                    className="mt-2 h-9 px-4 rounded-full bg-[#006c55] text-white text-xs font-semibold"
                  >
                    Ver todos os conteúdos
                  </button>
                </section>
              )}

              {/* AVISOS OFICIAIS (MESMO SISTEMA DE CARD SOCIAL) */}
              {shouldShowSection('announcements') && (
                <DisciplineAnnouncementsBox
                  id="section-announcements"
                  discipline={subject}
                  canCreate={canManage}
                  variant="main"
                  commentCounts={commentCounts}
                  personalNotesMap={personalNotesMap}
                  onAnnouncementsLoaded={setAnnouncementsList}
                  onOpenDrawer={(ann, tab) =>
                    setActiveInteraction({
                      itemId: ann.id,
                      itemType: 'announcement',
                      itemTitle: ann.title || ann.content.slice(0, 60),
                      initialTab: tab,
                    })
                  }
                  onAnnouncementCreated={() => setAutoRemindersRefreshKey((k) => k + 1)}
                />
              )}

              {/* ROTEIRO DE AULAS */}
              {shouldShowSection('lessons') && (
                <DisciplineCarousel
                  id="section-lessons"
                  title="Roteiro de Aulas"
                  subtitle="plano de ensino da turma"
                  count={filteredLessons.length}
                  itemCount={filteredLessons.length}
                  canAdd={canManage}
                  addLabel="Adicionar aula"
                  onAdd={() => {
                    setInitialManagerTab('lesson');
                    setIsManagementOpen(true);
                  }}
                  emptyIcon={<BookOpen size={18} strokeWidth={1.7} />}
                  emptyTitle="Nenhuma aula registrada ainda"
                  emptyDescription="As aulas cadastradas pelo professor aparecerão aqui para discussão e anotações."
                >
                  {filteredLessons.map((lesson, idx) => {
                    const r = itemReactions[lesson.id] || {};
                    const likes = r.like || [];
                    const acks = r.acknowledged || [];
                    const commentsQty = commentCounts[lesson.id] || 0;
                    const personal = personalNotesMap[lesson.id];

                    return (
                      <DisciplineSocialCard
                        key={lesson.id}
                        leading={
                          <img
                            src={resolveUserAvatar(
                              subject.teacherAvatar,
                              subject.teacherName || 'Prof'
                            )}
                            alt={subject.teacherName}
                            className="w-8 h-8 rounded-full object-cover border border-white dark:border-slate-700"
                          />
                        }
                        metaTop={subject.teacherName || 'Professor'}
                        metaSub={`Aula ${String(idx + 1).padStart(2, '0')} · ${lesson.date || 'A definir'}`}
                        statusLabel={lesson.watched ? 'Concluída' : 'Roteiro'}
                        statusTone={lesson.watched ? 'emerald' : 'neutral'}
                        title={lesson.title}
                        participationSummary={buildParticipationSummary({
                          currentUid: user?.uid,
                          likes,
                          acks,
                          commentCount: commentsQty,
                        })}
                        personalStatus={personal?.studyStatus}
                        hasPersonalNote={Boolean(personal?.hasNote)}
                        onOpenDetails={() =>
                          setDetailModal({
                            itemId: lesson.id,
                            itemType: 'lesson',
                            categoryLabel: `Aula ${String(idx + 1).padStart(2, '0')}`,
                            title: lesson.title,
                            subtitle: `Data prevista: ${lesson.date || 'A definir'}`,
                            description:
                              'Use a discussão da turma para debater esta aula ou salve seu resumo privado em Minha organização.',
                          })
                        }
                        actions={{
                          like: {
                            count: likes.length,
                            active: Boolean(user?.uid && likes.includes(user.uid)),
                            loading: Boolean(pendingReactions[`${lesson.id}:like`]),
                            onClick: () => handleToggleItemReaction(lesson.id, 'like'),
                          },
                          acknowledge: {
                            mode: 'ack',
                            label: 'Ciente',
                            count: acks.length,
                            active: Boolean(user?.uid && acks.includes(user.uid)),
                            loading: Boolean(pendingReactions[`${lesson.id}:acknowledged`]),
                            onClick: () => handleToggleItemReaction(lesson.id, 'acknowledged'),
                          },
                          comment: {
                            count: commentsQty,
                            onClick: () =>
                              setActiveInteraction({
                                itemId: lesson.id,
                                itemType: 'lesson',
                                itemTitle: lesson.title,
                                initialTab: 'comments',
                              }),
                          },
                          note: {
                            hasSavedState: Boolean(personal?.hasNote || personal?.studyStatus),
                            label: 'Minha organização sobre esta aula',
                            onClick: () =>
                              setActiveInteraction({
                                itemId: lesson.id,
                                itemType: 'lesson',
                                itemTitle: lesson.title,
                                initialTab: 'note',
                              }),
                          },
                        }}
                      />
                    );
                  })}
                </DisciplineCarousel>
              )}

              {/* ENTREGAS DE TRABALHO */}
              {shouldShowSection('assignments') && (
                <DisciplineCarousel
                  id="section-assignments"
                  title="Entregas de Trabalho"
                  subtitle="projetos e atividades avaliativas"
                  count={filteredAssignments.length}
                  itemCount={filteredAssignments.length}
                  canAdd={canManage}
                  addLabel="Adicionar trabalho"
                  onAdd={() => {
                    setInitialManagerTab('assignment');
                    setIsManagementOpen(true);
                  }}
                  emptyIcon={<Target size={18} strokeWidth={1.7} />}
                  emptyTitle="Nenhum trabalho pendente"
                  emptyDescription="Novas entregas e prazos aparecerão aqui com espaço para dúvidas da turma."
                >
                  {filteredAssignments.map((assignment) => {
                    const r = itemReactions[assignment.id] || {};
                    const likes = r.like || [];
                    const acks = r.acknowledged || [];
                    const commentsQty = commentCounts[assignment.id] || 0;
                    const personal = personalNotesMap[assignment.id];
                    const formattedDue = assignment.dueDate
                      ? assignment.dueDate.split('-').reverse().join('/')
                      : 'Sem prazo';
                    const highlightMeta = [
                      `Prazo: ${formattedDue}${assignment.dueTime ? ` às ${assignment.dueTime}` : ''}`,
                      Number(assignment.points) > 0 ? `${assignment.points} pts` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <DisciplineSocialCard
                        key={assignment.id}
                        leading={
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                            <Target size={15} strokeWidth={1.9} />
                          </div>
                        }
                        metaTop="Trabalho da Disciplina"
                        metaSub={assignment.status || 'Aberto'}
                        statusLabel={assignment.status || 'Aberto'}
                        statusTone={
                          assignment.status === 'Entregue' || assignment.status === 'Encerrado'
                            ? 'emerald'
                            : 'amber'
                        }
                        title={assignment.title}
                        highlightMeta={highlightMeta}
                        description={assignment.description}
                        participationSummary={buildParticipationSummary({
                          currentUid: user?.uid,
                          likes,
                          acks,
                          commentCount: commentsQty,
                        })}
                        personalStatus={personal?.studyStatus}
                        hasPersonalNote={Boolean(personal?.hasNote)}
                        onOpenDetails={() =>
                          setDetailModal({
                            itemId: assignment.id,
                            itemType: 'assignment',
                            categoryLabel: 'Entrega de Trabalho',
                            title: assignment.title,
                            subtitle: highlightMeta,
                            description: assignment.description,
                            attachments: assignment.attachments,
                          })
                        }
                        actions={{
                          like: {
                            count: likes.length,
                            active: Boolean(user?.uid && likes.includes(user.uid)),
                            loading: Boolean(pendingReactions[`${assignment.id}:like`]),
                            onClick: () => handleToggleItemReaction(assignment.id, 'like'),
                          },
                          acknowledge: {
                            mode: 'ack',
                            label: 'Ciente',
                            count: acks.length,
                            active: Boolean(user?.uid && acks.includes(user.uid)),
                            loading: Boolean(pendingReactions[`${assignment.id}:acknowledged`]),
                            onClick: () => handleToggleItemReaction(assignment.id, 'acknowledged'),
                          },
                          comment: {
                            count: commentsQty,
                            onClick: () =>
                              setActiveInteraction({
                                itemId: assignment.id,
                                itemType: 'assignment',
                                itemTitle: assignment.title,
                                initialTab: 'comments',
                              }),
                          },
                          note: {
                            hasSavedState: Boolean(personal?.hasNote || personal?.studyStatus),
                            label: 'Minhas anotações para este trabalho',
                            onClick: () =>
                              setActiveInteraction({
                                itemId: assignment.id,
                                itemType: 'assignment',
                                itemTitle: assignment.title,
                                initialTab: 'note',
                              }),
                          },
                        }}
                      />
                    );
                  })}
                </DisciplineCarousel>
              )}

              {/* AVALIAÇÕES */}
              {shouldShowSection('evaluations') && (
                <DisciplineCarousel
                  id="section-evaluations"
                  title="Avaliações"
                  subtitle="provas e datas importantes"
                  count={filteredEvaluations.length}
                  itemCount={filteredEvaluations.length}
                  canAdd={canManage}
                  addLabel="Adicionar avaliação"
                  onAdd={() => {
                    setInitialManagerTab('evaluation');
                    setIsManagementOpen(true);
                  }}
                  emptyIcon={<CalendarIcon size={18} strokeWidth={1.7} />}
                  emptyTitle="Sem avaliações agendadas"
                  emptyDescription="Datas de provas e testes aparecerão aqui para você acompanhar e se preparar."
                >
                  {filteredEvaluations.map((evalItem) => {
                    const r = itemReactions[evalItem.id] || {};
                    const acks = r.acknowledged || [];
                    const commentsQty = commentCounts[evalItem.id] || 0;
                    const personal = personalNotesMap[evalItem.id];

                    return (
                      <DisciplineSocialCard
                        key={evalItem.id}
                        leading={
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                            <CalendarIcon size={14} strokeWidth={1.9} />
                          </div>
                        }
                        metaTop="Avaliação"
                        metaSub={evalItem.date || 'Data a definir'}
                        statusLabel={evalItem.status || 'Agendada'}
                        statusTone={evalItem.status === 'Concluída' ? 'emerald' : 'rose'}
                        title={evalItem.title}
                        highlightMeta={`Data: ${evalItem.date || 'A definir'}`}
                        participationSummary={buildParticipationSummary({
                          currentUid: user?.uid,
                          acks,
                          commentCount: commentsQty,
                        })}
                        personalStatus={personal?.studyStatus}
                        hasPersonalNote={Boolean(personal?.hasNote)}
                        actions={{
                          acknowledge: {
                            mode: 'ack',
                            label: 'Ciente',
                            count: acks.length,
                            active: Boolean(user?.uid && acks.includes(user.uid)),
                            loading: Boolean(pendingReactions[`${evalItem.id}:acknowledged`]),
                            onClick: () => handleToggleItemReaction(evalItem.id, 'acknowledged'),
                          },
                          comment: {
                            count: commentsQty,
                            onClick: () =>
                              setActiveInteraction({
                                itemId: evalItem.id,
                                itemType: 'evaluation',
                                itemTitle: evalItem.title,
                                initialTab: 'comments',
                              }),
                          },
                          note: {
                            hasSavedState: Boolean(personal?.hasNote || personal?.studyStatus),
                            label: 'Plano de estudo privado para esta avaliação',
                            onClick: () =>
                              setActiveInteraction({
                                itemId: evalItem.id,
                                itemType: 'evaluation',
                                itemTitle: evalItem.title,
                                initialTab: 'note',
                              }),
                          },
                        }}
                      />
                    );
                  })}
                </DisciplineCarousel>
              )}

              {/* MATERIAIS */}
              {shouldShowSection('materials') && (
                <DisciplineCarousel
                  id="section-materials"
                  title="Materiais"
                  subtitle="arquivos, slides e leituras"
                  count={filteredMaterials.length}
                  itemCount={filteredMaterials.length}
                  canAdd={canManage}
                  addLabel="Adicionar material"
                  onAdd={() => {
                    setInitialManagerTab('material');
                    setIsManagementOpen(true);
                  }}
                  emptyIcon={<FileText size={18} strokeWidth={1.7} />}
                  emptyTitle="Nenhum material disponível"
                  emptyDescription="Apostilas, slides e links publicados pelo professor aparecerão aqui."
                >
                  {filteredMaterials.map((file) => {
                    const r = itemReactions[file.id] || {};
                    const likes = r.like || [];
                    const acks = r.acknowledged || [];
                    const commentsQty = commentCounts[file.id] || 0;
                    const personal = personalNotesMap[file.id];

                    return (
                      <DisciplineSocialCard
                        key={file.id}
                        leading={
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                            {file.type === 'Slides' ? (
                              <Paperclip size={14} strokeWidth={1.9} />
                            ) : (
                              <FileText size={14} strokeWidth={1.9} />
                            )}
                          </div>
                        }
                        metaTop={file.type || 'Material'}
                        metaSub={file.date || 'Disponível'}
                        topRightAction={
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(file.url, '_blank', 'noopener,noreferrer');
                            }}
                            aria-label={`Abrir ou baixar ${file.name}`}
                            title="Abrir / Baixar material"
                            className={`w-9 h-9 rounded-full bg-slate-100/80 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-colors ${DISCIPLINE_UI.FOCUS_RING}`}
                          >
                            <Download size={14} strokeWidth={1.9} />
                          </button>
                        }
                        title={file.name}
                        participationSummary={buildParticipationSummary({
                          currentUid: user?.uid,
                          likes,
                          acks,
                          commentCount: commentsQty,
                        })}
                        personalStatus={personal?.studyStatus}
                        hasPersonalNote={Boolean(personal?.hasNote)}
                        actions={{
                          like: {
                            count: likes.length,
                            active: Boolean(user?.uid && likes.includes(user.uid)),
                            loading: Boolean(pendingReactions[`${file.id}:like`]),
                            onClick: () => handleToggleItemReaction(file.id, 'like'),
                          },
                          acknowledge: {
                            mode: 'ack',
                            label: 'Ciente',
                            count: acks.length,
                            active: Boolean(user?.uid && acks.includes(user.uid)),
                            loading: Boolean(pendingReactions[`${file.id}:acknowledged`]),
                            onClick: () => handleToggleItemReaction(file.id, 'acknowledged'),
                          },
                          comment: {
                            count: commentsQty,
                            onClick: () =>
                              setActiveInteraction({
                                itemId: file.id,
                                itemType: 'material',
                                itemTitle: file.name,
                                initialTab: 'comments',
                              }),
                          },
                          note: {
                            hasSavedState: Boolean(personal?.hasNote || personal?.studyStatus),
                            label: 'Abrir fichamento privado',
                            onClick: () =>
                              setActiveInteraction({
                                itemId: file.id,
                                itemType: 'material',
                                itemTitle: file.name,
                                initialTab: 'note',
                              }),
                          },
                        }}
                      />
                    );
                  })}
                </DisciplineCarousel>
              )}

              {/* DÚVIDAS FREQUENTES */}
              {shouldShowSection('faqs') && (
                <DisciplineCarousel
                  id="section-faqs"
                  title="Dúvidas"
                  subtitle="perguntas frequentes e respostas"
                  count={filteredFaqs.length}
                  itemCount={filteredFaqs.length}
                  canAdd={canManage}
                  addLabel="Adicionar dúvida ao FAQ"
                  onAdd={() => {
                    setInitialManagerTab('faq');
                    setIsManagementOpen(true);
                  }}
                  emptyIcon={<HelpCircle size={18} strokeWidth={1.7} />}
                  emptyTitle="Nenhuma dúvida registrada"
                  emptyDescription="Envie uma pergunta ao professor ou acompanhe as dúvidas respondidas para a turma."
                  headerRightExtra={
                    !canManage ? (
                      <button
                        type="button"
                        aria-expanded={isAskingFaq}
                        onClick={() => setIsAskingFaq((v) => !v)}
                        className={`min-h-[36px] px-3 rounded-full bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
                      >
                        <HelpCircle size={13} />
                        <span>Perguntar</span>
                      </button>
                    ) : undefined
                  }
                  topSlot={
                    isAskingFaq && !canManage ? (
                      <form
                        onSubmit={handleAskFaq}
                        className="mx-4 mb-3 p-3.5 rounded-2xl bg-white/90 dark:bg-slate-900/85 border border-slate-200/75 dark:border-white/10 space-y-2.5"
                      >
                        <textarea
                          rows={2}
                          value={newFaqQuestion}
                          onChange={(e) => setNewFaqQuestion(e.target.value)}
                          placeholder="Escreva sua dúvida para o professor..."
                          className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#006c55]/30 resize-none"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setIsAskingFaq(false)}
                            className="h-9 px-3 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-800"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={!newFaqQuestion.trim() || submittingFaq}
                            className="h-9 px-4 rounded-full bg-[#006c55] text-white text-xs font-semibold disabled:opacity-45"
                          >
                            Enviar dúvida
                          </button>
                        </div>
                      </form>
                    ) : undefined
                  }
                  bottomSlot={
                    canManage && replyingFaqId ? (() => {
                      const targetFaq: any = faqs.find((f) => f.id === replyingFaqId);
                      if (!targetFaq) return null;
                      const draft = faqAnswerDrafts[targetFaq.id] || {
                        answer: targetFaq.answer || '',
                        isPublic: targetFaq.isPublic !== false,
                      };
                      return (
                        <div className="mx-4 mb-4 p-3.5 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/75 dark:border-white/10 space-y-2.5">
                          <p className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 line-clamp-1">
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
                              <Globe size={12} />
                              Visível para todos
                            </label>
                            <button
                              type="button"
                              onClick={() => handleAnswerFaq(targetFaq.id)}
                              className="h-9 px-4 rounded-full bg-[#006c55] text-white text-xs font-semibold hover:bg-[#005845]"
                            >
                              Salvar resposta
                            </button>
                          </div>
                        </div>
                      );
                    })() : undefined
                  }
                >
                  {filteredFaqs.map((item: any) => {
                    const isPending = item.status === 'pending' || !item.answer;
                    const r = itemReactions[item.id] || {};
                    const useful = r.useful || [];
                    const commentsQty = commentCounts[item.id] || 0;
                    const personal = personalNotesMap[item.id];

                    return (
                      <DisciplineSocialCard
                        key={item.id}
                        leading={
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                            <HelpCircle size={14} strokeWidth={1.9} />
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
                            ? 'Aguardando sua resposta para o aluno.'
                            : 'Sua dúvida foi enviada e aguarda resposta do professor.')
                        }
                        participationSummary={buildParticipationSummary({
                          currentUid: user?.uid,
                          useful,
                          commentCount: commentsQty,
                        })}
                        personalStatus={personal?.studyStatus}
                        hasPersonalNote={Boolean(personal?.hasNote)}
                        extraContent={
                          canManage ? (
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                setReplyingFaqId(replyingFaqId === item.id ? null : item.id);
                              }}
                              className="text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                            >
                              {replyingFaqId === item.id
                                ? 'Fechar resposta'
                                : item.answer
                                ? 'Editar resposta'
                                : 'Responder aluno'}
                            </button>
                          ) : undefined
                        }
                        onOpenDetails={
                          item.answer
                            ? () =>
                                setDetailModal({
                                  itemId: item.id,
                                  itemType: 'faq',
                                  categoryLabel: 'Dúvida Frequente',
                                  title: item.question,
                                  subtitle: item.askedByName
                                    ? `Pergunta de ${item.askedByName}`
                                    : 'Pergunta da turma',
                                  description: item.answer,
                                })
                            : undefined
                        }
                        actions={{
                          acknowledge: {
                            mode: 'useful',
                            label: 'Útil',
                            count: useful.length,
                            active: Boolean(user?.uid && useful.includes(user.uid)),
                            loading: Boolean(pendingReactions[`${item.id}:useful`]),
                            onClick: () => handleToggleItemReaction(item.id, 'useful'),
                          },
                          comment: {
                            count: commentsQty,
                            onClick: () =>
                              setActiveInteraction({
                                itemId: item.id,
                                itemType: 'faq',
                                itemTitle: item.question,
                                initialTab: 'comments',
                              }),
                          },
                          note: {
                            hasSavedState: Boolean(personal?.hasNote || personal?.studyStatus),
                            label: 'Minha organização sobre esta dúvida',
                            onClick: () =>
                              setActiveInteraction({
                                itemId: item.id,
                                itemType: 'faq',
                                itemTitle: item.question,
                                initialTab: 'note',
                              }),
                          },
                        }}
                      />
                    );
                  })}
                </DisciplineCarousel>
              )}

              {/* PARTICIPANTES — CARROSSEL COM CONNECTIONCARD */}
              <DisciplineCarousel
                id="section-members"
                title="Participantes"
                subtitle="conecte-se com colegas da turma"
                count={members.length}
                itemCount={members.length}
                emptyIcon={<Users size={18} strokeWidth={1.7} />}
                emptyTitle="Nenhum participante matriculado ainda"
                headerRightExtra={
                  canManage ? (
                    <button
                      type="button"
                      onClick={() => {
                        setInitialManagerTab('member');
                        setIsManagementOpen(true);
                      }}
                      className={`min-h-[36px] px-3 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
                    >
                      <UserPlus size={13} />
                      <span>Convidar</span>
                    </button>
                  ) : undefined
                }
              >
                {members.map((student) => (
                  <div key={student.id} className="snap-start shrink-0">
                    <ConnectionCard
                      author={student}
                      currentUid={user?.uid}
                      currentUserData={currentUserAuthor}
                      showRemoveOption={false}
                    />
                  </div>
                ))}
              </DisciplineCarousel>
            </div>

            {/* COLUNA LATERAL (315px) — CHAT DA TURMA, CRONOGRAMA, LEMBRETES E TERMÔMETRO */}
            <aside className="w-full lg:w-[315px] flex flex-col gap-[20px]">
              {/* 3. CHAT DA TURMA (SEMPRE VISÍVEL, INDEPENDENTE DO FILTRO) */}
              <section
                aria-label="Chat da turma"
                className={`${DISCIPLINE_UI.SECTION_SHELL} flex flex-col h-[390px]`}
              >
                <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200/60 dark:border-white/10 space-y-1.5 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                        Chat da Turma
                      </h2>
                      <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                        conversa rápida
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!user) return;
                        const resolvedChatId = await ChatService.ensureUserInDisciplineChat(
                          subject,
                          user.uid
                        );
                        if (resolvedChatId) navigate(`/mensagens?chatId=${resolvedChatId}`);
                      }}
                      className={`min-h-[34px] px-2.5 rounded-full bg-[#006c55]/10 hover:bg-[#006c55] text-[#006c55] hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300 text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all ${DISCIPLINE_UI.FOCUS_RING}`}
                      title="Abrir conversa completa em Mensagens"
                    >
                      <span>Completo</span>
                      <ExternalLink size={11} />
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                    Conversa geral em tempo real. Para debater uma aula ou material específico, use <strong>Comentar</strong> no card.
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 no-scrollbar bg-slate-50/40 dark:bg-slate-950/20">
                  {messages.length > 0 ? (
                    messages.slice(-25).map((msg) => {
                      const isOwn = msg.senderId === user?.uid;
                      const sender = members.find((m) => m.id === msg.senderId);
                      const isProfSender = msg.senderId === subject.teacherId;
                      const timeStr = formatChatTime((msg as any).createdAt || (msg as any).timestamp);
                      return (
                        <div
                          key={msg.id}
                          className={`flex items-end gap-2 ${isOwn ? 'justify-end' : ''}`}
                        >
                          {!isOwn && (
                            <img
                              src={resolveUserAvatar(
                                sender?.avatar,
                                sender?.name || msg.senderName || 'Colega'
                              )}
                              className="w-7 h-7 rounded-full object-cover border border-white dark:border-slate-800 shrink-0"
                              alt={sender?.name || 'Participante'}
                            />
                          )}
                          <div
                            className={`px-3 py-2 rounded-2xl max-w-[82%] text-[12.5px] shadow-sm ${
                              isOwn
                                ? 'bg-[#006c55] dark:bg-emerald-600 text-white rounded-br-sm'
                                : 'bg-white/95 dark:bg-slate-800/95 text-slate-800 dark:text-slate-100 border border-slate-200/75 dark:border-white/10 rounded-bl-sm'
                            }`}
                          >
                            {!isOwn && (
                              <div className="flex items-center gap-1.5 mb-0.5">
                                <span className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-400 truncate">
                                  {sender?.name || msg.senderName || 'Colega'}
                                </span>
                                {isProfSender && (
                                  <span className="px-1.5 py-0.2 rounded-full bg-[#006c55]/15 text-[#006c55] dark:text-emerald-300 text-[8.5px] font-bold uppercase">
                                    Prof
                                  </span>
                                )}
                              </div>
                            )}
                            <p className="leading-snug break-words">{msg.text}</p>
                            {timeStr && (
                              <p
                                className={`text-[9px] mt-1 tabular-nums text-right ${
                                  isOwn ? 'text-white/75' : 'text-slate-400'
                                }`}
                              >
                                {timeStr}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-center px-3">
                      <MessageCircle size={22} strokeWidth={1.5} className="mb-1.5 opacity-60" />
                      <p className="text-[11.5px] font-medium">Inicie a conversa com a turma</p>
                    </div>
                  )}
                </div>

                <div className="p-2.5 bg-white/85 dark:bg-slate-900/85 border-t border-slate-200/60 dark:border-white/10 flex items-center gap-2 shrink-0">
                  <input
                    value={chatMsg}
                    onChange={(e) => setChatMsg(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                    type="text"
                    aria-label="Mensagem no chat da turma"
                    placeholder="Mensagem para a turma..."
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 focus:outline-none focus:border-[#006c55] dark:focus:border-emerald-400 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    aria-label="Enviar mensagem"
                    onClick={handleSendMessage}
                    disabled={!chatMsg.trim()}
                    className={`w-10 h-10 bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 rounded-full flex items-center justify-center transition-all disabled:opacity-40 active:scale-95 shrink-0 ${DISCIPLINE_UI.FOCUS_RING}`}
                  >
                    <Send size={14} strokeWidth={1.9} />
                  </button>
                </div>
              </section>

              {/* CRONOGRAMA */}
              <UnifiedScheduler filterDisciplineId={id} />

              {/* LEMBRETES AUTOMÁTICOS (MESMO SISTEMA DE CARD SOCIAL) */}
              <DisciplineAutoRemindersBox
                key={`auto-${autoRemindersRefreshKey}`}
                discipline={subject}
                variant="sidebar"
                personalNotesMap={personalNotesMap}
                onOpenNote={(rem) =>
                  setActiveInteraction({
                    itemId: `rem_${rem.id}`,
                    itemType: 'reminder',
                    itemTitle: rem.title,
                    initialTab: 'note',
                  })
                }
              />

              {/* TERMÔMETRO SEMANAL */}
              <section
                aria-label="Termômetro semanal da turma"
                className="liquid-glass rounded-[24px] p-4 border border-white/40 dark:border-white/10 shadow-2xl"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <Smile size={14} strokeWidth={1.9} className="text-[#006c55] dark:text-emerald-400" />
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
                            className="flex flex-col items-center gap-1 p-2 rounded-xl border bg-white/80 dark:bg-slate-900/65 border-slate-200/70 dark:border-white/10"
                            title={`${stat.count} aluno(s) (${stat.percentage}%)`}
                          >
                            <item.icon size={17} strokeWidth={1.8} className={item.color} />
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
                          aria-pressed={feedback === item.type}
                          onClick={() => handleSubmitMood(item.type)}
                          className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition-all ${DISCIPLINE_UI.FOCUS_RING} ${
                            feedback === item.type
                              ? 'bg-white dark:bg-slate-800 border-[#006c55] dark:border-emerald-400 shadow-sm'
                              : 'bg-white/60 dark:bg-slate-900/50 border-slate-200/70 dark:border-white/10 hover:bg-white dark:hover:bg-slate-800'
                          }`}
                        >
                          <item.icon size={17} strokeWidth={1.8} className={item.color} />
                          <span className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">
                            {item.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </section>
            </aside>
          </div>
        </>
      )}

      {/* MODAL DE DETALHES DO CONTEÚDO ("Ver detalhes") */}
      {detailModal && (
        <div
          className="fixed inset-0 z-[115] bg-slate-950/50 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setDetailModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full sm:max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-t-[28px] sm:rounded-[28px] border border-white/50 dark:border-white/10 shadow-2xl p-5 space-y-4 max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-white/10">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#006c55] dark:text-emerald-400">
                  {detailModal.categoryLabel}
                </span>
                <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">
                  {detailModal.title}
                </h3>
                {detailModal.subtitle && (
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {detailModal.subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Fechar detalhes"
                onClick={() => setDetailModal(null)}
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 flex items-center justify-center shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {detailModal.description && (
              <p className="text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {detailModal.description}
              </p>
            )}

            {detailModal.attachments && detailModal.attachments.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Anexos
                </p>
                <div className="flex flex-wrap gap-2">
                  {detailModal.attachments.map((att, idx) => (
                    <a
                      key={idx}
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-[#006c55] dark:text-emerald-300 hover:underline"
                    >
                      <Paperclip size={12} />
                      <span>{att.name}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  const target = detailModal;
                  setDetailModal(null);
                  setActiveInteraction({
                    itemId: target.itemId,
                    itemType: target.itemType,
                    itemTitle: target.title,
                    initialTab: 'comments',
                  });
                }}
                className="flex-1 min-h-[40px] rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle size={14} />
                <span>Discussão da turma</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailModal;
                  setDetailModal(null);
                  setActiveInteraction({
                    itemId: target.itemId,
                    itemType: target.itemType,
                    itemTitle: target.title,
                    initialTab: 'note',
                  });
                }}
                className="flex-1 min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 size={14} />
                <span>Minha organização</span>
              </button>
            </div>
          </div>
        </div>
      )}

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

      {/* DRAWER CONTEXTUAL DE DISCUSSÃO DA TURMA E MINHA ORGANIZAÇÃO PRIVADA */}
      {activeInteraction && id && (
        <ItemInteractionDrawer
          disciplineId={id}
          itemId={activeInteraction.itemId}
          itemType={activeInteraction.itemType}
          itemTitle={activeInteraction.itemTitle}
          initialTab={activeInteraction.initialTab}
          isTeacher={canManage}
          onCommentAdded={handleCommentAdded}
          onNoteSaved={handleNoteSaved}
          onClose={() => setActiveInteraction(null)}
        />
      )}

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
};

export default SubjectDetail;
