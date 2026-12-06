import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Download, BarChart3, Users, Loader2, MessageSquareText, Calendar } from 'lucide-react';
import { toast } from 'sonner';
import { Research, ResearchResponse } from '../../../types';
import { ResearchService } from '../../../modules/research/research.service';

interface ResearchResultsModalProps {
  research: Research | null;
  onClose: () => void;
}

const ResearchResultsModal: React.FC<ResearchResultsModalProps> = ({ research, onClose }) => {
  const [responses, setResponses] = useState<ResearchResponse[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!research) return;
    let mounted = true;
    setLoading(true);
    ResearchService.getResponses(research.id)
      .then((data) => {
        if (mounted) setResponses(data);
      })
      .catch((err) => {
        console.error('[ResearchResultsModal] Error loading responses:', err);
        toast.error('Não foi possível carregar as respostas.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [research]);

  if (!research) return null;

  const handleExportCSV = () => {
    if (responses.length === 0) {
      toast.info('Ainda não há respostas para exportar.');
      return;
    }

    const escapeCsv = (val: any) => {
      const str = Array.isArray(val) ? val.join(' | ') : String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Data',
      'Participante',
      'Universidade',
      'Curso',
      ...research.questions.map((q, idx) => `${idx + 1}. ${q.title}`),
    ];

    const rows = responses.map((resp) => {
      const dateStr = resp.submittedAt?.toDate
        ? resp.submittedAt.toDate().toLocaleString('pt-BR')
        : '';
      return [
        escapeCsv(dateStr),
        escapeCsv(resp.respondentName || 'Anônimo'),
        escapeCsv(resp.respondentUniversity || ''),
        escapeCsv(resp.respondentCourse || ''),
        ...research.questions.map((q) => escapeCsv(resp.answers?.[q.id] ?? '')),
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeTitle = research.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'pesquisa';
    link.download = `respostas-${safeTitle}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Arquivo CSV exportado!');
  };

  const modal = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[740px] max-h-[88dvh] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[26px] border border-slate-200/80 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#006c55] dark:text-emerald-400">
                Resultados Coletados
              </span>
            </div>
            <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] truncate mt-0.5">
              {research.title}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={responses.length === 0}
              className="h-9 px-3.5 rounded-full bg-[#006c55] hover:bg-[#005a46] disabled:opacity-40 text-white text-[12px] font-semibold flex items-center gap-1.5 transition-all active:scale-95"
            >
              <Download size={14} />
              <span>Exportar CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-600 dark:text-slate-200 flex items-center justify-center transition-all"
              title="Fechar"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-100 dark:border-white/10 flex flex-wrap items-center gap-4 text-[12px] text-slate-600 dark:text-slate-300 flex-shrink-0">
          <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-white">
            <Users size={14} className="text-[#006c55] dark:text-emerald-400" />
            <span>{responses.length} {responses.length === 1 ? 'resposta' : 'respostas'}</span>
            {research.settings.targetResponses ? (
              <span className="text-slate-400 font-normal">/ meta {research.settings.targetResponses}</span>
            ) : null}
          </div>
          <span className="text-slate-300 dark:text-slate-600">•</span>
          <span>{research.questions.length} {research.questions.length === 1 ? 'pergunta' : 'perguntas'}</span>
          {research.settings.anonymous && (
            <>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span className="text-[#006c55] dark:text-emerald-400 font-medium">Coleta anônima</span>
            </>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 no-scrollbar">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 size={24} className="animate-spin text-[#006c55]" />
              <span className="text-xs font-medium">Carregando respostas...</span>
            </div>
          ) : responses.length === 0 ? (
            <div className="py-14 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02]">
              <MessageSquareText size={28} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Nenhuma resposta coletada ainda</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Compartilhe o link da sua pesquisa para convidar participantes.
              </p>
            </div>
          ) : (
            research.questions.map((q, qIdx) => {
              const rawAnswers = responses
                .map((r) => r.answers?.[q.id])
                .filter((a) => a !== undefined && a !== null && a !== '' && (!Array.isArray(a) || a.length > 0));

              const isChoice = q.type === 'single_choice' || q.type === 'multiple_choice' || q.type === 'yes_no';
              const isScale = q.type === 'scale';

              return (
                <div
                  key={q.id}
                  className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                        Pergunta {qIdx + 1}
                      </span>
                      <h4 className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">
                        {q.title}
                      </h4>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {rawAnswers.length} resp.
                    </span>
                  </div>

                  {isChoice && (
                    <div className="space-y-2">
                      {(q.type === 'yes_no' ? ['Sim', 'Não'] : (q.options || [])).map((option) => {
                        const count = rawAnswers.reduce((acc, ans) => {
                          if (Array.isArray(ans)) return acc + (ans.includes(option) ? 1 : 0);
                          return acc + (ans === option ? 1 : 0);
                        }, 0);
                        const pct = rawAnswers.length > 0 ? Math.round((count / rawAnswers.length) * 100) : 0;

                        return (
                          <div key={option} className="space-y-1">
                            <div className="flex items-center justify-between text-[12px]">
                              <span className="text-slate-700 dark:text-slate-200 font-medium">{option}</span>
                              <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                                {count} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400 transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {isScale && (() => {
                    const min = q.scaleMin ?? 1;
                    const max = q.scaleMax ?? 5;
                    const nums = rawAnswers.map(Number).filter((n) => !Number.isNaN(n));
                    const avg = nums.length > 0 ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : '—';
                    const points = Array.from({ length: max - min + 1 }, (_, i) => min + i);

                    return (
                      <div className="space-y-2.5">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[12px] font-semibold">
                          Média: {avg} / {max}
                        </div>
                        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                          {points.map((pt) => {
                            const count = nums.filter((n) => n === pt).length;
                            const pct = nums.length > 0 ? Math.round((count / nums.length) * 100) : 0;
                            return (
                              <div
                                key={pt}
                                className="flex flex-col items-center p-2 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/10"
                              >
                                <span className="text-[12px] font-bold text-slate-800 dark:text-white">{pt}</span>
                                <span className="text-[10px] text-[#006c55] dark:text-emerald-400 font-semibold tabular-nums mt-0.5">
                                  {pct}%
                                </span>
                                <span className="text-[9px] text-slate-400 tabular-nums">{count}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {!isChoice && !isScale && (
                    <div className="space-y-1.5 max-h-[200px] overflow-y-auto pr-1">
                      {rawAnswers.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Sem respostas registradas.</p>
                      ) : (
                        responses.map((resp) => {
                          const val = resp.answers?.[q.id];
                          if (!val) return null;
                          const dateStr = resp.submittedAt?.toDate
                            ? resp.submittedAt.toDate().toLocaleDateString('pt-BR')
                            : '';
                          return (
                            <div
                              key={resp.id}
                              className="p-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/10 text-[12.5px] text-slate-700 dark:text-slate-200"
                            >
                              <p className="leading-relaxed whitespace-pre-wrap">{String(val)}</p>
                              <div className="mt-1.5 flex items-center gap-2 text-[10px] text-slate-400">
                                <span>{resp.respondentName || 'Anônimo'}</span>
                                {dateStr && (
                                  <>
                                    <span>•</span>
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar size={10} />
                                      {dateStr}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </motion.div>
    </motion.div>
  );

  return createPortal(modal, document.body);
};

export default ResearchResultsModal;
