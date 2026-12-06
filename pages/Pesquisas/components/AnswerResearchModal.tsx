import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  X,
  Clock,
  ShieldCheck,
  Send,
  CheckCircle2,
  Loader2,
  FlaskConical,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Research } from '../../../types';
import { useAuth } from '../../../contexts/AuthContext';
import { ResearchService } from '../../../modules/research/research.service';

interface AnswerResearchModalProps {
  research: Research | null;
  onClose: () => void;
}

const AnswerResearchModal: React.FC<AnswerResearchModalProps> = ({ research, onClose }) => {
  const { user, userProfile } = useAuth();
  const [answers, setAnswers] = useState<Record<string, string | string[] | number>>({});
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (research) {
      setAnswers({});
      setConsentAccepted(!research.settings?.consentText?.trim());
      setSubmitted(false);
      setSubmitting(false);
    }
  }, [research?.id]);

  if (!research) return null;

  const alreadyAnswered = Boolean(
    user && research.settings?.oneResponsePerUser && research.respondentIds?.includes(user.uid)
  );

  const toggleMultipleOption = (questionId: string, option: string) => {
    setAnswers((prev) => {
      const current = Array.isArray(prev[questionId]) ? (prev[questionId] as string[]) : [];
      const exists = current.includes(option);
      const next = exists ? current.filter((item) => item !== option) : [...current, option];
      return { ...prev, [questionId]: next };
    });
  };

  const handleSubmit = async () => {
    if (!user) {
      toast.error('Você precisa estar logado para responder.');
      return;
    }
    if (alreadyAnswered) {
      toast.info('Você já respondeu a esta pesquisa.');
      return;
    }
    if (research.settings?.consentText?.trim() && !consentAccepted) {
      toast.error('Aceite o termo de consentimento para enviar suas respostas.');
      return;
    }

    for (let i = 0; i < research.questions.length; i++) {
      const q = research.questions[i];
      if (!q.required) continue;
      const ans = answers[q.id];
      const isEmpty =
        ans === undefined ||
        ans === null ||
        (typeof ans === 'string' && !ans.trim()) ||
        (Array.isArray(ans) && ans.length === 0);

      if (isEmpty) {
        toast.error(`Responda a pergunta obrigatória ${i + 1}: "${q.title}"`);
        return;
      }
    }

    setSubmitting(true);
    try {
      await ResearchService.submitResponse(
        research,
        user.uid,
        {
          name: userProfile?.fullName || userProfile?.name || user.displayName || 'Estudante',
          university: userProfile?.university || '',
          course: userProfile?.course || '',
        },
        answers
      );
      setSubmitted(true);
      toast.success('Resposta registrada! Obrigado por contribuir com a pesquisa.');
    } catch (error: any) {
      console.error('[AnswerResearchModal] Error submitting response:', error);
      toast.error(error?.message || 'Não foi possível enviar sua resposta.');
    } finally {
      setSubmitting(false);
    }
  };

  const answeredCount = research.questions.filter((q) => {
    const ans = answers[q.id];
    if (ans === undefined || ans === null) return false;
    if (typeof ans === 'string') return Boolean(ans.trim());
    if (Array.isArray(ans)) return ans.length > 0;
    return true;
  }).length;

  const progressPct =
    research.questions.length > 0 ? Math.round((answeredCount / research.questions.length) * 100) : 0;

  const modal = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 14 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[660px] max-h-[90dvh] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[26px] border border-slate-200/80 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-white/10 flex items-start justify-between gap-3 flex-shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[10px] font-semibold">
                {research.area}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                <Clock size={11} />
                ~{research.settings?.estimatedMinutes || 2} min
              </span>
              {research.settings?.anonymous && (
                <span className="text-[11px] text-[#006c55] dark:text-emerald-400 inline-flex items-center gap-1 font-medium">
                  <ShieldCheck size={12} />
                  Anônima
                </span>
              )}
            </div>
            <h3 className="text-[18px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-snug mt-1.5">
              {research.title}
            </h3>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              Por {research.authorName}
              {research.authorUniversity ? ` · ${research.authorUniversity}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-600 dark:text-slate-200 flex items-center justify-center shrink-0 transition-all"
            title="Fechar"
          >
            <X size={16} />
          </button>
        </div>

        {/* Barra de Progresso */}
        {!submitted && !alreadyAnswered && (
          <div className="h-1 w-full bg-slate-100 dark:bg-white/5 flex-shrink-0">
            <div
              className="h-full bg-[#006c55] dark:bg-emerald-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* Conteúdo */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 no-scrollbar">
          {submitted ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-[#006c55]/15 dark:bg-emerald-500/20 text-[#006c55] dark:text-emerald-300 flex items-center justify-center mx-auto">
                <CheckCircle2 size={34} />
              </div>
              <h4 className="text-lg font-semibold text-slate-900 dark:text-white">
                Participação registrada!
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                Sua contribuição ajuda diretamente o trabalho acadêmico de <strong>{research.authorName}</strong>.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-6 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white text-[13px] font-semibold transition-all active:scale-95"
                >
                  Voltar às Pesquisas
                </button>
              </div>
            </div>
          ) : alreadyAnswered ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 flex items-center justify-center mx-auto">
                <CheckCircle2 size={28} />
              </div>
              <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                Você já participou desta pesquisa
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Este questionário permite apenas uma resposta por participante para manter a integridade da amostra.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold"
              >
                Fechar
              </button>
            </div>
          ) : (
            <>
              {/* Descrição & Público-alvo */}
              <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 space-y-2">
                <p className="text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {research.description}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {research.settings?.targetAudience && (
                    <span className="inline-flex items-center gap-1">
                      <Users size={12} className="text-[#006c55] dark:text-emerald-400" />
                      Público-alvo: {research.settings.targetAudience}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <FlaskConical size={12} className="text-[#006c55] dark:text-emerald-400" />
                    {research.questions.length} {research.questions.length === 1 ? 'pergunta' : 'perguntas'}
                  </span>
                </div>
              </div>

              {/* Termo de Consentimento */}
              {research.settings?.consentText?.trim() && (
                <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#006c55]/5 dark:bg-emerald-500/10 border border-[#006c55]/20 dark:border-emerald-400/20 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#006c55] shrink-0"
                  />
                  <div className="text-[12px] text-slate-700 dark:text-slate-200 leading-relaxed">
                    <span className="font-semibold text-[#006c55] dark:text-emerald-300 block mb-0.5">
                      Termo de Consentimento
                    </span>
                    {research.settings.consentText}
                  </div>
                </label>
              )}

              {/* Perguntas */}
              <div className="space-y-3.5">
                {research.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/10 space-y-3"
                  >
                    <div className="flex items-start gap-2">
                      <span className="w-6 h-6 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <h4 className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug">
                          {q.title}
                          {q.required && <span className="text-rose-500 ml-1">*</span>}
                        </h4>
                        {q.description && (
                          <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {q.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {q.type === 'short_text' && (
                      <input
                        type="text"
                        value={String(answers[q.id] || '')}
                        onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                        placeholder="Sua resposta..."
                        className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 focus:border-[#006c55] dark:focus:border-emerald-400 text-[13px] text-slate-800 dark:text-white outline-none"
                      />
                    )}

                    {q.type === 'long_text' && (
                      <textarea
                        rows={3}
                        value={String(answers[q.id] || '')}
                        onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                        placeholder="Escreva sua resposta detalhada..."
                        className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 focus:border-[#006c55] dark:focus:border-emerald-400 text-[13px] text-slate-800 dark:text-white outline-none resize-none"
                      />
                    )}

                    {q.type === 'single_choice' && (
                      <div className="space-y-2">
                        {(q.options || []).map((option) => {
                          const selected = answers[q.id] === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              onClick={() => setAnswers({ ...answers, [q.id]: option })}
                              className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-[13px] font-medium flex items-center gap-2.5 transition-all ${
                                selected
                                  ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55] dark:border-emerald-400 text-[#006c55] dark:text-emerald-200'
                                  : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                  selected ? 'border-[#006c55] dark:border-emerald-400' : 'border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {selected && <span className="w-2 h-2 rounded-full bg-[#006c55] dark:bg-emerald-400" />}
                              </span>
                              <span>{option}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'multiple_choice' && (
                      <div className="space-y-2">
                        {(q.options || []).map((option) => {
                          const selectedList = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
                          const selected = selectedList.includes(option);
                          return (
                            <button
                              key={option}
                              type="button"
                              onClick={() => toggleMultipleOption(q.id, option)}
                              className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-[13px] font-medium flex items-center gap-2.5 transition-all ${
                                selected
                                  ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55] dark:border-emerald-400 text-[#006c55] dark:text-emerald-200'
                                  : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <span
                                className={`w-4 h-4 rounded-md border-2 flex items-center justify-center shrink-0 text-[10px] font-bold ${
                                  selected
                                    ? 'bg-[#006c55] border-[#006c55] text-white'
                                    : 'border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {selected ? '✓' : ''}
                              </span>
                              <span>{option}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'yes_no' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        {['Sim', 'Não'].map((option) => {
                          const selected = answers[q.id] === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              onClick={() => setAnswers({ ...answers, [q.id]: option })}
                              className={`h-10 rounded-xl border text-[13px] font-semibold transition-all ${
                                selected
                                  ? 'bg-[#006c55] border-[#006c55] text-white shadow-sm'
                                  : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55]/40'
                              }`}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'scale' && (() => {
                      const min = q.scaleMin ?? 1;
                      const max = q.scaleMax ?? 5;
                      const points = Array.from({ length: max - min + 1 }, (_, i) => min + i);
                      return (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            {points.map((pt) => {
                              const selected = answers[q.id] === pt;
                              return (
                                <button
                                  key={pt}
                                  type="button"
                                  onClick={() => setAnswers({ ...answers, [q.id]: pt })}
                                  className={`flex-1 min-w-[38px] h-10 rounded-xl border text-[13px] font-bold tabular-nums transition-all ${
                                    selected
                                      ? 'bg-[#006c55] border-[#006c55] text-white shadow-sm'
                                      : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55]/40'
                                  }`}
                                >
                                  {pt}
                                </button>
                              );
                            })}
                          </div>
                          {(q.scaleMinLabel || q.scaleMaxLabel) && (
                            <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400">
                              <span>{q.scaleMinLabel}</span>
                              <span>{q.scaleMaxLabel}</span>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {!submitted && !alreadyAnswered && (
          <div className="px-5 py-3.5 bg-slate-50/90 dark:bg-slate-950/60 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-3 flex-shrink-0">
            <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {answeredCount}/{research.questions.length} respondidas
            </span>

            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="h-10 px-5 rounded-full bg-[#006c55] hover:bg-[#005a46] disabled:opacity-50 text-white text-[12.5px] font-semibold flex items-center gap-2 shadow-lg shadow-[#006c55]/25 transition-all active:scale-95"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              <span>Enviar Respostas</span>
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );

  return createPortal(modal, document.body);
};

export default AnswerResearchModal;
