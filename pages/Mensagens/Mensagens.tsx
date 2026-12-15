import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Search,
  MoreVertical,
  Send,
  Paperclip,
  Plus,
  ArrowLeft,
  Users,
  FileText,
  X,
  Pin,
  BellOff,
  Bell,
  MessageSquare,
  Calendar,
  Trash2,
  Download,
  Edit2,
  Reply,
  Award,
  User as UserIcon,
  Sparkles,
  Check,
  CheckCheck,
  Loader2,
  ChevronDown,
  ExternalLink,
  Copy,
  Image as ImageIcon,
  GraduationCap,
  Archive,
  Mail,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ChatService } from '../../modules/chat/chat.service';
import { ACADEMIC_REACTIONS, getAcademicReaction } from '../../modules/chat/chat-reactions';
import {
  ChatMessage,
  ChatGroup,
  ChatType,
  Author,
  SharedChatItem,
  SharedItemKind,
} from '../../types';
import SwipeableCard from '../../components/shared/SwipeableCard';
import SharedItemCard from './components/SharedItemCard';
import ChatSharePickerModal from './components/ChatSharePickerModal';
import { AccountStatusBadge, getAccountStatus } from '../../components/shared/AccountStatusBadge';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';

function formatDayLabel(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfDate) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Hoje';
  if (diffDays === 1) return 'Ontem';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}

