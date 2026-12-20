import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Angry,
  CheckCircle2,
  ChevronLeft,
  Frown,
  Meh,
  RotateCcw,
  Smile,
} from 'lucide-react';
import {
  calculateMoodDistribution,
  MoodType,
} from '../../../modules/discipline/discipline-interaction.utils';
import { DISCIPLINE_UI } from './discipline-ui.tokens';

export interface ExtendedMoodVoteRecord {
  userId: string;
  mood: MoodType;
  reason?: string;
  actionNeed?: string;
  updatedAt?: number;
}

interface DisciplineThermometerBoxProps {
  canManage: boolean;
  moodVotes: ExtendedMoodVoteRecord[];
  currentUserVote?: ExtendedMoodVoteRecord | null;
  onSubmitMood: (mood: MoodType, details: { reason: string; actionNeed: string }) => Promise<void> | void;
}

const MOOD_OPTIONS: Array<{
  type: MoodType;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<any>;
  bar: string;
  stroke: string;
  badge: string;
}> = [
  {
    type: 'happy',
    label: 'Bem',
    shortLabel: 'Bem',
    icon: Smile,
    bar: 'bg-[#006c55] dark:bg-emerald-400',
    stroke: '#006c55',
    badge: 'bg-emerald-500/12 text-[#006c55] dark:text-emerald-300',
  },
  {
    type: 'neutral',
    label: 'Neutro',
    shortLabel: 'Neutro',
    icon: Meh,
    bar: 'bg-amber-500',
    stroke: '#f59e0b',
    badge: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  },
  {
    type: 'unmotivated',
    label: 'Desmotivado',
    shortLabel: 'Desmot.',
    icon: Frown,
    bar: 'bg-slate-400',
    stroke: '#94a3b8',
    badge: 'bg-slate-500/12 text-slate-600 dark:text-slate-300',
  },
  {
    type: 'frustrated',
    label: 'Difícil',
    shortLabel: 'Difícil',
    icon: Angry,
    bar: 'bg-rose-500',
    stroke: '#f43f5e',
    badge: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  },
];

const REASONS_BY_MOOD: Record<MoodType, string[]> = {
  happy: ['Didática clara', 'Ritmo ideal', 'Conteúdo envolvente', 'Boa prática'],
  neutral: ['Ritmo moderado', 'Algumas dúvidas', 'Preciso revisar', 'Rotina corrida'],
  unmotivated: ['Ritmo acelerado', 'Falta de exemplos', 'Cansaço semanal', 'Conteúdo denso'],
  frustrated: ['Dúvidas no conteúdo', 'Carga de entregas', 'Ritmo acelerado', 'Falta de exemplos'],
};

const ACTION_NEEDS = [
  'Mais exercícios',
  'Revisão em aula',
  'Material resumido',
  'Manter assim',
];

