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
  icon: React.ComponentType<any>;
  bar: string;
}> = [
  { type: 'happy', label: 'Bem', icon: Smile, bar: 'bg-[#006c55] dark:bg-emerald-400' },
  { type: 'neutral', label: 'Neutro', icon: Meh, bar: 'bg-amber-500' },
  { type: 'unmotivated', label: 'Desmot.', icon: Frown, bar: 'bg-slate-400' },
  { type: 'frustrated', label: 'Difícil', icon: Angry, bar: 'bg-rose-500' },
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
 * Termômetro Semanal em 3 etapas:
 * - Aluno: 1) Como está se sentindo -> 2) Principal motivo -> 3) O que mais ajudaria agora
 * - Professor: Painel analítico agrupado com gráfico segmentado de Clima e barras de Motivos / Pedidos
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
  const [teacherTab, setTeacherTab] = useState<'climate' | 'insights'>('climate');

  const moodStats = useMemo(() => calculateMoodDistribution(moodVotes), [moodVotes]);
  const reasonGroups = useMemo(() => groupCounts(moodVotes.map((v) => v.reason)), [moodVotes]);
  const needGroups = useMemo(() => groupCounts(moodVotes.map((v) => v.actionNeed)), [moodVotes]);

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
            clima
          </span>
        </div>

        {canManage ? (
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setTeacherTab('climate')}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-all ${
                teacherTab === 'climate'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Clima
            </button>
            <button
              type="button"
              onClick={() => setTeacherTab('insights')}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-all ${
                teacherTab === 'insights'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Motivos
            </button>
          </div>
        ) : (
          <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums shrink-0 pt-0.5">
            {step === 'done' ? 'Concluído' : `Etapa ${step}/3`}
          </span>
        )}
      </div>

      {/* VISÃO DO PROFESSOR: GRÁFICOS AGRUPADOS POR CLIMA, MOTIVOS E PEDIDOS */}
      {canManage ? (
        <div className="flex-1 flex flex-col justify-between pt-3 gap-3">
          {teacherTab === 'climate' ? (
            <>
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="font-medium text-slate-500 dark:text-slate-400">
                    Distribuição da turma
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {moodStats.total} {moodStats.total === 1 ? 'voto' : 'votos'}
                  </span>
                </div>

                {/* Barra empilhada segmentada */}
                <div className="w-full h-2.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden flex">
                  {moodStats.total > 0 &&
                    MOOD_OPTIONS.map((opt) => {
                      const pct = moodStats.items[opt.type].percentage;
                      if (pct <= 0) return null;
                      return (
                        <div
                          key={opt.type}
                          className={`h-full ${opt.bar} transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                          title={`${opt.label}: ${pct}%`}
                        />
                      );
                    })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {MOOD_OPTIONS.map((item) => {
                  const stat = moodStats.items[item.type];
                  return (
                    <div
                      key={item.type}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border bg-white/80 dark:bg-slate-900/60 border-slate-200/70 dark:border-white/10"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`w-[3px] h-3.5 rounded-full ${item.bar} shrink-0`} />
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                          {item.label}
                        </span>
                      </div>
                      <span className="text-[11.5px] font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                        {stat.percentage}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="space-y-3 overflow-y-auto no-scrollbar max-h-[168px]">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 mb-1.5">
                  Principais motivos
                </p>
                {reasonGroups.length === 0 ? (
                  <p className="text-[11px] text-slate-400">Sem motivos registrados ainda.</p>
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
                            className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400 transition-all duration-300"
                            style={{ width: `${g.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-200/55 dark:border-white/[0.07]">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 mb-1.5">
                  O que mais ajudaria
                </p>
                {needGroups.length === 0 ? (
                  <p className="text-[11px] text-slate-400">Sem sugestões registradas ainda.</p>
                ) : (
                  <div className="space-y-1.5">
                    {needGroups.map((g) => (
                      <div key={g.label} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                            {g.label}
                          </span>
                          <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                            {g.pct}% ({g.count})
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-slate-700 dark:bg-slate-300 transition-all duration-300"
                            style={{ width: `${g.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* VISÃO DO ALUNO: FLUXO INTERATIVO EM 3 ETAPAS */
        <div className="flex-1 flex flex-col justify-between pt-3">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.16 }}
                className="space-y-2.5"
              >
                <p className="text-[12px] font-medium text-slate-700 dark:text-slate-200 leading-snug">
                  Como você está se sentindo na disciplina hoje?
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {MOOD_OPTIONS.map((item) => {
                    const Icon = item.icon;
                    const active = selectedMood === item.type;
                    return (
                      <button
                        type="button"
                        key={item.type}
                        aria-pressed={active}
                        onClick={() => handleSelectMood(item.type)}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-left transition-all ${DISCIPLINE_UI.FOCUS_RING} ${
                          active
                            ? 'bg-white dark:bg-slate-800 border-[#006c55] dark:border-emerald-400 text-slate-900 dark:text-white shadow-xs'
                            : 'bg-white/70 dark:bg-slate-900/50 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon size={15} strokeWidth={1.8} className="shrink-0 text-slate-600 dark:text-slate-300" />
                        <span className="text-[11.5px] font-semibold">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {step === 2 && selectedMood && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.16 }}
                className="space-y-2.5"
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    aria-label="Voltar para etapa 1"
                    className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <p className="text-[12px] font-medium text-slate-700 dark:text-slate-200 leading-snug">
                    Qual o principal motivo?
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {REASONS_BY_MOOD[selectedMood].map((reason) => (
                    <button
                      type="button"
                      key={reason}
                      onClick={() => handleSelectReason(reason)}
                      className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold text-left transition-all ${DISCIPLINE_UI.FOCUS_RING} bg-white/75 dark:bg-slate-900/55 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55] hover:bg-white dark:hover:bg-slate-800`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.16 }}
                className="space-y-2.5"
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    aria-label="Voltar para etapa 2"
                    className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <p className="text-[12px] font-medium text-slate-700 dark:text-slate-200 leading-snug">
                    O que mais ajudaria agora?
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ACTION_NEEDS.map((need) => (
                    <button
                      type="button"
                      key={need}
                      onClick={() => handleSelectNeed(need)}
                      className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold text-left transition-all ${DISCIPLINE_UI.FOCUS_RING} bg-white/75 dark:bg-slate-900/55 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55] hover:bg-white dark:hover:bg-slate-800`}
                    >
                      {need}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 'done' && (
              <motion.div
                key="step-done"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="p-3 rounded-2xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#006c55] dark:text-emerald-400">
                    <CheckCircle2 size={14} />
                    <span>Retorno enviado</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                  >
                    <RotateCcw size={11} />
                    <span>Atualizar</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  {[
                    MOOD_OPTIONS.find((m) => m.type === selectedMood)?.label,
                    selectedReason,
                    selectedNeed,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
};

export default DisciplineThermometerBox;
