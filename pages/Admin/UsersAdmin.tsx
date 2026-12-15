import React, { useState, useEffect, useMemo } from 'react';
import {
    Users,
    Search,
    Filter,
    MoreVertical,
    Edit2,
    Trash2,
    Shield,
    Activity,
    AlertTriangle,
    X,
    Save,
    Check,
    Download,
    BadgeCheck,
    UserX,
    UserCheck,
    Loader2
} from 'lucide-react';
import { collection, query, onSnapshot, doc, updateDoc, orderBy, limit } from 'firebase/firestore';
import { auth, db } from '../../firebase';
import { UserService } from '../../modules/user/user.service';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';
import { AdminService } from '../../modules/admin/admin.service';
import {
    filterAdminUsers,
    normalizeUserRole,
    downloadCsv,
    evaluateDeletionRisk,
    buildDeleteConfirmationPhrase,
    isDeletePhraseValid,
    UserDeletionImpact
} from '../../modules/admin/admin.utils';
import { toast } from 'sonner';

interface User {
    id: string; // Document ID (uid)
    uid: string;
    fullName?: string;
    name?: string;
    email: string;
    role?: string;
    photoURL?: string;
    createdAt?: any;
    [key: string]: any;
}

const UsersAdmin: React.FC = () => {
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [roleFilter, setRoleFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended' | 'deleted'>('all');

    // Diagnostic
    const [diagnosticMode, setDiagnosticMode] = useState(false);

    // Edit Modal
    const [editingUser, setEditingUser] = useState<User | null>(null);
    const [editForm, setEditForm] = useState<Partial<User>>({});
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);

    // Delete Modal (High-Security Impact + Phrase Confirmation)
    const [userToDelete, setUserToDelete] = useState<User | null>(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [deletionImpact, setDeletionImpact] = useState<UserDeletionImpact | null>(null);
    const [analyzingImpact, setAnalyzingImpact] = useState(false);
    const [deletePhraseInput, setDeletePhraseInput] = useState('');
    const [deleteReason, setDeleteReason] = useState('');
    const [acknowledgeCritical, setAcknowledgeCritical] = useState(false);
    const [deletingUser, setDeletingUser] = useState(false);

    useEffect(() => {
        // Usa limit(200) sem orderBy('createdAt') para incluir também contas legadas/excluídas sem createdAt
        const q = query(collection(db, 'users'), limit(200));
        const unsub = onSnapshot(q, (snapshot) => {
            const fetchedUsers = snapshot.docs.map(docSnap => {
                const data = docSnap.data() as any;
                const hasIdentity = Boolean(data?.email || data?.fullName || data?.name || data?.username || data?.createdAt);
                const isGhost = !hasIdentity && data?.deleted !== true;
                return {
                    id: docSnap.id,
                    ...data,
                    ...(isGhost
                        ? {
                            deleted: true,
                            status: 'deleted',
                            fullName: 'Usuário Excluído (Legado)',
                            name: 'Usuário Excluído (Legado)',
                            deletedReason: data?.deletedReason || 'Conta excluída antes do registro de justificativa.',
                        }
                        : {}),
                };
            }) as User[];

            fetchedUsers.sort((a, b) => {
                const aMs = a.createdAt?.toMillis ? a.createdAt.toMillis() : (Number(a.deletedAt) || 0);
                const bMs = b.createdAt?.toMillis ? b.createdAt.toMillis() : (Number(b.deletedAt) || 0);
                return bMs - aMs;
            });

            setUsers(fetchedUsers);
            setLoading(false);
        });

        return () => unsub();
    }, []);

    const filteredUsers = useMemo(() => {
        const base = filterAdminUsers(users, searchTerm, roleFilter) as User[];
        if (statusFilter === 'all') return base;
        return base.filter((u) => {
            const isDel = u.deleted === true || u.status === 'deleted';
            const isSusp = !isDel && u.suspended === true;
            if (statusFilter === 'deleted') return isDel;
            if (statusFilter === 'suspended') return isSusp;
            return !isDel && !isSusp;
        });
    }, [users, searchTerm, roleFilter, statusFilter]);

    const handleRestoreDeletedUser = async (target: User) => {
        try {
            const restoredName = target.originalName || target.fullName || target.name || 'Usuário';
            await updateDoc(doc(db, 'users', target.id), {
                status: 'active',
                deleted: false,
                suspended: false,
                deletedReason: '',
                restoredAt: Date.now(),
                restoredBy: auth.currentUser?.uid || 'admin',
                ...(target.originalName ? { fullName: restoredName, name: restoredName } : {}),
            });
            await AdminService.logAction({
                action: 'RESTORE_USER_ACCOUNT',
                targetCollection: 'users',
                targetId: target.id,
                summary: `Conta excluída ${target.email || target.id} restaurada pelo admin.`,
            });
            toast.success('Conta restaurada com todos os dados originais intactos!');
        } catch (error) {
            console.error(error);
            toast.error('Erro ao restaurar conta.');
        }
    };

    const handleEditUser = (user: User) => {
        setEditingUser(user);
        setEditForm({
            fullName: user.fullName || user.name,
            role: user.role || 'Estudante',
            bio: user.bio,
            university: user.university
        });
        setIsEditModalOpen(true);
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;

        try {
            await UserService.updateProfile(editingUser.id, editForm as any);
            toast.success("Usuário atualizado com sucesso!");
            setIsEditModalOpen(false);
            setEditingUser(null);
        } catch (error) {
            console.error(error);
            toast.error("Erro ao atualizar usuário.");
        }
    };

    const handleToggleUserFlag = async (target: User, field: 'verified' | 'suspended') => {
        const nextVal = !Boolean(target[field]);
        try {
            await updateDoc(doc(db, 'users', target.id), { [field]: nextVal });
            await AdminService.logAction({
                action: field === 'verified' ? (nextVal ? 'VERIFY_USER' : 'UNVERIFY_USER') : (nextVal ? 'SUSPEND_USER' : 'REACTIVATE_USER'),
                targetCollection: 'users',
                targetId: target.id,
                summary: `${field}=${nextVal} para ${target.email || target.id}`,
            });
            toast.success(
                field === 'verified'
                    ? (nextVal ? 'Selo de verificação concedido!' : 'Selo de verificação removido.')
                    : (nextVal ? 'Conta suspensa.' : 'Conta reativada.')
            );
        } catch (error) {
            console.error(error);
            toast.error('Erro ao atualizar status da conta.');
        }
    };

    const openDeleteModal = async (target: User) => {
        setUserToDelete(target);
        setDeletionImpact(null);
        setDeletePhraseInput('');
        setDeleteReason('');
        setAcknowledgeCritical(false);
        setIsDeleteModalOpen(true);
        setAnalyzingImpact(true);
        try {
            const impact = await AdminService.analyzeUserDeletionImpact(target);
            setDeletionImpact(impact);
        } catch (error) {
            console.error('Erro ao analisar impacto da exclusão:', error);
        } finally {
            setAnalyzingImpact(false);
        }
    };

    const handleDeleteUser = async () => {
        if (!userToDelete) return;
        const expectedPhrase = buildDeleteConfirmationPhrase(userToDelete);
        if (!isDeletePhraseValid(deletePhraseInput, expectedPhrase)) {
            toast.error('Digite a frase de confirmação exatamente como solicitado.');
            return;
        }
        const trimmedReason = deleteReason.trim();
        if (trimmedReason.length < 8) {
            toast.error('Informe uma justificativa clara (mínimo 8 caracteres) para a exclusão.');
            return;
        }
        const risk = deletionImpact ? evaluateDeletionRisk(deletionImpact) : null;
        if (deletionImpact && deletionImpact.printerStations > 0) {
            toast.error('Exclusão bloqueada: transfira ou remova a gráfica parceira vinculada antes de excluir esta conta.');
            return;
        }
        if (risk?.level === 'critical' && !acknowledgeCritical) {
            toast.error('Confirme que está ciente dos vínculos críticos antes de excluir.');
            return;
        }

        setDeletingUser(true);
        try {
            // Exclusão reversível por status: preserva 100% dos dados originais do usuário no banco
            // para permitir reabilitação intacta pelo CRM, enquanto bloqueia login e exibe como "Excluído" no app.
            await updateDoc(doc(db, 'users', userToDelete.id), {
                status: 'deleted',
                deleted: true,
                deletedAt: Date.now(),
                deletedReason: trimmedReason,
                deletedBy: auth.currentUser?.uid || 'admin',
                suspended: true,
            });
            await AdminService.logAction({
                action: 'DELETE_USER_ACCOUNT',
                targetCollection: 'users',
                targetId: userToDelete.id,
                summary: `Conta ${userToDelete.email || userToDelete.id} marcada como excluída (Risco: ${risk?.level || 'desconhecido'}, Vínculos: ${risk?.totalLinked || 0}) | Justificativa: ${trimmedReason}`,
            });
            toast.success("Conta marcada com status Excluído (dados preservados para eventual restauração).");
            setIsDeleteModalOpen(false);
            setUserToDelete(null);
        } catch (error) {
            console.error(error);
            toast.error("Erro ao excluir usuário.");
        } finally {
            setDeletingUser(false);
        }
    };

    // Stats (normalizado case-insensitive)
    const stats = useMemo(() => ({
        total: users.length,
        admins: users.filter(u => normalizeUserRole(u.role) === 'Admin' && !u.deleted).length,
        professors: users.filter(u => normalizeUserRole(u.role) === 'Professor' && !u.deleted).length,
        students: users.filter(u => normalizeUserRole(u.role) === 'Estudante' && !u.deleted).length,
        deleted: users.filter(u => u.deleted === true || u.status === 'deleted').length,
    }), [users]);

    const handleExportUsersCsv = () => {
        downloadCsv(
            `thoth_usuarios_${new Date().toISOString().slice(0, 10)}.csv`,
            ['UID', 'Nome', 'Email', 'Função', 'Universidade', 'Curso'],
            filteredUsers.map(u => [
                u.id,
                u.fullName || u.name || '',
                u.email || '',
                normalizeUserRole(u.role),
                u.university || '',
                u.course || ''
            ])
        );
        toast.success(`${filteredUsers.length} usuários exportados para CSV.`);
    };

    return (
        <div className="space-y-4 pb-10">
            {/* Header Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-1.5 text-slate-500 dark:text-slate-400">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Base Total</span>
                        <Users size={15} />
                    </div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">{stats.total}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-1.5 text-slate-500 dark:text-slate-400">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Admins</span>
                        <Shield size={15} className="text-[#006c55] dark:text-emerald-400" />
                    </div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">{stats.admins}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-1.5 text-slate-500 dark:text-slate-400">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Professores</span>
                        <Users size={15} />
                    </div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">{stats.professors}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-1.5 text-slate-500 dark:text-slate-400">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Estudantes</span>
                        <Users size={15} />
                    </div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">{stats.students}</div>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between p-3 rounded-xl">
                <div className="relative flex-1 min-w-0 group">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#006c55] transition-colors" size={15} />
                    <input
                        type="text"
                        placeholder="Buscar por nome, email, universidade ou UID..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full h-9 pl-9 pr-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#006c55] transition-all placeholder:text-slate-400"
                    />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        onClick={() => setDiagnosticMode(!diagnosticMode)}
                        className={`h-9 px-3 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 shrink-0 border ${diagnosticMode ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white' : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'}`}
                    >
                        <AlertTriangle size={13} />
                        JSON
                    </button>
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as any)}
                        className="h-9 px-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#006c55] transition-all shrink-0"
                    >
                        <option value="all">Todos os Status ({stats.total})</option>
                        <option value="active">Ativos</option>
                        <option value="suspended">Suspensos</option>
                        <option value="deleted">Excluídos ({stats.deleted})</option>
                    </select>
                    <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className="h-9 px-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#006c55] transition-all shrink-0"
                    >
                        <option value="all">Todas as Funções</option>
                        <option value="Admin">Admin</option>
                        <option value="Moderador">Moderador</option>
                        <option value="Professor">Professor</option>
                        <option value="Estudante">Estudante</option>
                    </select>
                    <button
                        type="button"
                        onClick={handleExportUsersCsv}
                        className="h-9 px-3 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                        <Download size={13} />
                        <span>CSV</span>
                    </button>
                </div>
            </div>

            {/* Diagnostic Panel */}
            {diagnosticMode && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Activity size={15} className="text-[#006c55] dark:text-emerald-400" />
                            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
                                Snapshot JSON (Amostra de Usuários)
                            </h3>
                        </div>
                        <span className="text-[10.5px] font-mono text-slate-400">{users.length} registros</span>
                    </div>
                    <div className="overflow-x-auto bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                        <code className="text-[11px] text-slate-700 dark:text-slate-300 block whitespace-pre overflow-auto max-h-60 font-mono">
                            {JSON.stringify(users.slice(0, 3), null, 2)}
                            {users.length > 3 && `\n\n... +${users.length - 3} registros indexados ...`}
                        </code>
                    </div>
                </div>
            )}

            {/* Users Display */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {/* Desktop View */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                                <th className="px-4 py-3 text-[10px] font-bold uppercase text-slate-500 tracking-[0.14em]">Usuário</th>
                                <th className="px-4 py-3 text-[10px] font-bold uppercase text-slate-500 tracking-[0.14em]">Função & Status</th>
                                <th className="px-4 py-3 text-[10px] font-bold uppercase text-slate-500 tracking-[0.14em]">Cadastro</th>
                                <th className="px-4 py-3 text-[10px] font-bold uppercase text-slate-500 tracking-[0.14em] text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredUsers.map(user => (
                                <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex-shrink-0 overflow-hidden border border-slate-200 dark:border-slate-700">
                                                <img
                                                    src={resolveUserAvatar(user.photoURL, user.fullName || user.name || user.email)}
                                                    alt=""
                                                    className="w-full h-full object-cover"
                                                />
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                                    {(user.deleted === true || user.status === 'deleted')
                                                        ? (user.originalName ? `${user.originalName} (Excluído)` : 'Usuário Excluído')
                                                        : (user.fullName || user.name || 'Sem Nome')}
                                                </span>
                                                <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</span>
                                                {diagnosticMode && <span className="text-[10px] text-slate-400 font-mono">{user.id}</span>}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200">
                                                {normalizeUserRole(user.role)}
                                            </span>
                                            {user.verified && !user.deleted && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 text-[10px] font-semibold">
                                                    <BadgeCheck size={11} /> Verificado
                                                </span>
                                            )}
                                            {(user.deleted === true || user.status === 'deleted') ? (
                                                <span
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-[10px] font-bold"
                                                    title={user.deletedReason || 'Conta excluída'}
                                                >
                                                    <UserX size={11} /> Excluído
                                                </span>
                                            ) : user.suspended && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[10px] font-semibold">
                                                    <UserX size={11} /> Suspenso
                                                </span>
                                            )}
                                        </div>
                                        {(user.deleted === true || user.status === 'deleted') && user.deletedReason && (
                                            <p className="text-[10px] text-rose-600/90 dark:text-rose-400/90 mt-1 line-clamp-1 max-w-[260px]" title={user.deletedReason}>
                                                Motivo: {user.deletedReason}
                                            </p>
                                        )}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                            {user.createdAt?.toDate ? user.createdAt.toDate().toLocaleDateString('pt-BR') : 'N/A'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center justify-end gap-1.5">
                                            <button
                                                onClick={() => handleToggleUserFlag(user, 'verified')}
                                                className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center transition-colors ${user.verified ? 'bg-[#006c55] text-white border-[#006c55]' : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-[#006c55] hover:text-[#006c55]'}`}
                                                title={user.verified ? 'Remover verificação' : 'Verificar conta'}
                                            >
                                                <BadgeCheck size={14} />
                                            </button>
                                            <button
                                                onClick={() => handleToggleUserFlag(user, 'suspended')}
                                                className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center transition-colors ${user.suspended ? 'bg-amber-500 text-white border-amber-500' : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-amber-500 hover:text-amber-600'}`}
                                                title={user.suspended ? 'Reativar conta' : 'Suspender conta'}
                                            >
                                                {user.suspended ? <UserCheck size={14} /> : <UserX size={14} />}
                                            </button>
                                            <button
                                                onClick={() => handleEditUser(user)}
                                                className="w-8 h-8 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] rounded-lg inline-flex items-center justify-center transition-colors"
                                                title="Editar"
                                            >
                                                <Edit2 size={14} />
                                            </button>
                                            {(user.deleted === true || user.status === 'deleted') ? (
                                                <button
                                                    onClick={() => handleRestoreDeletedUser(user)}
                                                    className="h-8 px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 hover:bg-[#006c55] hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                                                    title="Restaurar conta excluída"
                                                >
                                                    <UserCheck size={13} />
                                                    Restaurar
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => openDeleteModal(user)}
                                                    className="w-8 h-8 border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-rose-400 hover:text-rose-600 rounded-lg inline-flex items-center justify-center transition-colors"
                                                    title="Deletar"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Mobile View */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.map(user => (
                        <div key={user.id} className="p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex-shrink-0 border border-slate-200 dark:border-slate-700 overflow-hidden">
                                        {user.photoURL ? (
                                            <img src={user.photoURL} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center font-bold text-[#006c55] text-xs">
                                                {(user.fullName || user.name || '?').charAt(0)}
                                            </div>
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <h4 className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.fullName || user.name || 'Sem Nome'}</h4>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
                                    </div>
                                </div>
                                <span className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                                    {normalizeUserRole(user.role)}
                                </span>
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                                <span className="text-[10.5px] text-slate-400 tabular-nums">
                                    Desde: {user.createdAt?.toDate ? user.createdAt.toDate().toLocaleDateString('pt-BR') : 'N/A'}
                                </span>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        onClick={() => handleToggleUserFlag(user, 'verified')}
                                        className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center ${user.verified ? 'bg-[#006c55] text-white border-[#006c55]' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
                                    >
                                        <BadgeCheck size={14} />
                                    </button>
                                    <button
                                        onClick={() => handleToggleUserFlag(user, 'suspended')}
                                        className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center ${user.suspended ? 'bg-amber-500 text-white border-amber-500' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
                                    >
                                        {user.suspended ? <UserCheck size={14} /> : <UserX size={14} />}
                                    </button>
                                    <button
                                        onClick={() => handleEditUser(user)}
                                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center"
                                    >
                                        <Edit2 size={14} />
                                    </button>
                                    <button
                                        onClick={() => openDeleteModal(user)}
                                        className="w-8 h-8 rounded-lg border border-rose-200 dark:border-rose-500/30 text-rose-600 inline-flex items-center justify-center"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Edit Modal */}
            {isEditModalOpen && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4" onClick={() => setIsEditModalOpen(false)}>
                    <div onClick={e => e.stopPropagation()} className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                            <div>
                                <span className="text-[10px] font-bold text-[#006c55] dark:text-emerald-400 uppercase tracking-[0.16em]">Gestão de Conta</span>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Editar Perfil do Usuário</h3>
                            </div>
                            <button onClick={() => setIsEditModalOpen(false)} className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500">
                                <X size={16} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveEdit} className="p-5 space-y-3.5">
                            <div>
                                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">Nome Completo</label>
                                <input
                                    type="text"
                                    value={editForm.fullName || ''}
                                    onChange={e => setEditForm({ ...editForm, fullName: e.target.value })}
                                    className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-white focus:border-[#006c55] outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">Função na Plataforma</label>
                                <select
                                    value={editForm.role || ''}
                                    onChange={e => setEditForm({ ...editForm, role: e.target.value })}
                                    className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-900 dark:text-white focus:border-[#006c55] outline-none"
                                >
                                    <option value="Estudante">Estudante</option>
                                    <option value="Professor">Professor</option>
                                    <option value="Moderador">Moderador</option>
                                    <option value="Admin">Admin</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">Instituição de Ensino</label>
                                <input
                                    type="text"
                                    value={editForm.university || ''}
                                    onChange={e => setEditForm({ ...editForm, university: e.target.value })}
                                    className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-white focus:border-[#006c55] outline-none"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                                <button type="button" onClick={() => setIsEditModalOpen(false)} className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                    Cancelar
                                </button>
                                <button type="submit" className="h-9 px-4 bg-[#006c55] hover:bg-[#005845] rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5">
                                    <Check size={14} /> Salvar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* High-Security Delete Modal (Impact Analysis + Exact Phrase Confirmation) */}
            {isDeleteModalOpen && userToDelete && (() => {
                const expectedPhrase = buildDeleteConfirmationPhrase(userToDelete);
                const risk = deletionImpact ? evaluateDeletionRisk(deletionImpact) : null;
                const blockedByStation = Boolean(deletionImpact && deletionImpact.printerStations > 0);
                const phraseOk = isDeletePhraseValid(deletePhraseInput, expectedPhrase);
                const reasonOk = deleteReason.trim().length >= 8;
                const canConfirm =
                    !analyzingImpact &&
                    !deletingUser &&
                    !blockedByStation &&
                    phraseOk &&
                    reasonOk &&
                    (risk?.level !== 'critical' || acknowledgeCritical);

                return (
                    <div
                        className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto"
                        onClick={() => setIsDeleteModalOpen(false)}
                    >
                        <div
                            onClick={e => e.stopPropagation()}
                            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden my-auto"
                        >
                            {/* Header */}
                            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                                        <AlertTriangle size={17} />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
                                            Exclusão de Alta Segurança
                                        </span>
                                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                            Remover {userToDelete.fullName || userToDelete.name || 'Usuário'}
                                        </h3>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsDeleteModalOpen(false)}
                                    className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <div className="p-5 space-y-4">
                                {/* Impact Analysis */}
                                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                                            Análise de Vínculos na Plataforma
                                        </span>
                                        {analyzingImpact ? (
                                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                                                <Loader2 size={12} className="animate-spin text-[#006c55]" />
                                                Verificando...
                                            </span>
                                        ) : risk && (
                                            <span
                                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                                    risk.level === 'critical'
                                                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                                        : risk.level === 'medium'
                                                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                            : 'bg-emerald-500/15 text-[#006c55] dark:text-emerald-400'
                                                }`}
                                            >
                                                {risk.level === 'critical'
                                                    ? 'Risco Crítico'
                                                    : risk.level === 'medium'
                                                        ? 'Risco Moderado'
                                                        : 'Conta Limpa'}
                                            </span>
                                        )}
                                    </div>

                                    {!analyzingImpact && deletionImpact && (
                                        <>
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                                                {[
                                                    { label: 'Gráficas', value: deletionImpact.printerStations, critical: deletionImpact.printerStations > 0 },
                                                    { label: 'Disciplinas', value: deletionImpact.disciplines, critical: deletionImpact.disciplines > 0 },
                                                    { label: 'Posts', value: deletionImpact.posts, critical: false },
                                                    { label: 'Eventos', value: deletionImpact.events, critical: false },
                                                    { label: 'Pesquisas', value: deletionImpact.researches, critical: false },
                                                    { label: 'Emblemas', value: deletionImpact.badges, critical: false },
                                                    { label: 'Pedidos', value: deletionImpact.printRequests, critical: false },
                                                    { label: 'Total', value: risk?.totalLinked || 0, critical: false },
                                                ].map((item) => (
                                                    <div
                                                        key={item.label}
                                                        className={`rounded-lg p-2 border ${
                                                            item.critical
                                                                ? 'bg-rose-500/10 border-rose-300 dark:border-rose-500/40'
                                                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                                                        }`}
                                                    >
                                                        <div className={`text-sm font-bold tabular-nums ${item.critical ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                                                            {item.value}
                                                        </div>
                                                        <div className="text-[9.5px] font-semibold uppercase text-slate-500">
                                                            {item.label}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>

                                            {blockedByStation && (
                                                <div className="rounded-lg bg-rose-600/15 border border-rose-500/40 p-3 space-y-1">
                                                    <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                                                        Exclusão Bloqueada — Gráfica Parceira Vinculada:
                                                    </p>
                                                    <p className="text-[11px] text-rose-600 dark:text-rose-300">
                                                        {(deletionImpact?.linkedStationNames || []).join(', ')}. Transfira o e-mail responsável ou remova a estação em <strong>Gráficas & Ganhos</strong> antes de excluir este perfil.
                                                    </p>
                                                </div>
                                            )}

                                            {!blockedByStation && risk && risk.blockers.length > 0 && (
                                                <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-3 space-y-1">
                                                    <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                                                        Atenção — Vínculos Críticos Detectados:
                                                    </p>
                                                    <ul className="list-disc pl-4 text-[11px] text-rose-600 dark:text-rose-300 space-y-0.5">
                                                        {risk.blockers.map((b, i) => (
                                                            <li key={i}>{b}</li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>

                                {/* Critical Risk Acknowledgment */}
                                {risk?.level === 'critical' && (
                                    <label className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={acknowledgeCritical}
                                            onChange={(e) => setAcknowledgeCritical(e.target.checked)}
                                            className="mt-0.5 rounded border-amber-400 text-rose-600"
                                        />
                                        <span className="text-[11.5px] font-medium text-amber-900 dark:text-amber-200">
                                            Estou ciente dos vínculos críticos acima (como gráfica parceira, disciplinas ou conta Admin) e assumo a exclusão permanente.
                                        </span>
                                    </label>
                                )}

                                {/* Deletion Justification (Required & Shown to User) */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                                        Justificativa da Exclusão <span className="text-rose-500">*</span>
                                    </label>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Esta justificativa será registrada na auditoria e exibida ao usuário caso ele tente acessar a conta.
                                    </p>
                                    <textarea
                                        rows={3}
                                        value={deleteReason}
                                        onChange={(e) => setDeleteReason(e.target.value)}
                                        placeholder="Ex: Violação dos termos de uso da plataforma ou solicitação formal do titular..."
                                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-rose-500 resize-none"
                                    />
                                    {deleteReason.length > 0 && !reasonOk && (
                                        <p className="text-[10.5px] text-rose-500 font-medium">
                                            Informe pelo menos 8 caracteres de justificativa.
                                        </p>
                                    )}
                                </div>

                                {/* Exact Phrase Confirmation */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                                        Para confirmar, digite exatamente a frase abaixo:
                                    </label>
                                    <div className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs font-bold text-slate-900 dark:text-white select-all">
                                        {expectedPhrase}
                                    </div>
                                    <input
                                        type="text"
                                        value={deletePhraseInput}
                                        onChange={(e) => setDeletePhraseInput(e.target.value)}
                                        placeholder="Digite a frase exata aqui..."
                                        autoComplete="off"
                                        className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-rose-500"
                                    />
                                </div>

                                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                                    <button
                                        type="button"
                                        onClick={() => setIsDeleteModalOpen(false)}
                                        className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!canConfirm}
                                        onClick={handleDeleteUser}
                                        className="h-9 px-4 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                    >
                                        {deletingUser && <Loader2 size={13} className="animate-spin" />}
                                        <span>Confirmar Exclusão Permanente</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
};

export default UsersAdmin;
