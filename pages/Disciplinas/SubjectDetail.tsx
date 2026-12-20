import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  SlidersHorizontal,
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
  StudyDocumentProgress,
} from '../../types';
import {
  MaterialPrivateStudySummary,
  StudyPreviewService,
} from '../../modules/study-preview/study-preview.service';
import AppLoadingPage from '../../components/AppLoadingPage';
import ConnectionCard from '../../components/shared/ConnectionCard';
import DisciplineCarousel from './components/DisciplineCarousel';
import DisciplineSocialCard from './components/DisciplineSocialCard';
import RoadmapManager from './components/RoadmapManager';
import UnifiedScheduler from './components/UnifiedScheduler';
import CRMView from './components/CRMView';
import DisciplineAutoRemindersBox from './components/DisciplineAutoRemindersBox';
import DisciplineAnnouncementsBox from './components/DisciplineAnnouncementsBox';
import LessonRoadmapBox from './components/LessonRoadmapBox';
import DisciplineThermometerBox, { ExtendedMoodVoteRecord } from './components/DisciplineThermometerBox';
import DisciplineMyNotesWorkspace from './components/DisciplineMyNotesWorkspace';
import MaterialBookCard from './components/MaterialBookCard';
import ThothPreviewModal from './components/ThothPreviewModal';
import ItemInteractionDrawer from './components/ItemInteractionDrawer';
import {
  buildParticipationSummary,
  DISCIPLINE_UI,
  DisciplineItemType,
  PersonalNoteSummary,
} from './components/discipline-ui.tokens';