function formatChatListTime(timestamp?: number): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isSameDay) {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

const Mensagens: React.FC = () => {
  const { user, userProfile } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlChatId = searchParams.get('chatId');

  const [selectedChatId, setSelectedChatId] = useState<string | null>(urlChatId);
  const [isMobileListVisible, setIsMobileListVisible] = useState(!urlChatId);

  // Sidebar states
  const [searchQuery, setSearchQuery] = useState('');
  const [messageFilter, setMessageFilter] = useState<'all' | 'direct' | 'group' | 'study' | 'unread' | 'archived'>('all');
  const [swipedChatId, setSwipedChatId] = useState<string | null>(null);

  // Chat data
  const [chats, setChats] = useState<ChatGroup[]>([]);
  const [activeMessages, setActiveMessages] = useState<ChatMessage[]>([]);
  const [optimisticReactions, setOptimisticReactions] = useState<
    Record<string, { emoji: string; userIds: string[] }[]>
  >({});
  const [optimisticPins, setOptimisticPins] = useState<Record<string, boolean>>({});
  const [memberProfiles, setMemberProfiles] = useState<Record<string, Author>>({});
  const [availableConnections, setAvailableConnections] = useState<Author[]>([]);
  const [loadingChats, setLoadingChats] = useState(true);

  // Composer states
  const [messageText, setMessageText] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedFilePreview, setUploadedFilePreview] = useState<string | null>(null);
  const [stagedSharedItem, setStagedSharedItem] = useState<SharedChatItem | null>(null);
  const [isSending, setIsSending] = useState(false);

  // Interactive UI states
  const [showComposerMenu, setShowComposerMenu] = useState(false);
  const [sharePickerOpen, setSharePickerOpen] = useState(false);
  const [sharePickerTab, setSharePickerTab] = useState<SharedItemKind>('post');
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showInChatSearch, setShowInChatSearch] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [activeImageLightbox, setActiveImageLightbox] = useState<string | null>(null);

  // Modals: New Chat & Group Creator
  const [showNewChat, setShowNewChat] = useState(false);
  const [showGroupCreator, setShowGroupCreator] = useState(false);
  const [modalSearchQuery, setModalSearchQuery] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');
  const [selectedGroupType, setSelectedGroupType] = useState<ChatType>('group');
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);

  // Refs
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerMenuRef = useRef<HTMLDivElement>(null);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Sync deep-linked ?chatId changes
  useEffect(() => {
    if (urlChatId && urlChatId !== selectedChatId) {
      setSelectedChatId(urlChatId);
      setIsMobileListVisible(false);
    }
  }, [urlChatId]);

  // Subscribe to user chats
  useEffect(() => {
    if (!user) return;
    setLoadingChats(true);
    const unsub = ChatService.subscribeToUserChats(
      user.uid,
      (data) => {
        setChats(data);
        setLoadingChats(false);
      },
      () => setLoadingChats(false)
    );
    return () => unsub();
  }, [user]);

  // Subscribe to active chat messages (ONLY depends on selectedChatId — fixes re-sub loop!)
  useEffect(() => {
    if (!selectedChatId) {
      setActiveMessages([]);
      return;
    }

    const unsub = ChatService.subscribeToMessages(selectedChatId, (msgs) => {
      setActiveMessages(msgs);
    });

    if (user?.uid) {
      ChatService.markAsRead(selectedChatId, user.uid);
    }

    return () => unsub();
  }, [selectedChatId, user?.uid]);

  // Mark as read when new incoming messages arrive while chat is open
  useEffect(() => {
    if (!selectedChatId || !user?.uid || activeMessages.length === 0) return;
    const last = activeMessages[activeMessages.length - 1];
    if (last && last.senderId !== user.uid) {
      ChatService.markAsRead(selectedChatId, user.uid);
    }
  }, [activeMessages.length, selectedChatId, user?.uid]);

  // Fetch user connections once
  useEffect(() => {
    if (user) {
      ChatService.getUserConnections(user.uid).then(setAvailableConnections);
    }
  }, [user]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === selectedChatId) || null,
    [chats, selectedChatId]
  );

  // Fetch member profiles for active chat (enables real names & avatars in groups!)
  useEffect(() => {
    if (!activeChat?.members?.length) return;
    ChatService.getUsersByIds(activeChat.members).then((profiles) => {
      setMemberProfiles((prev) => ({ ...prev, ...profiles }));
    });
  }, [activeChat?.id, activeChat?.members?.length]);

  // Click outside listeners & global create-group event
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (composerMenuRef.current && !composerMenuRef.current.contains(target)) {
        setShowComposerMenu(false);
      }
      if (headerMenuRef.current && !headerMenuRef.current.contains(target)) {
        setShowHeaderMenu(false);
      }
    };

    const handleCreateGroupEvent = () => setShowGroupCreator(true);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('thoth:create-group', handleCreateGroupEvent);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('thoth:create-group', handleCreateGroupEvent);
    };
  }, []);

  // Lock body scroll on mobile only
  useEffect(() => {
    const handleResize = () => {
      document.body.style.overflow = window.innerWidth < 1024 ? 'hidden' : '';
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      document.body.style.overflow = '';
    };
  }, []);

  // File image preview lifecycle
  useEffect(() => {
    if (uploadedFile && uploadedFile.type.startsWith('image/')) {
      const url = URL.createObjectURL(uploadedFile);
      setUploadedFilePreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setUploadedFilePreview(null);
  }, [uploadedFile]);

  // Auto-scroll to bottom on new messages (unless user scrolled far up)
  useEffect(() => {
    if (!showScrollBottom) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeMessages.length, selectedChatId]);

  const handleMessagesScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 240);
  };

  const scrollToMessage = useCallback((messageId: string) => {
    const node = msgRefs.current[messageId];
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(messageId);
      window.setTimeout(() => setHighlightedMsgId(null), 1600);
    }
  }, []);

  const currentSenderMeta = useMemo(() => {
    const name = userProfile?.fullName || userProfile?.name || user?.displayName || 'Estudante';
    const avatar = resolveUserAvatar(userProfile?.photoURL, name, user?.photoURL);
    return { name, avatar };
  }, [user, userProfile]);

  const getSenderMeta = useCallback(
    (msg: ChatMessage) => {
      if (msg.senderId === user?.uid) {
        return { ...currentSenderMeta, status: 'active' as const };
      }
      const cached = memberProfiles[msg.senderId];
      if (cached) {
        return { name: cached.name, avatar: cached.avatar, status: getAccountStatus(cached) };
      }
      if (activeChat?.type === 'direct') {
        return { name: activeChat.name, avatar: activeChat.avatar, status: getAccountStatus(activeChat) };
      }
      return {
        name: msg.senderName || 'Participante',
        avatar: resolveUserAvatar(msg.senderAvatar, msg.senderName || 'Participante'),
        status: 'active' as const,
      };
    },
    [user?.uid, currentSenderMeta, memberProfiles, activeChat]
  );

  // Filtered chats & search results
  const isDisciplineChat = useCallback((chat: ChatGroup) => {
    return Boolean(chat.disciplineId || chat.tags?.includes('disciplina'));
  }, []);

  const archivedCount = useMemo(
    () => chats.filter((c) => Boolean(c.archived)).length,
    [chats]
  );

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chats.filter((chat) => {
      if (messageFilter === 'archived') {
        if (!chat.archived) return false;
      } else {
        if (chat.archived) return false;
      }

      if (messageFilter === 'direct' && chat.type !== 'direct') return false;
      if (messageFilter === 'group' && (chat.type === 'direct' || isDisciplineChat(chat))) return false;
      if (messageFilter === 'study' && !isDisciplineChat(chat)) return false;
      if (messageFilter === 'unread' && !(chat.unreadCount && chat.unreadCount > 0)) return false;

      if (!q) return true;
      return (
        (chat.name || '').toLowerCase().includes(q) ||
        (chat.description || '').toLowerCase().includes(q) ||
        (chat.course || '').toLowerCase().includes(q) ||
        (chat.lastMessage?.text || '').toLowerCase().includes(q)
      );
    });
  }, [chats, messageFilter, searchQuery, isDisciplineChat]);

  const searchNewConnections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const existingDirectPeerIds = new Set(
      chats.filter((c) => c.type === 'direct' && c.peerId).map((c) => c.peerId!)
    );
    return availableConnections.filter(
      (c) =>
        !existingDirectPeerIds.has(c.id) &&
        (c.name.toLowerCase().includes(q) || (c.username || '').toLowerCase().includes(q))
    );
  }, [availableConnections, chats, searchQuery]);

  const filteredModalConnections = useMemo(() => {
    const q = modalSearchQuery.trim().toLowerCase();
    if (!q) return availableConnections;
    return availableConnections.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.username || '').toLowerCase().includes(q)
    );
  }, [availableConnections, modalSearchQuery]);

  // Mescla reações e fixações vindas do doc da mensagem, do doc do chat (fallback) e do estado otimista
  const resolvedMessages = useMemo(() => {
    return activeMessages.map((msg) => {
      const chatReactionFallback = activeChat?.messageReactions?.[msg.id];
      const mergedReactions =
        optimisticReactions[msg.id] !== undefined
          ? optimisticReactions[msg.id]
          : chatReactionFallback !== undefined
            ? chatReactionFallback
            : (msg.reactions || []);

      const mergedPinned =
        optimisticPins[msg.id] !== undefined
          ? optimisticPins[msg.id]
          : Boolean(msg.pinned || activeChat?.pinnedMessageIds?.includes(msg.id));

      return {
        ...msg,
        reactions: mergedReactions,
        pinned: mergedPinned,
      };
    });
  }, [activeMessages, activeChat?.messageReactions, activeChat?.pinnedMessageIds, optimisticReactions, optimisticPins]);

  const pinnedMessages = useMemo(
    () => resolvedMessages.filter((m) => m.pinned),
    [resolvedMessages]
  );

  const visibleMessages = useMemo(() => {
    const q = inChatSearch.trim().toLowerCase();
    if (!showInChatSearch || !q) return resolvedMessages;
    return resolvedMessages.filter(
      (m) =>
        (m.text || '').toLowerCase().includes(q) ||
        (m.sharedItem?.title || '').toLowerCase().includes(q) ||
        (m.sharedItem?.description || '').toLowerCase().includes(q)
    );
  }, [resolvedMessages, showInChatSearch, inChatSearch]);

  const totalUnreadCount = useMemo(
    () => chats.reduce((acc, c) => acc + (c.archived ? 0 : (c.unreadCount || 0)), 0),
    [chats]
  );

  const activeChatPeerStatus = useMemo(
    () => (activeChat?.type === 'direct' ? getAccountStatus(activeChat) : 'active'),
    [activeChat]
  );
  const isActiveChatBlocked = activeChatPeerStatus === 'deleted' || activeChatPeerStatus === 'suspended';

  const canSend =
    Boolean(selectedChatId) &&
    !isActiveChatBlocked &&
    !isSending &&
    (Boolean(messageText.trim()) || Boolean(uploadedFile) || Boolean(stagedSharedItem));

  const handleSelectChat = (chat: ChatGroup) => {
    setSelectedChatId(chat.id);
    setIsMobileListVisible(false);
    setShowHeaderMenu(false);
    setShowInChatSearch(false);
    setInChatSearch('');
    setReactionPickerMsgId(null);
    setActiveActionMsgId(null);
    setOptimisticReactions({});
    setOptimisticPins({});
    setReplyingTo(null);
    setEditingMessage(null);
    setSearchParams({ chatId: chat.id }, { replace: true });
  };

  const handleSendMessage = async () => {
    if (!canSend || !selectedChatId || !user) return;

    setIsSending(true);
    try {
      if (editingMessage) {
        await ChatService.editMessage(selectedChatId, editingMessage.id, messageText.trim());
        setEditingMessage(null);
        setMessageText('');
        toast.success('Mensagem editada.');
        return;
      }

      let attachments: ChatMessage['attachments'];
      let type: ChatMessage['type'] = 'text';

      if (uploadedFile) {
        const uploaded = await ChatService.uploadAttachment(selectedChatId, user.uid, uploadedFile);
        attachments = [uploaded];
        type = uploaded.type.startsWith('image/') ? 'image' : 'file';
      }

      if (stagedSharedItem) {
        type = 'shared_item';
      }

      const payload: Omit<ChatMessage, 'id' | 'timestamp'> = {
        senderId: user.uid,
        senderName: currentSenderMeta.name,
        senderAvatar: currentSenderMeta.avatar,
        text: messageText.trim(),
        status: 'sent',
        type,
      };

      if (attachments) payload.attachments = attachments;
      if (stagedSharedItem) payload.sharedItem = stagedSharedItem;
      if (replyingTo) {
        const replySender = getSenderMeta(replyingTo);
        payload.replyToId = replyingTo.id;
        payload.replyPreview = {
          id: replyingTo.id,
          text:
            replyingTo.text?.trim() ||
            replyingTo.sharedItem?.title ||
            replyingTo.attachments?.[0]?.name ||
            'Mensagem',
          senderName: replySender.name,
          type: replyingTo.type,
        };
      }

      await ChatService.sendMessage(selectedChatId, payload, activeChat?.members);

      setMessageText('');
      setUploadedFile(null);
      setStagedSharedItem(null);
      setReplyingTo(null);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (error: any) {
      console.error('Error sending message:', error);
      toast.error(error?.message || 'Não foi possível enviar a mensagem.');
    } finally {
      setIsSending(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim() || selectedUsers.length === 0 || !user || isCreatingGroup) return;
    setIsCreatingGroup(true);
    try {
      const groupId = await ChatService.createGroup({
        name: newGroupName.trim(),
        description: newGroupDescription.trim(),
        avatar: `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(newGroupName.trim())}`,
        type: selectedGroupType,
        members: [user.uid, ...selectedUsers],
        adminId: user.uid,
        tags: [selectedGroupType],
        muted: false,
        pinned: false,
      });

      await ChatService.sendMessage(
        groupId,
        {
          senderId: 'system',
          text: `Grupo "${newGroupName.trim()}" criado por ${currentSenderMeta.name}.`,
          status: 'read',
          type: 'announcement',
        },
        [user.uid, ...selectedUsers]
      );

      setSelectedChatId(groupId);
      setIsMobileListVisible(false);
      setShowGroupCreator(false);
      setNewGroupName('');
      setNewGroupDescription('');
      setSelectedUsers([]);
      setModalSearchQuery('');
      setSearchParams({ chatId: groupId }, { replace: true });
      toast.success('Grupo criado!');
    } catch (error) {
      console.error('Error creating group:', error);
      toast.error('Erro ao criar grupo.');
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const handleStartDirectChat = async (targetUser: Author) => {
    if (!user) return;
    try {
      const chatId = await ChatService.getOrCreateDirectChat(user.uid, targetUser.id, targetUser);
      setSelectedChatId(chatId);
      setShowNewChat(false);
      setSearchQuery('');
      setModalSearchQuery('');
      setIsMobileListVisible(false);
      setSearchParams({ chatId }, { replace: true });
    } catch (error) {
      console.error('Error starting chat:', error);
      toast.error('Erro ao iniciar conversa.');
    }
  };

  const handleReaction = async (messageId: string, reactionId: string) => {
    if (!selectedChatId || !user) return;
    const msg = resolvedMessages.find((m) => m.id === messageId);
    if (!msg) return;

    const previousReactions = msg.reactions || [];
    const nextReactions = ChatService.computeNextReactions(reactionId, user.uid, previousReactions);

    // Atualização otimista instantânea
    setReactionPickerMsgId(null);
    setActiveActionMsgId(null);
    setOptimisticReactions((prev) => ({ ...prev, [messageId]: nextReactions }));

    try {
      await ChatService.addReaction(selectedChatId, messageId, reactionId, user.uid, previousReactions);
      window.setTimeout(() => {
        setOptimisticReactions((prev) => {
          const next = { ...prev };
          delete next[messageId];
          return next;
        });
      }, 300);
    } catch (error) {
      console.error('Erro ao salvar reação:', error);
      setOptimisticReactions((prev) => ({ ...prev, [messageId]: previousReactions }));
      toast.error('Não foi possível salvar sua reação.');
    }
  };

  const handlePinMessage = async (msg: ChatMessage) => {
    if (!selectedChatId) return;
    const nextPinned = !msg.pinned;
    setOptimisticPins((prev) => ({ ...prev, [msg.id]: nextPinned }));
    try {
      await ChatService.togglePinMessage(selectedChatId, msg.id, nextPinned);
      toast.success(nextPinned ? 'Mensagem fixada no topo.' : 'Mensagem desafixada.');
      window.setTimeout(() => {
        setOptimisticPins((prev) => {
          const next = { ...prev };
          delete next[msg.id];
          return next;
        });
      }, 300);
    } catch (error) {
      console.error('Erro ao fixar mensagem:', error);
      setOptimisticPins((prev) => ({ ...prev, [msg.id]: Boolean(msg.pinned) }));
      toast.error('Não foi possível alterar fixação da mensagem.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedChatId || !deleteTargetId) return;
    try {
      await ChatService.deleteMessage(selectedChatId, deleteTargetId);
      toast.success('Mensagem apagada.');
    } catch {
      toast.error('Erro ao apagar mensagem.');
    } finally {
      setDeleteTargetId(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast.error('Arquivo muito grande. Limite de 15 MB.');
      return;
    }
    setUploadedFile(file);
    e.target.value = '';
  };

  const openSharePicker = (tab: SharedItemKind) => {
    setSharePickerTab(tab);
    setShowComposerMenu(false);
    setSharePickerOpen(true);
  };

  const renderMessageBody = (msg: ChatMessage, isOwn: boolean) => {
    if (msg.type === 'announcement' || msg.senderId === 'system') {
      return (
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300">
          <Sparkles size={11} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400" />
          <span>{msg.text}</span>
        </div>
      );
    }

    const attachment = msg.attachments?.[0];

    return (
      <div className="space-y-2">
        {/* Quoted Reply Preview */}
        {msg.replyPreview && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              scrollToMessage(msg.replyPreview!.id);
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded-xl border-l-2 transition-opacity hover:opacity-90 ${
              isOwn
                ? 'bg-black/15 border-emerald-200 text-white/90'
                : 'bg-slate-100/90 dark:bg-white/5 border-[#006c55] dark:border-emerald-400 text-slate-600 dark:text-slate-300'
            }`}
          >
            <p className={`text-[10px] font-semibold truncate ${isOwn ? 'text-emerald-200' : 'text-[#006c55] dark:text-emerald-400'}`}>
              {msg.replyPreview.senderName || 'Mensagem'}
            </p>
            <p className="text-[11px] line-clamp-1 opacity-85">{msg.replyPreview.text}</p>
          </button>
        )}

        {/* Shared Item Rich Card */}
        {msg.sharedItem && (
          <SharedItemCard item={msg.sharedItem} isOwnMessage={isOwn} />
        )}

        {/* Image Attachment */}
        {attachment && (msg.type === 'image' || attachment.type?.startsWith('image/')) && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (attachment.url && attachment.url !== '#') {
                setActiveImageLightbox(attachment.url);
              }
            }}
            className="rounded-xl overflow-hidden border border-black/10 dark:border-white/10 max-w-[260px] cursor-zoom-in"
          >
            <img
              src={attachment.url}
              alt={attachment.name}
              className="w-full max-h-[260px] object-cover hover:scale-[1.02] transition-transform duration-300"
            />
          </div>
        )}

        {/* File Attachment */}
        {attachment && msg.type !== 'image' && !attachment.type?.startsWith('image/') && (
          <a
            href={attachment.url !== '#' ? attachment.url : undefined}
            target="_blank"
            rel="noopener noreferrer"
            download={attachment.name}
            onClick={(e) => {
              e.stopPropagation();
              if (!attachment.url || attachment.url === '#') {
                e.preventDefault();
                toast.info('Arquivo antigo sem link de download.');
              }
            }}
            className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all ${
              isOwn
                ? 'bg-white/15 border-white/20 text-white hover:bg-white/20'
                : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 hover:border-[#006c55]/40'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                isOwn ? 'bg-white/15 text-white' : 'bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-400'
              }`}
            >
              <FileText size={16} strokeWidth={1.75} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[12px] font-semibold truncate leading-tight">{attachment.name}</p>
              {attachment.size && (
                <p className={`text-[10px] mt-0.5 ${isOwn ? 'text-white/75' : 'text-slate-400'}`}>
                  {attachment.size}
                </p>
              )}
            </div>
            <Download size={14} strokeWidth={1.75} className="shrink-0 opacity-80" />
          </a>
        )}

        {/* Text Content */}
        {msg.text && (
          <p className="text-[13.5px] leading-[1.45] font-normal whitespace-pre-wrap break-words">
            {msg.text}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3 lg:gap-4 h-[calc(100dvh-150px)] lg:h-[calc(100vh-148px)] animate-in fade-in duration-300">
      {/* Desktop Editorial Header */}
      <div className="thoth-page-header shrink-0 hidden lg:flex items-center justify-between">
        <div>
          <h1 className="text-[28px] font-semibold text-slate-900 dark:text-white tracking-[-0.025em] leading-none">
            Mensagens
          </h1>
          <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
            comunicação acadêmica · reações & compartilhamento
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewChat(true)}
            className="h-9 px-3.5 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 text-[12px] font-medium flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
          >
            <MessageSquare size={14} strokeWidth={1.75} />
            <span>Nova Conversa</span>
          </button>
          <button
            type="button"
            onClick={() => setShowGroupCreator(true)}
            className="h-9 px-4 rounded-full bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[12px] font-semibold flex items-center gap-1.5 shadow-md shadow-[#006c55]/20 dark:shadow-emerald-500/20 transition-all active:scale-95"
          >
            <Users size={14} strokeWidth={1.75} />
            <span>Novo Grupo</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Container */}
      <div className="fixed inset-x-0 bottom-0 top-[134px] sm:top-[142px] z-40 flex flex-col lg:static lg:z-auto lg:flex-1 lg:flex-row lg:gap-4 lg:overflow-hidden lg:min-h-0">
        {/* LEFT COLUMN: Conversations Sidebar */}
        <aside
          className={`w-full lg:w-[340px] shrink-0 flex flex-col liquid-glass rounded-t-[24px] lg:rounded-[24px] border border-white/40 dark:border-white/10 shadow-2xl overflow-hidden h-full ${
            !isMobileListVisible ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Sidebar Header & Search */}
          <div className="p-3 border-b border-slate-200/60 dark:border-white/10 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2 lg:hidden">
              <div className="flex flex-col">
                <h2 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                  Conversas
                </h2>
                <span className="text-[9.5px] uppercase tracking-[0.2em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
                  {chats.length} ativas
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center active:scale-95"
                  title="Nova conversa"
                >
                  <MessageSquare size={14} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowGroupCreator(true)}
                  className="w-8 h-8 rounded-full bg-[#006c55] dark:bg-emerald-500 text-white dark:text-slate-950 flex items-center justify-center active:scale-95"
                  title="Novo grupo"
                >
                  <Users size={14} strokeWidth={1.75} />
                </button>
              </div>
            </div>

            <div className="relative">
              <Search
                size={14}
                strokeWidth={1.75}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar conversas ou pessoas..."
                className="w-full h-9 pl-9 pr-8 rounded-xl bg-white/85 dark:bg-slate-800/75 border border-slate-200/75 dark:border-white/10 text-[16px] md:text-[12.5px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', label: 'Todas' },
                { id: 'direct', label: 'Diretas' },
                { id: 'group', label: 'Grupos' },
                { id: 'study', label: 'Disciplinas' },
                { id: 'unread', label: totalUnreadCount > 0 ? `Não lidas (${totalUnreadCount})` : 'Não lidas' },
                ...(archivedCount > 0 ? [{ id: 'archived', label: `Arquivadas (${archivedCount})` }] : []),
              ].map((tab) => {
                const isActive = messageFilter === tab.id;
                return (
                  <button
                    type="button"
                    key={tab.id}
                    onClick={() => setMessageFilter(tab.id as any)}
                    className={`relative px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'text-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/5'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="chat-list-filter-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#006c55] dark:bg-emerald-400"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conversations List */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-2 space-y-1 pb-20 lg:pb-2">
            {loadingChats ? (
              <div className="space-y-2 p-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/50 dark:bg-white/5 animate-pulse">
                    <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-28 bg-slate-200 dark:bg-slate-700 rounded" />
                      <div className="h-2.5 w-40 bg-slate-200/70 dark:bg-slate-800 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredChats.length === 0 && searchNewConnections.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10">
                <div className="w-12 h-12 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center mb-3 text-slate-400">
                  <MessageSquare size={20} strokeWidth={1.6} />
                </div>
                <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                  {searchQuery ? 'Nenhum resultado' : 'Nenhuma conversa ainda'}
                </p>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1 mb-4 max-w-[210px]">
                  Inicie um bate-papo com colegas ou monte um grupo de estudos.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewChat(true)}
                    className="h-8 px-3.5 rounded-full bg-[#006c55] dark:bg-emerald-500 text-white dark:text-slate-950 text-[11.5px] font-semibold shadow-sm active:scale-95 transition-all"
                  >
                    Nova Conversa
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGroupCreator(true)}
                    className="h-8 px-3.5 rounded-full bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-white/10 text-[11.5px] font-medium active:scale-95 transition-all"
                  >
                    Criar Grupo
                  </button>
                </div>
              </div>
            ) : (
              <>
                {filteredChats.map((chat) => {
                  const isSelected = selectedChatId === chat.id;
                  const unread = chat.unreadCount || 0;
                  const isSwiped = swipedChatId === chat.id;
                  return (
                    <SwipeableCard
                      key={chat.id}
                      isOpen={isSwiped}
                      onOpenChange={(open) => setSwipedChatId(open ? chat.id : null)}
                      trayWidth={172}
                      tray={
                        <>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!user) return;
                              await ChatService.togglePinChat(chat.id, user.uid, Boolean(chat.pinned));
                              setSwipedChatId(null);
                              toast.success(chat.pinned ? 'Conversa desafixada.' : 'Conversa fixada no topo.');
                            }}
                            className="flex flex-col items-center justify-center gap-0.5 w-9 h-12 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                            title={chat.pinned ? 'Desafixar conversa' : 'Fixar conversa'}
                          >
                            <Pin size={13} strokeWidth={1.85} className={chat.pinned ? 'text-amber-300' : 'text-emerald-300'} />
                            <span className="text-[8px] font-medium">{chat.pinned ? 'Desf.' : 'Fixar'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!user) return;
                              await ChatService.toggleMuteChat(chat.id, user.uid, Boolean(chat.muted));
                              setSwipedChatId(null);
                              toast.success(chat.muted ? 'Notificações ativadas.' : 'Conversa silenciada.');
                            }}
                            className="flex flex-col items-center justify-center gap-0.5 w-9 h-12 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                            title={chat.muted ? 'Ativar notificações' : 'Silenciar conversa'}
                          >
                            {chat.muted ? (
                              <Bell size={13} strokeWidth={1.85} className="text-sky-300" />
                            ) : (
                              <BellOff size={13} strokeWidth={1.85} className="text-slate-300" />
                            )}
                            <span className="text-[8px] font-medium">{chat.muted ? 'Som' : 'Mudo'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!user) return;
                              if (unread > 0) {
                                await ChatService.markAsRead(chat.id, user.uid);
                                toast.success('Marcada como lida.');
                              } else {
                                await ChatService.markAsUnread(chat.id, user.uid);
                                toast.success('Marcada como não lida.');
                              }
                              setSwipedChatId(null);
                            }}
                            className="flex flex-col items-center justify-center gap-0.5 w-9 h-12 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                            title={unread > 0 ? 'Marcar como lida' : 'Marcar como não lida'}
                          >
                            {unread > 0 ? (
                              <CheckCheck size={13} strokeWidth={1.85} className="text-emerald-300" />
                            ) : (
                              <Mail size={13} strokeWidth={1.85} className="text-violet-300" />
                            )}
                            <span className="text-[8px] font-medium">{unread > 0 ? 'Lida' : 'Não l.'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!user) return;
                              await ChatService.toggleArchiveChat(chat.id, user.uid, Boolean(chat.archived));
                              setSwipedChatId(null);
                              if (!chat.archived && selectedChatId === chat.id) {
                                setSelectedChatId(null);
                              }
                              toast.success(chat.archived ? 'Conversa restaurada.' : 'Conversa arquivada.');
                            }}
                            className="flex flex-col items-center justify-center gap-0.5 w-9 h-12 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                            title={chat.archived ? 'Restaurar conversa' : 'Arquivar conversa'}
                          >
                            <Archive size={13} strokeWidth={1.85} className="text-amber-300" />
                            <span className="text-[8px] font-medium">{chat.archived ? 'Rest.' : 'Arq.'}</span>
                          </button>
                        </>
                      }
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (isSwiped) {
                            setSwipedChatId(null);
                            return;
                          }
                          handleSelectChat(chat);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectChat(chat);
                          }
                        }}
                        className={`w-full flex items-center gap-2.5 p-2.5 rounded-2xl text-left transition-all border cursor-pointer group/chatrow ${
                          isSelected
                            ? 'bg-[#006c55] dark:bg-emerald-700 border-[#006c55] dark:border-emerald-500 text-white shadow-md shadow-[#006c55]/15'
                            : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border-slate-200/70 dark:border-white/10'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <img
                            src={chat.avatar}
                            alt={chat.name}
                            className="w-10 h-10 rounded-full object-cover border border-white/80 dark:border-white/15 bg-white dark:bg-slate-800"
                          />
                          {isDisciplineChat(chat) ? (
                            <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#006c55] dark:bg-emerald-500 text-white dark:text-slate-950 border border-white dark:border-slate-900 flex items-center justify-center" title="Grupo da Disciplina">
                              <GraduationCap size={9} strokeWidth={2} />
                            </div>
                          ) : chat.type !== 'direct' && (
                            <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-950 border border-white dark:border-slate-900 flex items-center justify-center">
                              <Users size={8} strokeWidth={2} />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1 min-w-0">
                              {chat.pinned && (
                                <Pin
                                  size={10}
                                  strokeWidth={2}
                                  className={isSelected ? 'text-emerald-200 shrink-0' : 'text-[#006c55] dark:text-emerald-400 shrink-0'}
                                />
                              )}
                              <h4
                                className={`text-[13px] font-semibold truncate leading-tight ${
                                  isSelected ? 'text-white' : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {chat.name}
                              </h4>
                              {chat.type === 'direct' && (
                                <AccountStatusBadge
                                  status={getAccountStatus(chat)}
                                  inverted={isSelected}
                                />
                              )}
                              {isDisciplineChat(chat) && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[8.5px] font-semibold uppercase tracking-wider shrink-0 ${
                                    isSelected
                                      ? 'bg-white/20 text-white'
                                      : 'bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-400/25'
                                  }`}
                                >
                                  {chat.course || 'Disciplina'}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`text-[10px] font-medium tabular-nums ${
                                  isSelected ? 'text-white/75' : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {formatChatListTime(chat.lastMessage?.timestamp)}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSwipedChatId(isSwiped ? null : chat.id);
                                }}
                                className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                                  isSelected
                                    ? 'text-white/70 hover:bg-white/15 hover:text-white'
                                    : 'text-slate-400 hover:bg-slate-200/80 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white'
                                }`}
                                title="Opções da conversa (ou arraste para a esquerda)"
                              >
                                <MoreVertical size={11} strokeWidth={1.85} />
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p
                              className={`text-[11.5px] truncate ${
                                isSelected
                                  ? 'text-white/85'
                                  : unread > 0
                                    ? 'text-slate-800 dark:text-slate-200 font-medium'
                                    : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {chat.lastMessage?.text || 'Toque para iniciar a conversa'}
                            </p>

                            <div className="flex items-center gap-1 shrink-0">
                              {chat.muted && (
                                <BellOff
                                  size={11}
                                  strokeWidth={1.75}
                                  className={isSelected ? 'text-white/70' : 'text-slate-400'}
                                />
                              )}
                              {unread > 0 && !isSelected && (
                                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#006c55] dark:bg-emerald-500 text-white dark:text-slate-950 text-[10px] font-semibold flex items-center justify-center tabular-nums">
                                  {unread > 9 ? '9+' : unread}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </SwipeableCard>
                  );
                })}

                {/* Matching connections without active DM */}
                {searchNewConnections.length > 0 && (
                  <div className="pt-2">
                    <p className="px-2 pb-1 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                      Suas conexões
                    </p>
                    <div className="space-y-1">
                      {searchNewConnections.map((conn) => (
                        <div
                          key={conn.id}
                          className="flex items-center justify-between gap-2.5 p-2 rounded-2xl bg-white/60 dark:bg-slate-900/40 border border-slate-200/60 dark:border-white/5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={conn.avatar}
                              alt={conn.name}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200/80 dark:border-white/10"
                            />
                            <div className="min-w-0">
                              <p className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {conn.name}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">
                                {conn.username ? `@${conn.username}` : 'Conexão'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleStartDirectChat(conn)}
                            className="h-7 px-2.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 hover:bg-[#006c55] hover:text-white text-[10.5px] font-semibold transition-all shrink-0"
                          >
                            Conversar
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: Active Chat Panel */}
        <section
          className={`flex-1 flex flex-col liquid-glass rounded-t-[24px] lg:rounded-[24px] border border-white/40 dark:border-white/10 shadow-2xl overflow-hidden relative h-full ${
            isMobileListVisible ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Chat Header */}
          <div className="px-3.5 lg:px-5 py-3 border-b border-slate-200/60 dark:border-white/10 bg-white/65 dark:bg-slate-900/65 backdrop-blur-xl flex items-center justify-between gap-2 shrink-0 z-20">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsMobileListVisible(true)}
                className="lg:hidden w-8 h-8 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 active:scale-95"
                title="Voltar para conversas"
              >
                <ArrowLeft size={16} strokeWidth={1.75} />
              </button>

              {activeChat ? (
                <div
                  onClick={() => {
                    if (activeChat.type === 'direct' && activeChat.peerUsername && !activeChat.peerDeleted) {
                      navigate(`/${activeChat.peerUsername}`);
                    } else if (activeChat.disciplineId) {
                      navigate(`/disciplinas/${activeChat.disciplineId}`);
                    }
                  }}
                  className={`flex items-center gap-2.5 min-w-0 ${
                    (activeChat.type === 'direct' && activeChat.peerUsername && !activeChat.peerDeleted) || activeChat.disciplineId
                      ? 'cursor-pointer group/peer'
                      : ''
                  }`}
                >
                  <img
                    src={activeChat.avatar}
                    alt={activeChat.name}
                    className="w-9 h-9 lg:w-10 lg:h-10 rounded-full object-cover border border-slate-200/80 dark:border-white/15 bg-white dark:bg-slate-800 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3 className="text-[14.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight truncate group-hover/peer:text-[#006c55] dark:group-hover/peer:text-emerald-400 transition-colors">
                        {activeChat.name}
                      </h3>
                      {activeChat.type === 'direct' && (
                        <AccountStatusBadge status={activeChatPeerStatus} size="sm" />
                      )}
                      {isDisciplineChat(activeChat) && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-400/25 text-[#006c55] dark:text-emerald-300 text-[9px] font-semibold shrink-0">
                          <GraduationCap size={9.5} strokeWidth={1.85} />
                          <span>{activeChat.course || 'Disciplina'}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {activeChat.type === 'direct'
                        ? activeChat.peerUsername
                          ? `@${activeChat.peerUsername}`
                          : 'Conversa direta'
                        : `${activeChat.members?.length || 0} participantes${activeChat.description ? ` · ${activeChat.description}` : ''}`}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 flex items-center justify-center text-slate-400">
                    <MessageSquare size={15} strokeWidth={1.6} />
                  </div>
                  <div>
                    <h3 className="text-[13.5px] font-semibold text-slate-500 dark:text-slate-400">
                      Selecione uma conversa
                    </h3>
                  </div>
                </div>
              )}
            </div>

            {activeChat && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowInChatSearch((prev) => !prev);
                    setInChatSearch('');
                  }}
                  className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all active:scale-95 ${
                    showInChatSearch
                      ? 'bg-[#006c55] border-[#006c55] text-white'
                      : 'bg-white/75 dark:bg-slate-800/75 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400'
                  }`}
                  title="Buscar na conversa"
                >
                  <Search size={14} strokeWidth={1.75} />
                </button>

                <div className="relative" ref={headerMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowHeaderMenu((prev) => !prev)}
                    className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95"
                    title="Opções da conversa"
                  >
                    <MoreVertical size={15} strokeWidth={1.75} />
                  </button>

                  <AnimatePresence>
                    {showHeaderMenu && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: -6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -6 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-1.5 w-48 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/75 dark:border-white/15 shadow-2xl py-1.5 z-50"
                      >
                        {activeChat.type === 'direct' && activeChat.peerUsername && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowHeaderMenu(false);
                              navigate(`/${activeChat.peerUsername}`);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                          >
                            <ExternalLink size={13} strokeWidth={1.75} className="text-slate-400" />
                            <span>Ver perfil</span>
                          </button>
                        )}
                        {activeChat.disciplineId && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowHeaderMenu(false);
                              navigate(`/disciplinas/${activeChat.disciplineId}`);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                          >
                            <GraduationCap size={13} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400" />
                            <span>Ir para a disciplina</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!user) return;
                            await ChatService.togglePinChat(activeChat.id, user.uid, Boolean(activeChat.pinned));
                            setShowHeaderMenu(false);
                            toast.success(activeChat.pinned ? 'Conversa desafixada.' : 'Conversa fixada no topo.');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                        >
                          <Pin size={13} strokeWidth={1.75} className="text-slate-400" />
                          <span>{activeChat.pinned ? 'Desafixar conversa' : 'Fixar conversa'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!user) return;
                            await ChatService.toggleMuteChat(activeChat.id, user.uid, Boolean(activeChat.muted));
                            setShowHeaderMenu(false);
                            toast.success(activeChat.muted ? 'Notificações ativadas.' : 'Conversa silenciada.');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                        >
                          {activeChat.muted ? (
                            <Bell size={13} strokeWidth={1.75} className="text-slate-400" />
                          ) : (
                            <BellOff size={13} strokeWidth={1.75} className="text-slate-400" />
                          )}
                          <span>{activeChat.muted ? 'Ativar notificações' : 'Silenciar'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowHeaderMenu(false);
                            openSharePicker('post');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                        >
                          <Sparkles size={13} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400" />
                          <span>Enviar item da Thoth</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>

          {/* Collapsible In-Chat Search */}
          <AnimatePresence>
            {showInChatSearch && activeChat && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden border-b border-slate-200/60 dark:border-white/10 bg-white/75 dark:bg-slate-900/75 px-4 py-2 shrink-0"
              >
                <div className="flex items-center gap-2">
                  <Search size={13} strokeWidth={1.75} className="text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={inChatSearch}
                    onChange={(e) => setInChatSearch(e.target.value)}
                    placeholder="Filtrar mensagens nesta conversa..."
                    autoFocus
                    className="flex-1 bg-transparent text-[16px] md:text-[12.5px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
                  />
                  {inChatSearch && (
                    <span className="text-[10.5px] font-medium text-[#006c55] dark:text-emerald-400 tabular-nums">
                      {visibleMessages.length} encontrada(s)
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowInChatSearch(false);
                      setInChatSearch('');
                    }}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pinned Message Banner */}
          <AnimatePresence>
            {activeChat && pinnedMessages.length > 0 && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden border-b border-amber-200/60 dark:border-amber-400/20 bg-amber-50/75 dark:bg-amber-500/10 px-4 py-1.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => scrollToMessage(pinnedMessages[pinnedMessages.length - 1].id)}
                  className="w-full flex items-center justify-between gap-2 text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Pin size={12} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="text-[11px] font-medium text-amber-900 dark:text-amber-200 truncate">
                      {pinnedMessages[pinnedMessages.length - 1].text ||
                        pinnedMessages[pinnedMessages.length - 1].sharedItem?.title ||
                        'Mensagem fixada'}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0 tabular-nums">
                    {pinnedMessages.length} fixada{pinnedMessages.length > 1 ? 's' : ''}
                  </span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Messages Feed */}
          <div
            ref={messagesContainerRef}
            onScroll={handleMessagesScroll}
            onClick={() => {
              setReactionPickerMsgId(null);
              setActiveActionMsgId(null);
            }}
            className="flex-1 overflow-y-auto px-3.5 lg:px-5 py-4 space-y-2 no-scrollbar relative"
          >
            {!selectedChatId ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6">
                <div className="w-16 h-16 rounded-2xl bg-white/80 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 flex items-center justify-center mb-4 shadow-sm text-[#006c55] dark:text-emerald-400">
                  <MessageSquare size={26} strokeWidth={1.5} />
                </div>
                <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] mb-1.5">
                  Central de Mensagens Thoth
                </h3>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed mb-5">
                  Converse com colegas, reaja com selos acadêmicos e compartilhe posts, eventos, perfis, lembretes e emblemas em um toque.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewChat(true)}
                    className="h-9 px-4 rounded-full bg-[#006c55] dark:bg-emerald-500 text-white dark:text-slate-950 text-[12px] font-semibold shadow-md shadow-[#006c55]/20 active:scale-95 transition-all"
                  >
                    Nova Conversa
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGroupCreator(true)}
                    className="h-9 px-4 rounded-full bg-white/85 dark:bg-slate-800/85 border border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[12px] font-medium active:scale-95 transition-all"
                  >
                    Criar Grupo
                  </button>
                </div>
              </div>
            ) : visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 text-slate-400 dark:text-slate-500">
                <Sparkles size={24} strokeWidth={1.5} className="mb-2 opacity-60 text-[#006c55] dark:text-emerald-400" />
                <p className="text-[13px] font-medium text-slate-600 dark:text-slate-300">
                  {inChatSearch ? 'Nenhuma mensagem corresponde à busca.' : 'Comece esta conversa agora'}
                </p>
                {!inChatSearch && (
                  <p className="text-[11.5px] mt-1 max-w-[240px]">
                    Envie uma mensagem ou use o botão <strong className="font-semibold">+</strong> para compartilhar conteúdos da Thoth.
                  </p>
                )}
              </div>
            ) : (
              <>
                {visibleMessages.map((msg, idx) => {
                  const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                  const showDaySeparator =
                    !prevMsg ||
                    formatDayLabel(prevMsg.timestamp) !== formatDayLabel(msg.timestamp);
                  const isSystem = msg.senderId === 'system' || msg.type === 'announcement';
                  const isOwn = msg.senderId === user?.uid;
                  const isGroupedWithPrev =
                    !showDaySeparator &&
                    !isSystem &&
                    prevMsg &&
                    prevMsg.senderId === msg.senderId &&
                    msg.timestamp - prevMsg.timestamp < 5 * 60 * 1000;

                  const senderMeta = getSenderMeta(msg);
                  const isHighlighted = highlightedMsgId === msg.id;
                  const isActionOpen = activeActionMsgId === msg.id || reactionPickerMsgId === msg.id;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDaySeparator && (
                        <div className="flex items-center justify-center py-2.5">
                          <span className="px-3 py-0.5 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 text-[10px] font-medium text-slate-500 dark:text-slate-400 shadow-sm">
                            {formatDayLabel(msg.timestamp)}
                          </span>
                        </div>
                      )}

                      {isSystem ? (
                        <div className="flex justify-center py-1">
                          {renderMessageBody(msg, false)}
                        </div>
                      ) : (
                        <motion.div
                          ref={(el) => {
                            msgRefs.current[msg.id] = el;
                          }}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.18 }}
                          className={`flex ${isOwn ? 'justify-end' : 'justify-start items-end gap-2'} ${
                            isGroupedWithPrev ? 'mt-0.5' : 'mt-2.5'
                          }`}
                        >
                          {/* Peer Avatar */}
                          {!isOwn && (
                            <div className="w-7 shrink-0">
                              {!isGroupedWithPrev && (
                                <img
                                  src={senderMeta.avatar}
                                  alt={senderMeta.name}
                                  className="w-7 h-7 rounded-full object-cover border border-white dark:border-slate-800 shadow-sm"
                                />
                              )}
                            </div>
                          )}

                          <div
                            className={`max-w-[82%] sm:max-w-[74%] group relative flex flex-col ${
                              isOwn ? 'items-end' : 'items-start'
                            }`}
                          >
                            {/* Group Sender Name */}
                            {!isOwn && activeChat?.type !== 'direct' && !isGroupedWithPrev && (
                              <div className="flex items-center gap-1.5 ml-1 mb-0.5">
                                <span className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-400">
                                  {senderMeta.name}
                                </span>
                                <AccountStatusBadge status={senderMeta.status} />
                              </div>
                            )}

                            {/* Bubble + Floating Action Strip */}
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveActionMsgId((prev) => (prev === msg.id ? null : msg.id));
                                setReactionPickerMsgId(null);
                              }}
                              className={`relative flex items-center gap-1.5 ${
                                isOwn ? 'flex-row-reverse' : 'flex-row'
                              }`}
                            >
                              {/* Message Bubble */}
                              <div
                                className={`px-3.5 py-2.5 rounded-2xl transition-all duration-300 ${
                                  isOwn
                                    ? 'bg-[#006c55] dark:bg-emerald-600 text-white rounded-br-sm shadow-sm shadow-[#006c55]/15'
                                    : 'bg-white/95 dark:bg-slate-800/95 text-slate-800 dark:text-slate-100 border border-slate-200/75 dark:border-white/10 rounded-bl-sm shadow-sm'
                                } ${msg.pinned ? 'ring-1 ring-amber-400/80' : ''} ${
                                  isHighlighted ? 'ring-2 ring-[#006c55] dark:ring-emerald-400 scale-[1.01]' : ''
                                }`}
                              >
                                {renderMessageBody(msg, isOwn)}

                                {/* Inline Metadata (Time, Edited, Pin, Status) */}
                                <div
                                  className={`flex items-center justify-end gap-1 mt-1 text-[9.5px] tabular-nums select-none ${
                                    isOwn ? 'text-white/70' : 'text-slate-400 dark:text-slate-500'
                                  }`}
                                >
                                  {msg.pinned && <Pin size={9} strokeWidth={2} className="text-amber-300" />}
                                  {msg.edited && <span>editada ·</span>}
                                  <span>
                                    {new Date(msg.timestamp).toLocaleTimeString('pt-BR', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                  {isOwn && <CheckCheck size={11} strokeWidth={1.75} className="opacity-85" />}
                                </div>
                              </div>

                              {/* Hover / Tap Quick Action Pill */}
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-white/95 dark:bg-slate-900/95 border border-slate-200/75 dark:border-white/15 shadow-md transition-all ${
                                  isActionOpen
                                    ? 'opacity-100 scale-100 pointer-events-auto'
                                    : 'opacity-0 scale-95 pointer-events-none group-hover:opacity-100 group-hover:scale-100 group-hover:pointer-events-auto'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                                  }
                                  className="w-6 h-6 rounded-full text-slate-500 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-colors"
                                  title="Reagir academicamente"
                                >
                                  <Sparkles size={12} strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingTo(msg);
                                    setEditingMessage(null);
                                    setActiveActionMsgId(null);
                                    textareaRef.current?.focus();
                                  }}
                                  className="w-6 h-6 rounded-full text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors"
                                  title="Responder"
                                >
                                  <Reply size={12} strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handlePinMessage(msg);
                                    setActiveActionMsgId(null);
                                  }}
                                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                                    msg.pinned
                                      ? 'text-amber-500 bg-amber-50 dark:bg-amber-500/15'
                                      : 'text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                                  }`}
                                  title={msg.pinned ? 'Desafixar' : 'Fixar'}
                                >
                                  <Pin size={12} strokeWidth={1.75} />
                                </button>
                                {msg.text && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await navigator.clipboard.writeText(msg.text);
                                      setActiveActionMsgId(null);
                                      toast.success('Texto copiado!');
                                    }}
                                    className="w-6 h-6 rounded-full text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                                    title="Copiar texto"
                                  >
                                    <Copy size={11} strokeWidth={1.75} />
                                  </button>
                                )}
                                {isOwn && msg.type === 'text' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMessage(msg);
                                      setReplyingTo(null);
                                      setMessageText(msg.text);
                                      setActiveActionMsgId(null);
                                      textareaRef.current?.focus();
                                    }}
                                    className="w-6 h-6 rounded-full text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                                    title="Editar"
                                  >
                                    <Edit2 size={11} strokeWidth={1.75} />
                                  </button>
                                )}
                                {isOwn && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteTargetId(msg.id);
                                      setActiveActionMsgId(null);
                                    }}
                                    className="w-6 h-6 rounded-full text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-500 flex items-center justify-center transition-colors"
                                    title="Apagar"
                                  >
                                    <Trash2 size={11} strokeWidth={1.75} />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Floating Academic Reaction Picker */}
                            <AnimatePresence>
                              {reactionPickerMsgId === msg.id && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.9, y: 6 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.9, y: 6 }}
                                  transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                                  onClick={(e) => e.stopPropagation()}
                                  className={`z-30 mt-1.5 flex items-center gap-1 p-1 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/15 shadow-xl ${
                                    isOwn ? 'self-end' : 'self-start'
                                  }`}
                                >
                                  {ACADEMIC_REACTIONS.map((reaction) => {
                                    const RIcon = reaction.icon;
                                    const hasReacted = Boolean(
                                      msg.reactions?.some(
                                        (r) => r.emoji === reaction.id && user?.uid && r.userIds.includes(user.uid)
                                      )
                                    );
                                    return (
                                      <motion.button
                                        type="button"
                                        key={reaction.id}
                                        whileHover={{ scale: 1.12, y: -2 }}
                                        whileTap={{ scale: 0.92 }}
                                        onClick={() => handleReaction(msg.id, reaction.id)}
                                        className={`group/rx relative px-2 py-1 rounded-full flex items-center gap-1 transition-colors border ${
                                          hasReacted
                                            ? `${reaction.activeBg} ${reaction.activeText} ${reaction.activeBorder}`
                                            : `border-transparent text-slate-600 dark:text-slate-300 ${reaction.hoverBg}`
                                        }`}
                                        title={reaction.label}
                                      >
                                        <RIcon size={13} strokeWidth={1.85} className={reaction.iconColor} />
                                        <span className="hidden sm:inline text-[10px] font-medium">
                                          {reaction.shortLabel}
                                        </span>
                                      </motion.button>
                                    );
                                  })}
                                </motion.div>
                              )}
                            </AnimatePresence>

                            {/* Visible Academic Reactions Strip */}
                            {msg.reactions && msg.reactions.length > 0 && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`flex flex-wrap items-center gap-1 mt-1.5 ${isOwn ? 'justify-end' : 'justify-start'}`}
                              >
                                {msg.reactions.map((r) => {
                                  const def = getAcademicReaction(r.emoji);
                                  const reactedByMe = Boolean(user?.uid && r.userIds.includes(user.uid));
                                  const RIcon = def?.icon;
                                  return (
                                    <motion.button
                                      type="button"
                                      layout
                                      initial={{ scale: 0.85, opacity: 0 }}
                                      animate={{ scale: 1, opacity: 1 }}
                                      key={r.emoji}
                                      whileTap={{ scale: 0.9 }}
                                      onClick={() => handleReaction(msg.id, r.emoji)}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border shadow-sm transition-all tabular-nums ${
                                        reactedByMe
                                          ? def
                                            ? `${def.activeBg} ${def.activeText} ${def.activeBorder}`
                                            : 'bg-emerald-50 dark:bg-emerald-500/20 text-[#006c55] dark:text-emerald-300 border-emerald-300/80 dark:border-emerald-400/35'
                                          : 'bg-white/95 dark:bg-slate-800/95 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                                      }`}
                                      title={def ? `${def.label} (${r.userIds.length})` : `${r.emoji} (${r.userIds.length})`}
                                    >
                                      {RIcon ? (
                                        <>
                                          <RIcon size={11} strokeWidth={1.85} className={def.iconColor} />
                                          <span>{def.shortLabel}</span>
                                        </>
                                      ) : (
                                        <span>{r.emoji}</span>
                                      )}
                                      <span className="font-semibold">{r.userIds.length}</span>
                                    </motion.button>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                                  }
                                  className="w-5 h-5 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-colors"
                                  title="Adicionar outra reação acadêmica"
                                >
                                  <Plus size={10} strokeWidth={2} />
                                </button>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </React.Fragment>
                  );
                })}
                <div ref={chatEndRef} className="h-2" />
              </>
            )}

            {/* Floating Scroll-to-Bottom Button */}
            <AnimatePresence>
              {showScrollBottom && selectedChatId && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.8, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.8, y: 10 }}
                  onClick={() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="sticky bottom-3 left-full -translate-x-2 w-8 h-8 rounded-full bg-white/95 dark:bg-slate-800/95 border border-slate-200/80 dark:border-white/15 text-[#006c55] dark:text-emerald-400 shadow-lg flex items-center justify-center hover:scale-105 transition-transform"
                  title="Ir para as mensagens mais recentes"
                >
                  <ChevronDown size={16} strokeWidth={2} />
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          {/* Composer Area */}
          <div className="px-3 lg:px-4 py-2.5 border-t border-slate-200/60 dark:border-white/10 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shrink-0 relative z-20">
            {/* Staged Previews (Reply / Edit / File / Shared Item) */}
            <AnimatePresence>
              {(replyingTo || editingMessage || uploadedFile || stagedSharedItem) && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="mb-2 space-y-1.5"
                >
                  {replyingTo && (
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border-l-2 border-[#006c55] dark:border-emerald-400">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-400 block">
                          Respondendo a {getSenderMeta(replyingTo).name}
                        </span>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                          {replyingTo.text || replyingTo.sharedItem?.title || replyingTo.attachments?.[0]?.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        className="w-6 h-6 rounded-full hover:bg-slate-200 dark:hover:bg-white/10 text-slate-400 flex items-center justify-center shrink-0"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}

                  {editingMessage && (
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-50/90 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-400/25">
                      <span className="text-[11px] font-medium text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                        <Edit2 size={12} strokeWidth={1.75} /> Editando mensagem
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMessage(null);
                          setMessageText('');
                        }}
                        className="w-6 h-6 rounded-full hover:bg-amber-200/60 dark:hover:bg-white/10 text-amber-700 dark:text-amber-300 flex items-center justify-center"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}

                  {uploadedFile && (
                    <div className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-sky-50/90 dark:bg-sky-500/10 border border-sky-200/70 dark:border-sky-400/25">
                      <div className="flex items-center gap-2 min-w-0">
                        {uploadedFilePreview ? (
                          <img
                            src={uploadedFilePreview}
                            alt={uploadedFile.name}
                            className="w-9 h-9 rounded-lg object-cover border border-white dark:border-white/10 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-800 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                            <FileText size={15} strokeWidth={1.75} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {uploadedFile.name}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            {(uploadedFile.size / 1024 / 1024).toFixed(2)} MB · pronto para envio
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUploadedFile(null)}
                        className="w-6 h-6 rounded-full hover:bg-sky-100 dark:hover:bg-white/10 text-slate-500 flex items-center justify-center shrink-0"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}

                  {stagedSharedItem && (
                    <div className="relative">
                      <SharedItemCard item={stagedSharedItem} compact />
                      <button
                        type="button"
                        onClick={() => setStagedSharedItem(null)}
                        className="absolute top-2 right-2 w-6 h-6 rounded-full bg-slate-900/75 text-white hover:bg-rose-500 flex items-center justify-center transition-colors"
                        title="Remover item"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Input Row (bloqueado quando o destinatário foi excluído ou está suspenso) */}
            {isActiveChatBlocked ? (
              <div
                className={`flex items-center justify-center gap-2.5 px-4 py-3 rounded-2xl border text-center ${
                  activeChatPeerStatus === 'deleted'
                    ? 'bg-rose-50/90 dark:bg-rose-500/10 border-rose-200/80 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                    : 'bg-amber-50/90 dark:bg-amber-500/10 border-amber-200/80 dark:border-amber-500/30 text-amber-800 dark:text-amber-300'
                }`}
              >
                <AccountStatusBadge status={activeChatPeerStatus} size="sm" />
                <p className="text-[12px] font-medium leading-snug">
                  {activeChatPeerStatus === 'deleted'
                    ? 'Esta conta foi excluída. Não é possível enviar novas mensagens nesta conversa.'
                    : 'Esta conta está temporariamente suspensa. O envio de mensagens está bloqueado.'}
                </p>
              </div>
            ) : (
            <div className="flex items-end gap-2">
              {/* "+" Share & Attach Menu */}
              <div className="relative" ref={composerMenuRef}>
                <button
                  type="button"
                  disabled={!selectedChatId}
                  onClick={() => setShowComposerMenu((prev) => !prev)}
                  className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all disabled:opacity-40 ${
                    showComposerMenu
                      ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-500 text-white dark:text-slate-950 rotate-45 shadow-md'
                      : 'bg-slate-100/90 dark:bg-slate-800/80 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400'
                  }`}
                  title="Compartilhar conteúdo ou anexar arquivo"
                >
                  <Plus size={18} strokeWidth={1.75} />
                </button>

                <AnimatePresence>
                  {showComposerMenu && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.94, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.94, y: 10 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      className="absolute bottom-12 left-0 w-60 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-2xl border border-slate-200/80 dark:border-white/15 shadow-2xl p-1.5 z-50"
                    >
                      <p className="px-2.5 pt-1 pb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                        Enviar na conversa
                      </p>
                      {[
                        { kind: 'post' as SharedItemKind, label: 'Publicação', icon: FileText, color: 'text-[#006c55] dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-500/15' },
                        { kind: 'event' as SharedItemKind, label: 'Evento', icon: Calendar, color: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-50 dark:bg-sky-500/15' },
                        { kind: 'profile' as SharedItemKind, label: 'Perfil', icon: UserIcon, color: 'text-violet-600 dark:text-violet-400', bg: 'bg-violet-50 dark:bg-violet-500/15' },
                        { kind: 'reminder' as SharedItemKind, label: 'Lembrete', icon: Bell, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-500/15' },
                        { kind: 'badge' as SharedItemKind, label: 'Emblema', icon: Award, color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-500/15' },
                      ].map((opt) => {
                        const OIcon = opt.icon;
                        return (
                          <button
                            type="button"
                            key={opt.kind}
                            onClick={() => openSharePicker(opt.kind)}
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 text-left transition-colors"
                          >
                            <div className={`w-7 h-7 rounded-lg ${opt.bg} ${opt.color} flex items-center justify-center shrink-0`}>
                              <OIcon size={14} strokeWidth={1.75} />
                            </div>
                            <span className="text-[12px] font-medium text-slate-800 dark:text-slate-100">
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}

                      <div className="my-1 border-t border-slate-200/70 dark:border-white/10" />

                      <button
                        type="button"
                        onClick={() => {
                          setShowComposerMenu(false);
                          fileInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 text-left transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                          <Paperclip size={14} strokeWidth={1.75} />
                        </div>
                        <span className="text-[12px] font-medium text-slate-800 dark:text-slate-100">
                          Arquivo ou Imagem
                        </span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Textarea Pill */}
              <div className="flex-1 flex items-end gap-1.5 bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 focus-within:bg-white dark:focus-within:bg-slate-800 focus-within:border-[#006c55] dark:focus-within:border-emerald-400 rounded-2xl px-3.5 py-1.5 transition-all">
                <textarea
                  ref={textareaRef}
                  value={messageText}
                  onChange={(e) => {
                    setMessageText(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 112)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  disabled={!selectedChatId}
                  placeholder={
                    selectedChatId
                      ? stagedSharedItem
                        ? 'Adicione uma nota opcional...'
                        : 'Escreva uma mensagem...'
                      : 'Selecione uma conversa...'
                  }
                  rows={1}
                  className="flex-1 min-h-[28px] max-h-28 bg-transparent py-1 text-[16px] md:text-[13.5px] leading-snug text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none resize-none disabled:opacity-50 no-scrollbar"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={!selectedChatId}
                  className="w-7 h-7 rounded-full text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-colors disabled:opacity-40 mb-0.5"
                  title="Enviar imagem ou arquivo"
                >
                  <ImageIcon size={15} strokeWidth={1.75} />
                </button>
              </div>

              {/* Send Button */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={handleSendMessage}
                disabled={!canSend}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all shrink-0 ${
                  canSend
                    ? 'bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 shadow-md shadow-[#006c55]/25'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                }`}
                title="Enviar"
              >
                {isSending ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Send size={16} strokeWidth={1.85} />
                )}
              </motion.button>
            </div>
            )}
          </div>
        </section>
      </div>

      {/* In-Chat Share Picker Modal */}
      <ChatSharePickerModal
        isOpen={sharePickerOpen}
        userId={user?.uid}
        initialTab={sharePickerTab}
        onClose={() => setSharePickerOpen(false)}
        onSelect={(item) => setStagedSharedItem(item)}
        onUploadFile={() => fileInputRef.current?.click()}
      />

      {/* Image Lightbox */}
      <AnimatePresence>
        {activeImageLightbox && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveImageLightbox(null)}
            className="fixed inset-0 z-[9999] bg-slate-950/90 backdrop-blur-xl flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setActiveImageLightbox(null)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            >
              <X size={18} />
            </button>
            <motion.img
              initial={{ scale: 0.94 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.94 }}
              src={activeImageLightbox}
              alt="Imagem ampliada"
              className="max-w-full max-h-[85dvh] rounded-2xl object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteTargetId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDeleteTargetId(null)}
            className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[300px] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-white/15 p-5 shadow-2xl text-center"
            >
              <div className="w-10 h-10 mx-auto rounded-full bg-rose-50 dark:bg-rose-500/20 border border-rose-200/70 dark:border-rose-400/25 text-rose-500 flex items-center justify-center mb-3">
                <Trash2 size={17} strokeWidth={1.75} />
              </div>
              <h4 className="text-[14.5px] font-semibold text-slate-900 dark:text-white mb-1">
                Apagar mensagem?
              </h4>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mb-4">
                Ela será removida permanentemente desta conversa.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTargetId(null)}
                  className="flex-1 h-9 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[12px] font-medium hover:bg-slate-200 dark:hover:bg-white/15 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="flex-1 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-semibold transition-colors"
                >
                  Apagar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Direct Chat Modal */}
      <AnimatePresence>
        {showNewChat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowNewChat(false)}
            className="fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[420px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/75 dark:border-white/15 shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em]">
                    Nova Conversa
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Escolha uma conexão para conversar
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewChat(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 flex items-center justify-center"
                >
                  <X size={15} strokeWidth={1.75} />
                </button>
              </div>

              <div className="p-3.5 border-b border-slate-200/60 dark:border-white/10">
                <div className="relative">
                  <Search size={14} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={modalSearchQuery}
                    onChange={(e) => setModalSearchQuery(e.target.value)}
                    placeholder="Buscar conexões..."
                    className="w-full h-9 pl-9 pr-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-[16px] md:text-[12.5px] text-slate-900 dark:text-white outline-none focus:border-[#006c55] dark:focus:border-emerald-400"
                  />
                </div>
              </div>

              <div className="p-2.5 max-h-[300px] overflow-y-auto no-scrollbar space-y-1">
                {filteredModalConnections.length === 0 ? (
                  <p className="text-[12px] text-slate-400 text-center py-8">
                    Nenhuma conexão encontrada.
                  </p>
                ) : (
                  filteredModalConnections.map((u) => (
                    <button
                      type="button"
                      key={u.id}
                      onClick={() => handleStartDirectChat(u)}
                      className="flex items-center gap-3 w-full p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 transition-colors text-left group"
                    >
                      <img
                        src={u.avatar}
                        alt={u.name}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200/80 dark:border-white/10"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="text-[13px] font-semibold text-slate-900 dark:text-white block truncate group-hover:text-[#006c55] dark:group-hover:text-emerald-400 transition-colors">
                          {u.name}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate block">
                          {u.course || u.university || (u.username ? `@${u.username}` : 'Estudante')}
                        </span>
                      </div>
                      <Send size={13} strokeWidth={1.75} className="text-slate-300 group-hover:text-[#006c55] dark:group-hover:text-emerald-400 transition-colors shrink-0" />
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Group Creator Modal */}
      <AnimatePresence>
        {showGroupCreator && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowGroupCreator(false)}
            className="fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/75 dark:border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[86dvh]"
            >
              <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em]">
                    Novo Grupo
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Organize estudos, projetos ou turmas
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGroupCreator(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 flex items-center justify-center"
                >
                  <X size={15} strokeWidth={1.75} />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto no-scrollbar">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Tipo
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'group', label: 'Geral' },
                      { id: 'study', label: 'Estudo' },
                      { id: 'project', label: 'Projeto' },
                    ].map((t) => (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => setSelectedGroupType(t.id as ChatType)}
                        className={`h-8 rounded-xl text-[11.5px] font-semibold border transition-all ${
                          selectedGroupType === t.id
                            ? 'bg-emerald-50 dark:bg-emerald-500/20 border-[#006c55] dark:border-emerald-400 text-[#006c55] dark:text-emerald-300'
                            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Nome do Grupo
                  </label>
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="Ex: Cálculo II — Turma A"
                    className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-[16px] md:text-[12.5px] text-slate-900 dark:text-white outline-none focus:border-[#006c55] dark:focus:border-emerald-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Descrição (opcional)
                  </label>
                  <input
                    type="text"
                    value={newGroupDescription}
                    onChange={(e) => setNewGroupDescription(e.target.value)}
                    placeholder="Objetivo ou disciplina do grupo"
                    className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-[16px] md:text-[12.5px] text-slate-900 dark:text-white outline-none focus:border-[#006c55] dark:focus:border-emerald-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                      Participantes
                    </label>
                    <span className="text-[10.5px] font-medium text-[#006c55] dark:text-emerald-400 tabular-nums">
                      {selectedUsers.length} selecionado(s)
                    </span>
                  </div>

                  <div className="relative">
                    <Search size={13} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={modalSearchQuery}
                      onChange={(e) => setModalSearchQuery(e.target.value)}
                      placeholder="Filtrar conexões..."
                      className="w-full h-8 pl-8 pr-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/75 dark:border-white/10 rounded-xl text-[16px] md:text-[12px] text-slate-900 dark:text-white outline-none"
                    />
                  </div>

                  <div className="bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/10 rounded-xl p-1.5 max-h-40 overflow-y-auto no-scrollbar space-y-1">
                    {filteredModalConnections.length === 0 ? (
                      <p className="text-[11.5px] text-slate-400 text-center py-4">
                        Nenhuma conexão encontrada.
                      </p>
                    ) : (
                      filteredModalConnections.map((u) => {
                        const checked = selectedUsers.includes(u.id);
                        return (
                          <button
                            type="button"
                            key={u.id}
                            onClick={() =>
                              setSelectedUsers((prev) =>
                                prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                              )
                            }
                            className={`flex items-center gap-2.5 w-full p-2 rounded-lg transition-all text-left ${
                              checked
                                ? 'bg-emerald-50 dark:bg-emerald-500/20 text-[#006c55] dark:text-emerald-300'
                                : 'hover:bg-white dark:hover:bg-white/5 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <img src={u.avatar} alt={u.name} className="w-7 h-7 rounded-full object-cover" />
                            <span className="text-[12px] font-medium flex-1 truncate">{u.name}</span>
                            <div
                              className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                checked
                                  ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] text-white dark:text-slate-950'
                                  : 'border-slate-300 dark:border-white/20'
                              }`}
                            >
                              {checked && <Check size={10} strokeWidth={2.5} />}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGroupCreator(false)}
                  className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 text-[12px] font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleCreateGroup}
                  disabled={!newGroupName.trim() || selectedUsers.length === 0 || isCreatingGroup}
                  className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[12px] font-semibold disabled:opacity-45 flex items-center gap-1.5"
                >
                  {isCreatingGroup ? <Loader2 size={14} className="animate-spin" /> : 'Criar Grupo'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style jsx="true">{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
};

export default Mensagens;
