import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Trash2,
  UserX,
  UserCheck,
  BadgeCheck,
  Search,
  Loader2,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { AdminService } from '../../modules/admin/admin.service';

interface ReportItem {
  id: string;
  targetCollection?: string;
  targetId?: string;
  targetUserId?: string;
  reason?: string;
  details?: string;
  reporterId?: string;
  status?: 'pending' | 'resolved' | 'dismissed';
  createdAt?: number;
}

const ModerationAdmin: React.FC = () => {
  const { user } = useAuth();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'resolved' | 'dismissed'>('pending');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Direct Moderation Lookup (Meta-style action by exact target ID)
  const [directCollection, setDirectCollection] = useState<
    'users' | 'posts' | 'disciplines' | 'events' | 'researches' | 'badges'
  >('users');
  const [directId, setDirectId] = useState('');
  const [directTarget, setDirectTarget] = useState<any | null>(null);
  const [directLoading, setDirectLoading] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const q = query(
        collection(db, 'reports'),
        where('status', '==', statusFilter),
        orderBy('createdAt', 'desc'),
        limit(30)
      );
      const snap = await getDocs(q);
      setReports(snap.docs.map((d) => ({ id: d.id, ...d.data() } as ReportItem)));
    } catch {
      // Fallback caso índice composto ainda não exista ou coleção vazia
      try {
        const snap = await getDocs(query(collection(db, 'reports'), limit(30)));
        const all = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ReportItem));
        setReports(all.filter((r) => (r.status || 'pending') === statusFilter));
      } catch {
        setReports([]);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleResolveReport = async (
    report: ReportItem,
    decision: 'dismissed' | 'resolved',
    removeTarget = false
  ) => {
    setBusyId(report.id);
    try {
      if (removeTarget && report.targetCollection && report.targetId) {
        await deleteDoc(doc(db, report.targetCollection, report.targetId));
      }
      await updateDoc(doc(db, 'reports', report.id), {
        status: decision,
        reviewedAt: Date.now(),
        reviewedBy: user?.email || user?.uid || 'admin',
      });
      await AdminService.logAction({
        action: removeTarget ? 'MODERATION_REMOVE_CONTENT' : `MODERATION_${decision.toUpperCase()}`,
        targetCollection: report.targetCollection || 'reports',
        targetId: report.targetId || report.id,
        summary: removeTarget
          ? `Conteúdo removido e denúncia #${report.id.slice(-6)} resolvida`
          : `Denúncia #${report.id.slice(-6)} marcada como ${decision}`,
        adminUid: user?.uid,
        adminEmail: user?.email || undefined,
      });
      toast.success(removeTarget ? 'Conteúdo removido e denúncia resolvida.' : 'Denúncia atualizada.');
      setReports((prev) => prev.filter((r) => r.id !== report.id));
    } catch (error) {
      console.error(error);
      toast.error('Erro ao processar ação de moderação.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDirectLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = directId.trim();
    if (!id) return;
    setDirectLoading(true);
    setDirectTarget(null);
    try {
      const snap = await getDoc(doc(db, directCollection, id));
      if (!snap.exists()) {
        toast.info('Documento não encontrado nessa coleção.');
      } else {
        setDirectTarget({ id: snap.id, ...snap.data() });
      }
    } catch {
      toast.error('Falha ao consultar documento.');
    } finally {
      setDirectLoading(false);
    }
  };

  const handleToggleUserFlag = async (field: 'suspended' | 'verified') => {
    if (!directTarget || directCollection !== 'users') return;
    const nextVal = !Boolean(directTarget[field]);
    setDirectLoading(true);
    try {
      await updateDoc(doc(db, 'users', directTarget.id), { [field]: nextVal });
      await AdminService.logAction({
        action: field === 'suspended' ? (nextVal ? 'SUSPEND_USER' : 'REACTIVATE_USER') : (nextVal ? 'VERIFY_USER' : 'UNVERIFY_USER'),
        targetCollection: 'users',
        targetId: directTarget.id,
        summary: `Campo ${field} alterado para ${nextVal} na conta ${directTarget.email || directTarget.id}`,
        adminUid: user?.uid,
        adminEmail: user?.email || undefined,
      });
      setDirectTarget((prev: any) => ({ ...prev, [field]: nextVal }));
      toast.success(
        field === 'suspended'
          ? nextVal
            ? 'Conta suspensa com sucesso.'
            : 'Conta reativada.'
          : nextVal
            ? 'Selo de verificação concedido.'
            : 'Selo de verificação removido.'
      );
    } catch {
      toast.error('Não foi possível atualizar a conta.');
    } finally {
      setDirectLoading(false);
    }
  };

  const handleDeleteDirectTarget = async () => {
    if (!directTarget) return;
    setDirectLoading(true);
    try {
      if (directCollection === 'users') {
        const impact = await AdminService.analyzeUserDeletionImpact(directTarget);
        if (impact.printerStations > 0) {
          toast.error(
            `Exclusão bloqueada: conta vinculada à gráfica ${(impact.linkedStationNames || []).join(', ')}. Use a aba Contas & Usuários após desvincular.`
          );
          setDirectLoading(false);
          return;
        }
        const expected = `EXCLUIR ${directTarget.email || directTarget.id}`;
        const typed = window.prompt(`Exclusão de conta (${impact.posts} posts, ${impact.disciplines} disciplinas). Digite exatamente:\n${expected}`);
        if (typed?.trim() !== expected) {
          toast.info('Exclusão cancelada: frase de confirmação incorreta.');
          setDirectLoading(false);
          return;
        }
      }
      await deleteDoc(doc(db, directCollection, directTarget.id));
      await AdminService.logAction({
        action: 'DIRECT_DELETE_CONTENT',
        targetCollection: directCollection,
        targetId: directTarget.id,
        summary: `Remoção direta em /${directCollection}/${directTarget.id}`,
        adminUid: user?.uid,
        adminEmail: user?.email || undefined,
      });
      toast.success(`Documento removido de /${directCollection}.`);
      setDirectTarget(null);
      setDirectId('');
    } catch {
      toast.error('Não foi possível remover o documento.');
    } finally {
      setDirectLoading(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Direct Enforcement Tool (O(1) lookup & action) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
            Ação Direta · Trust & Safety
          </span>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Moderação Direta por ID (sem varredura de lista)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Suspenda ou verifique contas, ou remova conteúdos infratores diretamente pelo ID exato do documento.
          </p>
        </div>

        <form onSubmit={handleDirectLookup} className="flex flex-col sm:flex-row gap-2">
          <select
            value={directCollection}
            onChange={(e) => {
              setDirectCollection(e.target.value as any);
              setDirectTarget(null);
            }}
            className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="users">Usuário (/users)</option>
            <option value="posts">Post (/posts)</option>
            <option value="disciplines">Disciplina (/disciplines)</option>
            <option value="events">Evento (/events)</option>
            <option value="researches">Pesquisa (/researches)</option>
            <option value="badges">Emblema (/badges)</option>
          </select>

          <div className="relative flex-1 min-w-0">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={directId}
              onChange={(e) => setDirectId(e.target.value)}
              placeholder="Cole o ID exato do documento..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
          </div>

          <button
            type="submit"
            disabled={directLoading}
            className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            {directLoading ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            <span>Carregar Alvo</span>
          </button>
        </form>

        {directTarget && (
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-mono text-slate-400">
                  /{directCollection}/{directTarget.id}
                </span>
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {directTarget.fullName ||
                    directTarget.name ||
                    directTarget.title ||
                    (directTarget.content || '').slice(0, 80) ||
                    directTarget.id}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {directCollection === 'users' && (
                  <>
                    <button
                      type="button"
                      disabled={directLoading}
                      onClick={() => handleToggleUserFlag('verified')}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#006c55] inline-flex items-center gap-1"
                    >
                      <BadgeCheck size={13} className="text-[#006c55] dark:text-emerald-400" />
                      {directTarget.verified ? 'Remover Selo' : 'Verificar Conta'}
                    </button>
                    <button
                      type="button"
                      disabled={directLoading}
                      onClick={() => handleToggleUserFlag('suspended')}
                      className="h-8 px-2.5 rounded-lg border border-amber-300 dark:border-amber-500/40 text-[11px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1"
                    >
                      {directTarget.suspended ? <UserCheck size={13} /> : <UserX size={13} />}
                      {directTarget.suspended ? 'Reativar' : 'Suspender'}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={directLoading}
                  onClick={handleDeleteDirectTarget}
                  className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Trash2 size={12} />
                  Excluir
                </button>
              </div>
            </div>
            <pre className="text-[10.5px] font-mono text-slate-600 dark:text-slate-400 max-h-40 overflow-auto whitespace-pre-wrap break-all">
              {JSON.stringify(directTarget, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Reports Queue */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert size={15} className="text-[#006c55] dark:text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
              Fila de Denúncias (/reports)
            </h3>
          </div>

          <div className="flex items-center gap-1.5">
            {(['pending', 'resolved', 'dismissed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`h-8 px-3 rounded-lg text-[11px] font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {st === 'pending' ? 'Pendentes' : st === 'resolved' ? 'Resolvidas' : 'Dispensadas'}
              </button>
            ))}
            <button
              type="button"
              onClick={loadReports}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-[#006c55]"
              title="Recarregar fila"
            >
              <RefreshCw size={13} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-400">
            <Loader2 size={22} className="animate-spin text-[#006c55]" />
          </div>
        ) : reports.length === 0 ? (
          <div className="p-10 text-center">
            <CheckCircle2 size={26} className="mx-auto text-[#006c55] dark:text-emerald-400 mb-2" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Fila limpa — nenhuma denúncia em "{statusFilter}".
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Apenas itens sinalizados pela comunidade aparecem aqui para revisão humana.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                      <AlertTriangle size={10} />
                      {rep.reason || 'Denúncia'}
                    </span>
                    <span className="text-[10.5px] font-mono text-slate-400">
                      /{rep.targetCollection || 'item'}/{rep.targetId || rep.id}
                    </span>
                  </div>
                  {rep.details && (
                    <p className="text-xs text-slate-700 dark:text-slate-300">{rep.details}</p>
                  )}
                </div>

                {statusFilter === 'pending' && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => handleResolveReport(rep, 'dismissed', false)}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                    >
                      <XCircle size={13} /> Dispensar
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => handleResolveReport(rep, 'resolved', true)}
                      className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 size={13} /> Remover Alvo
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ModerationAdmin;