type DisciplinePageTab = 'discipline' | 'feed' | 'notes';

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
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const [feedback, setFeedback] = useState<MoodType | null>(null);
  const [moodVotes, setMoodVotes] = useState<ExtendedMoodVoteRecord[]>([]);
  const [autoRemindersRefreshKey, setAutoRemindersRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState<DisciplinePageTab>('discipline');

  // Reações sociais, contadores de comentários e organização pessoal privada
  const [itemReactions, setItemReactions] = useState<Record<string, Record<string, string[]>>>({});
  const [pendingReactions, setPendingReactions] = useState<Record<string, boolean>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [personalNotesMap, setPersonalNotesMap] = useState<Record<string, PersonalNoteSummary>>({});
  const [studyProgressMap, setStudyProgressMap] = useState<Record<string, StudyDocumentProgress>>({});
  const [studySummaryMap, setStudySummaryMap] = useState<Record<string, MaterialPrivateStudySummary>>({});
  const [announcementsList, setAnnouncementsList] = useState<DisciplineAnnouncement[]>([]);

  // Drawer unificado de Discussão da Turma / Organização Pessoal (sem pop-ups encadeados)
  const [activeInteraction, setActiveInteraction] = useState<{
    itemId: string;
    itemType: DisciplineItemType;
    itemTitle: string;
    itemSubtitle?: string;
    itemDescription?: string;
    itemAttachments?: Array<{ name: string; url: string }>;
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

  // Mantém o chat da turma sempre rolado para a última mensagem ao carregar ou receber novas
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, loading]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [isManagementOpen, setIsManagementOpen] = useState(false);
  const [initialManagerTab, setInitialManagerTab] = useState<any>('lesson');
  const [viewMode, setViewMode] = useState<'professor' | 'student' | 'crm'>('professor');
  const [previewFile, setPreviewFile] = useState<(DisciplineMaterial & { coverUrl?: string }) | null>(null);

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
            StudyPreviewService.listDisciplineProgress(user.uid, id)
              .then((prog) => mounted && setStudyProgressMap(prog))
              .catch(() => {});
            StudyPreviewService.listDisciplineAnnotationSummary(user.uid, id)
              .then((sum) => mounted && setStudySummaryMap(sum))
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

  const handleSubmitMood = async (
    mood: MoodType,
    details?: { reason?: string; actionNeed?: string }
  ) => {
    if (!id || !user) return;
    const prevFeedback = feedback;
    setFeedback(mood);
    try {
      await DisciplineService.submitMoodVote(id, user.uid, mood, details);
      setMoodVotes((prev) => {
        const filtered = prev.filter((v) => v.userId !== user.uid);
        return [
          ...filtered,
          {
            userId: user.uid,
            mood,
            reason: details?.reason,
            actionNeed: details?.actionNeed,
            updatedAt: Date.now(),
          },
        ];
      });
      toast.success('Retorno enviado ao professor!');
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
    setPersonalNotesMap((prev) => ({
      ...prev,
      [itemId]: {
        ...(prev[itemId] || {}),
        ...summary,
      },
    }));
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

    const totalNotesCount = Object.values(personalNotesMap).filter(
      (n) => (n.hasNote || n.studyStatus || n.content?.trim()) && !n.parentNoteId
    ).length;

    return {
      totalContents,
      totalComments,
      pendingForMeCount,
      masteredCount,
      progressPct,
      totalNotesCount,
    };
  }, [lessons, assignments, evaluations, materials, announcementsList, visibleFaqs, commentCounts, personalNotesMap]);

  const filteredLessons = lessons;
  const filteredAssignments = assignments;
  const filteredEvaluations = evaluations;
  const filteredMaterials = materials;
  const filteredFaqs = visibleFaqs;

  const shouldShowSection = (
    _section: 'announcements' | 'lessons' | 'assignments' | 'evaluations' | 'materials' | 'faqs'
  ) => true;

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
    <div className="flex flex-col gap-[24px] lg:gap-[30px] pb-16 animate-in fade-in duration-500">
      {/* ================================================================= */}
      {/* LINHA 1 (TOPO): CABEÇALHO (2 COLUNAS 660px) + NOTIFICAÇÕES (315px) */}
      {/* ================================================================= */}
      <div className="flex flex-col lg:flex-row gap-[24px] lg:gap-[30px] w-full items-stretch">
        <div className={viewMode === 'crm' ? 'w-full' : 'w-full lg:w-[660px] flex flex-col'}>
          <section className={`${DISCIPLINE_UI.SECTION_SHELL} h-full`}>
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
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-950/45 backdrop-blur-md text-white/95 text-[9.5px] font-semibold uppercase tracking-[0.14em]">
                    <span className="w-[2px] h-2.5 bg-emerald-400" />
                    {subject.status === 'active' ? 'Turma ativa' : 'Arquivada'}
                  </span>
                </div>
              )}
            </div>

            {viewMode !== 'crm' ? (
              <div className="p-4 sm:p-5 flex flex-col gap-3.5 flex-1 justify-between">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#006c55] dark:text-emerald-400">
                        {subject.code}
                        {subject.semester ? ` · ${subject.semester}` : ''}
                      </span>
                      <h1 className="text-[20px] sm:text-[23px] font-semibold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight mt-0.5">
                        {subject.name}
                      </h1>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100/85 dark:bg-white/[0.07] text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                      <Users size={12} className="text-[#006c55] dark:text-emerald-400" />
                      {members.length}
                    </span>
                  </div>

                  {subject.description && (
                    <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                      {subject.description}
                    </p>
                  )}

                  {/* Metadados compactos de horário e sala em 1 linha estilo Apple */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] font-medium text-slate-500 dark:text-slate-400 pt-0.5">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarIcon size={12.5} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                      <span>{subject.schedule?.map((s) => s.day).join(' · ') || 'Dias a definir'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Clock size={12.5} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                      <span>
                        {subject.schedule?.[0]?.time || 'Horário a definir'} · {subject.room || 'Sala a definir'}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2 pr-3 py-1 pl-1 rounded-full bg-white/85 dark:bg-slate-800/85 border border-slate-200/70 dark:border-white/10">
                      <img
                        src={resolveUserAvatar(subject.teacherAvatar, subject.teacherName || 'Prof')}
                        className="w-6 h-6 rounded-full object-cover border border-white dark:border-slate-700"
                        alt={subject.teacherName}
                      />
                      <span className="text-[11.5px] font-semibold text-slate-900 dark:text-white">
                        {subject.teacherName}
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
                      className={`h-8 px-3.5 rounded-full bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[11.5px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
                    >
                      <MessageCircle size={13.5} strokeWidth={1.9} />
                      <span>Chat da turma</span>
                    </button>

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => {
                          setInitialManagerTab('lesson');
                          setIsManagementOpen(true);
                        }}
                        className={`h-8 px-3.5 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-[11.5px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
                      >
                        <SlidersHorizontal size={13} strokeWidth={2} />
                        <span>Gerenciar</span>
                      </button>
                    )}
                  </div>

                  {summaryMetrics.totalContents > 0 && summaryMetrics.masteredCount > 0 && (
                    <div className="pt-2 border-t border-slate-200/55 dark:border-white/[0.08] flex items-center gap-3">
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                        Progresso privado
                      </span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400 transition-all duration-300"
                          style={{ width: `${summaryMetrics.progressPct}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-400 tabular-nums shrink-0">
                        {summaryMetrics.progressPct}%
                      </span>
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
        </div>

        {/* NOTIFICAÇÕES DA DISCIPLINA (LATERAL DIREITA DO CABEÇALHO — HERDA ALTURA EXATA COM SCROLL) */}
        {viewMode !== 'crm' && (
          <div className="w-full lg:w-[315px] relative min-h-[260px]">
            <div className="lg:absolute lg:inset-0 flex flex-col">
              <DisciplineAutoRemindersBox
                key={`auto-${autoRemindersRefreshKey}`}
                discipline={subject}
                variant="sidebar"
                title="Notificações"
                subtitle="atualizações"
                className="h-full max-h-[340px] lg:max-h-none"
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
            </div>
          </div>
        )}
      </div>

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
          {/* BARRA PRINCIPAL DE VISÃO: FEED DA DISCIPLINA | FEED DA TURMA | MINHAS NOTAS */}
          <div className="liquid-glass rounded-[22px] px-4 py-2 border border-white/40 dark:border-white/10 shadow-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar" role="tablist" aria-label="Visão da disciplina">
              {[
                { id: 'discipline' as DisciplinePageTab, label: 'Feed da disciplina', count: summaryMetrics.totalContents },
                { id: 'feed' as DisciplinePageTab, label: 'Feed da turma', count: summaryMetrics.totalComments + announcementsList.length },
                { id: 'notes' as DisciplinePageTab, label: 'Minhas notas', count: summaryMetrics.totalNotesCount },
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative py-2 text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors shrink-0 ${DISCIPLINE_UI.FOCUS_RING} ${
                      active
                        ? 'text-[#006c55] dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums ${
                        active
                          ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300'
                          : 'bg-slate-100/90 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {tab.count}
                    </span>
                    {active && (
                      <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#006c55] dark:bg-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => navigate(`/disciplinas/${id}/notas`)}
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#006c55]/10 hover:bg-[#006c55] text-[#006c55] hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300 text-[11px] font-semibold transition-colors shrink-0"
            >
              <span>Abrir Canvas de Notas</span>
              <ExternalLink size={11.5} />
            </button>
          </div>

          {activeTab === 'notes' ? (
            <div className="space-y-3">
              <div className="liquid-glass rounded-[20px] px-4 py-3 border border-white/40 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Seu espaço privado de estudo · Caderno vivo & Canvas acadêmico
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Organize cartões coloridos, grupos, revisão agendada e sua ementa personalizada em tela dedicada.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/disciplinas/${id}/notas`)}
                  className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <span>Abrir Minhas notas completo</span>
                  <ExternalLink size={12.5} />
                </button>
              </div>
              <DisciplineMyNotesWorkspace
                disciplineId={id!}
                userId={user?.uid}
                lessons={lessons}
                assignments={assignments}
                evaluations={evaluations}
                materials={materials}
                announcements={announcementsList}
                faqs={visibleFaqs}
                personalNotesMap={personalNotesMap}
                onNotesMapChange={setPersonalNotesMap}
              />
            </div>
          ) : (
            <>

          {/* ================================================================= */}
          {/* LINHA 2: CRONOGRAMA SINCRONIZADO (660px) + AVISOS (315px, SCROLL) */}
          {/* ================================================================= */}
          <div className="flex flex-col lg:flex-row gap-[24px] lg:gap-[30px] w-full items-stretch">
            <div className="w-full lg:w-[660px] flex flex-col">
              <UnifiedScheduler
                filterDisciplineId={id}
                compactDesktop
                lessons={lessons}
                assignments={assignments}
                evaluations={evaluations}
                subjectName={subject.name}
                subjectRoom={subject.room}
                subjectTime={subject.schedule?.[0]?.time}
                themeColor={subject.themeColor}
              />
            </div>

            <div className="w-full lg:w-[315px] relative min-h-[260px]">
              {shouldShowSection('announcements') && (
                <div className="lg:absolute lg:inset-0 flex flex-col">
                  <DisciplineAnnouncementsBox
                    id="section-announcements"
                    discipline={subject}
                    canCreate={canManage}
                    variant="sidebar"
                    className="h-full max-h-[364px] lg:max-h-none"
                    commentCounts={commentCounts}
                    personalNotesMap={personalNotesMap}
                    onAnnouncementsLoaded={setAnnouncementsList}
                    onOpenDrawer={(ann, tab) =>
                      setActiveInteraction({
                        itemId: ann.id,
                        itemType: 'announcement',
                        itemTitle: ann.title || 'Comunicado oficial',
                        itemSubtitle: `Publicado por ${ann.authorName}`,
                        itemDescription: ann.content,
                        initialTab: tab,
                      })
                    }
                    onAnnouncementCreated={() => setAutoRemindersRefreshKey((k) => k + 1)}
                  />
                </div>
              )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* LINHA 3 (3 COLUNAS): ROTEIRO DE AULAS (ABAIXO DE CRONOGRAMA/AVISO)*/}
          {/* ================================================================= */}
          {shouldShowSection('lessons') && (
            <LessonRoadmapBox
              disciplineId={id!}
              lessons={filteredLessons}
              materials={materials}
              currentUser={
                user
                  ? {
                      uid: user.uid,
                      name:
                        userProfile?.fullName ||
                        userProfile?.name ||
                        user.displayName ||
                        'Estudante',
                      role: canManage ? 'Professor' : 'Estudante',
                    }
                  : null
              }
              canManage={canManage}
              itemReactions={itemReactions}
              pendingReactions={pendingReactions}
              commentCounts={commentCounts}
              personalNotesMap={personalNotesMap}
              onToggleAck={(lessonId) => handleToggleItemReaction(lessonId, 'acknowledged')}
              onOpenNote={(lesson, idx) =>
                setActiveInteraction({
                  itemId: lesson.id,
                  itemType: 'lesson',
                  itemTitle: lesson.title,
                  itemSubtitle: `Aula ${String(idx + 1).padStart(2, '0')} · ${lesson.date || 'A definir'}`,
                  initialTab: 'note',
                })
              }
              onOpenFilePreview={(file) =>
                navigate(`/disciplinas/${id}/estudar/${file.id}`, {
                  state: { material: file, disciplineName: subject.name },
                })
              }
              onAddLesson={() => {
                setInitialManagerTab('lesson');
                setIsManagementOpen(true);
              }}
              onCommentAdded={handleCommentAdded}
            />
          )}

          {/* ================================================================= */}
          {/* LINHA 4: CHAT DA TURMA (660px) + AVALIAÇÕES (315px, MESMA ALTURA) */}
          {/* ================================================================= */}
          <div className="flex flex-col lg:flex-row gap-[24px] lg:gap-[30px] w-full items-stretch">
            <div className="w-full lg:w-[660px] flex flex-col">
              <section
                aria-label="Chat da turma"
                className={`${DISCIPLINE_UI.SECTION_SHELL} h-[350px]`}
              >
                <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                      Chat da Turma
                    </h2>
                    <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                      conversa rápida em tempo real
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
                    className={`h-8 px-3 rounded-full bg-[#006c55]/10 hover:bg-[#006c55] text-[#006c55] hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${DISCIPLINE_UI.FOCUS_RING}`}
                    title="Abrir conversa completa em Mensagens"
                  >
                    <span>Abrir completo</span>
                    <ExternalLink size={11} />
                  </button>
                </div>

                <div
                  ref={chatScrollRef}
                  className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2.5 no-scrollbar border-t border-slate-200/50 dark:border-white/[0.06] bg-slate-50/35 dark:bg-slate-950/20"
                >
                  {messages.length > 0 ? (
                    messages.slice(-30).map((msg) => {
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
                            className={`px-3 py-2 rounded-2xl max-w-[78%] text-[12.5px] shadow-sm ${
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
                                  <span className="text-[8.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                    · Prof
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

                <div className="p-2.5 bg-white/80 dark:bg-slate-900/80 border-t border-slate-200/55 dark:border-white/[0.08] flex items-center gap-2 shrink-0">
                  <input
                    value={chatMsg}
                    onChange={(e) => setChatMsg(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                    type="text"
                    aria-label="Mensagem no chat da turma"
                    placeholder="Enviar mensagem para a turma..."
                    className="flex-1 h-10 px-3.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 focus:outline-none focus:border-[#006c55] dark:focus:border-emerald-400 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400"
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
            </div>

            <div className="w-full lg:w-[315px] relative min-h-[260px]">
              {shouldShowSection('evaluations') && (
                <div className="lg:absolute lg:inset-0 flex flex-col">
                  <DisciplineCarousel
                    id="section-evaluations"
                    title="Avaliações"
                    subtitle="provas"
                    count={filteredEvaluations.length}
                    itemCount={filteredEvaluations.length}
                    variant="sidebar"
                    defaultViewMode="list"
                    className="h-full max-h-[350px] lg:max-h-none"
                    canAdd={canManage}
                    addLabel="Adicionar avaliação"
                    onAdd={() => {
                      setInitialManagerTab('evaluation');
                      setIsManagementOpen(true);
                    }}
                    emptyIcon={<CalendarIcon size={18} strokeWidth={1.7} />}
                    emptyTitle="Sem avaliações agendadas"
                    emptyDescription="Datas de provas aparecerão aqui."
                  >
                    {(boxView) =>
                      filteredEvaluations.map((evalItem) => {
                        const r = itemReactions[evalItem.id] || {};
                        const acks = r.acknowledged || [];
                        const personal = personalNotesMap[evalItem.id];

                        return (
                          <DisciplineSocialCard
                            key={evalItem.id}
                            variant="sidebar"
                            viewMode={boxView}
                            leading={
                              <div className="w-7 h-7 rounded-lg bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300">
                                <CalendarIcon size={13.5} strokeWidth={1.8} />
                              </div>
                            }
                            metaTop={evalItem.date || 'Data a definir'}
                            statusLabel={evalItem.status || 'Agendada'}
                            statusTone={evalItem.status === 'Concluída' ? 'emerald' : 'rose'}
                            title={evalItem.title}
                            personalStatus={personal?.studyStatus}
                            hasPersonalNote={Boolean(personal?.hasNote)}
                            onOpenDetails={() =>
                              setActiveInteraction({
                                itemId: evalItem.id,
                                itemType: 'evaluation',
                                itemTitle: evalItem.title,
                                itemSubtitle: `Avaliação · ${evalItem.date || 'Data a definir'}`,
                                initialTab: 'note',
                              })
                            }
                            actions={{
                              acknowledge: {
                                label: 'Ciente',
                                count: acks.length,
                                active: Boolean(user?.uid && acks.includes(user.uid)),
                                loading: Boolean(pendingReactions[`${evalItem.id}:acknowledged`]),
                                onClick: () => handleToggleItemReaction(evalItem.id, 'acknowledged'),
                              },
                              note: {
                                hasSavedState: Boolean(personal?.hasNote || personal?.studyStatus),
                                label: 'Plano de estudo privado para esta avaliação',
                                onClick: () =>
                                  setActiveInteraction({
                                    itemId: evalItem.id,
                                    itemType: 'evaluation',
                                    itemTitle: evalItem.title,
                                    itemSubtitle: `Avaliação · ${evalItem.date || 'Data a definir'}`,
                                    initialTab: 'note',
                                  }),
                              },
                            }}
                          />
                        );
                      })
                    }
                  </DisciplineCarousel>
                </div>
              )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* LINHA 5: ENTREGAS DE TRABALHO (660px) + DÚVIDAS (315px, SCROLL)   */}
          {/* ================================================================= */}
          <div className="flex flex-col lg:flex-row gap-[24px] lg:gap-[30px] w-full items-stretch">
            <div className="w-full lg:w-[660px] flex flex-col">
              {shouldShowSection('assignments') && (
                <DisciplineCarousel
                  id="section-assignments"
                  title="Entregas de Trabalho"
                  subtitle="projetos e atividades avaliativas"
                  count={filteredAssignments.length}
                  itemCount={filteredAssignments.length}
                  defaultViewMode="cards"
                  className="lg:h-full"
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
                  {(boxView) =>
                    filteredAssignments.map((assignment) => {
                      const r = itemReactions[assignment.id] || {};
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
                          viewMode={boxView}
                          leading={
                            <div className="w-7 h-7 rounded-lg bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300">
                              <Target size={13.5} strokeWidth={1.8} />
                            </div>
                          }
                          metaTop="Entrega"
                          metaSub={Number(assignment.points) > 0 ? `${assignment.points} pontos` : 'Atividade'}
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
                            acks,
                            commentCount: commentsQty,
                          })}
                          personalStatus={personal?.studyStatus}
                          hasPersonalNote={Boolean(personal?.hasNote)}
                          onOpenDetails={() =>
                            setActiveInteraction({
                              itemId: assignment.id,
                              itemType: 'assignment',
                              itemTitle: assignment.title,
                              itemSubtitle: highlightMeta,
                              itemDescription: assignment.description,
                              itemAttachments: assignment.attachments,
                              initialTab: 'comments',
                            })
                          }
                          actions={{
                            acknowledge: {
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
                                  itemSubtitle: highlightMeta,
                                  itemDescription: assignment.description,
                                  itemAttachments: assignment.attachments,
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
                                  itemSubtitle: highlightMeta,
                                  itemDescription: assignment.description,
                                  itemAttachments: assignment.attachments,
                                  initialTab: 'note',
                                }),
                            },
                          }}
                        />
                      );
                    })
                  }
                </DisciplineCarousel>
              )}
            </div>

            <div className="w-full lg:w-[315px] relative min-h-[240px]">
              {shouldShowSection('faqs') && (
                <div className="lg:absolute lg:inset-0 flex flex-col">
                  <DisciplineCarousel
                    id="section-faqs"
                    title="Dúvidas"
                    subtitle="perguntas frequentes"
                    count={filteredFaqs.length}
                    itemCount={filteredFaqs.length}
                    variant="sidebar"
                    defaultViewMode="list"
                    className="h-full max-h-[340px] lg:max-h-none"
                    canAdd={canManage}
                    addLabel="Adicionar dúvida ao FAQ"
                    onAdd={() => {
                      setInitialManagerTab('faq');
                      setIsManagementOpen(true);
                    }}
                    emptyIcon={<HelpCircle size={18} strokeWidth={1.7} />}
                    emptyTitle="Nenhuma dúvida registrada"
                    emptyDescription="Pergunte ao professor ou acompanhe respostas da turma."
                    headerRightExtra={
                      !canManage ? (
                        <button
                          type="button"
                          aria-expanded={isAskingFaq}
                          onClick={() => setIsAskingFaq((v) => !v)}
                          className={`h-8 px-2.5 rounded-full bg-[#006c55] hover:bg-[#005845] text-white text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
                        >
                          <HelpCircle size={12} />
                          <span>Perguntar</span>
                        </button>
                      ) : undefined
                    }
                    topSlot={
                      isAskingFaq && !canManage ? (
                        <form
                          onSubmit={handleAskFaq}
                          className="mx-3.5 my-2.5 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/85 border border-slate-200/75 dark:border-white/10 space-y-2"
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
                              className="h-8 px-2.5 rounded-full text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              disabled={!newFaqQuestion.trim() || submittingFaq}
                              className="h-8 px-3 rounded-full bg-[#006c55] text-white text-[11px] font-semibold disabled:opacity-45"
                            >
                              Enviar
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
                          <div className="mx-3.5 my-3 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/75 dark:border-white/10 space-y-2">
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
                              className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none resize-none"
                            />
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <label className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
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
                                onClick={() => handleAnswerFaq(targetFaq.id)}
                                className="h-8 px-3 rounded-full bg-[#006c55] text-white text-[11px] font-semibold hover:bg-[#005845]"
                              >
                                Salvar
                              </button>
                            </div>
                          </div>
                        );
                      })() : undefined
                    }
                  >
                    {(boxView) =>
                      filteredFaqs.map((item: any) => {
                        const isPending = item.status === 'pending' || !item.answer;
                        const r = itemReactions[item.id] || {};
                        const acks = r.acknowledged || [];
                        const useful = r.useful || [];
                        const commentsQty = commentCounts[item.id] || 0;
                        const personal = personalNotesMap[item.id];

                        return (
                          <DisciplineSocialCard
                            key={item.id}
                            variant="sidebar"
                            viewMode={boxView}
                            leading={
                              <div className="w-7 h-7 rounded-lg bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300">
                                <HelpCircle size={13.5} strokeWidth={1.8} />
                              </div>
                            }
                            metaTop={item.askedByName || 'Dúvida'}
                            metaSub={item.isPublic === false ? 'Privada' : 'Pública'}
                            statusLabel={isPending ? 'Pendente' : 'Respondida'}
                            statusTone={isPending ? 'amber' : 'emerald'}
                            title={item.question}
                            description={
                              item.answer ||
                              (canManage
                                ? 'Aguardando sua resposta.'
                                : 'Aguardando resposta do professor.')
                            }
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
                                  className="text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                                >
                                  {replyingFaqId === item.id
                                    ? 'Fechar resposta'
                                    : item.answer
                                    ? 'Editar resposta'
                                    : 'Responder aluno'}
                                </button>
                              ) : undefined
                            }
                            onOpenDetails={() =>
                              setActiveInteraction({
                                itemId: item.id,
                                itemType: 'faq',
                                itemTitle: item.question,
                                itemSubtitle: item.askedByName
                                  ? `Pergunta de ${item.askedByName}`
                                  : 'Pergunta da turma',
                                itemDescription: item.answer || 'Aguardando resposta do professor.',
                                initialTab: 'comments',
                              })
                            }
                            actions={{
                              acknowledge: {
                                label: 'Ciente',
                                count: acks.length,
                                active: Boolean(user?.uid && acks.includes(user.uid)),
                                loading: Boolean(pendingReactions[`${item.id}:acknowledged`]),
                                onClick: () => handleToggleItemReaction(item.id, 'acknowledged'),
                              },
                              useful: {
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
                                    itemSubtitle: item.askedByName
                                      ? `Pergunta de ${item.askedByName}`
                                      : 'Pergunta da turma',
                                    itemDescription: item.answer || 'Aguardando resposta do professor.',
                                    initialTab: 'comments',
                                  }),
                              },
                            }}
                          />
                        );
                      })
                    }
                  </DisciplineCarousel>
                </div>
              )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* LINHA 6: MATERIAIS (660px) + TERMÔMETRO SEMANAL (315px)           */}
          {/* ================================================================= */}
          <div className="flex flex-col lg:flex-row gap-[24px] lg:gap-[30px] w-full items-stretch">
            <div className="w-full lg:w-[660px] flex flex-col">
              {shouldShowSection('materials') && (
                <DisciplineCarousel
                  id="section-materials"
                  title="Materiais"
                  subtitle="livros, slides e fichamento"
                  count={filteredMaterials.length}
                  itemCount={filteredMaterials.length}
                  defaultViewMode="cards"
                  className="lg:h-full"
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
                  {(boxView) =>
                    filteredMaterials.map((file) => {
                      const r = itemReactions[file.id] || {};
                      const acks = r.acknowledged || [];
                      const commentsQty = commentCounts[file.id] || 0;
                      const personal = personalNotesMap[file.id];

                      return (
                        <MaterialBookCard
                          key={file.id}
                          file={file}
                          viewMode={boxView}
                          accentColor={subject.themeColor}
                          ackCount={acks.length}
                          ackActive={Boolean(user?.uid && acks.includes(user.uid))}
                          ackLoading={Boolean(pendingReactions[`${file.id}:acknowledged`])}
                          commentCount={commentsQty}
                          personalStatus={personal?.studyStatus}
                          hasPersonalNote={Boolean(personal?.hasNote)}
                          studyProgress={studyProgressMap[file.id]}
                          privateStudySummary={studySummaryMap[file.id]}
                          onOpenPreview={() =>
                            navigate(`/disciplinas/${id}/estudar/${file.id}`, {
                              state: { material: file, disciplineName: subject.name },
                            })
                          }
                          onToggleAck={() => handleToggleItemReaction(file.id, 'acknowledged')}
                          onOpenComments={() =>
                            setActiveInteraction({
                              itemId: file.id,
                              itemType: 'material',
                              itemTitle: file.name,
                              itemSubtitle: `${file.type || 'Material'} · ${file.date || 'Disponível'}`,
                              initialTab: 'comments',
                            })
                          }
                          onOpenNote={() =>
                            setActiveInteraction({
                              itemId: file.id,
                              itemType: 'material',
                              itemTitle: file.name,
                              itemSubtitle: `${file.type || 'Material'} · ${file.date || 'Disponível'}`,
                              initialTab: 'note',
                            })
                          }
                        />
                      );
                    })
                  }
                </DisciplineCarousel>
              )}
            </div>

            <div className="w-full lg:w-[315px] flex flex-col">
              <DisciplineThermometerBox
                canManage={canManage}
                moodVotes={moodVotes}
                currentUserVote={moodVotes.find((v) => v.userId === user?.uid) || null}
                onSubmitMood={handleSubmitMood}
              />
            </div>
          </div>

          {/* ================================================================= */}
          {/* LINHA 7 (3 COLUNAS LARGURA TOTAL): PARTICIPANTES (ESTILO HOME)    */}
          {/* ================================================================= */}
          <DisciplineCarousel
            id="section-members"
            title="Participantes"
            subtitle="conecte-se com colegas da turma"
            count={members.length}
            itemCount={members.length}
            defaultViewMode="cards"
            allowViewToggle={false}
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
                  className={`h-8 px-3 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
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
            </>
          )}
        </>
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

      {/* THOTH PREVIEW — LEITOR E FICHAMENTO IN-APP DE PDFS E DOCUMENTOS */}
      {previewFile && id && (
        <ThothPreviewModal
          disciplineId={id}
          userId={user?.uid}
          file={previewFile}
          initialNote={personalNotesMap[previewFile.id]}
          onNoteSaved={handleNoteSaved}
          onClose={() => setPreviewFile(null)}
        />
      )}

      {/* DRAWER CONTEXTUAL DE DISCUSSÃO DA TURMA E MINHA ORGANIZAÇÃO PRIVADA */}
      {activeInteraction && id && (
        <ItemInteractionDrawer
          disciplineId={id}
          itemId={activeInteraction.itemId}
          itemType={activeInteraction.itemType}
          itemTitle={activeInteraction.itemTitle}
          itemSubtitle={activeInteraction.itemSubtitle}
          itemDescription={activeInteraction.itemDescription}
          itemAttachments={activeInteraction.itemAttachments}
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