function groupCounts(values: Array<string | undefined>): Array<{ label: string; count: number; pct: number }> {
  const clean = values.filter((v): v is string => Boolean(v && v.trim()));
  if (clean.length === 0) return [];
  const map = new Map<string, number>();
  clean.forEach((v) => map.set(v, (map.get(v) || 0) + 1));
  return Array.from(map.entries())
    .map(([label, count]) => ({
      label,
      count,
      pct: Math.round((count / clean.length) * 100),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);
}

/**
 * Termômetro Semanal em 3 etapas com Drill-down Analítico por Sentimento:
 * - Aluno: 1) Como está se sentindo -> 2) Principal motivo -> 3) O que mais ajudaria agora
 * - Professor: Gráfico Donut SVG + filtro clicável por sentimento (Bem, Neutro, Desmotivado, Difícil)
 *   revelando exatamente quais motivos e pedidos pertencem a cada sentimento.
 */
const DisciplineThermometerBox: React.FC<DisciplineThermometerBoxProps> = ({
  canManage,
  moodVotes,
  currentUserVote,
  onSubmitMood,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 'done'>(currentUserVote?.reason ? 'done' : 1);
  const [selectedMood, setSelectedMood] = useState<MoodType | null>(currentUserVote?.mood || null);
  const [selectedReason, setSelectedReason] = useState<string>(currentUserVote?.reason || '');
  const [selectedNeed, setSelectedNeed] = useState<string>(currentUserVote?.actionNeed || '');
  const [focusedMood, setFocusedMood] = useState<'all' | MoodType>('all');

  const moodStats = useMemo(() => calculateMoodDistribution(moodVotes), [moodVotes]);

  const scopedVotes = useMemo(
    () => (focusedMood === 'all' ? moodVotes : moodVotes.filter((v) => v.mood === focusedMood)),
    [moodVotes, focusedMood]
  );

  const reasonGroups = useMemo(() => groupCounts(scopedVotes.map((v) => v.reason)), [scopedVotes]);
  const needGroups = useMemo(() => groupCounts(scopedVotes.map((v) => v.actionNeed)), [scopedVotes]);

  const focusedMoodMeta = useMemo(
    () => (focusedMood === 'all' ? null : MOOD_OPTIONS.find((m) => m.type === focusedMood) || null),
    [focusedMood]
  );

  // Cálculo dos segmentos do gráfico Donut SVG
  const donutSegments = useMemo(() => {
    const r = 24;
    const circumference = 2 * Math.PI * r;
    let offset = 0;
    return MOOD_OPTIONS.map((opt) => {
      const pct = moodStats.total > 0 ? moodStats.items[opt.type].percentage : 0;
      const len = (pct / 100) * circumference;
      const seg = { ...opt, pct, len, offset, circumference };
      offset += len;
      return seg;
    });
  }, [moodStats]);

  const handleSelectMood = (mood: MoodType) => {
    setSelectedMood(mood);
    setSelectedReason('');
    setStep(2);
  };

  const handleSelectReason = (reason: string) => {
    setSelectedReason(reason);
    setStep(3);
  };

  const handleSelectNeed = async (need: string) => {
    if (!selectedMood) return;
    setSelectedNeed(need);
    setStep('done');
    await onSubmitMood(selectedMood, { reason: selectedReason, actionNeed: need });
  };

  return (
    <section
      aria-label="Termômetro semanal da turma"
      className="liquid-glass rounded-[24px] p-4 border border-white/40 dark:border-white/10 shadow-xl lg:h-full flex flex-col justify-between"
    >
      {/* Cabeçalho enxuto */}
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200/55 dark:border-white/[0.07]">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
            Termômetro
          </h2>
          <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
            {canManage ? 'análise por sentimento' : 'clima semanal'}
          </span>
        </div>

        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0 pt-0.5">
          {canManage
            ? `${moodStats.total} ${moodStats.total === 1 ? 'voto' : 'votos'}`
            : step === 'done'
            ? 'Concluído'
            : `Etapa ${step}/3`}
        </span>
      </div>

      {/* VISÃO DO PROFESSOR: GRÁFICO DONUT + DRILL-DOWN DE MOTIVOS DENTRO DE CADA SENTIMENTO */}
      {canManage ? (
        <div className="flex-1 flex flex-col pt-3 gap-3 min-h-0">
          {/* Topo: Gráfico Donut SVG + Cartões clicáveis dos 4 sentimentos */}
          <div className="flex items-center gap-3">
            <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90">
                <circle
                  cx="32"
                  cy="32"
                  r="24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-slate-200/80 dark:text-slate-800"
                />
                {moodStats.total > 0 &&
                  donutSegments.map(
                    (seg) =>
                      seg.len > 0 && (
                        <circle
                          key={seg.type}
                          cx="32"
                          cy="32"
                          r="24"
                          fill="none"
                          stroke={seg.stroke}
                          strokeWidth="7"
                          strokeDasharray={`${seg.len} ${seg.circumference}`}
                          strokeDashoffset={-seg.offset}
                          className="transition-all duration-500"
                        />
                      )
                  )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[13px] font-bold text-slate-900 dark:text-white leading-none tabular-nums">
                  {scopedVotes.length}
                </span>
                <span className="text-[8px] font-semibold uppercase text-slate-400 mt-0.5">
                  {focusedMood === 'all' ? 'total' : 'filtro'}
                </span>
              </div>
            </div>

            <div className="flex-1 grid grid-cols-2 gap-1.5 min-w-0">
              {MOOD_OPTIONS.map((item) => {
                const stat = moodStats.items[item.type];
                const isSelected = focusedMood === item.type;
                return (
                  <button
                    key={item.type}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setFocusedMood(isSelected ? 'all' : item.type)}
                    title={`Filtrar motivos de quem votou "${item.label}"`}
                    className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900 shadow-sm'
                        : 'bg-white/80 dark:bg-slate-900/60 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55]/45'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${item.bar}`} />
                      <span className="text-[10.5px] font-semibold truncate">{item.shortLabel}</span>
                    </div>
                    <span className="text-[10.5px] font-bold tabular-nums shrink-0">
                      {stat.percentage}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drill-down: Motivos e Pedidos filtrados pelo sentimento clicado */}
          <div className="flex-1 overflow-y-auto no-scrollbar space-y-2.5 pt-2 border-t border-slate-200/55 dark:border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 truncate">
                Principais motivos{focusedMoodMeta ? ` · ${focusedMoodMeta.label}` : ' · Geral'}
              </p>
              {focusedMood !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFocusedMood('all')}
                  className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline shrink-0"
                >
                  Ver todos
                </button>
              )}
            </div>

            {reasonGroups.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                {focusedMoodMeta
                  ? `Nenhum motivo registrado para "${focusedMoodMeta.label}".`
                  : 'Toque em um sentimento acima para ver seus motivos.'}
              </p>
            ) : (
              <div className="space-y-1.5">
                {reasonGroups.map((g) => (
                  <div key={g.label} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {g.label}
                      </span>
                      <span className="font-semibold text-[#006c55] dark:text-emerald-400 tabular-nums shrink-0">
                        {g.pct}% ({g.count})
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          focusedMoodMeta ? focusedMoodMeta.bar : 'bg-[#006c55] dark:bg-emerald-400'
                        }`}
                        style={{ width: `${g.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-slate-200/55 dark:border-white/[0.07]">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 mb-1.5 truncate">
                O que mais ajudaria{focusedMoodMeta ? ` · ${focusedMoodMeta.label}` : ''}
              </p>
              {needGroups.length === 0 ? (
                <p className="text-[11px] text-slate-400">Sem pedidos registrados neste filtro.</p>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {needGroups.map((g) => (
                    <span
                      key={g.label}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold ${
                        focusedMoodMeta
                          ? focusedMoodMeta.badge
                          : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span>{g.label}</span>
                      <span className="opacity-75 tabular-nums">{g.pct}%</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* VISÃO DO ALUNO: FLUXO LIMPO EM 3 ETAPAS */
        <div className="flex-1 flex flex-col justify-center pt-3">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="space-y-2.5"
              >
                <p className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                  Como você está se sentindo na disciplina hoje?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {MOOD_OPTIONS.map((item) => {
                    const Icon = item.icon;
                    const active = selectedMood === item.type;
                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => handleSelectMood(item.type)}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-left transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING} ${
                          active
                            ? 'bg-[#006c55] border-[#006c55] text-white shadow-sm'
                            : 'bg-white/85 dark:bg-slate-900/70 border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55]/50'
                        }`}
                      >
                        <Icon size={16} strokeWidth={1.85} className="shrink-0" />
                        <span className="text-[11.5px] font-semibold truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {step === 2 && selectedMood && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.16 }}
                className="space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                    Qual o principal motivo?
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-[10.5px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 inline-flex items-center gap-0.5 shrink-0"
                  >
                    <ChevronLeft size={12} />
                    Voltar
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {REASONS_BY_MOOD[selectedMood].map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => handleSelectReason(reason)}
                      className={`px-2.5 py-2 rounded-xl border bg-white/85 dark:bg-slate-900/70 border-slate-200/75 dark:border-white/10 hover:border-[#006c55] hover:text-[#006c55] dark:hover:text-emerald-300 text-[11px] font-semibold text-slate-700 dark:text-slate-200 text-left transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.16 }}
                className="space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                    O que mais ajudaria agora?
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-[10.5px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 inline-flex items-center gap-0.5 shrink-0"
                  >
                    <ChevronLeft size={12} />
                    Voltar
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {ACTION_NEEDS.map((need) => (
                    <button
                      key={need}
                      type="button"
                      onClick={() => handleSelectNeed(need)}
                      className={`px-2.5 py-2 rounded-xl border bg-white/85 dark:bg-slate-900/70 border-slate-200/75 dark:border-white/10 hover:bg-[#006c55] hover:border-[#006c55] hover:text-white text-[11px] font-semibold text-slate-700 dark:text-slate-200 text-left transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
                    >
                      {need}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 'done' && (
              <motion.div
                key="done"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="p-3 rounded-2xl bg-emerald-50/75 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 space-y-2"
              >
                <div className="flex items-center gap-2 text-[#006c55] dark:text-emerald-300">
                  <CheckCircle2 size={16} />
                  <span className="text-[12px] font-semibold">Retorno registrado!</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedReason ? `Motivo: ${selectedReason}` : 'Seu clima semanal foi enviado.'}
                  {selectedNeed ? ` · Sugestão: ${selectedNeed}` : ''}
                </p>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                >
                  <RotateCcw size={11} />
                  <span>Atualizar resposta</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
};

export default DisciplineThermometerBox;
