import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  GitBranch,
  Plus,
  Scissors,
  Target,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Discipline } from '../../types';
import {
  evaluateWeeklyCapacity,
  StudyPlannerState,
  TotiPlannerService,
  WEEK_DAYS,
  WeekDayKey,
} from '../../modules/study-assistant/toti-planner.service';
import {
  StudySegmentedControl,
  StudyStatusPill,
  StudySurface,
} from '../../components/study/StudyDesignSystem';

interface TotiPlannerPanelProps {
  userId: string;
  disciplines: Discipline[];
}

const TotiPlannerPanel: React.FC<TotiPlannerPanelProps> = ({ userId, disciplines }) => {
  const [planner, setPlanner] = useState<StudyPlannerState>(() => TotiPlannerService.load(userId));
  const [subTab, setSubTab] = useState<'objectives' | 'blocks' | 'ifthen'>('objectives');

  // Form Objetivo
  const [objTitle, setObjTitle] = useState('');
  const [objDiscId, setObjDiscId] = useState('');
  const [objDeadline, setObjDeadline] = useState('');
  const [objEvidence, setObjEvidence] = useState('');
  const [objNextStep, setObjNextStep] = useState('');
  const [objEffort, setObjEffort] = useState(60);

  // Form Bloco semanal
  const [blockDay, setBlockDay] = useState<WeekDayKey>('seg');
  const [blockTime, setBlockTime] = useState('19:00');
  const [blockMins, setBlockMins] = useState(50);
  const [blockTitle, setBlockTitle] = useState('');
  const [blockKind, setBlockKind] = useState<'study' | 'fixed' | 'buffer'>('study');

  // Form Se-Então
  const [ifCond, setIfCond] = useState('');
  const [thenAct, setThenAct] = useState('');

  const persist = (next: StudyPlannerState) => {
    const saved = TotiPlannerService.save(userId, next);
    setPlanner(saved);
  };

  const capacity = useMemo(() => evaluateWeeklyCapacity(planner), [planner]);

  const handleAddObjective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!objTitle.trim() || !objEvidence.trim()) {
      toast.error('Informe o resultado desejado e a evidência de conclusão.');
      return;
    }
    const disc = disciplines.find((d) => d.id === objDiscId);
    persist({
      ...planner,
      objectives: [
        {
          id: `obj_${Date.now()}`,
          userId,
          title: objTitle.trim(),
          disciplineId: disc?.id,
          disciplineName: disc?.name,
          deadline: objDeadline || undefined,
          evidence: objEvidence.trim(),
          nextStep: objNextStep.trim() || 'Abrir o material e iniciar a primeira etapa',
          estimatedMinutes: Math.max(15, Number(objEffort) || 60),
          completed: false,
          createdAt: Date.now(),
        },
        ...planner.objectives,
      ],
    });
    setObjTitle('');
    setObjEvidence('');
    setObjNextStep('');
    toast.success('Objetivo com evidência salvo.');
  };

  const handleAddBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTitle.trim()) return;
    persist({
      ...planner,
      blocks: [
        ...planner.blocks,
        {
          id: `blk_${Date.now()}`,
          day: blockDay,
          startTime: blockTime,
          durationMinutes: Math.max(15, Math.min(240, Number(blockMins) || 45)),
          title: blockTitle.trim(),
          kind: blockKind,
        },
      ],
    });
    setBlockTitle('');
    toast.success('Bloco adicionado à semana.');
  };

  const handleAddIfThen = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ifCond.trim() || !thenAct.trim()) return;
    persist({
      ...planner,
      ifThenPlans: [
        {
          id: `ift_${Date.now()}`,
          condition: ifCond.trim(),
          action: thenAct.trim(),
          active: true,
          createdAt: Date.now(),
        },
        ...planner.ifThenPlans,
      ],
    });
    setIfCond('');
    setThenAct('');
    toast.success('Regra Se → Então registrada.');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <StudySegmentedControl
          ariaLabel="Seções do planejamento semanal"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'objectives', label: 'Objetivos', count: planner.objectives.length, icon: <Target size={12.5} /> },
            { value: 'blocks', label: 'Time Blocking', count: planner.blocks.length, icon: <Calendar size={12.5} /> },
            { value: 'ifthen', label: 'Se → Então', count: planner.ifThenPlans.length, icon: <GitBranch size={12.5} /> },
          ]}
        />
      </div>

      {/* 1. OBJETIVOS E EVIDÊNCIAS */}
      {subTab === 'objectives' && (
        <div className="space-y-3">
          <StudySurface variant="subtle" padding="md">
            <form onSubmit={handleAddObjective} className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Novo objetivo com evidência verificável
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={objTitle}
                  onChange={(e) => setObjTitle(e.target.value)}
                  placeholder="Resultado desejado (ex: Preparar P2 de História)"
                  className="h-9 px-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs outline-none focus:border-[#006c55]"
                />
                <select
                  value={objDiscId}
                  onChange={(e) => setObjDiscId(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs outline-none focus:border-[#006c55]"
                >
                  <option value="">Disciplina (opcional)</option>
                  {disciplines.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={objEvidence}
                onChange={(e) => setObjEvidence(e.target.value)}
                placeholder="Evidência de conclusão (ex: Responder 20 questões e resolver dúvidas págs. 12–18)"
                className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs outline-none focus:border-[#006c55]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={objNextStep}
                  onChange={(e) => setObjNextStep(e.target.value)}
                  placeholder="Próximo passo concreto"
                  className="h-9 px-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs outline-none focus:border-[#006c55]"
                />
                <input
                  type="date"
                  value={objDeadline}
                  onChange={(e) => setObjDeadline(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs outline-none focus:border-[#006c55]"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={15}
                    max={600}
                    value={objEffort}
                    onChange={(e) => setObjEffort(Number(e.target.value))}
                    aria-label="Esforço estimado em minutos"
                    className="w-20 h-9 px-2.5 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs outline-none"
                  />
                  <span className="text-[11px] text-slate-500">min</span>
                  <button
                    type="submit"
                    className="ml-auto h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Plus size={13.5} />
                    <span>Salvar</span>
                  </button>
                </div>
              </div>
            </form>
          </StudySurface>

          {planner.objectives.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
              Nenhum objetivo cadastrado ainda. Defina um resultado com evidência objetiva acima.
            </p>
          ) : (
            <div className="space-y-2">
              {planner.objectives.map((obj) => (
                <StudySurface key={obj.id} variant="default" padding="sm" className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        persist({
                          ...planner,
                          objectives: planner.objectives.map((o) =>
                            o.id === obj.id ? { ...o, completed: !o.completed } : o
                          ),
                        })
                      }
                      className="flex items-start gap-2 text-left min-w-0"
                    >
                      <CheckCircle2
                        size={16}
                        className={`mt-0.5 shrink-0 ${
                          obj.completed ? 'text-[#006c55] dark:text-emerald-400' : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className={`text-[13px] font-semibold ${obj.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                          {obj.title}
                        </p>
                        <p className="text-[11.5px] text-slate-600 dark:text-slate-300">
                          <strong>Evidência:</strong> {obj.evidence}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          <strong>Próximo passo:</strong> {obj.nextStep} · ~{obj.estimatedMinutes} min
                          {obj.deadline ? ` · prazo ${obj.deadline}` : ''}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="Excluir objetivo"
                      onClick={() =>
                        persist({
                          ...planner,
                          objectives: planner.objectives.filter((o) => o.id !== obj.id),
                        })
                      }
                      className="text-slate-400 hover:text-rose-500 p-1 shrink-0"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </StudySurface>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. TIME BLOCKING SEMANAL */}
      {subTab === 'blocks' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap p-3 rounded-xl bg-[#F5F5F7] dark:bg-[#0F131A] border border-black/[0.06] dark:border-white/[0.08]">
            <div className="text-xs text-slate-700 dark:text-slate-200">
              Planejado: <strong className="font-mono">{capacity.totalPlannedStudyMinutes} min</strong> / Disponível:{' '}
              <input
                type="number"
                min={60}
                max={3600}
                step={30}
                value={planner.weeklyAvailableMinutes}
                onChange={(e) =>
                  persist({
                    ...planner,
                    weeklyAvailableMinutes: Math.max(60, Number(e.target.value) || 60),
                  })
                }
                aria-label="Disponibilidade semanal em minutos"
                className="w-16 h-7 px-1.5 rounded-lg bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 font-mono text-xs text-center"
              />{' '}
              min
            </div>
            {capacity.exceedsAvailability ? (
              <StudyStatusPill
                tone="rose"
                icon={<AlertTriangle size={11.5} />}
                label={`Excede em ${capacity.overflowMinutes} min`}
              />
            ) : (
              <StudyStatusPill tone="emerald" label="Dentro da disponibilidade" />
            )}
          </div>

          <StudySurface variant="subtle" padding="md">
            <form onSubmit={handleAddBlock} className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <select
                value={blockDay}
                onChange={(e) => setBlockDay(e.target.value as WeekDayKey)}
                className="h-9 px-2 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-xs"
              >
                {WEEK_DAYS.map((d) => (
                  <option key={d.key} value={d.key}>{d.label}</option>
                ))}
              </select>
              <input
                type="time"
                value={blockTime}
                onChange={(e) => setBlockTime(e.target.value)}
                className="h-9 px-2 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-xs"
              />
              <input
                type="number"
                min={15}
                max={240}
                value={blockMins}
                onChange={(e) => setBlockMins(Number(e.target.value))}
                className="h-9 px-2 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-xs"
              />
              <select
                value={blockKind}
                onChange={(e) => setBlockKind(e.target.value as any)}
                className="h-9 px-2 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-xs"
              >
                <option value="study">Estudo</option>
                <option value="fixed">Fixo</option>
                <option value="buffer">Buffer</option>
              </select>
              <input
                type="text"
                value={blockTitle}
                onChange={(e) => setBlockTitle(e.target.value)}
                placeholder="Bloco (ex: Leitura cap. 3)"
                className="col-span-2 sm:col-span-1 h-9 px-2.5 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs"
              />
              <button
                type="submit"
                className="col-span-2 sm:col-span-1 h-9 px-3 rounded-xl bg-[#006c55] text-white text-xs font-semibold"
              >
                Adicionar
              </button>
            </form>
          </StudySurface>

          {planner.blocks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
              Nenhum bloco semanal criado. Adicione apenas os blocos realistas que você decide assumir.
            </p>
          ) : (
            <div className="space-y-1.5">
              {planner.blocks.map((blk) => (
                <div
                  key={blk.id}
                  className="p-2.5 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10.5px] font-mono font-semibold uppercase text-[#006c55] dark:text-emerald-400">
                        {blk.day} {blk.startTime}
                      </span>
                      <StudyStatusPill
                        label={blk.kind === 'fixed' ? 'Fixo' : blk.kind === 'buffer' ? 'Buffer' : 'Estudo'}
                        tone={blk.kind === 'fixed' ? 'neutral' : blk.kind === 'buffer' ? 'amber' : 'emerald'}
                      />
                      <span className="text-[11px] font-mono text-slate-400">{blk.durationMinutes}m</span>
                    </div>
                    <p className="text-xs font-medium text-slate-900 dark:text-white truncate mt-0.5">
                      {blk.title}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {blk.durationMinutes >= 40 && (
                      <button
                        type="button"
                        title="Dividir bloco em duas partes"
                        aria-label="Dividir bloco"
                        onClick={() => {
                          const [a, b] = TotiPlannerService.splitBlock(blk);
                          persist({
                            ...planner,
                            blocks: planner.blocks.flatMap((x) => (x.id === blk.id ? [a, b] : [x])),
                          });
                        }}
                        className="p-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/10 text-slate-500"
                      >
                        <Scissors size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Excluir bloco"
                      onClick={() =>
                        persist({
                          ...planner,
                          blocks: planner.blocks.filter((x) => x.id !== blk.id),
                        })
                      }
                      className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. INTENÇÕES SE -> ENTÃO */}
      {subTab === 'ifthen' && (
        <div className="space-y-3">
          <StudySurface variant="subtle" padding="md">
            <form onSubmit={handleAddIfThen} className="space-y-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Regra pessoal “Se → Então”
              </p>
              <input
                type="text"
                value={ifCond}
                onChange={(e) => setIfCond(e.target.value)}
                placeholder="Se [ex: eu chegar em casa às 19h / eu não entender uma questão]"
                className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs outline-none focus:border-[#006c55]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={thenAct}
                  onChange={(e) => setThenAct(e.target.value)}
                  placeholder="Então [ex: farei 25 min de leitura / criarei uma dúvida e seguirei]"
                  className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs outline-none focus:border-[#006c55]"
                />
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-xl bg-[#006c55] text-white text-xs font-semibold shrink-0"
                >
                  Criar regra
                </button>
              </div>
            </form>
          </StudySurface>

          {planner.ifThenPlans.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
              Nenhuma regra pessoal cadastrada. Exemplo: “Se eu perder um bloco, então remanejarei para o próximo horário livre.”
            </p>
          ) : (
            <div className="space-y-2">
              {planner.ifThenPlans.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 flex items-start justify-between gap-2 text-xs"
                >
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                    <strong className="text-[#006c55] dark:text-emerald-400">Se</strong> {rule.condition},{' '}
                    <strong className="text-[#006c55] dark:text-emerald-400">então</strong> {rule.action}.
                  </p>
                  <button
                    type="button"
                    aria-label="Excluir regra"
                    onClick={() =>
                      persist({
                        ...planner,
                        ifThenPlans: planner.ifThenPlans.filter((r) => r.id !== rule.id),
                      })
                    }
                    className="text-slate-400 hover:text-rose-500 p-1 shrink-0"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TotiPlannerPanel;
