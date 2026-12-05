import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, PanInfo } from 'framer-motion';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import { Author } from '../../types';
import { User, Layers, Plus, Check, Loader2, Clock, MessageCircle, X, UserCheck, UserX, MoreVertical, BookOpen, MapPin, GraduationCap, Shield, Star, Copy, EyeOff, SlidersHorizontal } from 'lucide-react';
import { ConnectionService } from '../../modules/connection/connection.service';
import { NotificationService } from '../../modules/notification/notification.service';
import ProfilePreviewModal from './ProfilePreviewModal';

interface ConnectionCardProps {
  author: Author;
  currentUid?: string;
  currentUserData?: Author;
  initialStatus?: 'none' | 'pending_sent' | 'pending_received' | 'accepted';
  onActionComplete?: () => void;
  showRemoveOption?: boolean;
}

const ConnectionCard: React.FC<ConnectionCardProps> = ({
  author,
  currentUid,
  currentUserData,
  initialStatus,
  onActionComplete,
  showRemoveOption = true
}) => {
  const [status, setStatus] = useState<'none' | 'pending_sent' | 'pending_received' | 'accepted'>(initialStatus || 'none');
  const [loading, setLoading] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [isQuickDrawerOpen, setIsQuickDrawerOpen] = useState(false);
  const [showRejectConfirm, setShowRejectConfirm] = useState(false);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const handleOpenChat = async () => {
    if (currentUid) {
      const chatId = await import('../../modules/chat/chat.service').then(m =>
        m.ChatService.getOrCreateDirectChat(currentUid, author.id, author)
      );
      window.location.href = `/mensagens?chatId=${chatId}`;
    }
  };

  const handleCopyProfile = async () => {
    try {
      const handle = author.username || author.id;
      await navigator.clipboard.writeText(`${window.location.origin}/perfil/${handle}`);
      toast.success('Link do perfil copiado!');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
    setShowMenu(false);
    setIsQuickDrawerOpen(false);
  };

  const handleCardPanEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.25) {
      if (info.offset.x < -50) {
        setShowMenu(false);
        setIsQuickDrawerOpen(true);
      } else if (info.offset.x > 40 && isQuickDrawerOpen) {
        setIsQuickDrawerOpen(false);
      }
    }
  };

  const celebrate = () => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#006c55', '#d9f1a2', '#ffffff']
    });
  };

  // Se inicialStatus mudar externamente, atualiza o local
  useEffect(() => {
    if (initialStatus) {
      setStatus(initialStatus);
    }
  }, [initialStatus]);

  // Se não foi passado status inicial, verifica
  useEffect(() => {
    if (!initialStatus && currentUid) {
      ConnectionService.getConnectionStatus(currentUid, author.id).then(res => setStatus(res.status));
    }
  }, [currentUid, author.id, initialStatus]);

  // Helper para marcar notificação relacionada como concluída
  const markRelatedNotificationAsDone = async (userId: string, fromUserId: string) => {
    try {
      const notifs = await NotificationService.getNotifications(userId);
      const relatedNotif = notifs.find(
        n => n.type === 'connection' && n.metadata?.fromUserId === fromUserId && !n.isRead
      );

      if (relatedNotif?.id) {
        await NotificationService.markActionDone(relatedNotif.id);
      }
    } catch (error) {
      console.error('Error marking notification:', error);
    }
  };

  const handleAction = async (action: 'connect' | 'accept' | 'reject' | 'remove' | 'cancel') => {
    if (!currentUid || !currentUserData || loading) return;

    setLoading(true);
    try {
      switch (action) {
        case 'connect':
          await ConnectionService.sendConnectionRequest(currentUid, currentUserData, author.id, author);
          setStatus('pending_sent');
          break;
        case 'accept':
          await ConnectionService.acceptConnectionRequest(currentUid, author.id);
          setStatus('accepted');
          celebrate();
          // Marca notificação relacionada como concluída
          await markRelatedNotificationAsDone(currentUid, author.id);
          break;
        case 'reject':
          await ConnectionService.removeConnection(currentUid, author.id, false);
          setStatus('none');
          setShowRejectConfirm(false);
          // Marca notificação relacionada como concluída
          await markRelatedNotificationAsDone(currentUid, author.id);
          break;
        case 'remove':
          await ConnectionService.removeConnection(currentUid, author.id, true);
          setStatus('none');
          setShowRemoveConfirm(false);
          break;
        case 'cancel':
          await ConnectionService.removeConnection(currentUid, author.id, false);
          setStatus('none');
          break;
      }

      setShowMenu(false);
      if (onActionComplete) onActionComplete();
    } catch (error) {
      console.error("Erro na ação de conexão:", error);
    } finally {
      setLoading(false);
    }
  };

  const getCourseAbbreviation = (course?: string) => {
    if (!course) return '';
    const words = course.split(' ');
    if (words.length === 1) return course.substring(0, 10);
    return words.map(word => word[0].toUpperCase()).join('');
  };

  return (
    <motion.div
      onPanEnd={handleCardPanEnd}
      className={`thoth-card-surface flex-shrink-0 w-[190px] h-[260px] relative rounded-[20px] transition-all duration-500 group border border-white/25 dark:border-white/10 ${showMenu || isQuickDrawerOpen || showRejectConfirm || showRemoveConfirm ? 'z-50' : ''}`}
    >
      <div
        className="thoth-sheen-sweep absolute inset-0 rounded-[20px] overflow-hidden cursor-pointer ring-1 ring-inset ring-white/20"
        onClick={() => setIsProfileModalOpen(true)}
      >
        {/* Background Image */}
        <img
          src={author.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${author.name}`}
          alt={author.name}
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
        />
        {/* Silky Editorial Scrim */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-slate-950/15 transition-opacity duration-500" />
      </div>

      {/* Top Editorial Floating Meta & Quick Menu */}
      <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5 z-20">
        {author.course ? (
          <span className="max-w-[116px] truncate px-2 py-0.5 rounded-full bg-slate-950/45 backdrop-blur-md border border-white/20 text-[9px] font-medium tracking-wide text-white/95 pointer-events-none">
            {getCourseAbbreviation(author.course)}
          </span>
        ) : <span />}

        <div className="flex items-center gap-1">
          {author.verified && (
            <div className="w-5 h-5 rounded-full bg-white/90 backdrop-blur-md border border-white flex items-center justify-center shadow-sm pointer-events-none">
              <Check size={10} className="text-[#006c55]" strokeWidth={3} />
            </div>
          )}

          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowMenu(!showMenu);
              }}
              className="w-6 h-6 rounded-full bg-slate-950/40 hover:bg-slate-950/70 backdrop-blur-md border border-white/25 text-white flex items-center justify-center transition-all"
              title="Opções do cartão"
            >
              <MoreVertical size={11} />
            </button>

            {showMenu && (
              <>
                <div className="fixed inset-0 z-[1001]" onClick={(e) => { e.stopPropagation(); setShowMenu(false); }} />
                <div
                  className="absolute right-0 top-full mt-1.5 w-44 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/15 rounded-xl shadow-2xl z-[1002] py-1 animate-in fade-in slide-in-from-top-2 duration-200"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => {
                      setShowMenu(false);
                      setIsProfileModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <User size={12} /> Ver perfil completo
                  </button>
                  <button
                    onClick={handleCopyProfile}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <Copy size={12} /> Copiar perfil
                  </button>
                  {status === 'accepted' && (
                    <button
                      onClick={() => {
                        setShowMenu(false);
                        handleOpenChat();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <MessageCircle size={12} /> Enviar mensagem
                    </button>
                  )}
                  {status === 'none' && (
                    <button
                      onClick={() => handleAction('connect')}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-[#006c55] dark:text-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/15 transition-colors"
                    >
                      <Plus size={12} /> Conectar
                    </button>
                  )}
                  <div className="h-px bg-slate-100 dark:bg-white/10 my-1 mx-2" />
                  {status === 'accepted' && showRemoveOption ? (
                    <button
                      onClick={() => {
                        setShowMenu(false);
                        setShowRemoveConfirm(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                    >
                      <UserX size={12} /> Remover conexão
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setShowMenu(false);
                        onActionComplete?.();
                        toast.info('Sugestão ocultada.');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <EyeOff size={12} /> Ocultar sugestão
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Editorial Frosted Split Dock */}
      <div className="absolute bottom-2 left-2 right-2 px-2.5 py-2 rounded-2xl bg-slate-950/40 group-hover:bg-slate-950/55 backdrop-blur-xl border border-white/20 group-hover:border-white/35 flex items-center justify-between gap-2 shadow-[0_10px_28px_rgba(0,0,0,0.28)] group-hover:-translate-y-0.5 transition-all duration-300">

        {/* User Info */}
        <div className="flex-1 min-w-0">
          <h4
            className="text-[13px] font-semibold text-white tracking-[-0.01em] leading-tight truncate cursor-pointer hover:text-emerald-200 transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              setIsProfileModalOpen(true);
            }}
          >
            {author.name}
          </h4>
          {author.university && (
            <p className="text-[10px] font-medium text-white/75 leading-tight truncate mt-0.5">
              {author.university}
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1 flex-shrink-0">
          {/* Estado: Nenhuma conexão */}
          {status === 'none' && (
            <motion.button
              whileHover={{ scale: 1.08, rotate: 90 }}
              whileTap={{ scale: 0.88 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
              onClick={() => handleAction('connect')}
              disabled={loading}
              className="flex items-center justify-center w-8 h-8 rounded-full bg-white text-slate-900 hover:bg-[#006c55] hover:text-white border border-white/60 transition-colors shadow-md"
              title="Enviar solicitação de conexão"
            >
              {loading ? <Loader2 size={12} className="animate-spin" /> : <Plus size={13} strokeWidth={2.5} />}
            </motion.button>
          )}

          {/* Estado: Solicitação enviada (aguardando) */}
          {status === 'pending_sent' && (
            <>
              <button
                disabled
                className="flex items-center justify-center w-7 h-7 rounded-full bg-amber-100/90 text-amber-800 border border-white/30 transition-all shadow-sm"
                title="Solicitação enviada"
              >
                <Clock size={11} strokeWidth={2.5} />
              </button>
              <button
                onClick={() => handleAction('cancel')}
                disabled={loading}
                className="flex items-center justify-center w-7 h-7 rounded-full bg-white/20 text-white hover:bg-white/35 border border-white/25 transition-all active:scale-90"
                title="Cancelar solicitação"
              >
                {loading ? <Loader2 size={11} className="animate-spin" /> : <X size={11} strokeWidth={2.5} />}
              </button>
            </>
          )}

          {/* Estado: Solicitação recebida */}
          {status === 'pending_received' && (
            <>
              <button
                onClick={() => handleAction('accept')}
                disabled={loading}
                className="flex items-center justify-center w-7 h-7 rounded-full bg-[#006c55] text-white hover:bg-emerald-600 border border-white/25 transition-all shadow-sm active:scale-90"
                title="Aceitar solicitação"
              >
                {loading ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} strokeWidth={3} />}
              </button>
              <button
                onClick={() => setShowRejectConfirm(true)}
                disabled={loading}
                className="flex items-center justify-center w-7 h-7 rounded-full bg-white/20 text-white hover:bg-rose-500 border border-white/25 transition-all shadow-sm active:scale-90"
                title="Recusar solicitação"
              >
                <X size={11} strokeWidth={2.5} />
              </button>
            </>
          )}

          {/* Estado: Conexão aceita */}
          {status === 'accepted' && (
            <button
              onClick={handleOpenChat}
              className="flex items-center justify-center w-8 h-8 rounded-full bg-white text-slate-900 hover:bg-[#006c55] hover:text-white transition-all shadow-sm active:scale-90"
              title="Enviar mensagem"
            >
              <MessageCircle size={12} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>

      {/* Painel de Configurações Rápidas ao Arrastar para a Esquerda */}
      <AnimatePresence>
        {isQuickDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 rounded-[20px] overflow-hidden bg-slate-950/65 backdrop-blur-xl p-2.5 flex flex-col justify-between border border-white/20"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-white/15">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/90">
                  <SlidersHorizontal size={11} className="text-emerald-400" />
                  Ações
                </span>
                <button
                  onClick={() => setIsQuickDrawerOpen(false)}
                  className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
                >
                  <X size={11} />
                </button>
              </div>
              <div className="space-y-1.5">
                <button
                  onClick={() => {
                    setIsQuickDrawerOpen(false);
                    setIsProfileModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors"
                >
                  <User size={12} /> Ver perfil
                </button>
                {status === 'none' && (
                  <button
                    onClick={() => {
                      setIsQuickDrawerOpen(false);
                      handleAction('connect');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#006c55] hover:bg-emerald-600 text-white text-[11px] font-semibold transition-colors"
                  >
                    <Plus size={12} /> Conectar
                  </button>
                )}
                {status === 'accepted' && (
                  <button
                    onClick={() => {
                      setIsQuickDrawerOpen(false);
                      handleOpenChat();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-emerald-50 text-[11px] font-semibold transition-colors"
                  >
                    <MessageCircle size={12} /> Mensagem
                  </button>
                )}
                <button
                  onClick={handleCopyProfile}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors"
                >
                  <Copy size={12} /> Copiar perfil
                </button>
              </div>
            </div>

            <button
              onClick={() => {
                setIsQuickDrawerOpen(false);
                if (status === 'accepted' && showRemoveOption) {
                  setShowRemoveConfirm(true);
                } else {
                  onActionComplete?.();
                  toast.info('Sugestão ocultada.');
                }
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-[11px] font-medium border border-rose-400/25 transition-colors"
            >
              {status === 'accepted' && showRemoveOption ? (
                <><UserX size={12} /> Remover</>
              ) : (
                <><EyeOff size={12} /> Ocultar</>
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmação de Rejeição */}
      {showRejectConfirm && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowRejectConfirm(false)} />
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm rounded-[20px]">
            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/15 rounded-xl p-3 mx-2 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
              <div className="flex flex-col items-center text-center">
                <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-500/20 flex items-center justify-center mb-1.5">
                  <X size={18} className="text-rose-500" />
                </div>
                <h5 className="text-[13px] font-black text-slate-900 dark:text-white mb-0.5">Recusar conexão?</h5>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2.5">
                  {author.name} não será notificado sobre esta ação.
                </p>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setShowRejectConfirm(false)}
                    className="px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => handleAction('reject')}
                    disabled={loading}
                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-lg transition-colors flex items-center gap-1"
                  >
                    {loading ? <Loader2 size={10} className="animate-spin" /> : 'Recusar'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Confirmação de Remoção */}
      {showRemoveConfirm && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowRemoveConfirm(false)} />
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm rounded-[20px]">
            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/15 rounded-xl p-3 mx-2 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
              <div className="flex flex-col items-center text-center">
                <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-500/20 flex items-center justify-center mb-1.5">
                  <UserX size={18} className="text-rose-500" />
                </div>
                <h5 className="text-[13px] font-black text-slate-900 dark:text-white mb-0.5">Remover conexão?</h5>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2.5">
                  Esta ação é irreversível. {author.name} será removido da sua lista de conexões.
                </p>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setShowRemoveConfirm(false)}
                    className="px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => handleAction('remove')}
                    disabled={loading}
                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-lg transition-colors flex items-center gap-1"
                  >
                    {loading ? <Loader2 size={10} className="animate-spin" /> : 'Remover'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Profile Preview Modal */}
      <ProfilePreviewModal
        userId={author.id}
        username={author.username}
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />

      <style jsx="true">{`
        @keyframes fadeIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        .animate-in {
          animation: fadeIn 0.2s ease-out;
        }
      `}</style>
    </motion.div>
  );
};


export default ConnectionCard;