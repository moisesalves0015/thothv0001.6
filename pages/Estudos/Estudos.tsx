import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  HelpCircle,
  Info,
  NotebookPen,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import {
  Discipline,
  DisciplineMaterial,
  StudyDocumentAnnotation,
  StudyDocumentProgress,
  StudyNote,
  StudySession,
  StudySessionOutcome,
} from '../../types';
import { StudyAssistantOutput } from '../../modules/study-assistant/study-assistant.rules';
import { StudyAssistantService } from '../../modules/study-assistant/study-assistant.service';
import { StudyPreviewService } from '../../modules/study-preview/study-preview.service';
import { StudyNotesService } from '../../modules/study-notes/study-notes.service';
import { parseTotiCommand } from '../../modules/study-assistant/toti-nlu';
import {
  loadSafeTotiState,
  saveSafeTotiState,
  TotiMachineContext,
  transitionTotiMachine,
} from '../../modules/study-assistant/toti-machine';
import {
  executeTotiCommand,
  loadAllUserMaterialsForToti,
  TotiActionItem,
  TotiResponseMessage,
} from '../../modules/study-assistant/toti-executor';
import TotiPlannerPanel from './TotiPlannerPanel';
import {
  StudyDrawer,
  StudyErrorState,
  StudyLoadingState,
  StudyProgressBar,
  StudySegmentedControl,
  StudyStatusPill,
  StudySurface,
  StudySyncPill,
} from '../../components/study/StudyDesignSystem';

type ChatEntry =
  | { id: string; role: 'user'; text: string; createdAt: number }
  | TotiResponseMessage;

const QUICK_CHIPS = [
  'De onde eu parei?',
  'O que preciso estudar?',
  'Minhas revisões de hoje',
  'Minhas notas recentes',
  'Organizar minha semana',
];

function formatRecordedTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Assistente Toti (/estudos) — Sistema conversacional determinístico (4 camadas: NLU -> Máquina -> Executor -> UI).
 * Sem IA generativa, sem LLM, sem mocks. Consulta e executa ações sobre dados reais do estudante.
 */
