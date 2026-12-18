import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  User,
  MapPin,
  GraduationCap,
  Briefcase,
  Edit3,
  Share2,
  Printer,
  Plus,
  ExternalLink,
  Activity,
  Lock,
  Users,
  Building2,
  Calendar,
  Award,
  UserPlus,
  UserCheck,
  Clock,
  MessageSquare,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { useShareToChat } from '../../contexts/ShareToChatContext';
import { ChatShareService } from '../../modules/chat/chat-share.service';
import BadgeSystemBox from '../../components/shared/BadgeSystemBox';
import SidebarFeed from '../../components/shared/SidebarFeed';
import CertificatePreviewCard, { ProfileCertificateRecord } from '../../components/shared/CertificatePreviewCard';
import { collection, onSnapshot, doc, getDoc, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { UserService } from '../../modules/user/user.service';
import { ConnectionService } from '../../modules/connection/connection.service';
import { ChatService } from '../../modules/chat/chat.service';
import { PrinterService, PrinterStation } from '../../modules/print/printer.service';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';
import {
  ACTIVITY_TYPE_LABELS,
  ProfileActivityItem,
  ProfileEducationItem,
  ProfileProjectItem,
  canViewerAccessProfile,
  canViewerSeeProfileSection,
  resolveProfilePrivacy,
  sanitizeExternalUrl,
} from '../../modules/user/profile.utils';
import ProfileSidebar from './ProfileSidebar';
import ProfileEditModal, { ProfileEditTab } from './components/ProfileEditModal';

const HOME_BOX_CLASS =
  'liquid-glass rounded-[24px] px-3.5 sm:px-4 pt-3.5 pb-4 shadow-2xl border border-white/40 dark:border-white/10';
const HOME_HEADER_CLASS =
  'flex items-center justify-between gap-2 pb-3';
const HOME_TITLE_CLASS =
  'text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none';
const HOME_SUBTITLE_CLASS =
  'text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block';

const Profile: React.FC = () => {
  const navigate = useNavigate();
  const { user, userProfile, refreshUser } = useAuth();
  const { openShareToChat } = useShareToChat();
  const { username } = useParams<{ username?: string }>();

  const [isOwner, setIsOwner] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editInitialTab, setEditInitialTab] = useState<ProfileEditTab>('identity');
  const [loading, setLoading] = useState(true);
  const [profileNotFound, setProfileNotFound] = useState(false);
  const [targetUid, setTargetUid] = useState<string>('');
  const [connectionStatus, setConnectionStatus] = useState<'none' | 'pending_sent' | 'pending_received' | 'connected'>('none');
  const [connectBusy, setConnectBusy] = useState(false);

  const [certificates, setCertificates] = useState<ProfileCertificateRecord[]>([]);
  const [profileData, setProfileData] = useState<any>({
    bio: '',
    course: '',
    university: '',
    period: '',
    location: '',
    website: '',
    lattesUrl: '',
    skills: [],
    interests: [],
    education: [],
    trajectory: [],
    projects: [],
    activities: [],
  });
  const [station, setStation] = useState<PrinterStation | null>(null);

  useEffect(() => {
    let unsubscribeUser: (() => void) | undefined;
    let unsubscribeCertificates: (() => void) | undefined;

    const loadProfile = async () => {
      setLoading(true);
      setProfileNotFound(false);
      let resolvedUid = '';

      try {
        if (username) {
          const profile = await UserService.getUserByUsername(username);
          if (!profile) {
            setProfileNotFound(true);
            setLoading(false);
            return;
          }
          resolvedUid = profile.uid;
        } else if (user) {
          resolvedUid = user.uid;
        } else {
          setLoading(false);
          return;
        }

        setTargetUid(resolvedUid);
        const ownerFlag = user?.uid === resolvedUid;
        setIsOwner(ownerFlag);

        if (user && !ownerFlag) {
          try {
            const connId = [user.uid, resolvedUid].sort().join('_');
            const connSnap = await getDoc(doc(db, 'connections', connId));
            if (connSnap.exists()) {
              const cData = connSnap.data();
              if (cData.status === 'accepted') {
                setConnectionStatus('connected');
              } else if (cData.requesterId === user.uid) {
                setConnectionStatus('pending_sent');
              } else {
                setConnectionStatus('pending_received');
              }
            } else {
              setConnectionStatus('none');
            }
          } catch {
            setConnectionStatus('none');
          }
        } else {
          setConnectionStatus('none');
        }

        const userRef = doc(db, 'users', resolvedUid);
        unsubscribeUser = onSnapshot(userRef, (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            const fullData = {
              ...data,
              uid: resolvedUid,
              skills: Array.isArray(data.skills) ? data.skills : [],
              interests: Array.isArray(data.interests) ? data.interests : [],
              education: Array.isArray(data.education) ? data.education : [],
              trajectory: Array.isArray(data.trajectory) ? data.trajectory : [],
              projects: Array.isArray(data.projects) ? data.projects : [],
              activities: Array.isArray(data.activities) ? data.activities : [],
            };
            setProfileData(fullData);

            const email = (fullData as any).email;
            if (email) {
              PrinterService.getStationByOwnerEmail(email).then(setStation).catch(() => setStation(null));
            } else {
              setStation(null);
            }
          } else {
            setProfileNotFound(true);
          }
          setLoading(false);
        });

        // Carrega certificados válidos emitidos pelo Thoth (filtro explícito satisfaz Firestore Rules para terceiros)
        const certsQuery = query(
          collection(db, 'users', resolvedUid, 'certificates'),
          where('status', '==', 'valid')
        );
        unsubscribeCertificates = onSnapshot(
          certsQuery,
          async (snap) => {
            const rawCerts: ProfileCertificateRecord[] = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as any) }))
              .filter((c) => c.status !== 'revoked');

            // Hidrata certificados legados (ou cujo template salvo não trouxe assinaturas/logos)
            // a partir do modelo oficial salvo no evento, preservando a edição específica do certificado
            const hydratedCerts = await Promise.all(
              rawCerts.map(async (cert) => {
                const eventRefId = cert.eventId || cert.id;
                const tpl = cert.template || {};
                const needsEventTemplate =
                  Boolean(eventRefId) &&
                  (!Array.isArray(tpl.signatories) ||
                    tpl.signatories.length === 0 ||
                    !Array.isArray(tpl.logos));
                if (!needsEventTemplate) return cert;
                try {
                  const evSnap = await getDoc(doc(db, 'events', eventRefId));
                  if (!evSnap.exists()) return cert;
                  const evData = evSnap.data() as any;
                  const evTpl = evData.certificateTemplate || {};
                  return {
                    ...cert,
                    template: {
                      ...evTpl,
                      speakersList: evTpl.speakersList ?? evData.speakersList ?? [],
                      organizersList: evTpl.organizersList ?? evData.organizersList ?? [],
                      ...tpl,
                      signatories:
                        Array.isArray(tpl.signatories) && tpl.signatories.length > 0
                          ? tpl.signatories
                          : evTpl.signatories || [],
                      logos:
                        Array.isArray(tpl.logos) && tpl.logos.length > 0
                          ? tpl.logos
                          : evTpl.logos || [],
                    },
                  };
                } catch {
                  return cert;
                }
              })
            );
            setCertificates(hydratedCerts);
          },
          (err) => {
            console.warn('[Profile] Aviso ao ler certificados:', err?.code || err);
            setCertificates([]);
          }
        );
      } catch (error) {
        console.error('Erro ao carregar perfil:', error);
        setProfileNotFound(true);
        setLoading(false);
      }
    };

    loadProfile();

    return () => {
      if (unsubscribeUser) unsubscribeUser();
      if (unsubscribeCertificates) unsubscribeCertificates();
    };
  }, [username, user]);

  const privacy = useMemo(() => resolveProfilePrivacy(profileData), [profileData]);
  const isConnected = connectionStatus === 'connected';
  const canAccessFullProfile = canViewerAccessProfile(privacy, isOwner, isConnected);
  const canMessage = !isOwner && (privacy.allowMessagesFrom === 'everyone' || isConnected);
  const safeLattesUrl = sanitizeExternalUrl(profileData.lattesUrl);

  const openEditor = (tab: ProfileEditTab = 'identity') => {
    setEditInitialTab(tab);
    setEditModalOpen(true);
  };

  const handleSaveProfile = async (newData: Record<string, any>) => {
    if (!user) return;
    try {
      await UserService.updateProfile(user.uid, newData);
      await refreshUser();
      setEditModalOpen(false);
      toast.success('Perfil atualizado com sucesso!');
    } catch (e: any) {
      console.error('Erro ao salvar perfil:', e);
      toast.error(e?.message || 'Não foi possível salvar as alterações do perfil.');
      throw e;
    }
  };

  const handleShareProfile = () => {
    openShareToChat(
      ChatShareService.fromProfile({
        id: targetUid || user?.uid || 'profile',
        ...profileData,
        username: profileData.username || username,
      })
    );
  };

  const handleConnectAction = async () => {
    if (!user || !targetUid || isOwner) return;
    setConnectBusy(true);
    try {
      if (connectionStatus === 'none') {
        const myName = userProfile?.fullName || userProfile?.name || user.displayName || 'Usuário';
        const targetName = profileData.fullName || profileData.name || 'Usuário';
        await ConnectionService.sendConnectionRequest(
          user.uid,
          {
            id: user.uid,
            name: myName,
            username: userProfile?.username || '',
            avatar: resolveUserAvatar(userProfile?.photoURL || user.photoURL, myName),
            verified: Boolean(userProfile?.verified),
            university: userProfile?.university || '',
            course: userProfile?.course || '',
          },
          targetUid,
          {
            id: targetUid,
            name: targetName,
            username: profileData.username || '',
            avatar: resolveUserAvatar(profileData.photoURL, targetName),
            verified: Boolean(profileData.verified),
            university: profileData.university || '',
            course: profileData.course || '',
          }
        );
        setConnectionStatus('pending_sent');
        toast.success('Solicitação de conexão enviada!');
      } else if (connectionStatus === 'pending_received') {
        await ConnectionService.acceptConnectionRequest(user.uid, targetUid);
        setConnectionStatus('connected');
        toast.success('Conexão aceita!');
      } else if (connectionStatus === 'pending_sent' || connectionStatus === 'connected') {
        await ConnectionService.removeConnection(user.uid, targetUid, connectionStatus === 'connected');
        setConnectionStatus('none');
        toast.info(connectionStatus === 'connected' ? 'Conexão removida.' : 'Solicitação cancelada.');
      }
    } catch (err) {
      console.error('[Profile] Erro na conexão:', err);
      toast.error('Não foi possível atualizar a conexão.');
    } finally {
      setConnectBusy(false);
    }
  };

  const handleMessageAction = async () => {
    if (!user || !targetUid || isOwner) return;
    try {
      const chatId = await ChatService.getOrCreateDirectChat(user.uid, targetUid);
      navigate('/mensagens', { state: { openChatId: chatId } });
    } catch {
      toast.error('Não foi possível abrir a conversa.');
    }
  };

  if (profileNotFound) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-5 animate-in fade-in">
        <div className="w-20 h-20 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center text-slate-400">
          <User size={36} />
        </div>
        <div className="text-center">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white tracking-tight">Perfil não encontrado</h3>
          <p className="text-xs font-medium text-slate-400 mt-1">O link pode estar quebrado ou o usuário não existe.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-5 animate-pulse">
        <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full border-4 border-[#006c55]/20 border-t-[#006c55] animate-spin" />
        <div className="text-center">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">Carregando Perfil</h3>
          <p className="text-xs font-medium text-slate-400 mt-1">Sincronizando com a Rede Thoth</p>
        </div>
      </div>
    );
  }

  const educationList: ProfileEducationItem[] = Array.isArray(profileData.education) ? profileData.education : [];
  const projectsList: ProfileProjectItem[] = Array.isArray(profileData.projects) ? profileData.projects : [];
  const activitiesList: ProfileActivityItem[] = Array.isArray(profileData.activities) ? profileData.activities : [];

  return (
    <div className="flex flex-col gap-5 mt-0 pb-16 animate-in fade-in duration-500 w-full">
      {/* Barra de Ações no Topo (entre o Utility Bar e o Perfil — visível no Celular e no PC) */}
      <div className="flex items-center justify-end gap-2">
        {station && (
          <button
            type="button"
            onClick={() => navigate(`/pd/${station.stationId}`)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-xl text-xs font-semibold hover:bg-emerald-600 transition-all shadow-md active:scale-95"
          >
            <Printer size={14} /> Fazer Pedido
          </button>
        )}

        {isOwner ? (
          <button
            type="button"
            onClick={() => openEditor('identity')}
            className="flex items-center gap-2 px-4 py-2 bg-slate-900 dark:bg-[#006c55] text-white rounded-xl text-xs font-semibold hover:bg-slate-800 dark:hover:bg-[#005845] transition-all shadow-md active:scale-95"
          >
            <Edit3 size={14} /> Editar Perfil
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={connectBusy}
              onClick={handleConnectAction}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-md active:scale-95 disabled:opacity-50 ${
                connectionStatus === 'connected'
                  ? 'bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 border border-[#006c55]/25'
                  : connectionStatus === 'pending_sent'
                    ? 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                    : 'bg-[#006c55] text-white hover:bg-[#005a46]'
              }`}
            >
              {connectionStatus === 'connected' ? (
                <>
                  <UserCheck size={14} /> Conectado
                </>
              ) : connectionStatus === 'pending_sent' ? (
                <>
                  <Clock size={14} /> Solicitado
                </>
              ) : connectionStatus === 'pending_received' ? (
                <>
                  <UserPlus size={14} /> Aceitar
                </>
              ) : (
                <>
                  <UserPlus size={14} /> Conectar
                </>
              )}
            </button>
            {canMessage && (
              <button
                type="button"
                onClick={handleMessageAction}
                className="p-2 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-all border border-slate-200/70 dark:border-white/10 shadow-sm"
                title="Enviar mensagem"
              >
                <MessageSquare size={17} strokeWidth={1.75} />
              </button>
            )}
          </>
        )}

        <button
          type="button"
          onClick={handleShareProfile}
          className="p-2 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-all border border-slate-200/70 dark:border-white/10 shadow-sm"
          title="Compartilhar perfil"
        >
          <Share2 size={17} strokeWidth={1.75} />
        </button>
      </div>

      {/* Bloco Superior: Cartão de Perfil + Mural de Ativos */}
      <div className="flex flex-col lg:flex-row gap-5 w-full items-stretch">
        <div className="w-full lg:w-[320px] shrink-0">
          <ProfileSidebar
            user={user}
            profileData={profileData}
            station={station}
            isOwner={isOwner}
            isConnected={isConnected}
            privacy={privacy}
            onEditProfile={openEditor}
          />
        </div>

        <div className="w-full lg:flex-1 min-w-0">
          {canViewerSeeProfileSection(privacy, isOwner, isConnected, 'badgesWall') ? (
            <BadgeSystemBox userId={targetUid} isOwner={isOwner} />
          ) : (
            <div className={`${HOME_BOX_CLASS} h-full min-h-[260px] flex flex-col items-center justify-center text-center`}>
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
                <Lock size={20} />
              </div>
              <h3 className={HOME_TITLE_CLASS}>Emblemas Restritos</h3>
              <span className={HOME_SUBTITLE_CLASS}>privacidade configurada pelo titular</span>
            </div>
          )}
        </div>
      </div>

      {/* Bloqueio de Privacidade para Visitantes não autorizados */}
      {!canAccessFullProfile ? (
        <div className={`${HOME_BOX_CLASS} py-10 text-center space-y-2.5`}>
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center">
            {privacy.visibility === 'connections' ? <Users size={22} /> : <Lock size={22} />}
          </div>
          <h3 className={HOME_TITLE_CLASS}>
            {privacy.visibility === 'connections' ? 'Perfil restrito às conexões' : 'Este perfil é privado'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {privacy.visibility === 'connections'
              ? 'Conecte-se com esta pessoa para visualizar sobre mim, publicações, projetos, atividades e certificados.'
              : 'O titular deste perfil optou por manter os detalhes visíveis apenas para si.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5 w-full">
          {/* CAIXA 1: SOBRE MIM (Acadêmico / Estilo Lattes — no topo abaixo do Perfil e Mural) */}
          <section className={HOME_BOX_CLASS}>
            <div className={HOME_HEADER_CLASS}>
              <div className="min-w-0">
                <h2 className={HOME_TITLE_CLASS}>Sobre Mim</h2>
                <span className={HOME_SUBTITLE_CLASS}>resumo acadêmico, formação e trajetória</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {safeLattesUrl && (
                  <a
                    href={safeLattesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55] hover:text-[#006c55] dark:hover:text-emerald-400 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all"
                  >
                    <BookOpen size={12} /> Lattes <ExternalLink size={10} />
                  </a>
                )}
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => openEditor('about')}
                    className="h-8 px-3 rounded-xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 hover:bg-[#006c55] hover:text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all"
                  >
                    <Edit3 size={12} /> Editar
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-5">
              {/* Apresentação editorial limpa (estilo Home + Lattes) */}
              {profileData.bio ? (
                <div className="pl-3.5 border-l-2 border-[#006c55]/70 dark:border-emerald-400/60">
                  <p className="text-[13.5px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                    {profileData.bio}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                  {isOwner
                    ? 'Adicione sua apresentação acadêmica, áreas de pesquisa e link do Currículo Lattes clicando em "Editar".'
                    : 'Nenhuma apresentação registrada ainda.'}
                </p>
              )}

              {/* Formação Acadêmica & Trajetória em linha do tempo editorial (sem caixas pesadas) */}
              {(canViewerSeeProfileSection(privacy, isOwner, isConnected, 'courseAndUniversity') ||
                profileData.trajectory?.length > 0) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
                  {/* Coluna 1: Formação Acadêmica (Estilo Lattes) */}
                  {canViewerSeeProfileSection(privacy, isOwner, isConnected, 'courseAndUniversity') && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <GraduationCap size={14} className="text-[#006c55] dark:text-emerald-400" />
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                          Formação Acadêmica
                        </h3>
                      </div>

                      <div className="relative pl-4 space-y-4 before:content-[''] before:absolute before:left-[5px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-200 dark:before:bg-white/10">
                        {(profileData.course || profileData.university) && (
                          <div className="relative">
                            <span className="absolute -left-[15px] top-1.5 w-2.5 h-2.5 rounded-full bg-[#006c55] dark:bg-emerald-400 ring-4 ring-white/80 dark:ring-slate-900/80" />
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                                Formação Principal
                              </span>
                              {profileData.period && (
                                <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                                  • {profileData.period}
                                </span>
                              )}
                            </div>
                            <p className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">
                              {profileData.course || 'Curso não informado'}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                              <Building2 size={11} className="shrink-0 opacity-75" />
                              <span className="truncate">{profileData.university || 'Instituição não informada'}</span>
                            </p>
                          </div>
                        )}

                        {educationList.map((ed) => (
                          <div key={ed.id} className="relative">
                            <span className="absolute -left-[15px] top-1.5 w-2.5 h-2.5 rounded-full bg-emerald-500/70 dark:bg-emerald-400/70 ring-4 ring-white/80 dark:ring-slate-900/80" />
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                                {ed.degree}
                              </span>
                              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                • {ed.status}{ed.period ? ` (${ed.period})` : ''}
                              </span>
                            </div>
                            <p className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">
                              {ed.course}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              {ed.institution}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Coluna 2: Trajetória Acadêmica e Profissional */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Briefcase size={14} className="text-[#006c55] dark:text-emerald-400" />
                      <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                        Trajetória
                      </h3>
                    </div>

                    {profileData.trajectory?.length > 0 ? (
                      <div className="relative pl-4 space-y-4 before:content-[''] before:absolute before:left-[5px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-200 dark:before:bg-white/10">
                        {profileData.trajectory.map((item: any, idx: number) => (
                          <div key={item.id || idx} className="relative">
                            <span className="absolute -left-[15px] top-1.5 w-2.5 h-2.5 rounded-full bg-slate-400 dark:bg-slate-500 ring-4 ring-white/80 dark:ring-slate-900/80" />
                            <p className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug">
                              {item.title}
                            </p>
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.company}{item.period ? ` • ${item.period}` : ''}
                            </p>
                            {item.description && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                                {item.description}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                        Nenhuma experiência registrada ainda.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Habilidades, Interesses e Localização em rodapé limpo */}
              {(profileData.skills?.length > 0 ||
                profileData.interests?.length > 0 ||
                (canViewerSeeProfileSection(privacy, isOwner, isConnected, 'location') && profileData.location)) && (
                <div className="flex flex-col gap-3 pt-1">
                  {profileData.skills?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500 mr-1">
                        Habilidades
                      </span>
                      {profileData.skills.map((skill: string) => (
                        <span
                          key={skill}
                          className="px-2.5 py-0.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[11px] font-medium"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  {profileData.interests?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500 mr-1">
                        Interesses
                      </span>
                      {profileData.interests.map((interest: string) => (
                        <span
                          key={interest}
                          className="px-2.5 py-0.5 rounded-full bg-slate-100/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-white/10 text-[11px] font-medium"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  )}

                  {canViewerSeeProfileSection(privacy, isOwner, isConnected, 'location') && profileData.location && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <MapPin size={12} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                      <span className="font-medium">{profileData.location}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* CAIXA 2: TIMELINE (Publicações — controle manual sem passagem automática) */}
          {canViewerSeeProfileSection(privacy, isOwner, isConnected, 'timeline') && (
            <section className="w-full">
              <SidebarFeed title="Timeline" userId={targetUid} maxPosts={20} autoPlay={false} />
            </section>
          )}

          {/* CAIXA 3: PROJETOS */}
          {canViewerSeeProfileSection(privacy, isOwner, isConnected, 'projects') && (
            <section className={HOME_BOX_CLASS}>
              <div className={HOME_HEADER_CLASS}>
                <div className="min-w-0">
                  <h2 className={HOME_TITLE_CLASS}>Projetos</h2>
                  <span className={HOME_SUBTITLE_CLASS}>portfólio e trabalhos desenvolvidos</span>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => openEditor('projects')}
                    className="h-8 px-3 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-sm shrink-0"
                  >
                    <Plus size={13} /> Novo Projeto
                  </button>
                )}
              </div>

              {projectsList.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {projectsList.map((project) => {
                    const safeLink = sanitizeExternalUrl(project.link);
                    return (
                      <div
                        key={project.id}
                        className="rounded-2xl bg-white/80 dark:bg-slate-800/55 border border-slate-200/70 dark:border-white/10 overflow-hidden hover:border-[#006c55]/40 transition-all flex flex-col"
                      >
                        {project.coverImage && (
                          <div className="h-32 bg-slate-100 dark:bg-slate-900 overflow-hidden">
                            <img src={project.coverImage} alt={project.title} className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="p-4 flex-1 flex flex-col">
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[10px] font-semibold">
                              {project.category || 'Acadêmico'}
                            </span>
                            <span className="text-[10.5px] font-medium text-slate-400 dark:text-slate-500">{project.status}</span>
                          </div>
                          <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white mb-1">{project.title}</h3>
                          {project.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                              {project.description}
                            </p>
                          )}
                          {safeLink && (
                            <a
                              href={safeLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                            >
                              Acessar projeto <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-7 text-center rounded-2xl border border-dashed border-slate-200/80 dark:border-white/10">
                  <Briefcase className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto mb-1.5" />
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Nenhum projeto publicado ainda.</p>
                </div>
              )}
            </section>
          )}

          {/* CAIXA 4: ATIVIDADES */}
          {canViewerSeeProfileSection(privacy, isOwner, isConnected, 'activities') && (
            <section className={HOME_BOX_CLASS}>
              <div className={HOME_HEADER_CLASS}>
                <div className="min-w-0">
                  <h2 className={HOME_TITLE_CLASS}>Atividades</h2>
                  <span className={HOME_SUBTITLE_CLASS}>pesquisa, extensão, ligas e eventos</span>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => openEditor('activities')}
                    className="h-8 px-3 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-sm shrink-0"
                  >
                    <Plus size={13} /> Nova Atividade
                  </button>
                )}
              </div>

              {activitiesList.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {activitiesList.map((act) => (
                    <div
                      key={act.id}
                      className="p-4 rounded-2xl bg-white/80 dark:bg-slate-800/55 border border-slate-200/70 dark:border-white/10 hover:border-[#006c55]/40 transition-all space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[10px] font-semibold">
                          {ACTIVITY_TYPE_LABELS[act.type] || 'Atividade'}
                        </span>
                        {act.period && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-400 dark:text-slate-500">
                            <Calendar size={10} /> {act.period}
                          </span>
                        )}
                      </div>
                      <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white">{act.title}</h3>
                      {(act.organization || act.role) && (
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {[act.role, act.organization].filter(Boolean).join(' • ')}
                        </p>
                      )}
                      {act.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {act.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-7 text-center rounded-2xl border border-dashed border-slate-200/80 dark:border-white/10">
                  <Activity className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto mb-1.5" />
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Nenhuma atividade registrada ainda.</p>
                </div>
              )}
            </section>
          )}

          {/* CAIXA 5: CERTIFICADOS (Apenas os certificados limpos, visível a terceiros conforme privacidade) */}
          {canViewerSeeProfileSection(privacy, isOwner, isConnected, 'certificates') && (
            <section className={HOME_BOX_CLASS}>
              <div className={HOME_HEADER_CLASS}>
                <div className="min-w-0">
                  <h2 className={HOME_TITLE_CLASS}>Certificados</h2>
                  <span className={HOME_SUBTITLE_CLASS}>emitidos oficialmente no thoth</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => openEditor('privacy')}
                      className="h-8 px-2.5 rounded-xl bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] dark:hover:text-emerald-400 inline-flex items-center gap-1 transition-all"
                      title="Controlar visibilidade dos certificados"
                    >
                      {privacy.showCertificates ? <Users size={11} /> : <Lock size={11} />}
                      {privacy.showCertificates ? 'Públicos' : 'Ocultos'}
                    </button>
                  )}
                </div>
              </div>

              {certificates.length > 0 ? (
                <div className="flex gap-4 overflow-x-auto pb-1.5 no-scrollbar">
                  {certificates.map((cert) => (
                    <CertificatePreviewCard
                      key={cert.id}
                      certificate={{
                        ...cert,
                        participantPhotoURL: cert.participantPhotoURL || profileData.photoURL,
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-7 text-center rounded-2xl border border-dashed border-slate-200/80 dark:border-white/10">
                  <Award className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto mb-1.5" />
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Nenhum certificado emitido pelo Thoth ainda.
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Modal Completo de Edição e Privacidade (com padding adequado e responsivo) */}
      {isOwner && user && editModalOpen && (
        <ProfileEditModal
          isOpen={editModalOpen}
          initialTab={editInitialTab}
          uid={user.uid}
          profileData={profileData}
          onClose={() => setEditModalOpen(false)}
          onSave={handleSaveProfile}
          onOpenSettings={() => navigate('/configuracoes')}
        />
      )}
    </div>
  );
};

export default Profile;
