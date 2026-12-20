import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { DisciplineMaterial, StudyDocumentProgress } from '../../../types';
import {
  detectFileTypeLabel,
  isDirectImageUrl,
} from '../../../modules/discipline/pdf-cover.utils';

interface StudyTabsBarProps {
  openTabs: DisciplineMaterial[];
  activeMaterialId: string;
  allMaterials: DisciplineMaterial[];
  progressMap: Record<string, StudyDocumentProgress>;
  onSelectTab: (material: DisciplineMaterial) => void;
  onCloseTab: (materialId: string) => void;
  onOpenNewTab: (material: DisciplineMaterial) => void;
}

/**
 * Mini ícone elegante estilo Apple/macOS inspirado na referência visual:
 * - PDF: folha branca com etiqueta coral-vermelha "PDF"
 * - IMG: bloco azul-celeste arredondado
 * - EXCEL: planilha verde esmeralda
 * - WORD: documento azul royal
 * - SLIDES: apresentação âmbar
 * - Padrão/Pasta: ícone amarelo suave
 */
export const AppleFileTypeIcon: React.FC<{
  material: Pick<DisciplineMaterial, 'name' | 'type' | 'url'>;
  size?: 'sm' | 'md';
}> = ({ material, size = 'sm' }) => {
  const label = detectFileTypeLabel(material.name, material.type, material.url);
  const isImg = isDirectImageUrl(material.url) || label === 'IMG';
  const dim = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  if (isImg) {
    return (
      <span
        aria-hidden="true"
        className={`${dim} rounded-[5px] bg-gradient-to-br from-[#88CCFF] to-[#5BB1F6] shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)] shrink-0 inline-block`}
      />
    );
  }

  if (label === 'PDF') {
    return (
      <span
        aria-hidden="true"
        className={`${dim} rounded-[4px] bg-white dark:bg-slate-800 border border-black/[0.10] dark:border-white/15 shadow-[0_1px_1px_rgba(0,0,0,0.04)] shrink-0 inline-flex flex-col items-center justify-center overflow-hidden`}
      >
        <span className="w-full bg-[#E5484D] text-[5.5px] leading-[7px] font-bold tracking-tight text-white text-center">
          PDF
        </span>
        <span className="w-2.5 h-[1.5px] bg-slate-200 dark:bg-slate-600 rounded-full mt-[2px]" />
        <span className="w-2 h-[1.5px] bg-slate-200 dark:bg-slate-600 rounded-full mt-[1.5px]" />
      </span>
    );
  }

  if (label === 'EXCEL') {
    return (
      <span
        aria-hidden="true"
        className={`${dim} rounded-[4px] bg-[#2F9E44] text-white text-[7px] font-bold shrink-0 inline-flex items-center justify-center shadow-[0_1px_1px_rgba(0,0,0,0.06)]`}
      >
        X
      </span>
    );
  }

  if (label === 'WORD') {
    return (
      <span
        aria-hidden="true"
        className={`${dim} rounded-[4px] bg-[#2563EB] text-white text-[7px] font-bold shrink-0 inline-flex items-center justify-center shadow-[0_1px_1px_rgba(0,0,0,0.06)]`}
      >
        W
      </span>
    );
  }

  if (label === 'SLIDES') {
    return (
      <span
        aria-hidden="true"
        className={`${dim} rounded-[4px] bg-[#F59E0B] text-white text-[7px] font-bold shrink-0 inline-flex items-center justify-center shadow-[0_1px_1px_rgba(0,0,0,0.06)]`}
      >
        P
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dim} rounded-[4px] bg-gradient-to-b from-[#F9CA56] to-[#E9A92C] border border-amber-500/30 shrink-0 inline-block`}
    />
  );
};

/**
 * Barra de abas multi-arquivo estilo Apple (Option 1) + Seletor rápido de materiais (Option 2).
 * Permite manter múltiplos arquivos abertos simultaneamente, salvando automaticamente a cada troca.
 */
const StudyTabsBar: React.FC<StudyTabsBarProps> = ({
  openTabs,
  activeMaterialId,
  allMaterials,
  progressMap,
  onSelectTab,
  onCloseTab,
  onOpenNewTab,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pickerOpen]);

  const openIdSet = useMemo(() => new Set(openTabs.map((t) => t.id)), [openTabs]);

  // Ordena materiais no seletor: abertos primeiro ou todos da disciplina
  const pickerMaterials = useMemo(() => {
    const map = new Map<string, DisciplineMaterial>();
    openTabs.forEach((t) => map.set(t.id, t));
    allMaterials.forEach((m) => {
      if (!map.has(m.id)) map.set(m.id, m);
    });
    return Array.from(map.values());
  }, [openTabs, allMaterials]);

  return (
    <div
      ref={containerRef}
      className="relative bg-[#F5F5F7] dark:bg-[#0F131A] border-b border-black/[0.06] dark:border-white/[0.08] px-2.5 sm:px-4 py-1.5 shrink-0 z-20 select-none"
    >
      {/* OPTION 1: Bandeja Apple de abas em pílula */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <div
          role="tablist"
          aria-label="Arquivos abertos no estudo"
          className="inline-flex items-center gap-1.5 min-w-0"
        >
          {openTabs.map((tab) => {
            const isActive = tab.id === activeMaterialId;
            const prog = progressMap[tab.id];
            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  if (!isActive) onSelectTab(tab);
                }}
                title={tab.name}
                className={`group h-8 pl-2.5 pr-1.5 rounded-xl inline-flex items-center gap-2 cursor-pointer transition-all shrink-0 max-w-[190px] sm:max-w-[230px] ${
                  isActive
                    ? 'bg-white dark:bg-[#1C212C] text-slate-900 dark:text-white border border-black/[0.09] dark:border-white/[0.14] shadow-[0_1px_3px_rgba(0,0,0,0.06)]'
                    : 'bg-white/55 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-black/[0.04] dark:border-white/[0.06] hover:bg-white/90 dark:hover:bg-white/[0.08]'
                }`}
              >
                <AppleFileTypeIcon material={tab} size="sm" />
                <span className="text-[12px] font-medium tracking-[-0.01em] truncate">
                  {tab.name}
                </span>
                {prog && prog.progressPercent > 0 && !isActive && (
                  <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                    {prog.progressPercent}%
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Fechar aba ${tab.name}`}
                  title="Salvar e fechar aba"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors shrink-0 ${
                    isActive
                      ? 'text-slate-400 hover:text-slate-900 hover:bg-black/[0.06] dark:hover:text-white dark:hover:bg-white/10'
                      : 'text-slate-400 opacity-75 group-hover:opacity-100 hover:text-slate-900 hover:bg-black/[0.06] dark:hover:text-white dark:hover:bg-white/10'
                  }`}
                >
                  <X size={12} strokeWidth={1.7} />
                </button>
              </div>
            );
          })}
        </div>

        {/* Botão + para abrir outro material da disciplina em nova aba */}
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          aria-expanded={pickerOpen}
          aria-label="Abrir outro arquivo da disciplina em nova aba"
          title="Abrir outro arquivo da disciplina"
          className={`h-8 px-2.5 rounded-xl border text-[12px] font-medium inline-flex items-center gap-1.5 transition-all shrink-0 ${
            pickerOpen
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-sm'
              : 'bg-white/75 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 border-black/[0.07] dark:border-white/[0.1] hover:bg-white dark:hover:bg-white/[0.1]'
          }`}
        >
          <Plus size={13.5} strokeWidth={1.8} />
          <span className="hidden sm:inline">Abrir arquivo</span>
        </button>
      </div>

      {/* OPTION 2: Bandeja elegante estilo Apple com cards de arquivos da disciplina */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-label="Selecionar arquivo da disciplina"
          className="absolute left-2.5 right-2.5 sm:left-4 sm:right-4 top-full mt-1.5 z-50 rounded-2xl bg-[#F7F7F9] dark:bg-[#141821] border border-black/[0.08] dark:border-white/[0.12] shadow-[0_14px_36px_rgba(0,0,0,0.12)] p-3"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5 px-0.5">
            <div>
              <p className="text-[12px] font-semibold text-slate-900 dark:text-white tracking-[-0.01em]">
                Arquivos da disciplina
              </p>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                Clique para abrir em nova aba — seu progresso e notas são salvos automaticamente ao alternar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              aria-label="Fechar seletor de arquivos"
              className="w-7 h-7 rounded-full bg-white dark:bg-white/10 border border-black/[0.07] dark:border-white/10 text-slate-500 dark:text-slate-300 hover:text-slate-900 flex items-center justify-center shrink-0"
            >
              <X size={13} strokeWidth={1.7} />
            </button>
          </div>

          {pickerMaterials.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhum outro material cadastrado nesta disciplina.
            </div>
          ) : (
            <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {pickerMaterials.map((mat) => {
                const isOpen = openIdSet.has(mat.id);
                const isActive = mat.id === activeMaterialId;
                const fileType = detectFileTypeLabel(mat.name, mat.type, mat.url);
                const isImg = isDirectImageUrl(mat.url) || fileType === 'IMG';
                const prog = progressMap[mat.id];

                return (
                  <div
                    key={mat.id}
                    onClick={() => {
                      onOpenNewTab(mat);
                      setPickerOpen(false);
                    }}
                    className={`relative w-[172px] sm:w-[184px] min-h-[128px] shrink-0 rounded-2xl bg-white dark:bg-[#1C212C] border p-3 flex flex-col justify-between cursor-pointer transition-all hover:-translate-y-0.5 ${
                      isActive
                        ? 'border-[#006c55] dark:border-emerald-400 ring-1 ring-[#006c55]/20 shadow-[0_4px_14px_rgba(0,108,85,0.12)]'
                        : 'border-black/[0.07] dark:border-white/[0.09] shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-[0_6px_16px_rgba(0,0,0,0.08)]'
                    }`}
                  >
                    {/* Botão flutuante × para fechar aba já aberta (estilo Option 2) */}
                    {isOpen && (
                      <button
                        type="button"
                        aria-label={`Fechar aba ${mat.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onCloseTab(mat.id);
                        }}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#ECECEE] dark:bg-slate-700 border border-black/[0.08] dark:border-white/15 text-slate-600 dark:text-slate-200 hover:bg-slate-900 hover:text-white flex items-center justify-center shadow-xs transition-colors"
                      >
                        <X size={10.5} strokeWidth={2} />
                      </button>
                    )}

                    {isImg ? (
                      <>
                        <div className="w-full h-[70px] rounded-xl overflow-hidden bg-gradient-to-br from-[#88CCFF] to-[#5BB1F6] mb-2 border border-black/[0.05]">
                          {mat.url ? (
                            <img
                              src={mat.url}
                              alt={mat.name}
                              className="w-full h-full object-cover"
                            />
                          ) : null}
                        </div>
                        <p className="text-[12px] font-medium text-slate-800 dark:text-slate-100 truncate">
                          {mat.name}
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <p className="text-[12.5px] font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2 tracking-[-0.01em]">
                            {mat.name}
                          </p>
                          <p className="font-mono text-[10.5px] text-slate-400 dark:text-slate-400 tabular-nums">
                            {prog?.totalPages
                              ? `${prog.totalPages} págs · ${prog.progressPercent || 0}%`
                              : mat.pageCount
                              ? `${mat.pageCount} págs`
                              : prog?.progressPercent
                              ? `${prog.progressPercent}% estudado`
                              : mat.date || 'Material'}
                          </p>
                        </div>

                        <div className="mt-3 pt-1 flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                            <AppleFileTypeIcon material={mat} size="sm" />
                            <span>{fileType}</span>
                          </span>
                          {isActive ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#006c55] dark:text-emerald-400">
                              <Check size={11} strokeWidth={2.2} />
                              <span>Ativa</span>
                            </span>
                          ) : isOpen ? (
                            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                              Aberta
                            </span>
                          ) : null}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default StudyTabsBar;
