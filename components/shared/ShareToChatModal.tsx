import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Search,
  Send,
  Check,
  Users,
  Copy,
  Share2,
  Loader2,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import { Author, ChatGroup, SharedChatItem } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { ChatService } from '../../modules/chat/chat.service';
import SharedItemCard from '../../pages/Mensagens/components/SharedItemCard';

interface ShareToChatModalProps {
  item: SharedChatItem | null;
  onClose: () => void;
}

interface TargetEntry {
  key: string;
  kind: 'chat' | 'connection';
  id: string;
  name: string;
  subtitle: string;
  avatar: string;
  isGroup?: boolean;
  chat?: ChatGroup;
  connection?: Author;
}

const ShareToChatModal: React.FC<ShareToChatModalProps> = ({ item, onClose }) => {
  const { user, userProfile } = useAuth();
  const navigate = useNavigate();

  const [chats, setChats] = useState<ChatGroup[]>([]);
  const [connections, setConnections] = useState<Author[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!item || !user) return;
    setLoading(true);
    setSearch('');
    setSelectedKeys([]);
    setComment('');

    const unsub = ChatService.subscribeToUserChats(
      user.uid,
      (data) => {
        setChats(data);
        setLoading(false);
      },
      () => setLoading(false)
    );

    ChatService.getUserConnections(user.uid).then(setConnections);

    return () => unsub();
  }, [item, user]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  const targets = useMemo<TargetEntry[]>(() => {
    const existingPeerIds = new Set(
      chats.filter((c) => c.type === 'direct' && c.peerId).map((c) => c.peerId!)
    );

    const chatTargets: TargetEntry[] = chats.map((c) => ({
      key: `chat:${c.id}`,
      kind: 'chat',
      id: c.id,
      name: c.name,
      subtitle:
        c.type === 'direct'
          ? c.peerUsername
            ? `@${c.peerUsername}`
            : 'Conversa direta'
          : `Grupo · ${c.members?.length || 0} membros`,
      avatar: c.avatar,
      isGroup: c.type !== 'direct',
      chat: c,
    }));

    const connTargets: TargetEntry[] = connections
      .filter((conn) => !existingPeerIds.has(conn.id))
      .map((conn) => ({
        key: `conn:${conn.id}`,
        kind: 'connection',
        id: conn.id,
        name: conn.name,
        subtitle: conn.username ? `@${conn.username}` : conn.university || 'Conexão',
        avatar: conn.avatar,
        connection: conn,
      }));

    const all = [...chatTargets, ...connTargets];
    if (!search.trim()) return all;
    const q = search.toLowerCase();
    return all.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q)
    );
  }, [chats, connections, search]);

  const toggleTarget = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSend = async () => {
    if (!item || !user || selectedKeys.length === 0 || sending) return;
    setSending(true);
    try {
      const sender = {
        id: user.uid,
        name: userProfile?.fullName || userProfile?.name || user.displayName || 'Estudante',
        avatar: user.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${user.displayName || 'Thoth'}`,
      };

      let lastChatId = '';
      for (const key of selectedKeys) {
        const entry = targets.find((t) => t.key === key);
        if (!entry) continue;

        let targetChatId = entry.id;
        let members = entry.chat?.members;

        if (entry.kind === 'connection' && entry.connection) {
          targetChatId = await ChatService.getOrCreateDirectChat(
            user.uid,
            entry.connection.id,
            entry.connection
          );
          members = [user.uid, entry.connection.id];
        }

        await ChatService.sendSharedItem(targetChatId, sender, item, comment, members);
        lastChatId = targetChatId;
      }

      const count = selectedKeys.length;
      toast.success(
        count === 1 ? 'Enviado no chat com sucesso!' : `Enviado para ${count} conversas!`,
        lastChatId
          ? {
              action: {
                label: 'Abrir chat',
                onClick: () => navigate(`/mensagens?chatId=${lastChatId}`),
              },
            }
          : undefined
      );
      onClose();
    } catch (error) {
      console.error('[ShareToChatModal] Send error:', error);
      toast.error('Não foi possível enviar no chat.');
    } finally {
      setSending(false);
    }
  };

  const handleExternalShare = async () => {
    if (!item) return;
    const shareUrl = `${window.location.origin}/#${item.route || '/home'}`;
    const shareText = `${item.title}${item.description ? ` — ${item.description}` : ''}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, text: shareText, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        toast.success('Link copiado para compartilhar!');
      }
    } catch {
      // cancelled
    }
  };

  return createPortal(
    <AnimatePresence>
      {item && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 14 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="w-full max-w-[440px] max-h-[86dvh] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/70 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex flex-col">
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight">
                  Enviar no Chat
                </h3>
                <span className="text-[9.5px] uppercase tracking-[0.2em] font-medium text-[#006c55] dark:text-emerald-400 mt-0.5">
                  compartilhamento thoth
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all"
              >
                <X size={15} strokeWidth={1.75} />
              </button>
            </div>

            {/* Item Preview */}
            <div className="px-4 pt-3 pb-2 bg-slate-50/60 dark:bg-slate-950/30 border-b border-slate-200/60 dark:border-white/10">
              <SharedItemCard item={item} compact />
            </div>

            {/* Search */}
            <div className="px-4 pt-3 pb-2">
              <div className="relative">
                <Search
                  size={14}
                  strokeWidth={1.75}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar conversas, grupos ou conexões..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-[12.5px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
                />
              </div>
            </div>

            {/* Recipients List */}
            <div className="flex-1 overflow-y-auto px-3 pb-2 space-y-1 min-h-[160px] max-h-[260px] no-scrollbar">
              {loading ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 size={20} className="animate-spin text-[#006c55] dark:text-emerald-400" />
                </div>
              ) : targets.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center text-slate-400 dark:text-slate-500">
                  <MessageSquare size={22} strokeWidth={1.5} className="mb-1.5 opacity-60" />
                  <p className="text-[12px] font-medium">Nenhuma conversa ou conexão encontrada</p>
                </div>
              ) : (
                targets.map((target) => {
                  const isSelected = selectedKeys.includes(target.key);
                  return (
                    <button
                      type="button"
                      key={target.key}
                      onClick={() => toggleTarget(target.key)}
                      className={`w-full flex items-center gap-2.5 p-2 rounded-xl border transition-all text-left ${
                        isSelected
                          ? 'bg-emerald-50/80 dark:bg-emerald-500/15 border-[#006c55]/40 dark:border-emerald-400/35'
                          : 'bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <img
                          src={target.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${target.name}`}
                          alt={target.name}
                          className="w-9 h-9 rounded-full object-cover border border-slate-200/80 dark:border-white/15"
                        />
                        {target.isGroup && (
                          <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#006c55] text-white border border-white dark:border-slate-900 flex items-center justify-center">
                            <Users size={8} strokeWidth={2} />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
                          {target.name}
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {target.subtitle}
                        </p>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all shrink-0 ${
                          isSelected
                            ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-500 text-white dark:text-slate-950'
                            : 'border-slate-300 dark:border-white/20'
                        }`}
                      >
                        {isSelected && <Check size={11} strokeWidth={2.5} />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Optional Note & Actions Footer */}
            <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 space-y-2.5 bg-white/80 dark:bg-slate-900/80">
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && selectedKeys.length > 0) handleSend();
                }}
                placeholder="Adicionar comentário opcional..."
                className="w-full h-9 px-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-[12px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExternalShare}
                  className="h-9 px-3 rounded-xl bg-slate-100/90 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 text-[11.5px] font-medium flex items-center gap-1.5 transition-all active:scale-95"
                  title="Copiar link ou compartilhar fora do Thoth"
                >
                  {typeof navigator !== 'undefined' && 'share' in navigator ? (
                    <Share2 size={13} strokeWidth={1.75} />
                  ) : (
                    <Copy size={13} strokeWidth={1.75} />
                  )}
                  <span>Link</span>
                </button>

                <button
                  type="button"
                  onClick={handleSend}
                  disabled={selectedKeys.length === 0 || sending}
                  className="flex-1 h-9 rounded-xl bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[12px] font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-[#006c55]/20 dark:shadow-emerald-500/20 disabled:opacity-45 disabled:cursor-not-allowed transition-all active:scale-[0.98]"
                >
                  {sending ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <>
                      <Send size={13} strokeWidth={1.75} />
                      <span>
                        {selectedKeys.length > 1
                          ? `Enviar (${selectedKeys.length})`
                          : 'Enviar no Chat'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default ShareToChatModal;
