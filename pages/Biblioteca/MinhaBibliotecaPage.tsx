import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ExternalLink,
  Library,
  Loader2,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { PersonalLibraryItem, StudyDocumentProgress } from '../../types';
import { PersonalLibraryService } from '../../modules/study-preview/personal-library.service';
import { StudyPreviewService } from '../../modules/study-preview/study-preview.service';
import { AppleFileTypeIcon } from '../Disciplinas/StudyPreview/StudyTabsBar';

const MinhaBibliotecaPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState<PersonalLibraryItem[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, StudyDocumentProgress>>({});
  const [loading, setLoading] = useState(true);
  const [queryText, setQueryText] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'PDF' | 'other'>('all');
  const [removingId, setRemovingId] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    if (!user?.uid) return;
    setLoading(true);
    try {
      const [libItems, progList] = await Promise.all([
        PersonalLibraryService.listItems(user.uid),
        StudyPreviewService.listAllUserProgress(user.uid).catch(() => []),
      ]);
      setItems(libItems);
      const map: Record<string, StudyDocumentProgress> = {};
      progList.forEach((p) => {
        map[p.materialId] = p;
      });
      setProgressMap(map);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter === 'PDF' && String(item.type || '').toUpperCase() !== 'PDF') return false;
      if (typeFilter === 'other' && String(item.type || '').toUpperCase() === 'PDF') return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.sourceDisciplineName || '').toLowerCase().includes(q) ||
        (item.section || '').toLowerCase().includes(q)
      );
    });
  }, [items, queryText, typeFilter]);

  const handleOpenItem = (item: PersonalLibraryItem) => {
    navigate(`/biblioteca/estudar/${item.id}`, {
      state: {
        material: item,
        disciplineId: item.sourceDisciplineId,
        disciplineName: item.sourceDisciplineName,
      },
    });
  };

  const handleRemove = async (item: PersonalLibraryItem) => {
    if (!user?.uid || removingId) return;
    setRemovingId(item.id);
    try {
      await PersonalLibraryService.removeItem(user.uid, item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      toast.success('Cópia removida da sua Minha Biblioteca.');
    } catch {
      toast.error('Não foi possível remover o item agora.');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="w-full space-y-5 pb-10">
      {/* Cabeçalho estilo Home / Apple */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Library size={22} strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Minha Biblioteca
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Suas cópias pessoais de materiais das disciplinas — grife, anote e estude mesmo se o original for alterado.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
            {items.length} {items.length === 1 ? 'arquivo' : 'arquivos'}
          </span>
        </div>
      </section>

      {/* Busca e filtros */}
      <section className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Buscar por nome do arquivo ou disciplina..."
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#006c55]"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'PDF', label: 'PDFs' },
              { id: 'other', label: 'Outros' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`h-9 px-3 rounded-xl text-xs font-semibold transition-colors ${
                typeFilter === f.id
                  ? 'bg-[#006c55] text-white'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/15'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      {/* Lista de arquivos duplicados */}
      {loading ? (
        <div className="glass-panel rounded-2xl p-12 flex flex-col items-center justify-center gap-2.5 text-slate-500">
          <Loader2 size={24} className="animate-spin text-[#006c55] dark:text-emerald-400" />
          <p className="text-xs font-medium">Carregando sua biblioteca...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/10 text-slate-400 mx-auto flex items-center justify-center">
            <BookOpen size={22} />
          </div>
          <h2 className="text-sm font-bold text-slate-800 dark:text-white">
            {items.length === 0
              ? 'Sua biblioteca ainda está vazia'
              : 'Nenhum arquivo encontrado para este filtro'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {items.length === 0
              ? 'Abra qualquer material em uma disciplina e clique em "Duplicar para Minha Biblioteca" para salvar sua cópia pessoal e liberar grifos e anotações.'
              : 'Tente limpar a busca ou selecionar outro tipo de arquivo.'}
          </p>
          {items.length === 0 && (
            <button
              type="button"
              onClick={() => navigate('/disciplinas')}
              className="h-9 px-4 rounded-xl bg-[#006c55] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <BookOpen size={14} />
              <span>Ir para Disciplinas</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((item) => {
            const prog = progressMap[item.id];
            const pct = prog?.progressPercent ?? 0;
            return (
              <article
                key={item.id}
                className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-3.5 hover:border-[#006c55]/40 transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5">
                      <AppleFileTypeIcon material={item} size="md" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3
                        title={item.name}
                        className="text-sm font-semibold text-slate-900 dark:text-white truncate leading-snug"
                      >
                        {item.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.sourceDisciplineName || 'Disciplina'}
                        {item.section ? ` · ${item.section}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Barra de progresso real */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400">
                      <span>
                        {prog?.lastPage ? `Parou na pág. ${prog.lastPage}` : 'Não iniciado'}
                      </span>
                      <span className="font-mono font-semibold text-[#006c55] dark:text-emerald-400 tabular-nums">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400 transition-all"
                        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className="flex-1 h-8 px-3 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <BookOpen size={13} />
                    <span>Estudar</span>
                  </button>

                  {item.sourceDisciplineId && item.sourceDisciplineId !== 'biblioteca' && (
                    <button
                      type="button"
                      onClick={() => navigate(`/disciplinas/${item.sourceDisciplineId}`)}
                      title="Abrir disciplina de origem"
                      className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/15 flex items-center justify-center"
                    >
                      <ExternalLink size={13.5} />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={removingId === item.id}
                    onClick={() => handleRemove(item)}
                    title="Remover da Minha Biblioteca"
                    className="h-8 w-8 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 flex items-center justify-center disabled:opacity-50"
                  >
                    {removingId === item.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Trash2 size={13.5} />
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MinhaBibliotecaPage;
