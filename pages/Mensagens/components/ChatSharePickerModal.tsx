import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Search,
  FileText,
  Calendar,
  User,
  Bell,
  Award,
  Loader2,
  Send,
  Paperclip,
  Repeat2,
} from 'lucide-react';
import { SharedChatItem, SharedItemKind } from '../../../types';
import { ChatShareService } from '../../../modules/chat/chat-share.service';

interface ChatSharePickerModalProps {
  isOpen: boolean;
  userId?: string;
  initialTab?: SharedItemKind;
  onClose: () => void;
  onSelect: (item: SharedChatItem) => void;
  onUploadFile?: () => void;
}

const TABS: { id: SharedItemKind; label: string; icon: React.ComponentType<any> }[] = [
  { id: 'post', label: 'Posts', icon: FileText },
  { id: 'event', label: 'Eventos', icon: Calendar },
  { id: 'profile', label: 'Perfis', icon: User },
  { id: 'reminder', label: 'Lembretes', icon: Bell },
  { id: 'badge', label: 'Emblemas', icon: Award },
];

type PostScope = 'mine_and_reposts' | 'mine' | 'reposts' | 'feed';

const ChatSharePickerModal: React.FC<ChatSharePickerModalProps> = ({
  isOpen,
  userId,
  initialTab = 'post',
  onClose,
  onSelect,
  onUploadFile,
}) => {
  const [activeTab, setActiveTab] = useState<SharedItemKind>(initialTab);
  const [postScope, setPostScope] = useState<PostScope>('mine_and_reposts');
  const [cache, setCache] = useState<Partial<Record<SharedItemKind, SharedChatItem[]>>>({});
  const [feedPostsCache, setFeedPostsCache] = useState<SharedChatItem[] | null>(null);
  const [loadingTab, setLoadingTab] = useState<SharedItemKind | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setPostScope('mine_and_reposts');
      setSearch('');
      // Refresh posts & reminders whenever opened so newly created posts/reposts show up right away
      setCache((prev) => {
        const next = { ...prev };
        delete next.post;
        delete next.reminder;
        return next;
      });
      setFeedPostsCache(null);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen || !userId) return;
    if (cache[activeTab]) return;

    let cancelled = false;
    setLoadingTab(activeTab);

    if (activeTab === 'post') {
      ChatShareService.loadUserAndFeedPosts(userId)
        .then(({ mineAndReposts, feed }) => {
          if (!cancelled) {
            setCache((prev) => ({ ...prev, post: mineAndReposts }));
            setFeedPostsCache(feed);
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingTab(null);
        });
    } else {
      ChatShareService.loadShareableItems(userId, activeTab)
        .then((items) => {
          if (!cancelled) {
            setCache((prev) => ({ ...prev, [activeTab]: items }));
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingTab(null);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, userId, activeTab, cache]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const items = useMemo(() => {
    let list: SharedChatItem[] = [];
    if (activeTab === 'post') {
      const mineAndReposts = cache.post || [];
      if (postScope === 'mine_and_reposts') {
        list = mineAndReposts;
      } else if (postScope === 'mine') {
        list = mineAndReposts.filter((p) => !p.meta?.isRepost);
      } else if (postScope === 'reposts') {
        list = mineAndReposts.filter((p) => Boolean(p.meta?.isRepost));
      } else {
        list = feedPostsCache || mineAndReposts;
      }
    } else {
      list = cache[activeTab] || [];
    }

    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q)
    );
  }, [cache, feedPostsCache, activeTab, postScope, search]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 14 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="w-full max-w-[500px] max-h-[84dvh] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/70 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex flex-col">
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight">
                  Compartilhar na Conversa
                </h3>
                <span className="text-[9.5px] uppercase tracking-[0.2em] font-medium text-[#006c55] dark:text-emerald-400 mt-0.5">
                  posts · eventos · perfis · lembretes · emblemas
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {onUploadFile && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onUploadFile();
                    }}
                    className="h-7 px-2.5 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 text-[10.5px] font-medium flex items-center gap-1 transition-all"
                    title="Anexar arquivo ou imagem do dispositivo"
                  >
                    <Paperclip size={12} strokeWidth={1.75} />
                    <span>Arquivo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all"
                >
                  <X size={15} strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Category Tabs */}
            <div className="px-3 pt-2.5 pb-2 border-b border-slate-200/60 dark:border-white/10 flex items-center gap-1 overflow-x-auto no-scrollbar">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    type="button"
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative px-2.5 py-1.5 rounded-full text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      isActive
                        ? 'text-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/5'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="chat-share-tab-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#006c55] dark:bg-emerald-400"
                      />
                    )}
                    <Icon size={12} strokeWidth={1.75} className="relative z-10" />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Sub-filter for Posts (Meus & Reposts default!) */}
            {activeTab === 'post' && (
              <div className="px-4 pt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'mine_and_reposts' as PostScope, label: 'Meus & Reposts' },
                  { id: 'mine' as PostScope, label: 'Meus Posts' },
                  { id: 'reposts' as PostScope, label: 'Repostados' },
                  { id: 'feed' as PostScope, label: 'Feed Geral' },
                ].map((scope) => {
                  const active = postScope === scope.id;
                  return (
                    <button
                      type="button"
                      key={scope.id}
                      onClick={() => setPostScope(scope.id)}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium border whitespace-nowrap transition-all ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-500/20 border-[#006c55]/50 dark:border-emerald-400/40 text-[#006c55] dark:text-emerald-300'
                          : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      {scope.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search */}
            <div className="px-4 pt-2.5 pb-2">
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
                  placeholder={`Buscar ${TABS.find((t) => t.id === activeTab)?.label.toLowerCase()}...`}
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-[16px] md:text-[12.5px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
                />
              </div>
            </div>

            {/* Items List */}
            <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1.5 min-h-[240px] max-h-[380px] no-scrollbar">
              {loadingTab === activeTab ? (
                <div className="flex flex-col items-center justify-center py-14 text-slate-400">
                  <Loader2 size={22} className="animate-spin text-[#006c55] dark:text-emerald-400 mb-2" />
                  <span className="text-[11px] font-medium">Carregando...</span>
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center text-slate-400 dark:text-slate-500 px-4">
                  <p className="text-[12px] font-medium">
                    {activeTab === 'post' && postScope !== 'feed'
                      ? 'Você ainda não tem publicações ou reposts nesta aba.'
                      : 'Nenhum item encontrado nesta categoria.'}
                  </p>
                  {activeTab === 'post' && postScope !== 'feed' && (feedPostsCache?.length || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => setPostScope('feed')}
                      className="mt-2.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[11px] font-semibold"
                    >
                      Ver publicações do Feed Geral
                    </button>
                  )}
                </div>
              ) : (
                items.map((item) => (
                  <button
                    type="button"
                    key={`${item.kind}-${item.id}`}
                    onClick={() => {
                      onSelect(item);
                      onClose();
                    }}
                    className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50/75 dark:bg-slate-800/60 hover:bg-emerald-50/70 dark:hover:bg-emerald-500/10 border border-slate-200/70 dark:border-white/10 hover:border-[#006c55]/40 dark:hover:border-emerald-400/35 transition-all text-left group active:scale-[0.99]"
                  >
                    {item.imageUrl ? (
                      <div
                        className={`w-11 h-11 shrink-0 overflow-hidden border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-900 flex items-center justify-center ${
                          item.kind === 'profile' ? 'rounded-full' : 'rounded-xl'
                        }`}
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className={`w-full h-full ${item.kind === 'badge' ? 'object-contain p-1' : 'object-cover'}`}
                        />
                      </div>
                    ) : (
                      <div className="w-11 h-11 rounded-xl shrink-0 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                        {React.createElement(
                          TABS.find((t) => t.id === item.kind)?.icon || FileText,
                          { size: 17, strokeWidth: 1.75 }
                        )}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h4 className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate leading-snug">
                          {item.title}
                        </h4>
                        {item.kind === 'post' && item.meta?.isRepost && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200/70 dark:border-emerald-400/25 text-[#006c55] dark:text-emerald-300 text-[9px] font-semibold shrink-0">
                            <Repeat2 size={9} strokeWidth={2} /> Repost
                          </span>
                        )}
                      </div>
                      {item.subtitle && (
                        <p className="text-[10.5px] font-medium text-[#006c55] dark:text-emerald-400 truncate">
                          {item.subtitle}
                        </p>
                      )}
                      {item.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="w-7 h-7 rounded-full bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-white/10 text-slate-400 group-hover:bg-[#006c55] group-hover:border-[#006c55] group-hover:text-white dark:group-hover:bg-emerald-500 dark:group-hover:text-slate-950 flex items-center justify-center transition-all shrink-0">
                      <Send size={12} strokeWidth={1.75} />
                    </div>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default ChatSharePickerModal;
