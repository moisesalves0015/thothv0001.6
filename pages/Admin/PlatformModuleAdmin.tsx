import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Download,
  Trash2,
  Eye,
  X,
  Loader2,
  CheckCircle2,
  XCircle,
  FileText,
  BookOpen,
  Calendar,
  FlaskConical,
  Award,
  AlertTriangle,
} from 'lucide-react';
import {
  collection,
  query,
  onSnapshot,
  doc,
  deleteDoc,
  updateDoc,
  limit,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../../firebase';
import { downloadCsv } from '../../modules/admin/admin.utils';

export type PlatformModuleKey =
  | 'posts'
  | 'disciplines'
  | 'events'
  | 'researches'
  | 'badges';

interface PlatformModuleAdminProps {
  moduleKey: PlatformModuleKey;
}

interface ModuleConfig {
  collectionName: string;
  singular: string;
  plural: string;
  searchPlaceholder: string;
  icon: React.ReactNode;
  getTitle: (row: any) => string;
  getOwner: (row: any) => string;
  getCategory: (row: any) => string;
  getMetric: (row: any) => string;
  getStatus: (row: any) => string;
  canToggleStatus?: boolean;
  getNextStatus?: (row: any) => Record<string, any>;
}

const MODULE_CONFIGS: Record<PlatformModuleKey, ModuleConfig> = {
  posts: {
    collectionName: 'posts',
    singular: 'Publicação',
    plural: 'Publicações do Feed',
    searchPlaceholder: 'Buscar por conteúdo, autor, tag ou ID...',
    icon: <FileText size={15} />,
    getTitle: (r) => (r.content || 'Publicação sem texto').slice(0, 90),
    getOwner: (r) => r.author?.name || r.author?.username || 'Usuário',
    getCategory: (r) => r.postType || 'general',
    getMetric: (r) => `${r.likes || 0} curtidas · ${r.replies || 0} resp.`,
    getStatus: (r) => (Array.isArray(r.images) && r.images.length > 0 ? 'Com mídia' : 'Texto'),
  },
  disciplines: {
    collectionName: 'disciplines',
    singular: 'Disciplina',
    plural: 'Disciplinas',
    searchPlaceholder: 'Buscar por nome, código, professor ou curso...',
    icon: <BookOpen size={15} />,
    getTitle: (r) => r.name || r.title || 'Disciplina sem nome',
    getOwner: (r) => r.teacherName || r.professorName || r.teacherId || 'Professor',
    getCategory: (r) => r.code || r.semester || 'Grade',
    getMetric: (r) => `${Array.isArray(r.members) ? r.members.length : 0} alunos`,
    getStatus: (r) => (r.archived ? 'Arquivada' : 'Ativa'),
    canToggleStatus: true,
    getNextStatus: (r) => ({ archived: !r.archived }),
  },
  events: {
    collectionName: 'events',
    singular: 'Evento',
    plural: 'Eventos',
    searchPlaceholder: 'Buscar por título, local, categoria ou organizador...',
    icon: <Calendar size={15} />,
    getTitle: (r) => r.title || r.name || 'Evento sem título',
    getOwner: (r) => r.organizerName || r.author?.name || r.location || 'Campus',
    getCategory: (r) => r.category || 'Acadêmico',
    getMetric: (r) =>
      `${Array.isArray(r.attendees) ? r.attendees.length : r.participantsCount || 0} inscritos`,
    getStatus: (r) => (r.status === 'cancelled' ? 'Cancelado' : 'Ativo'),
    canToggleStatus: true,
    getNextStatus: (r) => ({ status: r.status === 'cancelled' ? 'active' : 'cancelled' }),
  },
  researches: {
    collectionName: 'researches',
    singular: 'Pesquisa',
    plural: 'Pesquisas Acadêmicas',
    searchPlaceholder: 'Buscar por título, pesquisador, área ou ID...',
    icon: <FlaskConical size={15} />,
    getTitle: (r) => r.title || 'Pesquisa sem título',
    getOwner: (r) => r.authorName || r.author?.name || r.authorId || 'Pesquisador',
    getCategory: (r) => r.area || r.category || 'Científica',
    getMetric: (r) => `${r.responseCount || 0} respostas`,
    getStatus: (r) => (r.status === 'closed' ? 'Encerrada' : 'Aberta'),
    canToggleStatus: true,
    getNextStatus: (r) => ({ status: r.status === 'closed' ? 'open' : 'closed' }),
  },
  badges: {
    collectionName: 'badges',
    singular: 'Emblema',
    plural: 'Emblemas (Badges)',
    searchPlaceholder: 'Buscar por nome, descrição, raridade ou criador...',
    icon: <Award size={15} />,
    getTitle: (r) => r.name || r.title || 'Emblema sem nome',
    getOwner: (r) => r.creatorName || r.creatorId || 'Sistema',
    getCategory: (r) => r.rarity || r.category || 'Comum',
    getMetric: (r) => `${r.holdersCount || r.price || 0} ref.`,
    getStatus: () => 'Publicado',
  },
};

const PlatformModuleAdmin: React.FC<PlatformModuleAdminProps> = ({ moduleKey }) => {
  const cfg = MODULE_CONFIGS[moduleKey];

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [inspectRow, setInspectRow] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setSearch('');
    setStatusFilter('all');
    setInspectRow(null);
    setDeleteTarget(null);

    const unsub = onSnapshot(
      query(collection(db, cfg.collectionName), limit(300)),
      (snap) => {
        setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error(`Erro ao carregar ${cfg.collectionName}:`, err);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [cfg.collectionName]);

  const statuses = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => set.add(cfg.getStatus(r)));
    return Array.from(set);
  }, [rows, cfg]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'all' && cfg.getStatus(r) !== statusFilter) return false;
      if (!q) return true;
      const blob = [
        r.id,
        cfg.getTitle(r),
        cfg.getOwner(r),
        cfg.getCategory(r),
        r.description,
        r.university,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return blob.includes(q);
    });
  }, [rows, search, statusFilter, cfg]);

  const handleToggleStatus = async (row: any) => {
    if (!cfg.canToggleStatus || !cfg.getNextStatus) return;
    setBusyId(row.id);
    try {
      await updateDoc(doc(db, cfg.collectionName, row.id), cfg.getNextStatus(row));
      toast.success(`${cfg.singular} atualizado(a) com sucesso.`);
    } catch (error) {
      console.error(error);
      toast.error(`Não foi possível atualizar ${cfg.singular.toLowerCase()}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteDoc(doc(db, cfg.collectionName, deleteTarget.id));
      toast.success(`${cfg.singular} removido(a) permanentemente.`);
      setDeleteTarget(null);
      if (inspectRow?.id === deleteTarget.id) setInspectRow(null);
    } catch (error) {
      console.error(error);
      toast.error(`Erro ao remover ${cfg.singular.toLowerCase()}. Verifique as permissões.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `thoth_${cfg.collectionName}_${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Título / Conteúdo', 'Responsável', 'Categoria', 'Métrica', 'Status'],
      filteredRows.map((r) => [
        r.id,
        cfg.getTitle(r),
        cfg.getOwner(r),
        cfg.getCategory(r),
        cfg.getMetric(r),
        cfg.getStatus(r),
      ])
    );
    toast.success(`${filteredRows.length} registros exportados para CSV.`);
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 flex flex-col items-center justify-center text-slate-400">
        <Loader2 className="animate-spin text-[#006c55] dark:text-emerald-400 mb-3" size={28} />
        <span className="text-[11px] font-semibold uppercase tracking-[0.2em]">
          Carregando {cfg.plural}...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Compact Operational KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
              Total Indexado
            </span>
            {cfg.icon}
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {rows.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 block mb-1.5">
            Exibidos no Filtro
          </span>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {filteredRows.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 block mb-1.5">
            Coleção Firestore
          </span>
          <p className="text-sm font-mono font-bold text-[#006c55] dark:text-emerald-400 mt-1.5 truncate">
            /{cfg.collectionName}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
            Exportação
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            className="mt-1.5 h-8 px-3 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download size={13} />
            <span>Baixar CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={cfg.searchPlaceholder}
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
          />
        </div>

        {statuses.length > 1 && (
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {['all', ...statuses].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`h-9 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === st
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {st === 'all' ? 'Todos' : st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Responsive Table (Desktop) + Operational Cards (Mobile) */}
      {filteredRows.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
          Nenhum registro encontrado em {cfg.plural}.
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
            {filteredRows.map((row) => {
              const statusLabel = cfg.getStatus(row);
              return (
                <div
                  key={row.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono text-slate-400 block">
                        #{row.id.slice(-8).toUpperCase()}
                      </span>
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                        {cfg.getTitle(row)}
                      </h4>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                      {statusLabel}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="truncate">{cfg.getOwner(row)}</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                      {cfg.getMetric(row)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setInspectRow(row)}
                      className="flex-1 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#006c55] inline-flex items-center justify-center gap-1"
                    >
                      <Eye size={12} /> Inspecionar
                    </button>
                    {cfg.canToggleStatus && (
                      <button
                        type="button"
                        disabled={busyId === row.id}
                        onClick={() => handleToggleStatus(row)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#006c55]"
                        title="Alternar status"
                      >
                        {statusLabel === 'Ativa' || statusLabel === 'Ativo' || statusLabel === 'Aberta' ? (
                          <XCircle size={13} />
                        ) : (
                          <CheckCircle2 size={13} />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => setDeleteTarget(row)}
                      className="h-8 px-2.5 rounded-lg border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      title="Remover"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Operational Table */}
          <div className="hidden lg:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Registro
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Responsável
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Categoria
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Métrica
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Status
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 text-right">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredRows.map((row) => {
                    const statusLabel = cfg.getStatus(row);
                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-4 py-3 max-w-[320px]">
                          <div className="text-[10px] font-mono text-slate-400">
                            #{row.id.slice(-8).toUpperCase()}
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {cfg.getTitle(row)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-[180px] truncate">
                          {cfg.getOwner(row)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10.5px] font-medium text-slate-600 dark:text-slate-300">
                            {cfg.getCategory(row)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {cfg.getMetric(row)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200">
                            {statusLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setInspectRow(row)}
                              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] inline-flex items-center justify-center transition-colors"
                              title="Inspecionar JSON completo"
                            >
                              <Eye size={13} />
                            </button>
                            {cfg.canToggleStatus && (
                              <button
                                type="button"
                                disabled={busyId === row.id}
                                onClick={() => handleToggleStatus(row)}
                                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] inline-flex items-center justify-center transition-colors"
                                title="Alternar status"
                              >
                                {statusLabel === 'Ativa' ||
                                statusLabel === 'Ativo' ||
                                statusLabel === 'Aberta' ? (
                                  <XCircle size={13} />
                                ) : (
                                  <CheckCircle2 size={13} />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === row.id}
                              onClick={() => setDeleteTarget(row)}
                              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-rose-400 hover:text-rose-600 inline-flex items-center justify-center transition-colors"
                              title="Remover registro"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Inspection Modal */}
      {inspectRow && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInspectRow(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono text-slate-400">
                  /{cfg.collectionName}/{inspectRow.id}
                </span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Inspeção de {cfg.singular}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 max-h-[65vh] overflow-auto bg-slate-50 dark:bg-slate-950">
              <pre className="text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-all">
                {JSON.stringify(inspectRow, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Confirmar exclusão de {cfg.singular}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Esta ação remove permanentemente o documento{' '}
                  <span className="font-mono text-slate-700 dark:text-slate-200">
                    {deleteTarget.id}
                  </span>{' '}
                  do Firestore.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={handleConfirmDelete}
                className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Excluir Permanentemente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PlatformModuleAdmin;
