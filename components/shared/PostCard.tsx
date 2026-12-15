import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, PanInfo } from 'framer-motion';
import { Post } from '../../types';
import ImageModal from './ImageModal';
import NewPost from './NewPost';
import ClickableAvatar from './ClickableAvatar';
import ProfilePreviewModal from './ProfilePreviewModal';
import {
  BookOpen,
  GraduationCap,
  Sparkles,
  Calendar,
  Target,
  Bookmark,
  Repeat2,
  Globe,
  Loader2,
  Trash2,
  Edit3,
  EyeOff,
  AlertTriangle,
  Clock,
  ExternalLink,
  Paperclip,
  CheckCircle,
  BadgeCheck,
  BarChart2,
  Heart,
  MoreVertical,
  Download,
  FileText,
  RefreshCw,
  Copy,
  Share2,
  User,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PostService } from '../../modules/post/post.service';
import { useAuth } from '../../contexts/AuthContext';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';
import { useShareToChat } from '../../contexts/ShareToChatContext';
import { ChatShareService } from '../../modules/chat/chat-share.service';
import { toast } from 'sonner';

import { useUserProfile } from '../../hooks/useUserProfile';
import { usePost } from '../../hooks/usePost';

interface PostCardProps {
  post: Post;
  onBookmarkToggle?: (postId: string, bookmarked: boolean) => void;
  onLikeToggle?: (postId: string, liked: boolean) => void;
  onDelete?: (postId: string) => void;
  onRepostSuccess?: () => void;
  onOpenImage?: (images: string[], index: number, meta?: { authorName?: string; caption?: string }) => void;
  autoPlayProgress?: number;
  showAutoPlayBar?: boolean;
}

