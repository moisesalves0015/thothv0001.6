import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  FileText,
  Image as ImageIcon,
  Link as LinkIcon,
  Send,
  Loader2,
  BookOpen,
  GraduationCap,
  Sparkles,
  Hash,
  Globe,
  Paperclip,
  Calendar,
  Target,
  Plus
} from 'lucide-react';
import { toast } from 'sonner';
import { StorageService } from '../../modules/storage/storage.service';
import { PostService } from '../../modules/post/post.service';
import { useAuth } from '../../contexts/AuthContext';

type AttachmentType = 'none' | 'image' | 'file' | 'link';
type PostType = 'general' | 'study' | 'resource' | 'event' | 'question';

interface NewPostProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated?: () => void;
  // Edit mode props
  mode?: 'create' | 'edit';
  initialData?: {
    id: string;
    content: string;
    images?: string[];
    tags?: string[];
    postType?: PostType;
    externalLink?: { url: string; title: string } | null;
    attachmentFile?: { name: string; size: string; url: string } | null;
  };
  onPostUpdated?: () => void;
}

const NewPost: React.FC<NewPostProps> = ({ isOpen, onClose, onPostCreated, mode = 'create', initialData, onPostUpdated }) => {
  const { user, userProfile } = useAuth();
  const [text, setText] = useState('');
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [currentTagInput, setCurrentTagInput] = useState('');
  const [activeAttachment, setActiveAttachment] = useState<AttachmentType>('none');
  const [postType, setPostType] = useState<PostType>('general');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [characterCount, setCharacterCount] = useState(0);
  const maxCharacters = 2000;

  const [imageItems, setImageItems] = useState<Array<{ url: string; file?: File }>>([]);
  const [selectedFile, setSelectedFile] = useState<{ name: string; size: string; url: string; raw?: File } | null>(null);
  const selectedImages = imageItems.map((item) => item.url);
  const [selectedLink, setSelectedLink] = useState<{ url: string; title: string } | null>(null);
  const [isLinkInputOpen, setIsLinkInputOpen] = useState(false);
  const [tempLink, setTempLink] = useState('');

  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);

  // Initialize data for edit mode
  useEffect(() => {
    if (isOpen && mode === 'edit' && initialData) {
      setText(initialData.content || '');
      setCharacterCount(initialData.content?.length || 0);
      setHashtags(initialData.tags || []);
      setPostType(initialData.postType || 'general');

      if (initialData.images && initialData.images.length > 0) {
        setImageItems(initialData.images.map((url) => ({ url })));
        setActiveAttachment('image');
      } else {
        setImageItems([]);
      }

      if (initialData.externalLink) {
        setSelectedLink(initialData.externalLink);
        setActiveAttachment('link');
      } else {
        setSelectedLink(null);
      }

      if (initialData.attachmentFile) {
        setSelectedFile(initialData.attachmentFile);
        setActiveAttachment('file');
      } else {
        setSelectedFile(null);
      }
    } else if (isOpen && mode === 'create') {
      // Reset for create mode
      setText('');
      setCharacterCount(0);
      setHashtags([]);
      setCurrentTagInput('');
      setPostType('general');
      setImageItems([]);
      setSelectedLink(null);
      setSelectedFile(null);
      setIsLinkInputOpen(false);
      setTempLink('');
      setActiveAttachment('none');
    }
  }, [isOpen, mode, initialData]);

  // Client-side safety check for SSR environment
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  if (!isOpen || !mounted) return null;

  // ... (postTypes implementation same as original)
  const postTypes = [
    { id: 'general', label: 'Geral', icon: Sparkles, color: 'text-blue-500', bg: 'bg-blue-50', border: 'border-blue-100' },
    { id: 'study', label: 'Estudo', icon: BookOpen, color: 'text-emerald-500', bg: 'bg-emerald-50', border: 'border-emerald-100' },
    { id: 'resource', label: 'Recurso', icon: GraduationCap, color: 'text-amber-500', bg: 'bg-amber-50', border: 'border-amber-100' },
    { id: 'event', label: 'Evento', icon: Calendar, color: 'text-purple-500', bg: 'bg-purple-50', border: 'border-purple-100' },
    { id: 'question', label: 'Dúvida', icon: Target, color: 'text-red-500', bg: 'bg-red-50', border: 'border-red-100' },
  ];

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    if (value.length <= maxCharacters) {
      setText(value);
      setCharacterCount(value.length);
    }
  };

  const addHashtag = () => {
    const tag = currentTagInput.trim().replace('#', '');
    if (tag && !hashtags.includes(tag) && hashtags.length < 5) {
      setHashtags([...hashtags, tag]);
      setCurrentTagInput('');
    }
  };

  const removeHashtag = (index: number) => {
    setHashtags(hashtags.filter((_, i) => i !== index));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      handlePost();
    }
    if (e.key === 'Enter' && e.target === tagInputRef.current) {
      e.preventDefault();
      addHashtag();
    }
    if (e.key === 'Backspace' && e.target === tagInputRef.current && currentTagInput === '' && hashtags.length > 0) {
      removeHashtag(hashtags.length - 1);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = 10 - imageItems.length;
    if (remainingSlots <= 0) {
      toast.error("Você pode adicionar no máximo 10 imagens.");
      return;
    }
    const newFiles = files.slice(0, remainingSlots);
    const newItems = newFiles.map((file) => ({
      url: URL.createObjectURL(file as Blob),
      file,
    }));
    setImageItems((prev) => [...prev, ...newItems]);
    if (!selectedFile && !selectedLink) setActiveAttachment('image');
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const removeImage = (index: number) => {
    const itemToRemove = imageItems[index];
    if (itemToRemove?.url.startsWith('blob:')) {
      URL.revokeObjectURL(itemToRemove.url);
    }

    setImageItems((prev) => prev.filter((_, i) => i !== index));
    if (imageItems.length === 1 && !selectedFile && !selectedLink) setActiveAttachment('none');
  };

  const clearImage = () => {
    imageItems.forEach((item) => {
      if (item.url.startsWith('blob:')) URL.revokeObjectURL(item.url);
    });
    setImageItems([]);
    if (!selectedFile && !selectedLink) setActiveAttachment('none');
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const sizeInMB = (file.size / (1024 * 1024)).toFixed(1);
      setSelectedFile({ name: file.name, size: `${sizeInMB} MB`, url: URL.createObjectURL(file), raw: file });
      if (selectedImages.length === 0 && !selectedLink) setActiveAttachment('file');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLinkAdd = () => {
    if (tempLink.trim()) {
      let url = tempLink.trim();
      if (!url.startsWith('http')) url = 'https://' + url;
      const domain = url.replace('https://', '').replace('http://', '').split('/')[0];
      let title = domain;
      const pathParts = url.split('/').filter(Boolean);
      if (pathParts.length > 1) {
        const lastPart = pathParts[pathParts.length - 1];
        title = lastPart.replace(/-/g, ' ').replace(/_/g, ' ');
      }
      setSelectedLink({ url, title: title.charAt(0).toUpperCase() + title.slice(1) });
      setActiveAttachment('link');
      setIsLinkInputOpen(false);
      setTempLink('');
    }
  };

  const clearFile = () => {
    if (selectedFile?.url && selectedFile.url.startsWith('blob:')) URL.revokeObjectURL(selectedFile.url);
    setSelectedFile(null);
    if (selectedImages.length === 0 && !selectedLink) setActiveAttachment('none');
  };

  const clearLink = () => {
    setSelectedLink(null);
    if (selectedImages.length === 0 && !selectedFile) setActiveAttachment('none');
  };

  const clearAttachments = () => {
    imageItems.forEach((item) => {
      if (item.url.startsWith('blob:')) URL.revokeObjectURL(item.url);
    });
    if (selectedFile?.url && selectedFile.url.startsWith('blob:')) URL.revokeObjectURL(selectedFile.url);
    setActiveAttachment('none');
    setImageItems([]);
    setSelectedFile(null);
    setSelectedLink(null);
  };

  const uploadPostMediaWithFallback = async (primaryPath: string, fallbackPath: string, file: File): Promise<string> => {
    try {
      return await StorageService.uploadFile(primaryPath, file);
    } catch (primaryErr) {
      console.warn('[NewPost] Primary storage path failed, trying fallback:', primaryPath, primaryErr);
      return await StorageService.uploadFile(fallbackPath, file);
    }
  };

  const handlePost = async () => {
    const hasMedia = imageItems.length > 0 || Boolean(selectedFile) || Boolean(selectedLink);
    if (!text.trim() && !hasMedia) {
      toast.error("Escreva algo ou adicione uma mídia antes de publicar.");
      return;
    }

    if (!user) {
      toast.error("Você precisa estar logado.");
      return;
    }
    setIsSubmitting(true);
    try {
      let finalImages: string[] = imageItems
        .filter((item) => !item.file && !item.url.startsWith('blob:'))
        .map((item) => item.url);
      let finalFileAttachment = selectedFile?.raw
        ? null
        : selectedFile
          ? { name: selectedFile.name, size: selectedFile.size, url: selectedFile.url }
          : null;

      const timestamp = Date.now();
      const pendingImageFiles = imageItems.filter((item): item is { url: string; file: File } => Boolean(item.file));

      // Upload new images (uses users/{uid}/posts/... authorized in Storage rules, with fallback to posts/{uid}/...)
      if (pendingImageFiles.length > 0) {
        const uploadPromises = pendingImageFiles.map((item, idx) => {
          const safeName = item.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          return uploadPostMediaWithFallback(
            `users/${user.uid}/posts/images/${timestamp}_${idx}_${safeName}`,
            `posts/${user.uid}/images/${timestamp}_${idx}_${safeName}`,
            item.file
          );
        });
        const newUploadedUrls = await Promise.all(uploadPromises);
        finalImages = [...finalImages, ...newUploadedUrls];
      }

      // Upload new file
      if (selectedFile?.raw) {
        const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const fileUrl = await uploadPostMediaWithFallback(
          `users/${user.uid}/posts/files/${timestamp}_${safeName}`,
          `posts/${user.uid}/files/${timestamp}_${safeName}`,
          selectedFile.raw
        );
        finalFileAttachment = { name: selectedFile.name, size: selectedFile.size, url: fileUrl };
      }

      if (mode === 'create') {
        const rawUsername = userProfile?.username || user.email?.split('@')[0] || 'usuario';
        const author = {
          id: user.uid,
          name: userProfile?.fullName || userProfile?.name || userProfile?.displayName || user.displayName || 'Usuário',
          username: String(rawUsername).replace(/^@/, ''),
          avatar: userProfile?.photoURL || userProfile?.avatar || user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`,
          verified: Boolean(userProfile?.verified),
          university: userProfile?.university || '',
        };
        await PostService.createPost(text.trim(), hashtags, finalImages, author, selectedLink, finalFileAttachment, postType);
        toast.success('Publicação enviada com sucesso!');
        if (onPostCreated) onPostCreated();
      } else if (mode === 'edit' && initialData?.id) {
        await PostService.updatePost(initialData.id, {
          content: text.trim(),
          tags: hashtags,
          images: finalImages,
          postType: postType,
          externalLink: selectedLink,
          attachmentFile: finalFileAttachment,
        });
        if (onPostUpdated) onPostUpdated();
      }

      setText('');
      setCharacterCount(0);
      setHashtags([]);
      setCurrentTagInput('');
      clearAttachments();
      setPostType('general');
      onClose();
    } catch (error: any) {
      console.error("Error submitting post:", error);
      const code = error?.code ? ` (${error.code})` : '';
      toast.error(`Erro ao publicar${code}. Tente novamente.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderPreview = () => {
    const hasAnyAttachment = selectedImages.length > 0 || selectedFile || selectedLink;
    if (!hasAnyAttachment) return null;
    return (
      <div className="mt-3 space-y-2.5">
        {selectedImages.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Imagens ({selectedImages.length}/10)
              </span>
              <button
                onClick={clearImage}
                className="text-[10px] font-medium text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 transition-colors"
              >
                Limpar todas
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 snap-x">
              {selectedImages.map((src, idx) => (
                <div key={idx} className="relative flex-shrink-0 w-20 h-20 rounded-xl overflow-hidden border border-slate-200/80 dark:border-white/10 bg-slate-100 dark:bg-slate-800 shadow-sm snap-start group">
                  <img src={src} className="w-full h-full object-cover" alt={`Preview ${idx}`} />
                  <button
                    onClick={() => removeImage(idx)}
                    className="absolute top-1 right-1 w-5 h-5 bg-slate-950/75 text-white rounded-full hover:bg-rose-500 transition-all backdrop-blur-sm flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100"
                    title="Remover imagem"
                  >
                    <X size={10} strokeWidth={2.5} />
                  </button>
                  <div className="absolute bottom-1 left-1 px-1.5 py-0.5 bg-slate-950/65 text-white text-[9px] font-semibold rounded-md backdrop-blur-sm tabular-nums">
                    {idx + 1}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {selectedLink && (
          <div className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-slate-800/70">
            <div className="w-8 h-8 bg-white dark:bg-slate-900 rounded-lg flex items-center justify-center border border-slate-200/70 dark:border-white/10 shrink-0">
              <Globe size={14} className="text-blue-500 dark:text-blue-400" />
            </div>
            <div className="flex-1 min-w-0">
              <h5 className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">{selectedLink.title}</h5>
              <p className="text-[10.5px] text-slate-400 dark:text-slate-400 truncate">{selectedLink.url}</p>
            </div>
            <button onClick={clearLink} className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors shrink-0">
              <X size={13} />
            </button>
          </div>
        )}

        {selectedFile && (
          <div className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-slate-800/70">
            <div className="w-8 h-8 bg-white dark:bg-slate-900 rounded-lg flex items-center justify-center border border-slate-200/70 dark:border-white/10 shrink-0">
              <Paperclip size={14} className="text-[#006c55] dark:text-emerald-400" />
            </div>
            <div className="flex-1 min-w-0">
              <h5 className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">{selectedFile.name}</h5>
              <span className="text-[10px] text-[#006c55] dark:text-emerald-400 font-medium">{selectedFile.size} · Anexo</span>
            </div>
            <button onClick={clearFile} className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors shrink-0">
              <X size={13} />
            </button>
          </div>
        )}
      </div>
    );
  };

  const getPlaceholderByType = () => {
    switch (postType) {
      case 'study': return 'Compartilhe um método de estudo, dica acadêmica ou material útil...';
      case 'resource': return 'Indique um livro, artigo, ferramenta ou recurso valioso...';
      case 'event': return 'Anuncie um evento, palestra, workshop ou encontro acadêmico...';
      case 'question': return 'Faça uma pergunta sobre a matéria, projeto ou dúvida acadêmica...';
      default: return 'No que você está trabalhando hoje? Compartilhe com sua rede...';
    }
  };

  const canSubmit = !isSubmitting && (Boolean(text.trim()) || selectedImages.length > 0 || Boolean(selectedFile) || Boolean(selectedLink));
  const authorAvatar = user?.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${user?.displayName || 'Thoth'}`;
  const authorName = userProfile?.fullName || userProfile?.displayName || user?.displayName || 'Estudante';
  const authorHandle = userProfile?.username || user?.email?.split('@')[0] || 'estudante';

  const modalContent = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 14 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="w-full max-w-[560px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[26px] border border-slate-200/70 dark:border-white/10 shadow-[0_24px_70px_-16px_rgba(15,23,42,0.45)] overflow-hidden flex flex-col max-h-[88dvh] min-h-[min(70dvh,520px)] sm:min-h-0 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Editorial Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100 dark:border-white/10 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={authorAvatar}
              alt={authorName}
              className="w-9 h-9 rounded-full object-cover border-2 border-white dark:border-slate-700 ring-1 ring-slate-200/80 dark:ring-white/15 shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight truncate">
                {mode === 'create' ? 'Nova Publicação' : 'Editar Publicação'}
              </h3>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {authorName} · @{authorHandle.replace(/^@/, '')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-600 dark:text-slate-200 transition-all active:scale-90 flex items-center justify-center shrink-0"
            title="Fechar"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Composer Body */}
        <div className="px-5 py-4 overflow-y-auto no-scrollbar flex-1 space-y-3.5">
          {/* Purpose Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {postTypes.map((type) => {
              const Icon = type.icon;
              const isActive = postType === type.id;
              return (
                <button
                  key={type.id}
                  onClick={() => setPostType(type.id as PostType)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11.5px] font-semibold transition-all flex-shrink-0 ${
                    isActive
                      ? 'bg-[#006c55] text-white border-[#006c55] shadow-sm shadow-[#006c55]/25'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon size={13} className={isActive ? 'text-white' : type.color} />
                  <span className="whitespace-nowrap">{type.label}</span>
                </button>
              );
            })}
          </div>

          {/* Editorial Textarea Canvas */}
          <div className="relative">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={handleTextChange}
              placeholder={getPlaceholderByType()}
              className="w-full min-h-[145px] bg-slate-50/90 dark:bg-slate-800/70 text-[14px] font-normal text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200/80 dark:border-white/10 focus:border-[#006c55] dark:focus:border-emerald-400 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-[#006c55]/15 transition-all resize-none p-3.5 pb-8 rounded-2xl leading-relaxed outline-none"
              autoFocus
              disabled={isSubmitting}
              onKeyDown={handleKeyDown}
            />
            <div className="absolute bottom-2.5 right-3 flex items-center gap-2 pointer-events-none">
              <span className={`text-[10px] font-semibold tabular-nums ${characterCount > maxCharacters * 0.9 ? 'text-amber-500' : 'text-slate-400 dark:text-slate-500'}`}>
                {characterCount}/{maxCharacters}
              </span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 hidden sm:inline">Ctrl+Enter</span>
            </div>
          </div>

          {/* Inline Link Adder */}
          <AnimatePresence>
            {isLinkInputOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-white/10">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5">
                      <LinkIcon size={13} className="text-[#006c55] dark:text-emerald-400" />
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Anexar link externo</span>
                    </div>
                    <button onClick={() => setIsLinkInputOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                      <X size={14} />
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={tempLink}
                      onChange={(e) => setTempLink(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleLinkAdd();
                        }
                      }}
                      placeholder="https://..."
                      className="flex-1 h-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 rounded-xl px-3 text-[12.5px] text-slate-800 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55] dark:focus:border-emerald-400"
                      autoFocus
                    />
                    <button
                      onClick={handleLinkAdd}
                      className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-[11px] font-semibold transition-all active:scale-95"
                    >
                      Incluir
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {renderPreview()}

          {/* Compact Hashtags Section */}
          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Hash size={12} className="text-[#006c55] dark:text-emerald-400" />
                <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Tópicos</span>
              </div>
              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">{hashtags.length}/5</span>
            </div>

            {hashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {hashtags.map((tag, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 border border-[#006c55]/20 dark:border-emerald-400/25 text-[11px] font-semibold text-[#006c55] dark:text-emerald-300"
                  >
                    #{tag}
                    <button onClick={() => removeHashtag(idx)} className="text-[#006c55]/70 dark:text-emerald-300/70 hover:text-[#006c55] dark:hover:text-white">
                      <X size={10} strokeWidth={2.5} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-1.5">
              <input
                ref={tagInputRef}
                type="text"
                value={currentTagInput}
                onChange={(e) => setCurrentTagInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Adicionar tópico (Enter)..."
                className="flex-1 h-9 px-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 rounded-xl focus:border-[#006c55] dark:focus:border-emerald-400 focus:bg-white dark:focus:bg-slate-800 transition-all text-[12.5px] font-medium text-slate-700 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
                disabled={isSubmitting || hashtags.length >= 5}
                maxLength={20}
              />
              <button
                onClick={addHashtag}
                disabled={!currentTagInput.trim() || hashtags.length >= 5}
                className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-[#006c55] hover:text-white dark:hover:bg-[#006c55] text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-all text-[11px] font-semibold flex items-center gap-1"
              >
                <Plus size={13} />
                Add
              </button>
            </div>
          </div>
        </div>

        {/* Unified Editorial Footer Action Dock */}
        <div className="px-5 py-3.5 bg-slate-50/90 dark:bg-slate-950/60 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-white/10 shadow-sm">
            <input type="file" accept="image/*" multiple ref={imageInputRef} onChange={handleImageSelect} className="hidden" />
            <button
              onClick={() => imageInputRef.current?.click()}
              className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90 ${
                selectedImages.length > 0
                  ? 'bg-[#006c55] text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Adicionar imagens"
            >
              <ImageIcon size={17} strokeWidth={2} />
              {selectedImages.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-slate-900 dark:bg-emerald-400 text-white dark:text-slate-900 text-[9px] font-bold flex items-center justify-center rounded-full">
                  {selectedImages.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setIsLinkInputOpen((prev) => !prev)}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90 ${
                selectedLink || isLinkInputOpen
                  ? 'bg-[#006c55] text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Adicionar link"
            >
              <LinkIcon size={17} strokeWidth={2} />
            </button>

            <input type="file" className="hidden" ref={fileInputRef} onChange={handleFileSelect} />
            <button
              onClick={() => fileInputRef.current?.click()}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90 ${
                selectedFile
                  ? 'bg-[#006c55] text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Anexar arquivo"
            >
              <FileText size={17} strokeWidth={2} />
            </button>
          </div>

          <button
            onClick={handlePost}
            disabled={!canSubmit}
            className={`h-10 px-5 rounded-full flex items-center justify-center gap-2 font-semibold text-[12.5px] transition-all active:scale-95 ${
              !canSubmit
                ? 'bg-slate-200 dark:bg-white/10 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                : 'bg-[#006c55] hover:bg-[#005a46] text-white shadow-lg shadow-[#006c55]/25'
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="animate-spin" size={15} />
                <span>{mode === 'create' ? 'Publicando...' : 'Salvando...'}</span>
              </>
            ) : (
              <>
                <span>{mode === 'create' ? 'Publicar' : 'Salvar alterações'}</span>
                <Send size={14} strokeWidth={2.2} />
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );

  return createPortal(modalContent, document.body);
};

export default NewPost;
