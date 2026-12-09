import React, { useState, useEffect } from 'react';
import {
  Bell,
  Send,
  Trash2,
  Loader2,
  Users,
  User,
  RefreshCw,
} from 'lucide-react';
import {
  collection,
  query,
  getDocs,
  deleteDoc,
  doc,
  limit,
  where,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { AdminService } from '../../modules/admin/admin.service';
import { NotificationService } from '../../modules/notification/notification.service';

const NotificationsAdmin: React.FC = () => {
  const { user } = useAuth();
  const [totalCount, setTotalCount] = useState(0);
  const [recent, setRecent] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  // Dispatch Form
  const [targetMode, setTargetMode] = useState<'single' | 'role'>('single');
  const [targetUid, setTargetUid] = useState('');
  const [targetRole, setTargetRole] = useState<'all' | 'Estudante' | 'Professor' | 'Admin'>('all');
  const [notifType, setNotifType] = useState<'academic' | 'reminder' | 'badge' | 'connection'>('academic');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [count, snap] = await Promise.all([
        AdminService.getCount('notifications'),
        getDocs(query(collection(db, 'notifications'), limit(25))),
      ]);
      setTotalCount(count);
      setRecent(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch {
      setRecent([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !desc.trim()) {
      toast.error('Informe título e mensagem da notificação.');
      return;
    }

    setSending(true);
    try {
      if (targetMode === 'single') {
        if (!targetUid.trim()) {
          toast.error('Informe o UID do usuário destinatário.');
          setSending(false);
          return;
        }
        await NotificationService.createNotification({
          userId: targetUid.trim(),
          type: notifType,
          title: title.trim(),
          desc: desc.trim(),
        });
        await AdminService.logAction({
          action: 'SEND_NOTIFICATION_SINGLE',
          targetCollection: 'notifications',
          targetId: targetUid.trim(),
          summary: `Notificação "${title.trim()}" enviada para UID ${targetUid.trim()}`,
          adminUid: user?.uid,
          adminEmail: user?.email || undefined,
        });
        toast.success('Notificação enviada ao usuário!');
      } else {
        const usersQ =
          targetRole === 'all'
            ? query(collection(db, 'users'), limit(100))
            : query(collection(db, 'users'), where('role', '==', targetRole), limit(100));
        const usersSnap = await getDocs(usersQ);
        await Promise.all(
          usersSnap.docs.map((uDoc) =>
            NotificationService.createNotification({
              userId: uDoc.id,
              type: notifType,
              title: title.trim(),
              desc: desc.trim(),
            })
          )
        );
        await AdminService.logAction({
          action: 'SEND_NOTIFICATION_BROADCAST',
          targetCollection: 'notifications',
          targetId: targetRole,
          summary: `Notificação "${title.trim()}" disparada para ${usersSnap.size} usuário(s) (${targetRole})`,
          adminUid: user?.uid,
          adminEmail: user?.email || undefined,
        });
        toast.success(`Notificação disparada para ${usersSnap.size} usuário(s)!`);
      }

      setTitle('');
      setDesc('');
      setTargetUid('');
      loadData();
    } catch (error) {
      console.error(error);
      toast.error('Falha ao disparar notificação.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', id));
      setRecent((prev) => prev.filter((n) => n.id !== id));
      setTotalCount((c) => Math.max(0, c - 1));
      toast.success('Notificação removida.');
    } catch {
      toast.error('Não foi possível remover a notificação.');
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* KPI + Dispatch Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleDispatch}
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                Disparo Oficial
              </span>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Enviar Notificação na Plataforma
              </h3>
            </div>
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setTargetMode('single')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                  targetMode === 'single'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                <User size={12} /> Individual
              </button>
              <button
                type="button"
                onClick={() => setTargetMode('role')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                  targetMode === 'role'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                <Users size={12} /> Por Grupo
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {targetMode === 'single' ? (
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  UID do Usuário Destinatário *
                </label>
                <input
                  type="text"
                  value={targetUid}
                  onChange={(e) => setTargetUid(e.target.value)}
                  placeholder="Cole o UID do usuário..."
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            ) : (
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  Público-alvo (lote de até 100)
                </label>
                <select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value as any)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <option value="all">Todos os usuários</option>
                  <option value="Estudante">Estudantes</option>
                  <option value="Professor">Professores</option>
                  <option value="Admin">Administradores</option>
                </select>
              </div>
            )}

            <div>
              <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                Categoria da Notificação
              </label>
              <select
                value={notifType}
                onChange={(e) => setNotifType(e.target.value as any)}
                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="academic">Aviso Acadêmico</option>
                <option value="reminder">Lembrete</option>
                <option value="badge">Conquista / Emblema</option>
                <option value="connection">Conexão</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Título *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Atualização importante do semestre"
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Mensagem *
            </label>
            <textarea
              rows={3}
              required
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Escreva o comunicado que aparecerá na aba de Notificações..."
              className="w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sending}
              className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              <span>Disparar Notificação</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                Telemetria de Notificações
              </span>
              <button
                type="button"
                onClick={loadData}
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-[#006c55]"
              >
                <RefreshCw size={13} />
              </button>
            </div>
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">
                Total em /notifications
              </span>
              <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {totalCount.toLocaleString('pt-BR')}
              </p>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Todas as notificações disparadas aqui aparecem em tempo real na nova página de Notificações do usuário e ficam registradas em <span className="font-mono">/adminAuditLogs</span>.
            </p>
          </div>
        </div>
      </div>

      {/* Recent Sample */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Bell size={14} className="text-[#006c55] dark:text-emerald-400" />
          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
            Amostra Recente ({recent.length})
          </h3>
        </div>
        {loading ? (
          <div className="p-8 flex justify-center">
            <Loader2 size={20} className="animate-spin text-[#006c55]" />
          </div>
        ) : recent.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Nenhuma notificação encontrada.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recent.map((n) => (
              <div key={n.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 uppercase">
                      {n.type || 'info'}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {n.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {n.desc} · UID: <span className="font-mono">{n.userId}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(n.id)}
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-400 flex items-center justify-center shrink-0"
                  title="Excluir notificação"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default NotificationsAdmin;