const PostCard: React.FC<PostCardProps> = ({
  post,
  onBookmarkToggle,
  onLikeToggle,
  onDelete,
  onRepostSuccess,
  onOpenImage,
  autoPlayProgress = 0,
  showAutoPlayBar = false,
}) => {
  const { user, userProfile } = useAuth();
  const { openShareToChat } = useShareToChat();
  const navigate = useNavigate();

  // 1. Identification of Repost vs Original
  const isRepost = !!post.originalPostId;
  const originalPostId = post.originalPostId; // For reposts, this is the key ID

  // 2. Fetch LIVE data for the *Content* Source
  // If it's a repost, we fetch the original to get the latest text/images AND latest author profile of that original
  // If it's a regular post, we skip this hook (id undefined)
  const { post: liveOriginalPost, loading: loadingOriginal, error: originalError } = usePost(originalPostId);

  // 3. Determine Display Data
  // If repost: use liveOriginalPost (if loaded), else fallback to post (snapshot) - but if error, handle it.
  // If normal: use post.

  // MERGED POST OBJECT for display rendering
  // We prioritize the live fetched original post for content.
  // The 'post' prop still governs the "wrapper" (who reposted, timestamp of repost)
  const displayPost = isRepost ? (liveOriginalPost || post) : post;

  // 4. Content Availability Check for Reposts
  const isOriginalDeleted = isRepost && !loadingOriginal && originalError === 'Post not found';

  // 5. Author to display in the Main Header (not the small repost header)
  // For Repost: It's the Original Post's author.
  // For Normal: It's the Post's author.
  // We use displayPost.author because if liveOriginalPost is loaded, it has the snapshot of author *at that time* or we can trust the 'latest' fetch if 'usePost' included author.
  // Actually, 'usePost' returns the Firestore doc. The author field in Firestore might be a snapshot.
  // We already have 'useUserProfile' from previous step to fix the avatar. Let's combine them.

  const displayAuthor = displayPost.originalPostId && displayPost.originalAuthor ? displayPost.originalAuthor : displayPost.author;

  // Fetch live profile for the displayed author (already implemented)
  const isAuthorSelf = user?.uid === displayAuthor.id;
  const { profile: authorProfile } = useUserProfile(isAuthorSelf ? undefined : displayAuthor.id);

  const [isBookmarked, setIsBookmarked] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isQuickDrawerOpen, setIsQuickDrawerOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [modalData, setModalData] = useState<{ images: string[], index: number } | null>(null);

  const [likeCount, setLikeCount] = useState(displayPost.likes || 0);
  const [shareCount, setShareCount] = useState(displayPost.repostedBy?.length || 0);
  const [isReposting, setIsReposting] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  // Helper para obter o avatar unificado (foto real enviada ou iniciais)
  const getAuthorAvatar = (authorId: string, currentAvatar: string) => {
    if (user && user.uid === authorId) {
      return resolveUserAvatar(
        userProfile?.photoURL,
        userProfile?.fullName || userProfile?.name || user.displayName,
        user.photoURL
      );
    }
    if (authorProfile && authorProfile.uid === authorId) {
      return resolveUserAvatar(
        authorProfile.photoURL,
        authorProfile.fullName || authorProfile.name || displayPost.author.name,
        currentAvatar
      );
    }
    return resolveUserAvatar(currentAvatar, displayPost.author.name);
  };

  const currentDisplayUsername = (() => {
    // If self, use context profile. if other, use hook profile.
    const live = isAuthorSelf ? userProfile : authorProfile;
    // Prefer live username, fallback to snapshot
    return live?.username || displayAuthor.username;
  })();

  const currentDisplayName = (() => {
    const live = isAuthorSelf ? userProfile : authorProfile;
    // Helper to get name from raw profile (context) or normalized profile (hook)
    // Hook returns 'displayName', raw Firestore might have 'displayName' or 'fullName'
    return live?.displayName || live?.fullName || displayAuthor.name;
  })();

  const isAuthorVerified = Boolean(
    (isAuthorSelf ? userProfile?.verified : authorProfile?.verified) ?? displayAuthor.verified
  );

  // Sync internal state with Display Post changes (e.g. if original post likes change)
  useEffect(() => {
    let active = true;
    if (user?.uid) {
      setIsLiked(displayPost.likedBy?.includes(user.uid) || false);
      const checkBookmark = async () => {
        try {
          const bookmarked = await PostService.isPostBookmarked(user.uid, displayPost.id);
          if (active) setIsBookmarked(bookmarked);
        } catch (e: any) {
          if (e?.code !== 'permission-denied') {
            console.error("Error checking bookmark:", e);
          }
        }
      };
      checkBookmark();
    } else {
      setIsLiked(false);
      setIsBookmarked(false);
    }
    setLikeCount(displayPost.likes || 0);
    setShareCount(displayPost.repostedBy?.length || 0);
    return () => {
      active = false;
    };
  }, [user?.uid, displayPost.id, displayPost.likedBy, displayPost.likes, displayPost.repostedBy]);

  const openModal = (idx: number) => {
    if (onOpenImage) {
      onOpenImage(displayPost.images, idx, {
        authorName: currentDisplayName,
        caption: displayPost.content || '',
      });
      return;
    }
    setModalData({ images: displayPost.images, index: idx });
  };

  const handleCardPanEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.25) {
      if (info.offset.x < -55) {
        setIsQuickDrawerOpen(true);
      } else if (info.offset.x > 45 && isQuickDrawerOpen) {
        setIsQuickDrawerOpen(false);
      }
    }
  };



  // --- HANDLERS (Update to use displayPost.id for interactions like Like, but post.id for Deleting the repost itself) ---

  // Liking: When liking a Repost, usually you are liking the ORIGINAL content. 
  // Thoth Logic: The 'Post' interface has 'likes'. 
  // If I see a Repost B (of A), and I like it, does B get a like or A?
  // Usually platforms show A's metrics. 
  // Let's assume we interact with the ID of the content being displayed (displayPost.id).
  // If displayPost IS the original (because we swapped it), we are liking the original.

  const handleLike = async () => {
    if (!user) return;
    const newLikedState = !isLiked;
    setIsLiked(newLikedState);
    setLikeCount(prev => newLikedState ? prev + 1 : prev - 1);

    try {
      await PostService.toggleLike(displayPost.id, user.uid, newLikedState);
      if (onLikeToggle) onLikeToggle(displayPost.id, newLikedState);
    } catch (e) {
      console.error("Error toggling like:", e);
      setIsLiked(!newLikedState);
      setLikeCount(prev => !newLikedState ? prev + 1 : prev - 1);
    }
  };

  const handleBookmark = async () => {
    if (!user) return;
    const newBookmarkedState = !isBookmarked;
    setIsBookmarked(newBookmarkedState);
    try {
      // Bookmark the content visible (displayPost)
      await PostService.toggleBookmark(user.uid, displayPost, newBookmarkedState);
      if (onBookmarkToggle) {
        onBookmarkToggle(displayPost.id, newBookmarkedState);
      }
    } catch (e) {
      console.error("Error toggling bookmark:", e);
      setIsBookmarked(!newBookmarkedState);
    }
  };

  // ... (Reposters specific logic needed? Reposting a Repost usually reposts the Original)
  const handleRepost = async () => {
    if (!user || isReposting) return;
    // We always repost the ORIGINAL content, not the repost wrapper
    const contentToRepost = isRepost ? displayPost : post;

    setIsReposting(true);
    try {
      const currentUser = {
        id: user.uid,
        name: user.displayName || 'Estudante',
        username: user.email?.split('@')[0] || 'estudante',
        avatar: user.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${user.uid}`
      };
      await PostService.repost(contentToRepost, currentUser);
      setShareCount(prev => prev + 1);
      toast.success('Publicação repostada com sucesso!');
      if (onRepostSuccess) onRepostSuccess();
    } catch (e) {
      console.error("Error reposting:", e);
      toast.error('Erro ao repostar publicação.');
    } finally {
      setIsReposting(false);
      setIsQuickDrawerOpen(false);
    }
  };

  // Deleting: If I am the author of THIS card (post.author), I can delete.
  // If it's a repost, I am deleting the Repost Wrapper (post.id), NOT the original (displayPost.id).
  const handleDelete = async () => {
    if (!user || isDeleting || post.author.id !== user.uid) return;
    if (!window.confirm("Tem certeza que deseja apagar esta publicação? Esta ação é irreversível.")) return;

    setIsDeleting(true);
    try {
      await PostService.deletePost(post.id); // Delete the wrapper
      if (onDelete) onDelete(post.id);
      setIsQuickDrawerOpen(false);
      toast.success("Publicação apagada.");
    } catch (e) {
      console.error("Error deleting post:", e);
      toast.error("Erro ao apagar publicação.");
    } finally {
      setIsDeleting(false);
    }
  };

  const getPostTypeConfig = (type?: string) => {
    const configs = {
      'study': { label: 'Estudo', icon: BookOpen, color: 'text-emerald-600', bg: 'bg-emerald-50/80', border: 'border-emerald-100' },
      'resource': { label: 'Recurso', icon: GraduationCap, color: 'text-amber-600', bg: 'bg-amber-50/80', border: 'border-amber-100' },
      'event': { label: 'Evento', icon: Calendar, color: 'text-purple-600', bg: 'bg-purple-50/80', border: 'border-purple-100' },
      'question': { label: 'Dúvida', icon: Target, color: 'text-red-600', bg: 'bg-red-50/80', border: 'border-red-100' },
      'general': { label: 'Geral', icon: Sparkles, color: 'text-blue-600', bg: 'bg-blue-50/80', border: 'border-blue-100' }
    };
    return type && configs[type as keyof typeof configs] ? configs[type as keyof typeof configs] : configs.general;
  };

  // ... handleAction uses post.id for Hiding/Reporting (the wrapper), but Bookmarking uses displayPost (above).
  const handleAction = async (action: string) => {
    setIsQuickDrawerOpen(false);
    switch (action) {
      case 'copy':
        try {
          const link = `${window.location.origin}/post/${displayPost.id}`;
          await navigator.clipboard.writeText(link);
          toast.success('Link copiado para a área de transferência!');
        } catch (err) {
          toast.error('Erro ao copiar link.');
        }
        break;
      case 'share':
        openShareToChat(ChatShareService.fromPost(displayPost));
        break;
      case 'profile':
        setIsProfileModalOpen(true);
        break;
      case 'repost':
        handleRepost();
        break;
      case 'report':
        toast.success('Denúncia recebida. Analisaremos o conteúdo em breve.');
        break;
      case 'hide':
        toast.info('Esta publicação não será mais exibida para você.');
        if (onDelete) onDelete(post.id);
        break;
      case 'edit':
        if (post.author.id === user?.uid && !isRepost) handleEdit();
        break;
      case 'bookmark':
        handleBookmark();
        break;
      default:
        console.log(`Action ${action} not implemented`);
    }
  };

  // State for edit modal (Original Post Only for now)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const handleEdit = async () => {
    if (post.author.id !== user?.uid) return;
    setIsEditModalOpen(true);
    setIsQuickDrawerOpen(false);
  };

  // Format Timestamp
  const formatTimestamp = (timestamp: any) => {
    if (!timestamp) return '';
    let date: Date;
    if (timestamp && typeof timestamp === 'object' && 'seconds' in timestamp) {
      date = new Date(timestamp.seconds * 1000);
    } else {
      date = new Date(timestamp);
    }
    if (isNaN(date.getTime())) return '';
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    if (diffInSeconds < 60) return 'agora mesmo';
    if (diffInSeconds < 3600) return `há ${Math.floor(diffInSeconds / 60)} min`;
    if (diffInSeconds < 86400) return `há ${Math.floor(diffInSeconds / 3600)} h`;
    if (diffInSeconds < 604800) return `há ${Math.floor(diffInSeconds / 86400)} dias`;
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const handleHashtagClick = (tag: string) => {
    navigate(`/explorar?q=${encodeURIComponent('#' + tag)}`);
  };

  // Render Helpers use 'displayPost' instead of 'post'
  const hasImages = (displayPost.images?.length || 0) > 0;
  const safeContent = displayPost.content || "";

  // ... renderCollage, renderLinkAttachment, renderFileAttachment need to be updated to use displayPost inside them or pass post as arg
  // Since they are defined inside component closure and capture 'post', we need to redefine them or make them use displayPost.
  // Ideally, re-write them to use 'displayPost'.

  // To avoid massive rewrite of render functions in this block, I will alias post -> displayPost variable names
  // BUT 'post' is prop. I can't reassign.
  // I will have to update the render functions references.

  const renderCollage = () => {
    const imgCount = displayPost.images?.length || 0;
    if (imgCount === 0) return null;
    const typeConfig = getPostTypeConfig(displayPost.postType);
    const containerHeight = 'h-full';

    const imgButtonClass =
      'relative z-10 block w-full h-full cursor-zoom-in overflow-hidden group transition-all duration-300 text-left focus:outline-none select-none';

    if (imgCount === 1) {
      return (
        <button
          type="button"
          className={imgButtonClass}
          onClick={(e) => {
            e.stopPropagation();
            openModal(0);
          }}
        >
          <img src={displayPost.images[0]} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out pointer-events-none" alt="Publicação" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/25 via-transparent to-slate-950/10 pointer-events-none" />
          <div className="absolute top-2.5 left-2.5 pointer-events-none">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 dark:bg-slate-900/75 border border-white/60 dark:border-white/15 backdrop-blur-md shadow-sm">
              {React.createElement(typeConfig.icon, { size: 11, className: typeConfig.color })}
              <span className="text-[10px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">{typeConfig.label}</span>
            </div>
          </div>
        </button>
      );
    }

    if (imgCount === 2) {
      return (
        <div className="grid grid-cols-2 gap-1 w-full h-full">
          {displayPost.images.slice(0, 2).map((img, idx) => (
            <button
              type="button"
              key={idx}
              className={imgButtonClass}
              onClick={(e) => {
                e.stopPropagation();
                openModal(idx);
              }}
            >
              <img src={img} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500 pointer-events-none" alt={`Img ${idx}`} />
            </button>
          ))}
        </div>
      );
    }

    if (imgCount === 3) {
      return (
        <div className={`grid grid-cols-3 gap-1.5 ${containerHeight} overflow-hidden rounded-2xl flex-shrink-0 relative transition-all duration-300`}>
          <div className="col-span-2 relative z-10 h-full cursor-zoom-in overflow-hidden group" onClick={(e) => { e.stopPropagation(); openModal(0); }}>
            <img src={displayPost.images[0]} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" alt="Principal" />
          </div>
          <div className="grid grid-rows-2 gap-1.5 h-full">
            {displayPost.images.slice(1, 3).map((img, idx) => (
              <div key={idx} className="relative z-10 h-full cursor-zoom-in overflow-hidden group" onClick={(e) => { e.stopPropagation(); openModal(idx + 1); }}>
                <img src={img} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" alt={`Imagem ${idx}`} />
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (imgCount === 4) {
      return (
        <div className={`flex flex-col gap-1.5 ${containerHeight} overflow-hidden rounded-2xl flex-shrink-0 relative transition-all duration-300`}>
          <div className="h-2/3 relative z-10 cursor-zoom-in overflow-hidden group" onClick={(e) => { e.stopPropagation(); openModal(0); }}>
            <img src={displayPost.images[0]} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" alt="Principal" />
          </div>
          <div className="h-1/3 grid grid-cols-3 gap-1.5">
            {displayPost.images.slice(1, 4).map((img, idx) => (
              <div key={idx} className="relative z-10 h-full cursor-zoom-in overflow-hidden group" onClick={(e) => { e.stopPropagation(); openModal(idx + 1); }}>
                <img src={img} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" alt={`Imagem ${idx}`} />
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 5 ou mais imagens
    return (
      <div className={`grid grid-cols-2 gap-1.5 ${containerHeight} overflow-hidden rounded-2xl flex-shrink-0 relative transition-all duration-300`}>
        <div className="relative z-10 h-full cursor-zoom-in overflow-hidden group" onClick={(e) => { e.stopPropagation(); openModal(0); }}>
          <img src={displayPost.images[0]} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" alt="Principal" />
        </div>
        <div className="grid grid-cols-2 grid-rows-2 gap-1.5 h-full">
          {displayPost.images.slice(1, 5).map((img, idx) => (
            <div key={idx} className="relative z-10 h-full cursor-zoom-in overflow-hidden group" onClick={(e) => { e.stopPropagation(); openModal(idx + 1); }}>
              <img src={img} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" alt={`Imagem ${idx}`} />
              {idx === 3 && imgCount > 5 && (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-[12px] font-black backdrop-blur-[2px]">
                  +{imgCount - 5} imagens
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderLinkAttachment = () => {
    if (!displayPost.externalLink) return null;
    return (
      <a href={displayPost.externalLink.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200/70 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.03] mb-2 hover:bg-white dark:hover:bg-white/[0.06] hover:border-slate-300/80 dark:hover:border-white/15 transition-all duration-300 group/att" onClick={(e) => e.stopPropagation()}>
        <div className="w-8 h-8 bg-white dark:bg-slate-800 rounded-lg flex items-center justify-center shadow-sm flex-shrink-0 border border-slate-200/70 dark:border-white/10 group-hover/att:scale-105 transition-transform"><Globe size={14} className="text-slate-600 dark:text-slate-300" /></div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h5 className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">{displayPost.externalLink.title}</h5>
            <ExternalLink size={10} className="text-slate-400 shrink-0 group-hover/att:text-[#006c55] transition-colors" />
          </div>
          <p className="text-[10px] text-slate-400 dark:text-slate-400 truncate font-medium mt-0.5">{displayPost.externalLink.url.replace('https://', '').replace('http://', '').split('/')[0]}</p>
        </div>
      </a>
    );
  };

  const renderFileAttachment = () => {
    if (!displayPost.attachmentFile) return null;
    return (
      <div className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200/70 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.03] mb-2 hover:border-slate-300/80 transition-colors">
        <div className="w-8 h-8 bg-white dark:bg-slate-800 rounded-lg flex items-center justify-center shadow-sm flex-shrink-0 border border-slate-200/70 dark:border-white/10"><Paperclip size={14} className="text-[#006c55] dark:text-emerald-400" /></div>
        <div className="flex-1 min-w-0">
          <h5 className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">{displayPost.attachmentFile.name}</h5>
          <span className="text-[10px] text-slate-400 dark:text-slate-400 font-medium">{displayPost.attachmentFile.size} · Anexo</span>
        </div>
        <a href={displayPost.attachmentFile.url} download className="w-7 h-7 rounded-full bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-500 hover:text-[#006c55] hover:border-[#006c55]/30 transition-colors flex-shrink-0" onClick={(e) => e.stopPropagation()} title="Baixar anexo"><Download size={12} /></a>
      </div>
    );
  };

  const [isOverflowing, setIsOverflowing] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (textRef.current && !isExpanded) {
      const el = textRef.current;
      setIsOverflowing(el.scrollHeight > el.clientHeight);
    }
  }, [displayPost.content, isExpanded, displayPost.images]);


  const [areTagsExpanded, setAreTagsExpanded] = useState(false);
  const MAX_VISIBLE_TAGS = 5;
  const visibleTags = displayPost.tags ? (areTagsExpanded ? displayPost.tags : displayPost.tags.slice(0, MAX_VISIBLE_TAGS)) : [];
  const remainingTags = (displayPost.tags?.length || 0) - MAX_VISIBLE_TAGS;

  if (isOriginalDeleted) {
    return null;
  }



  const postTypeConfig = getPostTypeConfig(displayPost.postType);

  return (
    <>
      <motion.div
        className={`thoth-card-surface select-none [-webkit-touch-callout:none] flex-shrink-0 w-[min(86vw,350px)] sm:w-[350px] h-[540px] lg:h-[500px] flex flex-col bg-white/95 dark:bg-slate-800/95 backdrop-blur-xl rounded-[22px] p-3.5 border border-slate-200/70 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 snap-center relative overflow-hidden group transition-colors duration-300 ${isQuickDrawerOpen ? 'z-50' : ''}`}
      >

        {/* HEADER DE QUEM RECOMPARTILHOU (Só aparece se for repost) e MENU se for repost */}
        {isRepost && (
          <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-100 dark:border-white/[0.06] flex-shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <Repeat2 size={13} className="text-[#006c55] dark:text-emerald-400" />
                <img src={getAuthorAvatar(post.author.id, post.author.avatar)} className="w-5 h-5 rounded-full object-cover ring-1 ring-slate-200/80 dark:ring-white/10" alt={post.author.name} />
              </div>
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">{post.repostedBy && post.repostedBy[0]?.uid === user?.uid ? 'Você' : post.author.name}</span>
                <span className="text-[10px] font-medium text-slate-400">repostou · {formatTimestamp(post.timestamp)}</span>
              </div>
            </div>

            {/* Botão que abre o mesmo painel do arraste */}
            <div className="relative flex-shrink-0 ml-1.5">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsQuickDrawerOpen((prev) => !prev);
                }}
                className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] rounded-full transition-all"
                title="Opções da publicação"
              >
                <MoreVertical size={14} />
              </button>
            </div>
          </div>
        )}

        {/* HEADER EDITORIAL DO AUTOR PRINCIPAL */}
        <div className="flex items-center justify-between gap-2 mb-2.5 flex-shrink-0 relative">
          <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0">
            <div className="relative flex-shrink-0">
              <ClickableAvatar
                userId={displayAuthor.id}
                username={currentDisplayUsername}
                photoURL={getAuthorAvatar(displayAuthor.id, displayAuthor.avatar)}
                displayName={currentDisplayName}
                size="md"
                shape="circle"
              />
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h4
                  className="text-[13.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight truncate cursor-pointer select-none hover:text-[#006c55] dark:hover:text-emerald-400 transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsProfileModalOpen(true);
                  }}
                >
                  {currentDisplayName}
                </h4>
                {isAuthorVerified && (
                  <BadgeCheck
                    size={14}
                    className="text-[#006c55] dark:text-emerald-400 shrink-0"
                    aria-label="Perfil verificado"
                  />
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-0.5 min-w-0">
                <span
                  className="truncate cursor-pointer hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsProfileModalOpen(true);
                  }}
                >
                  {(() => {
                    const username = currentDisplayUsername || 'usuario';
                    return username.startsWith('@') ? username : `@${username}`;
                  })()}
                </span>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span className="whitespace-nowrap flex-shrink-0 tabular-nums">
                  {(() => {
                    const timestampToUse = isRepost
                      ? (post.originalTimestamp || post.timestamp)
                      : post.timestamp;
                    return formatTimestamp(timestampToUse);
                  })()}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            {!hasImages && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/[0.08] text-[10px] font-medium text-slate-600 dark:text-slate-300">
                {React.createElement(postTypeConfig.icon, { size: 10, className: postTypeConfig.color })}
                {postTypeConfig.label}
              </span>
            )}

            {/* Botão de Opções (abre o painel lateral unificado) */}
            {!isRepost && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsQuickDrawerOpen((prev) => !prev);
                }}
                className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] rounded-full transition-all"
                title="Opções da publicação"
              >
                <MoreVertical size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Conteúdo Principal Flexível */}
        <div className="flex-1 flex flex-col min-h-0 relative overflow-y-auto no-scrollbar">
          {/* Imagem (flex-1) */}
          {hasImages && (
            <div className="thoth-sheen-sweep relative flex-1 min-h-0 w-full rounded-2xl overflow-hidden mb-2.5 border border-slate-200/60 dark:border-white/[0.08] bg-slate-100 dark:bg-slate-800/50 flex-shrink-0">
              {renderCollage()}
            </div>
          )}

          {/* Texto (flex-none, max 5 lines) */}
          {safeContent && (
            <div className="flex-shrink-0 w-full mb-2">
              <div className="relative">
                <p
                  ref={textRef}
                  className={`text-[13px] text-slate-700 dark:text-slate-200 leading-[1.55] font-normal tracking-[-0.005em] whitespace-pre-wrap ${!isExpanded && hasImages ? 'line-clamp-4' : ''}`}
                >
                  {safeContent}
                </p>
                {hasImages && isOverflowing && (
                  <div className={`${isExpanded ? 'mt-1' : 'absolute bottom-0 right-0 bg-transparent'}`}>
                    <button onClick={(e) => { e.stopPropagation(); setIsExpanded(!isExpanded); }} className="text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline bg-white/95 dark:bg-slate-900/95 px-1.5 rounded-sm backdrop-blur-sm">
                      {isExpanded ? 'Ver menos' : 'ler mais'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {renderLinkAttachment()}
          {renderFileAttachment()}
        </div>

        {/* Hashtags e Dock Flutuante de Ações */}
        <div className="flex-shrink-0">
          {post.tags && post.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-2.5">
              {visibleTags.map(tag => (
                <span
                  key={tag}
                  onClick={() => handleHashtagClick(tag)}
                  className="text-[10px] font-medium text-slate-500 dark:text-slate-300 bg-slate-100/80 dark:bg-white/[0.06] hover:bg-[#006c55] hover:text-white dark:hover:bg-[#006c55] dark:hover:text-white px-2.5 py-0.5 rounded-full transition-colors cursor-pointer"
                >
                  #{tag}
                </span>
              ))}

              {!areTagsExpanded && remainingTags > 0 && (
                <button
                  onClick={(e) => { e.stopPropagation(); setAreTagsExpanded(true); }}
                  className="text-[10px] font-medium text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-full border border-slate-200/80 dark:border-white/10 hover:border-[#006c55]/40 hover:text-[#006c55] transition-colors"
                >
                  +{remainingTags}
                </button>
              )}

              {areTagsExpanded && remainingTags > 0 && (
                <button
                  onClick={(e) => { e.stopPropagation(); setAreTagsExpanded(false); }}
                  className="text-[10px] font-medium text-slate-400 hover:text-slate-700 px-1.5 py-0.5 transition-colors"
                >
                  menos
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
            <div className="inline-flex items-center gap-3 px-3 py-1 rounded-full bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/10">
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.86 }}
                onClick={handleLike}
                className={`flex items-center gap-1.5 transition-colors ${isLiked ? 'text-rose-500' : 'text-slate-500 dark:text-slate-400 hover:text-rose-500'}`}
              >
                <motion.span
                  key={isLiked ? 'liked' : 'unliked'}
                  initial={isLiked ? { scale: 0.72 } : false}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 18 }}
                  className="inline-flex"
                >
                  <Heart size={14} strokeWidth={2.2} fill={isLiked ? "currentColor" : "none"} />
                </motion.span>
                <span className="text-[11px] font-semibold tabular-nums">{likeCount}</span>
              </motion.button>

              {!(isRepost && post.author.id === user?.uid) && (
                <>
                  <span className="w-px h-3 bg-slate-200/90 dark:bg-white/10" />
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.86 }}
                    onClick={handleRepost}
                    disabled={isReposting || post.repostedBy?.some(u => u.uid === user?.uid)}
                    className={`flex items-center gap-1.5 transition-colors ${post.repostedBy?.some(u => u.uid === user?.uid)
                      ? 'text-[#006c55] dark:text-emerald-400 cursor-default'
                      : isReposting
                        ? 'opacity-50'
                        : 'text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400'
                      }`}
                  >
                    <Repeat2 size={14} strokeWidth={2.2} className={isReposting ? 'animate-spin' : ''} />
                    {!post.originalPostId && <span className="text-[11px] font-semibold tabular-nums">{shareCount}</span>}
                  </motion.button>
                </>
              )}

              <span className="w-px h-3 bg-slate-200/90 dark:bg-white/10" />
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.86 }}
                onClick={(e) => {
                  e.stopPropagation();
                  openShareToChat(ChatShareService.fromPost(displayPost));
                }}
                className="flex items-center text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400 transition-colors"
                title="Enviar no Chat"
              >
                <Share2 size={13.5} strokeWidth={1.85} />
              </motion.button>
            </div>

            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.86 }}
              onClick={handleBookmark}
              className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors ${isBookmarked
                ? 'bg-[#006c55]/10 border-[#006c55]/25 text-[#006c55] dark:text-emerald-400'
                : 'bg-slate-50/90 dark:bg-white/[0.04] border-slate-200/60 dark:border-white/[0.07] text-slate-400 hover:text-slate-800 dark:hover:text-white hover:border-slate-300'
                }`}
              title={isBookmarked ? 'Remover dos salvos' : 'Salvar publicação'}
            >
              <motion.span
                key={isBookmarked ? 'saved' : 'unsaved'}
                initial={isBookmarked ? { scale: 0.72 } : false}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 18 }}
                className="inline-flex"
              >
                <Bookmark size={14} strokeWidth={2.2} fill={isBookmarked ? "currentColor" : "none"} />
              </motion.span>
            </motion.button>
          </div>
        </div>

        {/* Barra de progresso fina DENTRO do card, colada no rodapé */}
        {showAutoPlayBar && (
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-0 h-[3.5px] bg-slate-200/60 dark:bg-white/10 overflow-hidden pointer-events-none z-30"
          >
            <div
              className="h-full bg-gradient-to-r from-[#006c55] via-emerald-500 to-teal-400 transition-[width] duration-75 ease-linear"
              style={{ width: `${Math.min(100, Math.max(0, autoPlayProgress))}%` }}
            />
          </div>
        )}

        {/* Painel de Configurações Rápidas ao Arrastar para a Esquerda */}
        <AnimatePresence>
          {isQuickDrawerOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-40 bg-slate-950/35 backdrop-blur-[3px] flex justify-end"
              onClick={() => setIsQuickDrawerOpen(false)}
            >
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                onClick={(e) => e.stopPropagation()}
                className="w-[78%] h-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border-l border-slate-200/80 dark:border-white/15 p-3.5 flex flex-col justify-between shadow-2xl"
              >
                <div>
                  <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-white/10">
                    <div className="flex items-center gap-1.5">
                      <SlidersHorizontal size={13} className="text-[#006c55] dark:text-emerald-400" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-white">Opções do Post</span>
                    </div>
                    <button
                      onClick={() => setIsQuickDrawerOpen(false)}
                      className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-white/20 transition-colors"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <button onClick={() => handleAction('bookmark')} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.05] hover:bg-[#006c55]/10 dark:hover:bg-emerald-500/15 text-[12px] font-medium text-slate-800 dark:text-slate-100 transition-colors">
                      <Bookmark size={14} className={isBookmarked ? 'text-[#006c55] dark:text-emerald-400' : 'text-slate-400'} fill={isBookmarked ? 'currentColor' : 'none'} />
                      {isBookmarked ? 'Remover dos salvos' : 'Salvar publicação'}
                    </button>
                    <button onClick={() => handleAction('copy')} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/10 text-[12px] font-medium text-slate-800 dark:text-slate-100 transition-colors">
                      <Copy size={14} className="text-slate-500 dark:text-slate-400" />
                      Copiar link
                    </button>
                    <button onClick={() => handleAction('share')} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.05] hover:bg-[#006c55]/10 dark:hover:bg-emerald-500/15 text-[12px] font-medium text-slate-800 dark:text-slate-100 transition-colors">
                      <Share2 size={14} className="text-[#006c55] dark:text-emerald-400" />
                      Enviar no Chat
                    </button>
                    <button onClick={() => handleAction('profile')} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/10 text-[12px] font-medium text-slate-800 dark:text-slate-100 transition-colors">
                      <User size={14} className="text-slate-500 dark:text-slate-400" />
                      Ver perfil do autor
                    </button>
                    {!(isRepost && post.author.id === user?.uid) && !post.repostedBy?.some(u => u.uid === user?.uid) && (
                      <button onClick={() => handleAction('repost')} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.05] hover:bg-[#006c55]/10 dark:hover:bg-emerald-500/15 text-[12px] font-medium text-slate-800 dark:text-slate-100 transition-colors">
                        <Repeat2 size={14} className="text-[#006c55] dark:text-emerald-400" />
                        Repostar agora
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-white/10 space-y-1.5">
                  {user?.uid === post.author.id && isRepost ? (
                    <button onClick={handleDelete} disabled={isDeleting} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-[12px] font-semibold text-rose-600 dark:text-rose-400 transition-colors">
                      <Trash2 size={14} /> {isDeleting ? 'Apagando...' : 'Apagar repost'}
                    </button>
                  ) : user?.uid === displayAuthor.id && !isRepost ? (
                    <>
                      <button onClick={() => handleEdit()} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/10 text-[12px] font-medium text-slate-800 dark:text-white transition-colors">
                        <Edit3 size={14} /> Editar publicação
                      </button>
                      <button onClick={handleDelete} disabled={isDeleting} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-[12px] font-semibold text-rose-600 dark:text-rose-400 transition-colors">
                        <Trash2 size={14} /> {isDeleting ? 'Excluindo...' : 'Excluir publicação'}
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => handleAction('hide')} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/10 text-[12px] font-medium text-slate-700 dark:text-slate-200 transition-colors">
                        <EyeOff size={14} /> Ocultar do feed
                      </button>
                      <button onClick={() => handleAction('report')} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-[12px] font-semibold text-rose-600 dark:text-rose-400 transition-colors">
                        <AlertTriangle size={14} /> Denunciar
                      </button>
                    </>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      {modalData && <ImageModal images={modalData.images} initialIndex={modalData.index} onClose={() => setModalData(null)} />
      }

      {/* Edit Modal */}
      {
        isEditModalOpen && (
          <NewPost
            isOpen={isEditModalOpen}
            onClose={() => setIsEditModalOpen(false)}
            mode="edit"
            initialData={post}
            onPostUpdated={() => {
              // Recarregar feed (ou update otimista mais complexo). 
              // O ideal seria passar onPostUpdated como prop para o pai fazer refresh.
              // Para MVP, damos reload simples chamando onRepostSuccess (se ele for refresh)
              // Ou apenas toast.
              toast.success("Publicação atualizada com sucesso!");
              if (onRepostSuccess) onRepostSuccess();
            }}
          />
        )
      }

      {/* Profile Preview Modal */}
      <ProfilePreviewModal
        userId={displayAuthor.id}
        username={currentDisplayUsername}
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />
      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </>
  );
};

export default PostCard;