const Estudos: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [disciplines, setDisciplines] = useState<Discipline[]>([]);
  const [materials, setMaterials] = useState<
    Array<DisciplineMaterial & { disciplineId: string; disciplineName: string }>
  >([]);
  const [progressList, setProgressList] = useState<StudyDocumentProgress[]>([]);
  const [annotations, setAnnotations] = useState<StudyDocumentAnnotation[]>([]);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [plan, setPlan] = useState<StudyAssistantOutput | null>(null);
  const [recentSessions, setRecentSessions] = useState<StudySession[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  // Estado da máquina conversacional Toti + histórico da conversa
  const [machine, setMachine] = useState<TotiMachineContext>(() =>
    user?.uid ? loadSafeTotiState(user.uid) : { state: 'idle', traces: [] }
  );
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [commandInput, setCommandInput] = useState('');
  const [executing, setExecuting] = useState(false);
  const [expandedExplainId, setExpandedExplainId] = useState<string | null>(null);
  const [contextPanelTab, setContextPanelTab] = useState<'overview' | 'planner'>('overview');
  const [activeMetricInfo, setActiveMetricInfo] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Estado real da Sessão de Estudo (cronômetro real + persistência)
  const [sessionDrawerOpen, setSessionDrawerOpen] = useState(false);
  const [sessionDisciplineId, setSessionDisciplineId] = useState('');
  const [sessionGoal, setSessionGoal] = useState('');
  const [sessionNoteDraft, setSessionNoteDraft] = useState('');
  const [sessionRunning, setSessionRunning] = useState(false);
  const [sessionElapsedSec, setSessionElapsedSec] = useState(0);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [savingSession, setSavingSession] = useState(false);
  const timerRef = useRef<number | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!user?.uid) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, prog, anns, userNotes] = await Promise.all([
        StudyAssistantService.loadAssistantDashboard(user.uid),
        StudyPreviewService.listAllUserProgress(user.uid).catch(() => []),
        StudyPreviewService.listAllUserAnnotations(user.uid).catch(() => []),
        StudyNotesService.listAllUserNotes(user.uid, { includeArchived: false }).catch(() => []),
      ]);
      const allMats = await loadAllUserMaterialsForToti(data.disciplines);

      setDisciplines(data.disciplines);
      setMaterials(allMats);
      setProgressList(prog);
      setAnnotations(anns);
      setNotes(userNotes);
      setPlan(data.plan);
      setRecentSessions(data.recentSessions);
      setPendingSyncCount(data.pendingSyncCount);
      if (!sessionDisciplineId && data.disciplines.length > 0) {
        setSessionDisciplineId(data.disciplines[0].id);
      }
    } catch {
      setErrorMsg('Não foi possível carregar seus dados de estudo agora.');
    } finally {
      setLoading(false);
    }
  }, [user?.uid, sessionDisciplineId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Relógio real da sessão focada
  useEffect(() => {
    if (!sessionRunning) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }
    timerRef.current = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setSessionElapsedSec((prev) => prev + 1);
      }
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [sessionRunning]);

  const handleOpenNewSession = (topic?: string) => {
    if (topic) setSessionGoal(topic);
    setSessionDrawerOpen(true);
    if (!sessionStartedAt) setSessionStartedAt(Date.now());
  };

  // Executa comando real através das 4 camadas (NLU -> Máquina -> Executor -> UI)
  const submitTotiCommand = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || !user?.uid || !plan || executing) return;

      setExecuting(true);
      setCommandInput('');
      setMessages((prev) => [
        ...prev,
        { id: `usr_${Date.now()}`, role: 'user', text: trimmed, createdAt: Date.now() },
      ]);

      const parsed = parseTotiCommand(trimmed, {
        route: '/estudos',
        disciplineId: disciplines[0]?.id,
        disciplineName: disciplines[0]?.name,
      });

      let nextMachine = transitionTotiMachine(machine, {
        type: 'SUBMIT_COMMAND',
        parsed,
        userId: user.uid,
      });

      try {
        const response = await executeTotiCommand(parsed, {
          userId: user.uid,
          disciplines,
          materials,
          progressList,
          annotations,
          notes,
          sessions: recentSessions,
          plan,
        });

        nextMachine = transitionTotiMachine(nextMachine, {
          type: 'ACTION_SUCCEEDED',
          nextState: response.nextState,
          templateId: response.templateId,
          effects: response.effects,
          userId: user.uid,
        });
        setMachine(nextMachine);
        saveSafeTotiState(user.uid, nextMachine);
        setMessages((prev) => [...prev, response]);

        if (response.nextState === 'planning_active') {
          setContextPanelTab('planner');
        }

        // Recarrega dados reais caso o comando tenha criado nota, dúvida ou revisão
        if (response.effects && response.effects.length > 0) {
          loadDashboard();
        }
      } catch {
        nextMachine = transitionTotiMachine(nextMachine, {
          type: 'ACTION_FAILED',
          reason: 'domain_execution_error',
          userId: user.uid,
        });
        setMachine(nextMachine);
        saveSafeTotiState(user.uid, nextMachine);
        toast.error('Não foi possível concluir esse comando agora.');
      } finally {
        setExecuting(false);
        window.setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      }
    },
    [
      user?.uid,
      plan,
      executing,
      disciplines,
      materials,
      progressList,
      annotations,
      notes,
      recentSessions,
      machine,
      loadDashboard,
    ]
  );

  const handleActionClick = (action: TotiActionItem) => {
    if (action.kind === 'navigate' && action.route) {
      navigate(action.route);
    } else if (action.kind === 'command' && action.command) {
      submitTotiCommand(action.command);
    } else if (action.kind === 'open_session') {
      handleOpenNewSession(action.topic);
    } else if (action.kind === 'open_planner') {
      setContextPanelTab('planner');
    } else if (action.kind === 'open_correct' && action.route) {
      navigate(action.route);
    }
  };

  const handleFinishSession = async (outcome: StudySessionOutcome) => {
    if (!user?.uid || savingSession) return;
    setSavingSession(true);
    setSessionRunning(false);
    try {
      const chosenDisc = disciplines.find((d) => d.id === sessionDisciplineId);
      const started = sessionStartedAt || Date.now() - sessionElapsedSec * 1000;
      const created = await StudyPreviewService.createStudySession({
        userId: user.uid,
        disciplineId: chosenDisc?.id || 'geral',
        disciplineName: chosenDisc?.name || 'Estudo geral',
        materialId: plan?.resumeItem?.materialId || 'sessao_livre',
        materialName: sessionGoal.trim() || plan?.resumeItem?.materialName || 'Sessão focada',
        startedAt: started,
        focusedSeconds: sessionElapsedSec,
        startPage: plan?.resumeItem?.lastPage || 1,
        endPage: plan?.resumeItem?.lastPage || 1,
        goal: sessionGoal.trim() || undefined,
        outcome,
      });

      await StudyPreviewService.finishStudySession(user.uid, created.id, {
        endedAt: Date.now(),
        focusedSeconds: sessionElapsedSec,
        goal: sessionGoal.trim() || undefined,
        outcome,
      });

      if (sessionNoteDraft.trim()) {
        await StudyNotesService.createNote({
          userId: user.uid,
          disciplineId: chosenDisc?.id || 'geral',
          disciplineName: chosenDisc?.name || 'Estudo geral',
          title: sessionGoal.trim() || `Reflexão da sessão (${new Date().toLocaleDateString('pt-BR')})`,
          content: sessionNoteDraft.trim(),
          status: outcome === 'completed' ? 'mastered' : 'in_progress',
          color: 'cream',
          tags: ['Sessão'],
          source: {
            itemType: 'discipline',
            itemTitle: chosenDisc?.name || 'Sessão de estudo',
          },
        });
      }

      toast.success(
        `Sessão registrada (${formatRecordedTime(sessionElapsedSec)})${
          sessionNoteDraft.trim() ? ' e anotação salva em Minhas Notas.' : '.'
        }`
      );
      setSessionDrawerOpen(false);
      setSessionGoal('');
      setSessionNoteDraft('');
      setSessionElapsedSec(0);
      setSessionStartedAt(null);
      await loadDashboard();
    } catch {
      toast.error('Não foi possível salvar a sessão agora.');
    } finally {
      setSavingSession(false);
    }
  };

  const syncState =
    typeof navigator !== 'undefined' && !navigator.onLine
      ? 'offline'
      : pendingSyncCount > 0
      ? 'pending'
      : 'saved';

  if (loading) {
    return <StudyLoadingState label="Preparando o Assistente Toti com seus registros reais..." />;
  }

  if (errorMsg || !plan) {
    return (
      <StudyErrorState
        description={errorMsg || 'Erro ao inicializar o Assistente Toti.'}
        onRetry={loadDashboard}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      {/* Cabeçalho limpo Apple/Gemini */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[22px] sm:text-[26px] font-bold tracking-[-0.025em] text-slate-900 dark:text-white leading-tight">
              Toti · Assistente de Estudos
            </h1>
            <StudySyncPill state={syncState} />
          </div>
          <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
            {plan.factualSummary}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/notas')}
            className="h-9 px-3 rounded-xl bg-white dark:bg-[#141821] border border-black/[0.08] dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:border-[#006c55]/40 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <NotebookPen size={13.5} className="text-[#006c55] dark:text-emerald-400" />
            <span>Minhas Notas</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenNewSession()}
            className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Play size={13} fill="currentColor" />
            <span>Iniciar sessão</span>
          </button>
        </div>
      </div>

      {/* Layout em 3 camadas: Conversa determinística (esq) + Contexto/Planejamento (dir) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* COLUNA PRINCIPAL: Conversa com o Toti */}
        <StudySurface
          variant="elevated"
          padding="none"
          className="lg:col-span-7 flex flex-col overflow-hidden min-h-[520px] max-h-[76dvh]"
        >
          {/* Topo discreto da conversa */}
          <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-[#006c55] text-white flex items-center justify-center">
                <Compass size={15} strokeWidth={1.8} />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-slate-900 dark:text-white leading-none">
                  Conversa com o Toti
                </p>
                <p className="text-[10.5px] text-slate-400 dark:text-slate-500 mt-0.5 font-mono">
                  estado: {machine.state} · determinístico
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => submitTotiCommand('O que você consegue fazer?')}
              className="h-7 px-2.5 rounded-lg bg-[#F5F5F7] dark:bg-white/[0.06] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#006c55] inline-flex items-center gap-1"
            >
              <HelpCircle size={12} />
              <span>Comandos</span>
            </button>
          </div>

          {/* Área de mensagens */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
            {messages.length === 0 ? (
              <div className="py-6 space-y-4">
                <div className="space-y-1.5">
                  <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
                    O que você quer retomar hoje?
                  </h2>
                  <p className="text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-lg">
                    Consulto seus materiais, posições salvas, dúvidas, notas privadas e sessões reais. Escolha um atalho ou digite um comando abaixo.
                  </p>
                </div>

                {/* Chips funcionais que enviam comandos reais ao interpretador */}
                <div className="flex flex-wrap gap-2">
                  {QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => submitTotiCommand(chip)}
                      className="h-9 px-3.5 rounded-full bg-[#F5F5F7] dark:bg-white/[0.06] hover:bg-[#006c55] hover:text-white border border-black/[0.07] dark:border-white/[0.09] text-[12px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-br-md bg-[#006c55] text-white text-[13px] leading-relaxed">
                          {msg.text}
                        </div>
                      </div>
                    );
                  }

                  const explainOpen = expandedExplainId === msg.id;
                  return (
                    <div
                      key={msg.id}
                      className="rounded-2xl bg-[#F7F7F9] dark:bg-[#0F131A] border border-black/[0.06] dark:border-white/[0.08] p-4 space-y-3"
                    >
                      <div className="space-y-1">
                        <h3 className="text-[14.5px] font-semibold text-slate-900 dark:text-white leading-snug">
                          {msg.title}
                        </h3>
                        <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {msg.body}
                        </p>
                        {msg.evidenceLine && (
                          <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 pt-0.5">
                            {msg.evidenceLine}
                          </p>
                        )}
                      </div>

                      {/* Opções de desambiguação ou lista de disciplinas */}
                      {msg.disambiguationOptions && msg.disambiguationOptions.length > 0 && (
                        <div className="space-y-1.5">
                          {msg.disambiguationOptions.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleActionClick(opt.action)}
                              className="w-full p-2.5 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 hover:border-[#006c55]/50 text-left flex items-center justify-between gap-2 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {opt.label}
                                </p>
                                {opt.subtitle && (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {opt.subtitle}
                                  </p>
                                )}
                              </div>
                              <ArrowRight size={13.5} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Ação primária + até 2 secundárias + Explicabilidade */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {msg.primaryAction && (
                          <button
                            type="button"
                            onClick={() => handleActionClick(msg.primaryAction!)}
                            className="h-8 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <span>{msg.primaryAction.label}</span>
                            <ArrowRight size={12.5} />
                          </button>
                        )}
                        {(msg.secondaryActions || []).slice(0, 2).map((act, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleActionClick(act)}
                            className="h-8 px-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-medium hover:border-[#006c55]/40"
                          >
                            {act.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setExpandedExplainId(explainOpen ? null : msg.id)}
                          className="ml-auto text-[11px] font-medium text-slate-500 hover:text-[#006c55] inline-flex items-center gap-1"
                        >
                          <Info size={12} />
                          <span>Como cheguei a isso?</span>
                        </button>
                      </div>

                      {explainOpen && (
                        <div className="p-3 rounded-xl bg-white dark:bg-[#141821] border border-black/[0.06] dark:border-white/[0.08] text-[11.5px] space-y-1 text-slate-600 dark:text-slate-300">
                          <p><strong>Dados consultados:</strong> {msg.explainability.sources.join(', ')}</p>
                          <p><strong>Filtro / Regra:</strong> <span className="font-mono">{msg.explainability.filterApplied}</span> ({msg.explainability.ruleId} · {msg.explainability.matchType})</p>
                          <p><strong>Limitações:</strong> {msg.explainability.limitations}</p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10.5px] text-slate-400">
                              Atualizado às {new Date(msg.explainability.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {msg.explainability.correctRoute && (
                              <button
                                type="button"
                                onClick={() => navigate(msg.explainability.correctRoute!)}
                                className="text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
                              >
                                <SlidersHorizontal size={11} />
                                <span>Corrigir dado</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {/* Barra de entrada de comando (16px no mobile para evitar auto-zoom Safari) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitTotiCommand(commandInput);
            }}
            className="p-3 border-t border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#141821] shrink-0 space-y-2"
          >
            {messages.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {QUICK_CHIPS.slice(0, 4).map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => submitTotiCommand(chip)}
                    className="h-7 px-2.5 rounded-full bg-[#F5F5F7] dark:bg-white/[0.06] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#006c55] whitespace-nowrap shrink-0"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder='Digite um comando (ex: "De onde eu parei?" ou "Anotar que...")'
                aria-label="Enviar comando ao Assistente Toti"
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#0F131A] border border-black/[0.07] dark:border-white/[0.1] text-[16px] sm:text-[13px] text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
              <button
                type="submit"
                disabled={!commandInput.trim() || executing}
                aria-label="Enviar comando"
                className="h-10 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0"
              >
                <Send size={14} />
                <span className="hidden sm:inline">Enviar</span>
              </button>
            </div>
          </form>
        </StudySurface>

        {/* COLUNA CONTEXTUAL: Resumo Real + Planejamento Semanal */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <StudySegmentedControl
              ariaLabel="Alternar painel contextual do Assistente"
              value={contextPanelTab}
              onChange={setContextPanelTab}
              options={[
                { value: 'overview', label: 'Contexto & Métricas', icon: <BookOpen size={12.5} /> },
                { value: 'planner', label: 'Planejar Semana', icon: <Calendar size={12.5} /> },
              ]}
            />
            <button
              type="button"
              onClick={loadDashboard}
              aria-label="Atualizar dados"
              className="w-8 h-8 rounded-xl bg-white dark:bg-[#141821] border border-black/[0.07] dark:border-white/10 text-slate-500 flex items-center justify-center"
            >
              <RefreshCw size={13} />
            </button>
          </div>

          {contextPanelTab === 'planner' && user?.uid ? (
            <TotiPlannerPanel userId={user.uid} disciplines={disciplines} />
          ) : (
            <div className="space-y-4">
              {/* 4 Métricas Principais Factuais */}
              <div className="grid grid-cols-2 gap-2.5">
                {plan.metrics.map((m) => (
                  <StudySurface key={m.id} variant="default" padding="sm" className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {m.label}
                      </span>
                      <button
                        type="button"
                        aria-label={`Explicação de ${m.label}`}
                        title={m.explanation}
                        onClick={() => setActiveMetricInfo((c) => (c === m.id ? null : m.id))}
                        className="text-slate-400 hover:text-[#006c55]"
                      >
                        <Info size={12} />
                      </button>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white leading-none">
                        {m.value}
                      </span>
                      <span className="text-[10.5px] text-slate-400">{m.unitLabel}</span>
                    </div>
                    {activeMetricInfo === m.id && (
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug pt-1 border-t border-black/[0.05] dark:border-white/[0.07]">
                        {m.explanation}
                      </p>
                    )}
                  </StudySurface>
                ))}
              </div>

              {/* Card "Retomar de onde parei" */}
              <StudySurface variant="default" padding="md" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                    <BookOpen size={13} className="text-[#006c55] dark:text-emerald-400" />
                    <span>Retomar de onde parei</span>
                  </span>
                  <span className="text-[10.5px] font-mono text-slate-400 tabular-nums">
                    7d: {formatRecordedTime(plan.totalRecordedSecondsWeek)}
                  </span>
                </div>

                {plan.resumeItem ? (
                  <>
                    <div>
                      <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                        {plan.resumeItem.materialName || 'Material em andamento'}
                      </p>
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                        {plan.resumeItem.disciplineName || 'Disciplina'} · Página {plan.resumeItem.lastPage || 1}
                      </p>
                    </div>
                    {typeof plan.resumeItem.totalPages === 'number' && plan.resumeItem.totalPages > 1 && (
                      <StudyProgressBar percent={plan.resumeItem.progressPercent} />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/disciplinas/${plan.resumeItem!.disciplineId}/estudar/${plan.resumeItem!.materialId}`
                        )
                      }
                      className="w-full h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <span>Abrir no Touch Preview</span>
                      <ArrowRight size={13} />
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma posição salva ainda. Abra um material em Disciplinas para registrar seu ponto de retomada.
                  </p>
                )}
              </StudySurface>

              {/* Sessões recentes */}
              <StudySurface variant="default" padding="md" className="space-y-2.5">
                <h3 className="text-[12.5px] font-semibold text-slate-900 dark:text-white">
                  Sessões registradas recentes
                </h3>
                {recentSessions.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma sessão registrada ainda. Digite “Estudar por 25 minutos” ou clique em Iniciar sessão.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {recentSessions.slice(0, 4).map((sess) => (
                      <div
                        key={sess.id}
                        className="p-2 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.04] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-white truncate">
                            {sess.goal || sess.materialName || 'Sessão de estudo'}
                          </p>
                          <p className="text-[10.5px] text-slate-400 truncate">
                            {sess.disciplineName || 'Estudo geral'}
                          </p>
                        </div>
                        <StudyStatusPill
                          label={formatRecordedTime(sess.focusedSeconds)}
                          tone={sess.outcome === 'completed' ? 'emerald' : 'neutral'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </StudySurface>
            </div>
          )}
        </div>
      </div>

      {/* Drawer real de Sessão de Estudo */}
      <StudyDrawer
        isOpen={sessionDrawerOpen}
        onClose={() => {
          setSessionRunning(false);
          setSessionDrawerOpen(false);
        }}
        title="Sessão de Estudos"
        subtitle="Cronômetro real com salvamento do tempo registrado e vínculo com Minhas Notas"
        icon={<Clock size={18} />}
        isDirty={sessionElapsedSec > 0 || sessionNoteDraft.trim().length > 0}
        footer={
          <div className="flex items-center justify-between gap-2 w-full flex-wrap">
            <button
              type="button"
              disabled={savingSession}
              onClick={() => handleFinishSession('partial')}
              className="h-9 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 text-xs font-semibold"
            >
              Salvar como parcial
            </button>
            <button
              type="button"
              disabled={savingSession}
              onClick={() => handleFinishSession('completed')}
              className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 size={14} />
              <span>{savingSession ? 'Salvando...' : 'Finalizar e registrar sessão'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <StudySurface variant="subtle" padding="md" className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Tempo registrado nesta sessão
              </p>
              <p className="text-3xl font-mono font-bold text-[#006c55] dark:text-emerald-400 tabular-nums tracking-tight">
                {formatClock(sessionElapsedSec)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!sessionStartedAt) setSessionStartedAt(Date.now());
                  setSessionRunning((r) => !r);
                }}
                className="h-9 px-4 rounded-xl bg-[#006c55] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {sessionRunning ? <Pause size={14} /> : <Play size={14} fill="currentColor" />}
                <span>{sessionRunning ? 'Pausar' : sessionElapsedSec > 0 ? 'Continuar' : 'Iniciar'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSessionRunning(false);
                  setSessionElapsedSec(0);
                  setSessionStartedAt(null);
                }}
                aria-label="Zerar cronômetro"
                className="h-9 px-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium inline-flex items-center gap-1"
              >
                <RotateCcw size={13} />
                <span>Zerar</span>
              </button>
            </div>
          </StudySurface>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Disciplina vinculada
              </label>
              <select
                value={sessionDisciplineId}
                onChange={(e) => setSessionDisciplineId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F5F5F7] dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              >
                <option value="">Estudo geral</option>
                {disciplines.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Meta desta sessão
              </label>
              <input
                type="text"
                value={sessionGoal}
                onChange={(e) => setSessionGoal(e.target.value)}
                placeholder="Ex: Ler capítulo 3 e revisar 2 dúvidas"
                className="w-full h-10 px-3 rounded-xl bg-[#F5F5F7] dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
              <FileText size={13} className="text-[#006c55]" />
              <span>Reflexão / anotação da sessão (salva em Minhas Notas ao finalizar)</span>
            </label>
            <textarea
              rows={4}
              value={sessionNoteDraft}
              onChange={(e) => setSessionNoteDraft(e.target.value)}
              placeholder="O que avançou nesta sessão? Quais dúvidas ficaram em aberto?"
              className="w-full p-3 rounded-xl bg-[#F5F5F7] dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
            />
          </div>
        </div>
      </StudyDrawer>
    </div>
  );
};

export default Estudos;
