import React, { useState, useEffect } from 'react';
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
import RoadmapManager from './components/RoadmapManager';
import UnifiedScheduler from './components/UnifiedScheduler';
import CRMView from './components/CRMView';
import DisciplineAutoRemindersBox from './components/DisciplineAutoRemindersBox';
import DisciplineAnnouncementsBox from './components/DisciplineAnnouncementsBox';
import ItemInteractionDrawer from './components/ItemInteractionDrawer';

const SubjectDetail: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [chatMsg, setChatMsg] = useState('');
  const [feedback, setFeedback] = useState<MoodType | null>(null);
  const [moodVotes, setMoodVotes] = useState<MoodVoteRecord[]>([]);
  const [autoRemindersRefreshKey, setAutoRemindersRefreshKey] = useState(0);

  // Interação em Aulas / Materiais (Comentários + Nota Pessoal Privada)
  const [activeInteraction, setActiveInteraction] = useState<{
    itemId: string;
    itemType: 'material' | 'lesson';
    itemTitle: string;
    initialTab: 'comments' | 'note';
  } | null>(null);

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
                  className="flex-1 h-9 px-3 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 focus:outline-none focus:border-[#006c55] dark:focus:border-emerald-400 text-[12.5px] text-slate-900 dark:text-white placeholder:text-slate-400"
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

            {/* ROTEIRO DE AULAS */}
            <div className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-3.5 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between">
                <div className="flex flex-col">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Roteiro de Aulas
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    plano de ensino
                  </span>
                </div>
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

              <div className="p-3 space-y-2">
                {lessons.length > 0 ? (
                  lessons.map((lesson) => (
                    <div
                      key={lesson.id}
                      className="group p-3 bg-white/90 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/70 dark:border-white/10 rounded-2xl transition-all space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              lesson.watched
                                ? 'bg-[#006c55] dark:bg-emerald-500 text-white dark:text-slate-950'
                                : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {lesson.watched ? <CheckCircle size={16} strokeWidth={1.75} /> : <PlayCircle size={16} strokeWidth={1.75} />}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
                              {lesson.title}
                            </h4>
                            <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              {lesson.date}
                            </p>
                          </div>
                        </div>
                        <ChevronRight size={15} strokeWidth={1.75} className="text-slate-400 group-hover:text-[#006c55] dark:group-hover:text-emerald-400 transition-colors shrink-0" />
                      </div>

                      {/* Barra de participação e organização pessoal refinada (estilo Home) */}
                      <div className="pt-2 border-t border-slate-100/80 dark:border-white/[0.06] flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveInteraction({
                              itemId: lesson.id,
                              itemType: 'lesson',
                              itemTitle: lesson.title,
                              initialTab: 'comments',
                            })
                          }
                          className="flex-1 h-8 px-3 rounded-full bg-white/80 dark:bg-white/[0.04] hover:bg-[#006c55]/10 dark:hover:bg-emerald-500/15 border border-slate-200/75 dark:border-white/10 hover:border-[#006c55]/40 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-300 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-all"
                        >
                          <MessageCircle size={12} strokeWidth={1.85} />
                          <span>Comentar aula</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveInteraction({
                              itemId: lesson.id,
                              itemType: 'lesson',
                              itemTitle: lesson.title,
                              initialTab: 'note',
                            })
                          }
                          className="flex-1 h-8 px-3 rounded-full bg-white/80 dark:bg-white/[0.04] hover:bg-[#006c55]/10 dark:hover:bg-emerald-500/15 border border-slate-200/75 dark:border-white/10 hover:border-[#006c55]/40 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-300 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-all"
                        >
                          <StickyNote size={12} strokeWidth={1.85} />
                          <span>Minha nota</span>
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-[11.5px] font-medium text-slate-400 dark:text-slate-500">
                    Nenhuma aula registrada ainda.
                  </div>
                )}
              </div>
            </div>

            {/* ENTREGAS DE TRABALHO */}
            <div className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-3.5 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between">
                <div className="flex flex-col">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Entregas de Trabalho
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    trabalhos e projetos
                  </span>
                </div>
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

              <div className="p-3 space-y-2">
                {assignments.length > 0 ? (
                  assignments.map((assignment) => (
                    <div
                      key={assignment.id}
                      className="p-3.5 bg-white/90 dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/10 rounded-2xl transition-all"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-400/25 flex items-center justify-center text-[#006c55] dark:text-emerald-400 shrink-0">
                            <Target size={16} strokeWidth={1.75} />
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
                              {assignment.title}
                            </h4>
                            <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              Prazo: {assignment.dueDate ? assignment.dueDate.split('-').reverse().join('/') : '--/--'} às {assignment.dueTime || '--:--'}
                            </p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold rounded-full border border-amber-200/70 dark:border-amber-400/25 shrink-0">
                          {assignment.status}
                        </span>
                      </div>
                      {assignment.description && (
                        <p className="text-[12px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {assignment.description}
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-[11.5px] font-medium text-slate-400 dark:text-slate-500">
                    Nenhum trabalho pendente.
                  </div>
                )}
              </div>
            </div>

            {/* ALUNOS MATRICULADOS */}
            <div className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-3.5 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between">
                <div className="flex flex-col">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Participantes
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 tabular-nums">
                    {members.length} integrantes
                  </span>
                </div>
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

              <div className="flex items-center gap-3 overflow-x-auto p-3.5 no-scrollbar">
                {members.map((student) => (
                  <button
                    type="button"
                    key={student.id}
                    onClick={() => student.username && navigate(`/${student.username}`)}
                    className="flex flex-col items-center gap-1.5 shrink-0 group"
                  >
                    <img
                      src={student.avatar}
                      className="w-11 h-11 rounded-full object-cover border border-slate-200/80 dark:border-white/15 group-hover:scale-105 transition-transform"
                      alt={student.name}
                    />
                    <span className="text-[10.5px] font-medium text-slate-700 dark:text-slate-200 truncate w-14 text-center">
                      {(student.name || 'Aluno').split(' ')[0]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* COLUNA DIREITA LATERAL (315px no Desktop — igual à Home e ao Exemplo Anexado) */}
          <div className="w-full lg:w-[315px] flex flex-col gap-[20px]">
            {/* LEMBRETES AUTOMÁTICOS INDIVIDUALIZADOS DESTA DISCIPLINA */}
            <DisciplineAutoRemindersBox
              key={`auto-${autoRemindersRefreshKey}`}
              discipline={subject}
              className="h-[320px]"
            />

            {/* AVISOS INDIVIDUALIZADOS DESTA DISCIPLINA */}
            <DisciplineAnnouncementsBox
              discipline={subject}
              canCreate={canManage}
              onAnnouncementCreated={() => setAutoRemindersRefreshKey((k) => k + 1)}
              className="h-[320px]"
            />

            {/* MATERIAIS */}
            <div className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-3 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between">
                <div className="flex flex-col">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Materiais
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    arquivos da turma
                  </span>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setInitialManagerTab('material');
                      setIsManagementOpen(true);
                    }}
                    className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
                  >
                    <Plus size={16} strokeWidth={1.75} />
                  </button>
                )}
              </div>
              <div className="p-3 space-y-2">
                {materials.length > 0 ? (
                  materials.map((file) => (
                    <div
                      key={file.id}
                      className="p-2.5 bg-white/90 dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/10 rounded-xl group transition-all hover:border-[#006c55]/40 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 bg-slate-100 dark:bg-white/10 rounded-lg flex items-center justify-center text-[#006c55] dark:text-emerald-400 shrink-0">
                            {file.type === 'Slides' ? <Paperclip size={14} strokeWidth={1.75} /> : <FileText size={14} strokeWidth={1.75} />}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-[12px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
                              {file.name}
                            </h4>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              {file.type} · {file.date}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => window.open(file.url, '_blank')}
                          className="w-7 h-7 rounded-full text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
                          title="Baixar arquivo"
                        >
                          <Download size={14} strokeWidth={1.75} />
                        </button>
                      </div>

                      <div className="pt-1.5 border-t border-slate-100/80 dark:border-white/[0.06] flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveInteraction({
                              itemId: file.id,
                              itemType: 'material',
                              itemTitle: file.name,
                              initialTab: 'comments',
                            })
                          }
                          className="flex-1 h-7 px-2.5 rounded-full bg-white/80 dark:bg-white/[0.04] hover:bg-[#006c55]/10 dark:hover:bg-emerald-500/15 border border-slate-200/75 dark:border-white/10 hover:border-[#006c55]/40 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-300 text-[10.5px] font-medium inline-flex items-center justify-center gap-1 transition-all"
                        >
                          <MessageCircle size={11} strokeWidth={1.85} />
                          <span>Comentar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveInteraction({
                              itemId: file.id,
                              itemType: 'material',
                              itemTitle: file.name,
                              initialTab: 'note',
                            })
                          }
                          className="flex-1 h-7 px-2.5 rounded-full bg-white/80 dark:bg-white/[0.04] hover:bg-[#006c55]/10 dark:hover:bg-emerald-500/15 border border-slate-200/75 dark:border-white/10 hover:border-[#006c55]/40 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-300 text-[10.5px] font-medium inline-flex items-center justify-center gap-1 transition-all"
                        >
                          <StickyNote size={11} strokeWidth={1.85} />
                          <span>Fichamento</span>
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    Nenhum material disponível.
                  </p>
                )}
              </div>
            </div>

            {/* AVALIAÇÕES */}
            <div className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-3 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between">
                <div className="flex flex-col">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Avaliações
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    próximas datas
                  </span>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setInitialManagerTab('evaluation');
                      setIsManagementOpen(true);
                    }}
                    className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
                  >
                    <Plus size={16} strokeWidth={1.75} />
                  </button>
                )}
              </div>
              <div className="p-3 space-y-2">
                {evaluations.length > 0 ? (
                  evaluations.map((evalItem) => (
                    <div
                      key={evalItem.id}
                      className="p-2.5 bg-white/90 dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/10 rounded-xl flex justify-between items-center gap-2"
                    >
                      <div className="min-w-0">
                        <h4 className="text-[12px] font-semibold text-slate-900 dark:text-white truncate">
                          {evalItem.title}
                        </h4>
                        <p className="text-[10.5px] font-medium text-[#006c55] dark:text-emerald-400 mt-0.5 tabular-nums">
                          {evalItem.date}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 bg-slate-100 dark:bg-white/10 rounded-full text-[9.5px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                        {evalItem.status}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    Sem avaliações agendadas.
                  </p>
                )}
              </div>
            </div>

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

            {/* FAQ / DÚVIDAS INTERATIVO */}
            <div className="liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-2xl">
              <div className="px-3 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                    Dúvidas
                  </h2>
                  <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                    perguntas frequentes
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {!canManage && (
                    <button
                      type="button"
                      onClick={() => setIsAskingFaq((v) => !v)}
                      className="h-7 px-2.5 rounded-full bg-[#006c55] hover:bg-[#005845] text-white text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all active:scale-95"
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
                  className="p-3 bg-emerald-50/60 dark:bg-emerald-500/10 border-b border-slate-200/60 dark:border-white/10 space-y-2"
                >
                  <textarea
                    rows={2}
                    value={newFaqQuestion}
                    onChange={(e) => setNewFaqQuestion(e.target.value)}
                    placeholder="Escreva sua dúvida para o professor..."
                    className="w-full p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#006c55]/30 resize-none"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsAskingFaq(false)}
                      className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={!newFaqQuestion.trim() || submittingFaq}
                      className="h-7 px-3 rounded-lg bg-[#006c55] text-white text-[11px] font-semibold disabled:opacity-45"
                    >
                      Enviar dúvida
                    </button>
                  </div>
                </form>
              )}

              <div className="p-3 space-y-1.5">
                {(() => {
                  const visibleFaqs = filterVisibleFaqs(faqs as any[], user?.uid, canManage);
                  if (visibleFaqs.length === 0) {
                    return (
                      <p className="py-6 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                        Nenhuma dúvida registrada.
                      </p>
                    );
                  }
                  return visibleFaqs.map((item: any, idx: number) => {
                    const isPending = item.status === 'pending' || !item.answer;
                    const draft = faqAnswerDrafts[item.id] || {
                      answer: item.answer || '',
                      isPublic: item.isPublic !== false,
                    };
                    return (
                      <div
                        key={item.id}
                        className="border border-slate-200/70 dark:border-white/10 rounded-xl overflow-hidden bg-white/90 dark:bg-slate-900/80"
                      >
                        <button
                          type="button"
                          onClick={() => setActiveFaq(activeFaq === idx ? null : idx)}
                          className="w-full flex items-center justify-between gap-2 p-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/5"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 leading-snug block">
                              {item.question}
                            </span>
                            {isPending && (
                              <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase">
                                Aguardando resposta
                              </span>
                            )}
                            {!isPending && item.isPublic === false && (
                              <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 text-[9px] font-semibold">
                                <Lock size={9} /> Privada
                              </span>
                            )}
                          </div>
                          {activeFaq === idx ? (
                            <ChevronUp size={14} strokeWidth={1.75} className="text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown size={14} strokeWidth={1.75} className="text-slate-400 shrink-0" />
                          )}
                        </button>
                        {activeFaq === idx && (
                          <div className="px-2.5 pb-2.5 text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-white/5 pt-2 space-y-2">
                            {item.answer ? (
                              <p>{item.answer}</p>
                            ) : (
                              <p className="italic text-slate-400">
                                {canManage
                                  ? `Pergunta enviada por ${item.askedByName || 'Aluno'}. Responda abaixo:`
                                  : 'Sua dúvida foi enviada e aguarda resposta do professor.'}
                              </p>
                            )}

                            {canManage && (
                              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                                <textarea
                                  rows={2}
                                  value={draft.answer}
                                  onChange={(e) =>
                                    setFaqAnswerDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: { ...draft, answer: e.target.value },
                                    }))
                                  }
                                  placeholder="Responder dúvida do aluno..."
                                  className="w-full p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[11.5px] text-slate-900 dark:text-white outline-none resize-none"
                                />
                                <div className="flex items-center justify-between gap-2">
                                  <label className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={draft.isPublic}
                                      onChange={(e) =>
                                        setFaqAnswerDrafts((prev) => ({
                                          ...prev,
                                          [item.id]: { ...draft, isPublic: e.target.checked },
                                        }))
                                      }
                                      className="rounded accent-[#006c55]"
                                    />
                                    <Globe size={11} />
                                    Visível para todos
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleAnswerFaq(item.id)}
                                    className="h-7 px-2.5 rounded-lg bg-[#006c55] text-white text-[10.5px] font-semibold hover:bg-[#005845]"
                                  >
                                    Salvar resposta
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* MODAL DE GERENCIAMENTO */}
      {isManagementOpen && (
        <RoadmapManager
          disciplineId={id!}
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
          onClose={() => setActiveInteraction(null)}
        />
      )}
    </div>
  );
};

export default SubjectDetail;
