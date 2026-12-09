import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  Database,
  ChevronDown,
} from 'lucide-react';
import {
  collection,
  query,
  doc,
  getDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  limit,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { AdminService } from '../../modules/admin/admin.service';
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

const PAGE_SIZE = 20;

const MODULE_CONFIGS: Record<PlatformModuleKey, ModuleConfig> = {
  posts: {
    collectionName: 'posts',
    singular: 'Publicação',
    plural: 'Publicações do Feed',
    searchPlaceholder: 'Filtrar amostra carregada por texto, autor ou ID...',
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
    searchPlaceholder: 'Filtrar amostra carregada por nome, código ou professor...',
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
    searchPlaceholder: 'Filtrar amostra carregada por título, local ou categoria...',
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
    searchPlaceholder: 'Filtrar amostra carregada por título, autor ou área...',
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
    searchPlaceholder: 'Filtrar amostra carregada por nome, raridade ou criador...',
    icon: <Award size={15} />,
    getTitle: (r) => r.name || r.title || 'Emblema sem nome',
    getOwner: (r) => r.creatorName || r.creatorId || 'Sistema',
    getCategory: (r) => r.rarity || r.category || 'Comum',
    getMetric: (r) => `${r.holdersCount || r.price || 0} ref.`,
    getStatus: () => 'Publicado',
  },
};

const PlatformModuleAdmin: React.FC<PlatformModuleAdminProps> = ({ moduleKey }) => {
  const { user } = useAuth();
  const cfg = MODULE_CONFIGS[moduleKey];

  const [totalServerCount, setTotalServerCount] = useState<number>(0);
  const [loadingCount, setLoadingCount] = useState(true);

  // Lookup direto O(1) por ID exato
  const [directId, setDirectId] = useState('');
  const [directLoading, setDirectLoading] = useState(false);

  // Paginação sob demanda por cursor (nunca carrega coleção inteira no mount)
  const [rows, setRows] = useState<any[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingPage, setLoadingPage] = useState(false);
  const [hasLoadedSample, setHasLoadedSample] = useState(false);

  const [search, setSearch] = useState('');
  const [inspectRow, setInspectRow] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setLoadingCount(true);
    setRows([]);
    setLastDoc(null);
    setHasMore(false);
    setHasLoadedSample(false);
    setSearch('');
    setDirectId('');
    setInspectRow(null);
    setDeleteTarget(null);

    AdminService.getCount(cfg.collectionName)
      .then(setTotalServerCount)
      .finally(() => setLoadingCount(false));
  }, [cfg.collectionName]);

  const loadPage = useCallback(
    async (reset = false) => {
      setLoadingPage(true);
      try {
        const q =
          !reset && lastDoc
            ? query(collection(db, cfg.collectionName), startAfter(lastDoc), limit(PAGE_SIZE))
            : query(collection(db, cfg.collectionName), limit(PAGE_SIZE));

        const snap = await getDocs(q);
        const batch = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setRows((prev) => (reset ? batch : [...prev, ...batch]));
        setLastDoc(snap.docs[snap.docs.length - 1] || null);
        setHasMore(snap.docs.length === PAGE_SIZE);
        setHasLoadedSample(true);
      } catch (error) {
        console.error(`Erro ao paginar ${cfg.collectionName}:`, error);
        toast.error('Falha ao carregar lote de registros.');
      } finally {
        setLoadingPage(false);
      }
    },
    [cfg.collectionName, lastDoc]
  );

  const handleDirectLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = directId.trim();
    if (!id) return;
    setDirectLoading(true);
    try {
      const snap = await getDoc(doc(db, cfg.collectionName, id));
      if (!snap.exists()) {
        toast.info(`Nenhum registro com ID "${id}" em /${cfg.collectionName}.`);
      } else {
        const record = { id: snap.id, ...snap.data() };
        setInspectRow(record);
        setRows((prev) => (prev.some((r) => r.id === record.id) ? prev : [record, ...prev]));
        setHasLoadedSample(true);
      }
    } catch {
      toast.error('Erro na consulta direta por ID.');
    } finally {
      setDirectLoading(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const blob = [
        r.id,
        cfg.getTitle(r),
        cfg.getOwner(r),
        cfg.getCategory(r),
        r.description,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return blob.includes(q);
    });
  }, [rows, search, cfg]);

  const handleToggleStatus = async (row: any) => {
    if (!cfg.canToggleStatus || !cfg.getNextStatus) return;
    setBusyId(row.id);
    try {
      const patch = cfg.getNextStatus(row);
      await updateDoc(doc(db, cfg.collectionName, row.id), patch);
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, ...patch } : r)));
      await AdminService.logAction({
        action: 'UPDATE_MODULE_STATUS',
        targetCollection: cfg.collectionName,
        targetId: row.id,
        summary: `Status alterado em /${cfg.collectionName}/${row.id}`,
        adminUid: user?.uid,
        adminEmail: user?.email || undefined,
      });
      toast.success(`${cfg.singular} atualizado(a).`);
    } catch {
      toast.error('Não foi possível atualizar o status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteDoc(doc(db, cfg.collectionName, deleteTarget.id));
      setRows((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      setTotalServerCount((c) => Math.max(0, c - 1));
      await AdminService.logAction({
        action: 'DELETE_MODULE_RECORD',
        targetCollection: cfg.collectionName,
        targetId: deleteTarget.id,
        summary: `Registro excluído em /${cfg.collectionName}/${deleteTarget.id}`,
        adminUid: user?.uid,
        adminEmail: user?.email || undefined,
      });
      toast.success(`${cfg.singular} removido(a) permanentemente.`);
      setDeleteTarget(null);
      if (inspectRow?.id === deleteTarget.id) setInspectRow(null);
    } catch {
      toast.error('Erro ao excluir registro.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    if (filteredRows.length === 0) {
      toast.info('Carregue um lote ou consulte um registro antes de exportar.');
      return;
    }
    downloadCsv(
      `thoth_${cfg.collectionName}_amostra_${new Date().toISOString().slice(0, 10)}.csv`,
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
    toast.success(`${filteredRows.length} registros exportados.`);
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Server-side Aggregate Strip (O(1) — scales to millions) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
              Total no Servidor
            </span>
            {cfg.icon}
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {loadingCount ? '...' : totalServerCount.toLocaleString('pt-BR')}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 block mb-1.5">
            Carregados na Sessão
          </span>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {rows.length}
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
            <span>CSV Amostra</span>
          </button>
        </div>
      </div>

      {/* Direct O(1) Lookup by ID (Primary workflow at large scale) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
              Consulta Direta por ID · O(1)
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Em escala de milhares de registros, consulte diretamente pelo ID do documento sem baixar a coleção inteira.
            </p>
          </div>
          {!hasLoadedSample && (
            <button
              type="button"
              disabled={loadingPage}
              onClick={() => loadPage(true)}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0"
            >
              {loadingPage ? <Loader2 size={12} className="animate-spin" /> : <Database size={12} />}
              <span>Carregar Amostra ({PAGE_SIZE})</span>
            </button>
          )}
        </div>

        <form onSubmit={handleDirectLookup} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={directId}
              onChange={(e) => setDirectId(e.target.value)}
              placeholder={`Cole o ID exato de /${cfg.collectionName}...`}
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
          </div>
          <button
            type="submit"
            disabled={directLoading}
            className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            {directLoading ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            <span>Localizar ID</span>
          </button>
        </form>
      </div>

      {/* Opt-in Cursor-Paginated Explorer */}
      {hasLoadedSample && (
        <div className="space-y-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
            <div className="relative flex-1 min-w-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={cfg.searchPlaceholder}
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>
            <span className="text-[11px] font-medium text-slate-500 shrink-0 px-1">
              Mostrando {filteredRows.length} de {totalServerCount.toLocaleString('pt-BR')}
            </span>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Registro
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 hidden md:table-cell">
                      Responsável
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 hidden sm:table-cell">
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
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRows.map((row) => {
                    const statusLabel = cfg.getStatus(row);
                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-4 py-3 max-w-[280px]">
                          <div className="text-[10px] font-mono text-slate-400">
                            #{row.id.slice(-8).toUpperCase()}
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {cfg.getTitle(row)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 hidden md:table-cell max-w-[160px] truncate">
                          {cfg.getOwner(row)}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200 hidden sm:table-cell whitespace-nowrap">
                          {cfg.getMetric(row)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200">
                            {statusLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setInspectRow(row)}
                              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] inline-flex items-center justify-center"
                              title="Inspecionar JSON"
                            >
                              <Eye size={13} />
                            </button>
                            {cfg.canToggleStatus && (
                              <button
                                type="button"
                                disabled={busyId === row.id}
                                onClick={() => handleToggleStatus(row)}
                                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] inline-flex items-center justify-center"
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
                              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-rose-400 hover:text-rose-600 inline-flex items-center justify-center"
                              title="Excluir registro"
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

            {hasMore && (
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-center">
                <button
                  type="button"
                  disabled={loadingPage}
                  onClick={() => loadPage(false)}
                  className="h-8 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  {loadingPage ? <Loader2 size={12} className="animate-spin" /> : <ChevronDown size={13} />}
                  <span>Carregar próximos {PAGE_SIZE}</span>
                </button>
              </div>
            )}
          </div>
        </div>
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
                  Remove permanentemente{' '}
                  <span className="font-mono text-slate-700 dark:text-slate-200">
                    /{cfg.collectionName}/{deleteTarget.id}
                  </span>{' '}
                  e grava registro na auditoria administrativa.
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
