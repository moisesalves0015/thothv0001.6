import React from 'react';
import {
  MapPin,
  GraduationCap,
  Building2,
  BadgeCheck,
  Printer,
  ExternalLink,
  Zap,
  Globe,
  Camera,
  Lock,
  Users,
} from 'lucide-react';
import { PrinterStation } from '../../modules/print/printer.service';
import { useNavigate } from 'react-router-dom';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';
import {
  ProfilePrivacySettings,
  canViewerSeeProfileSection,
  resolvePublicProfileRole,
  sanitizeExternalUrl,
} from '../../modules/user/profile.utils';

interface ProfileSidebarProps {
  user: any;
  profileData: any;
  station?: PrinterStation | null;
  isOwner: boolean;
  isConnected: boolean;
  privacy: ProfilePrivacySettings;
  onEditProfile: (tab?: 'identity' | 'about' | 'projects' | 'activities' | 'privacy') => void;
}

const ProfileSidebar: React.FC<ProfileSidebarProps> = ({
  profileData,
  station,
  isOwner,
  isConnected,
  privacy,
  onEditProfile,
}) => {
  const navigate = useNavigate();
  const userDisplayName = profileData.fullName || profileData.name || 'Estudante Thoth';
  const userAvatar = resolveUserAvatar(profileData.photoURL, userDisplayName);
  const usernameHandle = profileData.username ? `@${String(profileData.username).replace(/^@/, '')}` : '';

  const showCourseUniv = canViewerSeeProfileSection(privacy, isOwner, isConnected, 'courseAndUniversity');
  const showLocation = canViewerSeeProfileSection(privacy, isOwner, isConnected, 'location');
  const safeWebsite = sanitizeExternalUrl(profileData.website);

  const visibilityLabel =
    privacy.visibility === 'private'
      ? 'Privado'
      : privacy.visibility === 'connections'
        ? 'Conexões'
        : 'Público';

  return (
    <div className="w-full lg:w-[320px] h-full liquid-glass rounded-[24px] p-5 sm:p-6 shadow-2xl flex flex-col items-center justify-center text-center relative overflow-hidden transition-all duration-300">
      {/* Barra superior compacta: papel + privacidade */}
      <div className="w-full flex items-center justify-between gap-2 mb-4">
        <span className="px-3 py-1 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-white/10 text-[10px] font-black text-[#006c55] dark:text-emerald-400 uppercase tracking-[0.16em] inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          {station ? 'Gráfica Parceira' : resolvePublicProfileRole(profileData)}
        </span>

        {isOwner && (
          <button
            type="button"
            onClick={() => onEditProfile('privacy')}
            className="px-2.5 py-1 rounded-full bg-slate-100/80 dark:bg-slate-800/80 text-[10px] font-bold text-slate-500 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 inline-flex items-center gap-1 transition-colors"
            title="Configurar visibilidade do perfil"
          >
            {privacy.visibility === 'private' ? (
              <Lock size={10} />
            ) : privacy.visibility === 'connections' ? (
              <Users size={10} />
            ) : (
              <Globe size={10} />
            )}
            {visibilityLabel}
          </button>
        )}
      </div>

      {/* Avatar com atalho de câmera para o dono */}
      <div className="relative mb-4 group">
        <div className="w-[116px] h-[116px] rounded-full p-1 bg-white dark:bg-slate-800 shadow-xl shadow-slate-200/80 dark:shadow-black/40">
          <div className="w-full h-full rounded-full border-4 border-slate-50 dark:border-slate-700 overflow-hidden">
            <img src={userAvatar} className="w-full h-full object-cover" alt={userDisplayName} />
          </div>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={() => onEditProfile('identity')}
            className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-[#006c55] hover:bg-[#005845] text-white shadow-lg border-2 border-white dark:border-slate-900 flex items-center justify-center transition-transform active:scale-90"
            title="Alterar foto de perfil"
          >
            <Camera size={14} />
          </button>
        )}
      </div>

      {/* Nome + selo verificado apenas junto ao nome */}
      <div className="w-full mb-3.5">
        <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight leading-snug px-2 flex items-center justify-center gap-1.5">
          <span className="truncate">{userDisplayName}</span>
          {profileData.verified && (
            <BadgeCheck
              size={18}
              className="text-[#006c55] dark:text-emerald-400 shrink-0"
              aria-label="Conta verificada"
            />
          )}
        </h2>
        {usernameHandle && (
          <p className="text-xs font-semibold text-slate-400 mt-0.5">{usernameHandle}</p>
        )}
      </div>

      {/* Informações Acadêmicas */}
      <div className="w-full flex flex-col gap-2">
        {station && (
          <button
            onClick={() => navigate(`/pd/${station.stationId}`)}
            className="w-full mb-1 flex items-center justify-between px-4 py-3 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-2xl font-black uppercase tracking-widest text-[11px] hover:shadow-lg transition-all"
          >
            <span className="flex items-center gap-2">
              <Printer size={14} className="text-emerald-400 dark:text-emerald-600" />
              Pedir Impressão
            </span>
            <span className="flex items-center gap-1 opacity-70">
              <Zap size={10} className="text-emerald-400" />
              <ExternalLink size={12} />
            </span>
          </button>
        )}

        {showCourseUniv && (profileData.course || profileData.period) && (
          <div className="flex items-center justify-center gap-2 text-slate-700 dark:text-slate-200 bg-white/60 dark:bg-slate-800/50 px-3.5 py-1.5 rounded-xl border border-slate-200/60 dark:border-white/5">
            <GraduationCap size={14} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-bold truncate">
              {profileData.course || 'Curso não informado'}
              {profileData.period ? ` • ${profileData.period}` : ''}
            </span>
          </div>
        )}

        {showCourseUniv && profileData.university && (
          <div className="flex items-center justify-center gap-2 text-slate-700 dark:text-slate-200 bg-white/60 dark:bg-slate-800/50 px-3.5 py-1.5 rounded-xl border border-slate-200/60 dark:border-white/5">
            <Building2 size={14} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-bold truncate">{profileData.university}</span>
          </div>
        )}

        {showLocation && profileData.location && (
          <div className="flex items-center justify-center gap-1.5 text-slate-500 dark:text-slate-400 pt-0.5">
            <MapPin size={12} className="shrink-0" />
            <span className="text-[11px] font-semibold truncate">{profileData.location}</span>
          </div>
        )}

        {safeWebsite && (
          <a
            href={safeWebsite}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#006c55] dark:text-emerald-400 hover:underline pt-0.5"
          >
            <ExternalLink size={11} />
            <span className="truncate max-w-[220px]">{safeWebsite.replace(/^https?:\/\//, '')}</span>
          </a>
        )}
      </div>
    </div>
  );
};

export default ProfileSidebar;
