import React from 'react';
import { History, User, Shield, KeyRound, ArrowRight, Clock } from 'lucide-react';
import type { ChangeHistoryEntry } from '../../modules/audit/change-history.utils';

interface ChangeHistoryPanelProps {
  entries: ChangeHistoryEntry[];
  emptyMessage?: string;
}

/**
 * Painel padronizado de Histórico de Alterações (Eventos, Certificados e Marketing):
 * Exibe quem alterou, cargo/papel, tipo de login de acesso, ação executada,
 * data/hora e o comparativo exato (antes → depois) de cada campo modificado.
 */
const ChangeHistoryPanel: React.FC<ChangeHistoryPanelProps> = ({
  entries,
  emptyMessage = 'Nenhuma alteração registrada ainda.',
}) => {
  if (!entries || entries.length === 0) {
    return (
      <div className="py-10 px-4 text-center rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
        <History size={24} className="mx-auto text-slate-300 dark:text-slate-600" />
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {emptyMessage}
        </p>
        <p className="text-[11px] text-slate-400">
          Todas as criações, edições, emissões e revogações serão registradas automaticamente aqui.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => {
        const formattedDate = new Date(entry.timestamp).toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });

        return (
          <div
            key={entry.id}
            className="p-3.5 rounded-2xl bg-white dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-2.5 shadow-xs"
          >
            {/* Cabeçalho da alteração: Ação + Data/Hora */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#006c55]/10 text-[#006c55] dark:bg-emerald-500/15 dark:text-emerald-300">
                <History size={11} />
                {entry.action}
              </span>
              <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400 font-medium tabular-nums">
                <Clock size={11} />
                {formattedDate}
              </span>
            </div>

            {/* Metadados do autor: Nome, Cargo/Papel e Tipo de Login */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                <User size={12} className="text-slate-400" />
                {entry.actorName}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                <Shield size={10} className="text-[#006c55] dark:text-emerald-400" />
                {entry.actorRole}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-900/30 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                <KeyRound size={10} />
                Login: {entry.authProvider}
              </span>
            </div>

            {/* Resumo */}
            {entry.summary && (
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {entry.summary}
              </p>
            )}

            {/* Diff detalhado campo a campo */}
            {entry.changes && entry.changes.length > 0 && (
              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                {entry.changes.map((chg, idx) => (
                  <div
                    key={`${entry.id}_${chg.field}_${idx}`}
                    className="flex flex-wrap items-center gap-1.5 text-[11px] bg-slate-50 dark:bg-slate-900/80 px-2.5 py-1.5 rounded-lg"
                  >
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {chg.label}:
                    </span>
                    <span className="text-rose-600 dark:text-rose-400 line-through break-all">
                      {chg.before}
                    </span>
                    <ArrowRight size={11} className="text-slate-400 shrink-0" />
                    <span className="text-[#006c55] dark:text-emerald-400 font-semibold break-all">
                      {chg.after}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default ChangeHistoryPanel;
