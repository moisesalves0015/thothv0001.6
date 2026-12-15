import React, { useState, useEffect, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import {
    X,
    MapPin,
    GraduationCap,
    Users,
    FileText,
    Award,
    ArrowUpRight,
    UserPlus,
    UserCheck,
    Clock,
    MessageCircle,
    Loader2,
    Printer,
    Share2,
    Copy,
    Check,
    BadgeCheck,
    Sparkles
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useShareToChat } from '../../contexts/ShareToChatContext';
import { ChatShareService } from '../../modules/chat/chat-share.service';
import { ChatService } from '../../modules/chat/chat.service';
import { ConnectionService } from '../../modules/connection/connection.service';
import { NotificationService } from '../../modules/notification/notification.service';
import { PrinterService, PrinterStation } from '../../modules/print/printer.service';
import { Author } from '../../types';
import { AccountStatusBadge, getAccountStatus } from './AccountStatusBadge';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';

interface ProfilePreviewModalProps {
    userId: string;
    username?: string;
    isOpen: boolean;
    onClose: () => void;
}

type ConnectionState = 'none' | 'pending_sent' | 'pending_received' | 'accepted';

const ProfilePreviewModal: React.FC<ProfilePreviewModalProps> = ({
    userId,
    username,
    isOpen,
    onClose
}) => {
    const navigate = useNavigate();
    const { user, userProfile } = useAuth();
    const { openShareToChat } = useShareToChat();

    const [profileData, setProfileData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [station, setStation] = useState<PrinterStation | null>(null);
    const [connectionStatus, setConnectionStatus] = useState<ConnectionState>('none');
    const [connectionLoading, setConnectionLoading] = useState(false);
    const [openingChat, setOpeningChat] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);

    useEffect(() => {
        if (!isOpen || !userId) return;

        let active = true;

        const loadProfile = async () => {
            setLoading(true);
            setProfileData(null);
            setStation(null);
            setConnectionStatus('none');
            setCopiedLink(false);

            try {
                const [userDoc, connRes] = await Promise.all([
                    getDoc(doc(db, 'users', userId)),
                    user?.uid && user.uid !== userId
                        ? ConnectionService.getConnectionStatus(user.uid, userId).catch(() => ({ status: 'none' as ConnectionState }))
                        : Promise.resolve({ status: 'none' as ConnectionState })
                ]);

                if (!active) return;

                setConnectionStatus(connRes.status);

                if (userDoc.exists()) {
                    const data = userDoc.data();
                    setProfileData({ uid: userId, ...data });

                    if (data.email) {
                        const stationData = await PrinterService.getStationByOwnerEmail(data.email).catch(() => null);
                        if (active) setStation(stationData);
                    }
                }
            } catch (error) {
                console.error('Erro ao carregar perfil:', error);
            } finally {
                if (active) setLoading(false);
            }
        };

        loadProfile();

        return () => {
            active = false;
        };
    }, [isOpen, userId, user?.uid]);

    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };

        if (isOpen) {
            document.addEventListener('keydown', handleEscape);
            document.body.style.overflow = 'hidden';
        }

        return () => {
            document.removeEventListener('keydown', handleEscape);
            document.body.style.overflow = '';
        };
    }, [isOpen, onClose]);

    const isOwnProfile = user?.uid === userId;
    const targetAccountStatus = getAccountStatus(profileData);
    const isTargetRestricted = targetAccountStatus === 'deleted' || targetAccountStatus === 'suspended';
    const rawUsername = username || profileData?.username || 'usuario';
    const displayUsername = rawUsername.replace(/^@/, '');
    const displayName =
        profileData?.fullName ||
        profileData?.displayName ||
        profileData?.name ||
        'Usuário Thoth';
    const avatarUrl = resolveUserAvatar(profileData?.photoURL, displayName, profileData?.avatar);
    const coverImage =
        profileData?.coverPhoto ||
        profileData?.bannerImage ||
        profileData?.preferences?.background ||
        null;

    const connectionsCount =
        profileData?.stats?.connections ??
        profileData?.stats?.followers ??
        0;
    const postsCount =
        profileData?.stats?.posts ??
        profileData?.stats?.projects ??
        0;
    const badgesCount =
        profileData?.stats?.badges ??
        (Array.isArray(profileData?.badges) ? profileData.badges.length : 0);

    const buildTargetAuthor = useCallback((): Author => ({
        id: userId,
        name: displayName,
        fullName: profileData?.fullName || displayName,
        username: displayUsername,
        avatar: avatarUrl,
        verified: Boolean(profileData?.verified),
        university: profileData?.university,
        course: profileData?.course,
    }), [userId, displayName, profileData, displayUsername, avatarUrl]);

    const buildCurrentAuthor = useCallback((): Author | null => {
        if (!user) return null;
        const myName =
            userProfile?.fullName ||
            userProfile?.displayName ||
            userProfile?.name ||
            user.displayName ||
            'Estudante';
        return {
            id: user.uid,
            name: myName,
            fullName: userProfile?.fullName || myName,
            username: (userProfile?.username || '').replace(/^@/, ''),
            avatar: resolveUserAvatar(userProfile?.photoURL, myName, user.photoURL),
            verified: Boolean(userProfile?.verified),
            university: userProfile?.university,
            course: userProfile?.course,
        };
    }, [user, userProfile]);

    const handleViewFullProfile = () => {
        onClose();
        if (isOwnProfile) {
            navigate('/perfil');
        } else {
            navigate(`/${displayUsername}`);
        }
    };

    const handleCopyProfileLink = async () => {
        try {
            const url = `${window.location.origin}/#/${displayUsername}`;
            await navigator.clipboard.writeText(url);
            setCopiedLink(true);
            toast.success('Link do perfil copiado!');
            setTimeout(() => setCopiedLink(false), 2000);
        } catch {
            toast.error('Não foi possível copiar o link.');
        }
    };

    const handleShareProfile = () => {
        if (!profileData) return;
        openShareToChat(
            ChatShareService.fromProfile({
                id: userId,
                ...profileData,
                username: displayUsername,
            })
        );
    };

    const handleConnectionAction = async (action: 'connect' | 'accept' | 'reject' | 'cancel') => {
        if (!user?.uid || connectionLoading) return;
        const currentAuthor = buildCurrentAuthor();
        if (!currentAuthor) return;

        setConnectionLoading(true);
        try {
            if (action === 'connect') {
                await ConnectionService.sendConnectionRequest(
                    user.uid,
                    currentAuthor,
                    userId,
                    buildTargetAuthor()
                );
                setConnectionStatus('pending_sent');
                toast.success('Solicitação de conexão enviada!');
            } else if (action === 'accept') {
                await ConnectionService.acceptConnectionRequest(user.uid, userId);
                setConnectionStatus('accepted');
                confetti({
                    particleCount: 70,
                    spread: 60,
                    origin: { y: 0.6 },
                    colors: ['#006c55', '#d9f1a2', '#ffffff'],
                });
                toast.success(`Você e ${displayName} agora estão conectados!`);
                try {
                    const notifs = await NotificationService.getNotifications(user.uid);
                    const related = notifs.find(
                        n => n.type === 'connection' && n.metadata?.fromUserId === userId && !n.isRead
                    );
                    if (related?.id) {
                        await NotificationService.markActionDone(related.id);
                    }
                } catch {
                    // silencioso
                }
            } else if (action === 'reject' || action === 'cancel') {
                await ConnectionService.removeConnection(user.uid, userId, false);
                setConnectionStatus('none');
                toast.info(action === 'cancel' ? 'Solicitação cancelada.' : 'Solicitação recusada.');
            }
        } catch (error) {
            console.error('Erro na ação de conexão:', error);
            toast.error('Não foi possível atualizar a conexão.');
        } finally {
            setConnectionLoading(false);
        }
    };

    const handleOpenDirectChat = async () => {
        if (!user?.uid || openingChat) return;
        setOpeningChat(true);
        try {
            const chatId = await ChatService.getOrCreateDirectChat(
                user.uid,
                userId,
                buildTargetAuthor()
            );
            onClose();
            navigate(`/mensagens?chatId=${chatId}`);
        } catch (error) {
            console.error('Erro ao abrir conversa:', error);
            toast.error('Não foi possível abrir o chat.');
        } finally {
            setOpeningChat(false);
        }
    };

    return ReactDOM.createPortal(
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="fixed inset-0 z-[99999] bg-white/10 dark:bg-slate-900/15 backdrop-blur-xl saturate-150 flex items-center justify-center p-4"
                    onClick={onClose}
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.94, y: 16 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 12 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        onClick={(e) => e.stopPropagation()}
                        className="relative w-full max-w-[440px] rounded-[28px] overflow-hidden bg-white/62 dark:bg-slate-900/62 backdrop-blur-2xl saturate-150 border border-white/75 dark:border-white/14 shadow-[0_24px_72px_-16px_rgba(15,23,42,0.22)] ring-1 ring-inset ring-white/60 dark:ring-white/8"
                    >
                        {/* Editorial Cover Header */}
                        <div className="relative h-[112px] overflow-hidden">
                            {coverImage ? (
                                <>
                                    <img
                                        src={coverImage}
                                        alt=""
                                        className="absolute inset-0 w-full h-full object-cover scale-105"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/25 to-slate-950/20" />
                                </>
                            ) : (
                                <div className="thoth-sheen-sweep absolute inset-0 bg-gradient-to-br from-[#005543] via-[#006c55] to-[#0f352e]">
                                    <div className="absolute -top-12 -right-8 w-44 h-44 rounded-full bg-emerald-300/20 blur-2xl" />
                                    <div className="absolute -bottom-14 left-6 w-36 h-36 rounded-full bg-[#d9f1a2]/15 blur-2xl" />
                                    <div
                                        className="absolute inset-0 opacity-[0.07]"
                                        style={{
                                            backgroundImage:
                                                'radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)',
                                            backgroundSize: '18px 18px',
                                        }}
                                    />
                                </div>
                            )}

                            {/* Top floating controls */}
                            <div className="relative z-10 flex items-center justify-between px-4 pt-3.5">
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/35 backdrop-blur-md border border-white/20 text-white/95">
                                    <Sparkles size={11} className="text-[#d9f1a2]" />
                                    <span className="text-[9.5px] font-semibold uppercase tracking-[0.18em]">
                                        {isOwnProfile
                                            ? 'Seu Perfil'
                                            : profileData?.role || 'Perfil Thoth'}
                                    </span>
                                </div>

                                <button
                                    onClick={onClose}
                                    aria-label="Fechar prévia do perfil"
                                    className="w-8 h-8 rounded-full bg-slate-950/35 hover:bg-slate-950/55 backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition-all active:scale-90"
                                >
                                    <X size={15} strokeWidth={2.2} />
                                </button>
                            </div>
                        </div>

                        {loading ? (
                            /* Frosted Skeleton matching final geometry */
                            <div className="px-6 pb-6">
                                <div className="flex items-end justify-between -mt-11 mb-4">
                                    <div className="w-[84px] h-[84px] rounded-[24px] p-[3px] bg-white/95 dark:bg-slate-900/95 shadow-xl">
                                        <div className="w-full h-full rounded-[21px] bg-slate-200/80 dark:bg-white/10 animate-pulse" />
                                    </div>
                                    <div className="flex items-center gap-1.5 pb-1">
                                        <div className="w-8 h-8 rounded-xl bg-slate-200/70 dark:bg-white/10 animate-pulse" />
                                        <div className="w-8 h-8 rounded-xl bg-slate-200/70 dark:bg-white/10 animate-pulse" />
                                    </div>
                                </div>

                                <div className="space-y-2 mb-4">
                                    <div className="h-5 w-44 rounded-lg bg-slate-200/80 dark:bg-white/10 animate-pulse" />
                                    <div className="h-3.5 w-28 rounded-md bg-slate-200/60 dark:bg-white/[0.06] animate-pulse" />
                                </div>

                                <div className="flex gap-2 mb-4">
                                    <div className="h-6 w-28 rounded-full bg-slate-200/70 dark:bg-white/[0.06] animate-pulse" />
                                    <div className="h-6 w-24 rounded-full bg-slate-200/70 dark:bg-white/[0.06] animate-pulse" />
                                </div>

                                <div className="grid grid-cols-3 gap-2 mb-5">
                                    {[0, 1, 2].map((i) => (
                                        <div
                                            key={i}
                                            className="h-[68px] rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.06] animate-pulse"
                                        />
                                    ))}
                                </div>

                                <div className="flex gap-2.5 pt-3.5 border-t border-slate-200/60 dark:border-white/[0.08]">
                                    <div className="flex-1 h-11 rounded-2xl bg-slate-200/80 dark:bg-white/10 animate-pulse" />
                                    <div className="flex-1 h-11 rounded-2xl bg-slate-200/60 dark:bg-white/[0.06] animate-pulse" />
                                </div>
                            </div>
                        ) : profileData ? (
                            <div className="px-4 sm:px-5 pb-5 space-y-2.5">
                                {/* Caixa 1: Avatar, Identidade e Contexto Acadêmico */}
                                <div className="rounded-[20px] bg-white/60 dark:bg-white/[0.045] border border-white/75 dark:border-white/10 p-3.5 shadow-sm">
                                    {/* Avatar & Quick Utility Actions */}
                                    <div className="relative z-10 flex items-end justify-between -mt-12 mb-3">
                                        <div className="relative">
                                            <div className="w-[80px] h-[80px] rounded-[22px] p-[3px] bg-white/90 dark:bg-slate-900/90 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.28)] ring-1 ring-white/80 dark:ring-white/15">
                                                <img
                                                    src={avatarUrl}
                                                    alt={displayName}
                                                    className="w-full h-full rounded-[19px] object-cover bg-slate-100 dark:bg-slate-800"
                                                />
                                            </div>
                                            {profileData.verified && !isTargetRestricted && (
                                                <span
                                                    title="Perfil verificado"
                                                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#006c55] text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-md"
                                                >
                                                    <BadgeCheck size={13} strokeWidth={1.75} />
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1.5 pb-0.5">
                                            <button
                                                type="button"
                                                onClick={handleCopyProfileLink}
                                                title="Copiar link do perfil"
                                                className="w-8 h-8 rounded-xl bg-white/75 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.12] border border-white/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-92 shadow-sm"
                                            >
                                                {copiedLink ? (
                                                    <Check size={14} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400" />
                                                ) : (
                                                    <Copy size={14} strokeWidth={1.6} />
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleShareProfile}
                                                title="Enviar perfil no Chat"
                                                className="w-8 h-8 rounded-xl bg-white/75 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.12] border border-white/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-92 shadow-sm"
                                            >
                                                <Share2 size={14} strokeWidth={1.6} />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Identity Heading */}
                                    <div className="mb-2.5">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <h3 className="text-[19px] font-semibold tracking-[-0.025em] text-slate-900 dark:text-white leading-tight">
                                                {targetAccountStatus === 'deleted' ? 'Usuário Excluído' : displayName}
                                            </h3>
                                            {profileData.verified && !isTargetRestricted && (
                                                <BadgeCheck
                                                    size={17}
                                                    strokeWidth={1.75}
                                                    className="text-[#006c55] dark:text-emerald-400 shrink-0"
                                                    aria-label="Conta verificada"
                                                />
                                            )}
                                            <AccountStatusBadge status={targetAccountStatus} size="sm" />
                                            {!isOwnProfile && !isTargetRestricted && connectionStatus === 'accepted' && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-400/12 border border-[#006c55]/20 dark:border-emerald-400/20 text-[#006c55] dark:text-emerald-300 text-[10px] font-semibold">
                                                    <UserCheck size={10} strokeWidth={1.8} />
                                                    Conectado
                                                </span>
                                            )}
                                        </div>
                                        {targetAccountStatus !== 'deleted' && (
                                            <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                                                @{displayUsername}
                                            </p>
                                        )}
                                    </div>

                                    {/* Academic Context Pills */}
                                    {targetAccountStatus !== 'deleted' && (profileData.course || profileData.university) && (
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            {profileData.course && (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/75 dark:bg-white/[0.05] border border-white/80 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-medium">
                                                    <GraduationCap size={12} strokeWidth={1.6} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                                                    <span className="truncate max-w-[180px]">{profileData.course}</span>
                                                </span>
                                            )}
                                            {profileData.university && (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/75 dark:bg-white/[0.05] border border-white/80 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-medium">
                                                    <MapPin size={12} strokeWidth={1.6} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                                                    <span className="truncate max-w-[180px]">{profileData.university}</span>
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Caixa 2: Bio */}
                                {targetAccountStatus !== 'deleted' && profileData.bio && (
                                    <div className="rounded-[18px] bg-white/55 dark:bg-white/[0.04] border border-white/70 dark:border-white/10 px-3.5 py-2.5">
                                        <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                                            {profileData.bio}
                                        </p>
                                    </div>
                                )}

                                {/* Caixa 3: Estatísticas em Bento Glass */}
                                <div className="grid grid-cols-3 gap-2">
                                    <div className="rounded-[18px] bg-white/60 dark:bg-white/[0.045] border border-white/75 dark:border-white/10 px-2.5 py-2.5 text-center transition-colors hover:bg-white/80 dark:hover:bg-white/[0.08]">
                                        <div className="w-6 h-6 mx-auto mb-1 rounded-lg bg-[#006c55]/10 dark:bg-emerald-400/12 flex items-center justify-center">
                                            <Users size={12} strokeWidth={1.6} className="text-[#006c55] dark:text-emerald-400" />
                                        </div>
                                        <p className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-slate-900 dark:text-white leading-tight">
                                            {connectionsCount}
                                        </p>
                                        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500 mt-0.5">
                                            Conexões
                                        </p>
                                    </div>

                                    <div className="rounded-[18px] bg-white/60 dark:bg-white/[0.045] border border-white/75 dark:border-white/10 px-2.5 py-2.5 text-center transition-colors hover:bg-white/80 dark:hover:bg-white/[0.08]">
                                        <div className="w-6 h-6 mx-auto mb-1 rounded-lg bg-sky-500/10 dark:bg-sky-400/12 flex items-center justify-center">
                                            <FileText size={12} strokeWidth={1.6} className="text-sky-600 dark:text-sky-400" />
                                        </div>
                                        <p className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-slate-900 dark:text-white leading-tight">
                                            {postsCount}
                                        </p>
                                        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500 mt-0.5">
                                            Posts
                                        </p>
                                    </div>

                                    <div className="rounded-[18px] bg-white/60 dark:bg-white/[0.045] border border-white/75 dark:border-white/10 px-2.5 py-2.5 text-center transition-colors hover:bg-white/80 dark:hover:bg-white/[0.08]">
                                        <div className="w-6 h-6 mx-auto mb-1 rounded-lg bg-amber-500/10 dark:bg-amber-400/12 flex items-center justify-center">
                                            <Award size={12} strokeWidth={1.6} className="text-amber-600 dark:text-amber-400" />
                                        </div>
                                        <p className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-slate-900 dark:text-white leading-tight">
                                            {badgesCount}
                                        </p>
                                        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500 mt-0.5">
                                            Badges
                                        </p>
                                    </div>
                                </div>

                                {/* Linked Print Shop Partner Banner */}
                                {station && (
                                    <div className="mb-4 rounded-2xl bg-[#006c55]/[0.07] dark:bg-emerald-500/[0.09] border border-[#006c55]/20 dark:border-emerald-400/20 p-3 flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-9 h-9 rounded-xl bg-[#006c55] text-white flex items-center justify-center shrink-0 shadow-sm">
                                                <Printer size={16} />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                                                    Gráfica Parceira
                                                </p>
                                                <p className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate">
                                                    {station.name}
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => {
                                                onClose();
                                                navigate(`/pd/${station.stationId}`);
                                            }}
                                            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-[11.5px] font-semibold transition-all active:scale-95 shadow-sm"
                                        >
                                            <span>Pedir</span>
                                            <ArrowUpRight size={13} />
                                        </button>
                                    </div>
                                )}

                                {/* Action Dock */}
                                {isTargetRestricted && !isOwnProfile ? (
                                    <div className="pt-3.5 border-t border-slate-200/70 dark:border-white/[0.08]">
                                        <div className={`rounded-2xl px-3.5 py-2.5 border text-center text-[12px] font-medium ${
                                            targetAccountStatus === 'deleted'
                                                ? 'bg-rose-50/80 dark:bg-rose-500/10 border-rose-200/80 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                                                : 'bg-amber-50/80 dark:bg-amber-500/10 border-amber-200/80 dark:border-amber-500/30 text-amber-800 dark:text-amber-300'
                                        }`}>
                                            {targetAccountStatus === 'deleted'
                                                ? 'Esta conta foi excluída e não pode receber mensagens ou solicitações.'
                                                : 'Esta conta está suspensa e não pode receber mensagens no momento.'}
                                        </div>
                                    </div>
                                ) : (
                                <div className="flex items-center gap-2.5 pt-3.5 border-t border-slate-200/70 dark:border-white/[0.08]">
                                    <button
                                        onClick={handleViewFullProfile}
                                        className="flex-1 h-11 px-4 rounded-2xl bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 text-[13px] font-semibold tracking-[-0.01em] flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] shadow-sm"
                                    >
                                        <span>{isOwnProfile ? 'Meu Perfil' : 'Ver Perfil'}</span>
                                        <ArrowUpRight size={15} strokeWidth={2.2} />
                                    </button>

                                    {!isOwnProfile && user && (
                                        <>
                                            {connectionStatus === 'none' && (
                                                <button
                                                    onClick={() => handleConnectionAction('connect')}
                                                    disabled={connectionLoading}
                                                    className="flex-1 h-11 px-4 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-[13px] font-semibold tracking-[-0.01em] flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] shadow-sm shadow-[#006c55]/20 disabled:opacity-60"
                                                >
                                                    {connectionLoading ? (
                                                        <Loader2 size={15} className="animate-spin" />
                                                    ) : (
                                                        <UserPlus size={15} strokeWidth={2.2} />
                                                    )}
                                                    <span>Conectar</span>
                                                </button>
                                            )}

                                            {connectionStatus === 'pending_sent' && (
                                                <button
                                                    onClick={() => handleConnectionAction('cancel')}
                                                    disabled={connectionLoading}
                                                    title="Clique para cancelar a solicitação"
                                                    className="flex-1 h-11 px-4 rounded-2xl bg-amber-500/12 hover:bg-rose-500/12 border border-amber-500/25 hover:border-rose-500/30 text-amber-700 dark:text-amber-300 hover:text-rose-600 dark:hover:text-rose-400 text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-60"
                                                >
                                                    {connectionLoading ? (
                                                        <Loader2 size={14} className="animate-spin" />
                                                    ) : (
                                                        <Clock size={14} strokeWidth={2.2} />
                                                    )}
                                                    <span>Solicitado</span>
                                                </button>
                                            )}

                                            {connectionStatus === 'pending_received' && (
                                                <div className="flex-1 flex items-center gap-1.5">
                                                    <button
                                                        onClick={() => handleConnectionAction('accept')}
                                                        disabled={connectionLoading}
                                                        className="flex-1 h-11 px-3 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] shadow-sm disabled:opacity-60"
                                                    >
                                                        {connectionLoading ? (
                                                            <Loader2 size={14} className="animate-spin" />
                                                        ) : (
                                                            <UserCheck size={14} strokeWidth={2.2} />
                                                        )}
                                                        <span>Aceitar</span>
                                                    </button>
                                                    <button
                                                        onClick={() => handleConnectionAction('reject')}
                                                        disabled={connectionLoading}
                                                        title="Recusar solicitação"
                                                        className="w-11 h-11 rounded-2xl bg-white/80 dark:bg-white/[0.06] hover:bg-rose-500/12 border border-slate-200/80 dark:border-white/10 hover:border-rose-500/30 text-slate-500 dark:text-slate-400 hover:text-rose-600 flex items-center justify-center transition-all active:scale-95 disabled:opacity-60"
                                                    >
                                                        <X size={16} strokeWidth={2.2} />
                                                    </button>
                                                </div>
                                            )}

                                            {connectionStatus === 'accepted' && (
                                                <button
                                                    onClick={handleOpenDirectChat}
                                                    disabled={openingChat}
                                                    className="flex-1 h-11 px-4 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-[13px] font-semibold tracking-[-0.01em] flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] shadow-sm shadow-[#006c55]/20 disabled:opacity-60"
                                                >
                                                    {openingChat ? (
                                                        <Loader2 size={15} className="animate-spin" />
                                                    ) : (
                                                        <MessageCircle size={15} strokeWidth={2.2} />
                                                    )}
                                                    <span>Mensagem</span>
                                                </button>
                                            )}
                                        </>
                                    )}
                                </div>
                                )}
                            </div>
                        ) : (
                            <div className="px-6 py-10 text-center">
                                <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-slate-100/80 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-400">
                                    <Users size={20} />
                                </div>
                                <p className="text-[14px] font-semibold text-slate-800 dark:text-slate-200">
                                    Perfil não encontrado
                                </p>
                                <p className="text-[12px] text-slate-400 dark:text-slate-500 mt-1">
                                    Este usuário pode ter sido removido ou alterado.
                                </p>
                            </div>
                        )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default ProfilePreviewModal;
