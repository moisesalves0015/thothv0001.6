import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  History,
  Plus,
  Shield,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  SharedWorkspaceDoc,
  SharedWorkspaceService,
  WorkspaceAuditEntry,
} from '../../../modules/study-notes/shared-workspace.service';
import {
  ActivePresenceView,
  canPerformWorkspaceAction,
  SharedWorkspaceCard,
  WorkspaceRole,
} from '../../../modules/study-notes/shared-workspace.utils';

interface SharedWorkspaceBarProps {
  userId: string;
  userName: string;
  disciplineId?: string;
  initialWorkspaceId?: string | null;
  onClose: () => void;
}

const ROLE_LABELS: Record<WorkspaceRole, string> = {
  owner: 'Proprietário',
  editor: 'Editor',
  commenter: 'Comentarista',
  viewer: 'Leitor',
};

/**
 * Painel de Espaço Compartilhado (N38 Coedição em Tempo Real + N42 Presença Temporária).
 * Nunca renderizado em notas privadas — aparece somente quando o aluno entra ou cria um workspace compartilhado.
 */
const SharedWorkspaceBar: React.FC<SharedWorkspaceBarProps> = ({
  userId,
  userName,
  disciplineId,
  initialWorkspaceId = null,
  onClose,
}) => {
  const [workspaceId, setWorkspaceId] = useState<string | null>(initialWorkspaceId);
  const [joinInput, setJoinInput] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [workspace, setWorkspace] = useState<SharedWorkspaceDoc | null>(null);
  const [cards, setCards] = useState<SharedWorkspaceCard[]>([]);
  const [presence, setPresence] = useState<ActivePresenceView[]>([]);
  const [auditLogs, setAuditLogs] = useState<WorkspaceAuditEntry[]>([]);
  const [showAudit, setShowAudit] = useState(false);

  // Convite (apenas owner)
  const [inviteUid, setInviteUid] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<WorkspaceRole, 'owner'>>('editor');

  // Edição em tempo real de cartão compartilhado
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);

  const myRole: WorkspaceRole | undefined = workspace?.memberRoles?.[userId];

  // Listeners Firestore em tempo real + Heartbeat temporário + Reconexão offline
  useEffect(() => {
    if (!workspaceId || !userId) return;

    const unsubWs = SharedWorkspaceService.subscribeWorkspace(
      workspaceId,
      (ws) => setWorkspace(ws),
      () => {
        toast.error('Você não tem permissão para acessar este espaço compartilhado.');
        setWorkspace(null);
      }
    );
    const unsubCards = SharedWorkspaceService.subscribeCards(workspaceId, setCards);
    const unsubPres = SharedWorkspaceService.subscribePresence(workspaceId, setPresence);
    const unsubAudit = SharedWorkspaceService.subscribeAuditLogs(workspaceId, setAuditLogs);

    const handleOnline = async () => {
      const flushed = await SharedWorkspaceService.flushOfflineQueue(
        workspaceId,
        myRole,
        userId,
        userName
      );
      if (flushed > 0) toast.success(`${flushed} alteração(ões) sincronizada(s) após reconexão.`);
    };
    const handleUnload = () => {
      SharedWorkspaceService.clearPresence(workspaceId, userId);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      unsubWs();
      unsubCards();
      unsubPres();
      unsubAudit();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('beforeunload', handleUnload);
      SharedWorkspaceService.clearPresence(workspaceId, userId);
    };
  }, [workspaceId, userId, userName, myRole]);

  // Envia heartbeat temporário a cada 15s (sobrescreve o mesmo doc presence/{userId})
  useEffect(() => {
    if (!workspaceId || !userId || !myRole) return;
    const beat = () => {
      SharedWorkspaceService.sendPresenceHeartbeat(
        workspaceId,
        userId,
        userName,
        myRole,
        editingCardId
      ).catch(() => {});
    };
    beat();
    const timer = window.setInterval(beat, 15_000);
    return () => window.clearInterval(timer);
  }, [workspaceId, userId, userName, myRole, editingCardId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const ws = await SharedWorkspaceService.createWorkspace(
        userId,
        userName,
        newTitle || 'Grupo de estudo',
        disciplineId
      );
      setWorkspaceId(ws.id);
      setNewTitle('');
      toast.success(`Espaço criado! ID para convite: ${ws.id}`);
    } catch {
      toast.error('Não foi possível criar o espaço compartilhado.');
    }
  };

  const handleCreateSharedCard = async () => {
    if (!workspaceId || !canPerformWorkspaceAction(myRole, 'edit')) {
      toast.error('Seu papel não permite editar cartões neste espaço.');
      return;
    }
    const now = Date.now();
    const base: SharedWorkspaceCard = {
      id: `sc_${now}`,
      title: 'Novo cartão compartilhado',
      content: '',
      color: 'cream',
      status: 'to_study',
      tags: [],
      x: 40,
      y: 40,
      version: 0,
      lastEditedBy: userId,
      lastEditedByName: userName,
      updatedAt: now,
    };
    const res = await SharedWorkspaceService.upsertCardWithConflictCheck(
      workspaceId,
      myRole,
      base,
      base,
      userId,
      userName
    );
    setEditingCardId(res.card.id);
    setDraftTitle(res.card.title);
    setDraftContent(res.card.content);
  };

  const handleSaveCard = async (original: SharedWorkspaceCard) => {
    if (!workspaceId || !canPerformWorkspaceAction(myRole, 'edit')) return;
    const localNext: SharedWorkspaceCard = {
      ...original,
      title: draftTitle.trim() || 'Cartão sem título',
      content: draftContent,
      lastEditedBy: userId,
      lastEditedByName: userName,
      updatedAt: Date.now(),
    };
    const res = await SharedWorkspaceService.upsertCardWithConflictCheck(
      workspaceId,
      myRole,
      original,
      localNext,
      userId,
      userName
    );
    if (res.conflicts.length > 0) {
      setConflictNotice(
        `Conflito resolvido automaticamente em ${res.conflicts.map((c) => c.field).join(', ')} — histórico preservado na auditoria.`
      );
    } else {
      setConflictNotice(null);
    }
    toast.success(res.synced ? 'Cartão sincronizado em tempo real!' : 'Salvo na fila offline.');
    setEditingCardId(null);
  };

  return (
    <section
      aria-label="Espaço compartilhado e presença em tempo real"
      className="rounded-2xl bg-white dark:bg-[#141821] border border-emerald-200/80 dark:border-emerald-500/30 p-4 space-y-3 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Users size={16} className="text-[#006c55] dark:text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white">
            {workspace ? `Espaço compartilhado · ${workspace.title}` : 'Espaço compartilhado (Coedição)'}
          </h2>
          {myRole && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[10px] font-semibold inline-flex items-center gap-1">
              <Shield size={10} />
              <span>{ROLE_LABELS[myRole]}</span>
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Sair do espaço compartilhado e voltar às notas privadas"
          className="h-7 px-2.5 rounded-lg bg-[#F5F5F7] dark:bg-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1"
        >
          <X size={13} />
          <span>Voltar às privadas</span>
        </button>
      </div>

      {!workspaceId ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <form onSubmit={handleCreate} className="flex gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Nome do novo espaço compartilhado..."
              className="flex-1 h-9 px-3 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs"
            />
            <button
              type="submit"
              className="h-9 px-3.5 rounded-xl bg-[#006c55] text-white text-xs font-semibold shrink-0"
            >
              Criar espaço
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (joinInput.trim()) setWorkspaceId(joinInput.trim());
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="Ou cole o ID de um espaço convidado..."
              className="flex-1 h-9 px-3 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/10 text-[16px] sm:text-xs"
            />
            <button
              type="submit"
              className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shrink-0"
            >
              Entrar
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-3">
          {/* N42: Barra de Presença Temporária (acessível — nunca depende apenas de cor!) */}
          <div
            aria-label="Participantes ativos no espaço"
            className="flex items-center justify-between gap-2 flex-wrap p-2.5 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.04]"
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Ativos agora ({presence.length}):
              </span>
              {presence.map((p) => (
                <span
                  key={p.userId}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-[11px] text-slate-700 dark:text-slate-200"
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full ${
                      p.status === 'online' ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                  <span>{p.displayName}</span>
                  <span className="text-[10px] text-slate-400">
                    ({p.editingCardId ? 'Editando' : p.status === 'online' ? 'Online' : 'Ausente'})
                  </span>
                </span>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAudit((v) => !v)}
                className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-black/[0.07] dark:border-white/10 text-[11px] font-medium inline-flex items-center gap-1"
              >
                <History size={12} />
                <span>Auditoria ({auditLogs.length})</span>
              </button>
              {canPerformWorkspaceAction(myRole, 'edit') && (
                <button
                  type="button"
                  onClick={handleCreateSharedCard}
                  className="h-7 px-2.5 rounded-lg bg-[#006c55] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus size={12} />
                  <span>Novo cartão</span>
                </button>
              )}
            </div>
          </div>

          {conflictNotice && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>{conflictNotice}</span>
            </div>
          )}

          {/* Gestão de membros (somente Proprietário) */}
          {workspace && canPerformWorkspaceAction(myRole, 'manage_members') && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                value={inviteUid}
                onChange={(e) => setInviteUid(e.target.value)}
                placeholder="UID do participante para convidar..."
                className="h-8 px-2.5 rounded-lg bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/10 text-[16px] sm:text-xs"
              />
              <select
                aria-label="Papel do convidado"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as any)}
                className="h-8 px-2 rounded-lg bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/10 text-xs"
              >
                <option value="editor">Editor</option>
                <option value="commenter">Comentarista</option>
                <option value="viewer">Leitor</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!inviteUid.trim()) return;
                  await SharedWorkspaceService.inviteMember(
                    workspace,
                    userId,
                    userName,
                    inviteUid.trim(),
                    inviteRole
                  );
                  setInviteUid('');
                  toast.success('Participante adicionado!');
                }}
                className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <UserPlus size={12} />
                <span>Convidar</span>
              </button>

              {workspace.memberIds
                .filter((id) => id !== workspace.ownerId)
                .map((mId) => (
                  <span
                    key={mId}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px]"
                  >
                    <span>
                      {mId.slice(0, 8)} ({ROLE_LABELS[workspace.memberRoles[mId] || 'viewer']})
                    </span>
                    <button
                      type="button"
                      aria-label={`Remover participante ${mId}`}
                      onClick={() =>
                        SharedWorkspaceService.removeMember(workspace, userId, userName, mId)
                      }
                      className="text-rose-500 hover:text-rose-700"
                    >
                      <UserMinus size={11} />
                    </button>
                  </span>
                ))}
            </div>
          )}

          {/* Lista de cartões em coedição em tempo real */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {cards.map((card) => {
              const isEditing = editingCardId === card.id;
              return (
                <div
                  key={card.id}
                  className="p-3 rounded-xl bg-[#F9F9FB] dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 space-y-2"
                >
                  {isEditing ? (
                    <>
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg bg-white dark:bg-slate-900 border border-black/[0.08] text-[16px] sm:text-xs font-semibold"
                      />
                      <textarea
                        rows={3}
                        value={draftContent}
                        onChange={(e) => setDraftContent(e.target.value)}
                        className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-black/[0.08] text-[16px] sm:text-xs resize-none"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingCardId(null)}
                          className="h-7 px-2.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px]"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveCard(card)}
                          className="h-7 px-3 rounded-lg bg-[#006c55] text-white text-[11px] font-semibold"
                        >
                          Salvar
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                          {card.title}
                        </h3>
                        {canPerformWorkspaceAction(myRole, 'edit') && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCardId(card.id);
                              setDraftTitle(card.title);
                              setDraftContent(card.content);
                            }}
                            className="text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 shrink-0"
                          >
                            Editar
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                        {card.content || 'Sem conteúdo ainda.'}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        v{card.version} · {card.lastEditedByName || card.lastEditedBy} ·{' '}
                        {new Date(card.updatedAt).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {showAudit && auditLogs.length > 0 && (
            <div className="p-2.5 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.04] space-y-1 max-h-36 overflow-y-auto text-[11px]">
              {auditLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                  <span className="truncate">
                    <strong>{log.actorName}</strong>: {log.summary}
                  </span>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {new Date(log.createdAt).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default SharedWorkspaceBar;
