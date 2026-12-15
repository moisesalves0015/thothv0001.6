
import React, { useState, useRef, useEffect } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  User,
  Settings,
  LifeBuoy,
  LogOut,
  LayoutDashboard,
  BookOpen,
  Users,
  Calendar,
  Search,
  Briefcase,
  GraduationCap,
  MessageCircle,
  Bell,
  Globe,
  Printer,
  ShieldCheck,
  Sun,
  Moon
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../../firebase/index';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { ChatService } from '../../modules/chat/chat.service';
import { PrinterService } from '../../modules/print/printer.service';
import { PushNotificationService } from '../../modules/notification/push.service';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';

interface ProfileDropdownProps {
  onProfileClick?: () => void;
  onSettingsClick?: () => void;
  onSupportClick?: () => void;
  onToggleTheme?: () => void;
  isDarkMode?: boolean;
  showPrinterAccess?: boolean;
  onPrinterClick?: () => void;
  showAdminAccess?: boolean;
  onAdminClick?: () => void;
  onLogoutClick?: () => void;
  isOpen?: boolean;
}

const ProfileDropdown: React.FC<ProfileDropdownProps> = ({
  onProfileClick,
  onSettingsClick,
  onSupportClick,
  onToggleTheme,
  isDarkMode = false,
  showPrinterAccess = false,
  onPrinterClick,
  showAdminAccess = false,
  onAdminClick,
  onLogoutClick,
  isOpen = true,
}) => {
  if (!isOpen) return null;

  const handleClick = (e: React.MouseEvent, callback?: () => void) => {
    e.preventDefault();
    if (callback) callback();
  };

  return (
    <div className="absolute right-0 top-[50px] bg-white dark:bg-slate-900 rounded-[16px] shadow-[0_20px_50px_rgba(0,0,0,0.2)] border border-black/5 dark:border-white/10 min-w-[225px] p-[8px] z-[1002] flex flex-col animate-in fade-in slide-in-from-top-2 duration-200">
      <div className="px-3 py-2 mb-1 border-b border-slate-100 dark:border-slate-800">
        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Minha Conta</span>
      </div>
      <button
        type="button"
        onClick={(e) => handleClick(e, onProfileClick)}
        className="w-full flex items-center gap-[12px] px-[12px] py-[10px] rounded-[10px] text-[14px] text-slate-700 dark:text-slate-200 hover:bg-[#006c55]/5 hover:text-[#006c55] transition-all font-medium text-left"
      >
        <User size={18} />
        Meu Perfil
      </button>
      <button
        type="button"
        onClick={(e) => handleClick(e, onSettingsClick)}
        className="w-full flex items-center gap-[12px] px-[12px] py-[10px] rounded-[10px] text-[14px] text-slate-700 dark:text-slate-200 hover:bg-[#006c55]/5 hover:text-[#006c55] transition-all font-medium text-left"
      >
        <Settings size={18} />
        Configuração
      </button>
      <button
        type="button"
        onClick={(e) => handleClick(e, onSupportClick)}
        className="w-full flex items-center gap-[12px] px-[12px] py-[10px] rounded-[10px] text-[14px] text-slate-700 dark:text-slate-200 hover:bg-[#006c55]/5 hover:text-[#006c55] transition-all font-medium text-left"
      >
        <LifeBuoy size={18} />
        Suporte
      </button>

      <div className="h-px bg-slate-100 dark:bg-slate-800 my-1 mx-2"></div>

      <button
        type="button"
        onClick={onToggleTheme}
        className="flex items-center justify-between gap-[12px] px-[12px] py-[10px] rounded-[10px] text-[14px] text-slate-700 dark:text-slate-200 hover:bg-[#006c55]/5 hover:text-[#006c55] transition-all font-medium text-left"
      >
        <span className="flex items-center gap-[12px]">
          {isDarkMode ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}
          {isDarkMode ? 'Modo Claro' : 'Modo Escuro'}
        </span>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
          {isDarkMode ? 'Dark' : 'Light'}
        </span>
      </button>

      {showPrinterAccess && (
        <button
          type="button"
          onClick={(e) => handleClick(e, onPrinterClick)}
          className="w-full flex items-center gap-[12px] px-[12px] py-[10px] rounded-[10px] text-[14px] text-[#006c55] dark:text-emerald-400 hover:bg-[#006c55]/10 transition-all font-semibold text-left"
        >
          <Printer size={18} />
          Área Gráfica
        </button>
      )}

      {showAdminAccess && (
        <button
          type="button"
          onClick={(e) => handleClick(e, onAdminClick)}
          className="w-full flex items-center gap-[12px] px-[12px] py-[10px] rounded-[10px] text-[14px] text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-all font-semibold text-left"
        >
          <ShieldCheck size={18} />
          Painel Admin
        </button>
      )}

      <div className="h-px bg-slate-100 dark:bg-slate-800 my-1 mx-2"></div>
      <button
        type="button"
        onClick={(e) => handleClick(e, onLogoutClick)}
        className="w-full flex items-center gap-[12px] px-[12px] py-[10px] rounded-[10px] text-[14px] text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-all font-bold text-left"
      >
        <LogOut size={18} />
        Sair da conta
      </button>
    </div>
  );
};

const Topbar = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { user, userProfile } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();
  const [hasPrinterAccess, setHasPrinterAccess] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const roleLower = userProfile?.role?.toLowerCase() || '';
  const isAdmin = roleLower === 'admin';
  const hasCrmAccess = isAdmin || roleLower === 'moderador' || roleLower === 'moderator';

  useEffect(() => {
    const checkAccess = async () => {
      const role = userProfile?.role ? String(userProfile.role).toLowerCase() : '';
      if (role === 'admin' || role === 'administrator' || userProfile?.isAdmin === true) {
        setHasPrinterAccess(true);
        return;
      }
      if (user?.email) {
        const access = await PrinterService.checkUserPrinterAccess(user.email);
        setHasPrinterAccess(access);
      } else {
        setHasPrinterAccess(false);
      }
    };
    checkAccess();
  }, [user, userProfile]);

  const displayName = userProfile?.fullName || userProfile?.name || user?.displayName || 'Estudante';
  const avatarAtual = resolveUserAvatar(userProfile?.photoURL, displayName, user?.photoURL);

  // Hook for Unread Count
  useEffect(() => {
    if (!user) return;
    try {
      const unsub = ChatService.subscribeToUnreadCount(user.uid, (count) => {
        setUnreadCount(count);
      });
      return () => unsub();
    } catch (e) {
      console.error("Failed to subscribe to unread count", e);
    }
  }, [user]);

  const mobileMenuItems = [
    { icon: LayoutDashboard, label: 'Página Inicial', path: '/home' },
    { icon: BookOpen, label: 'Disciplinas', path: '/disciplinas' },
    { icon: Users, label: 'Conexões', path: '/conexoes' },
    { icon: Calendar, label: 'Eventos', path: '/eventos' },
    { icon: Search, label: 'Pesquisas', path: '/pesquisas' },
    { icon: Globe, label: 'Comunidades', path: '/comunidades' },
    { icon: Briefcase, label: 'Vagas', path: '/vagas' },
  ];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
    };

    if (profileDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [profileDropdownOpen]);

  const closeAll = () => {
    setMenuOpen(false);
    setProfileDropdownOpen(false);
  };

  const handleLogout = async () => {
    closeAll();
    try {
      if (user?.uid) {
        await Promise.race([
          PushNotificationService.unlinkCurrentDevice(user.uid).catch(() => {}),
          new Promise((resolve) => window.setTimeout(resolve, 800)),
        ]);
      }
    } finally {
      try {
        await signOut(auth);
      } catch (err) {
        console.error("Erro ao deslogar mobile:", err);
      } finally {
        navigate('/login', { replace: true });
      }
    }
  };

  const navigateTo = (path: string) => {
    closeAll();
    navigate(path);
  };

  return (
    <>
      {/* Backdrop */}
      {(menuOpen || profileDropdownOpen) && (
        <div
          className="fixed inset-0 z-[999] bg-transparent backdrop-blur-[4px] animate-in fade-in duration-300"
          onClick={closeAll}
        />
      )}

      <header className={`fixed top-0 left-0 w-full z-[1000] liquid-glass rounded-b-[24px] lg:hidden transition-all duration-300 ${menuOpen ? 'rounded-b-[24px]' : ''}`} style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="flex items-center justify-between px-4 h-[64px]">
          <button
            className={`text-slate-700 dark:text-slate-200 transition-transform ${menuOpen ? 'rotate-90' : ''}`}
            onClick={() => {
              setMenuOpen(!menuOpen);
              setProfileDropdownOpen(false);
            }}
          >
            {menuOpen ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12" /></svg>
            ) : (
              <div className="relative">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
              </div>
            )}
          </button>

          <button
            onClick={() => navigate('/home')}
            className="flex flex-col items-center justify-center group active:scale-95 transition-all"
          >
            <div className="font-black text-[#006c55] dark:text-emerald-400 text-[24px] tracking-tighter leading-none">thoth</div>
            {location.pathname !== '/home' && (
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-white/40 mt-0.5 animate-in slide-in-from-top-1 duration-300">
                {mobileMenuItems.find(item => location.pathname.startsWith(item.path))?.label ||
                  (location.pathname === '/' ? 'Login' :
                    location.pathname.includes('/perfil') ? 'Perfil' :
                      location.pathname.includes('/configuracoes') ? 'Configurações' :
                        location.pathname.includes('/notificacoes') ? 'Notificações' :
                          location.pathname.includes('/calendario') ? 'Calendário' :
                            location.pathname.includes('/badges') ? 'Emblemas' : '')}
              </span>
            )}
          </button>

          <div className="relative" ref={dropdownRef}>
            <div
              className={`cursor-pointer transition-all active:scale-90 ${profileDropdownOpen ? 'ring-4 ring-[#006c55]/10 rounded-full' : ''}`}
              onClick={() => {
                setProfileDropdownOpen(!profileDropdownOpen);
                setMenuOpen(false);
              }}
            >
              <img
                src={avatarAtual}
                alt="Avatar"
                className="w-[38px] h-[38px] rounded-full object-cover border-2 border-white dark:border-slate-700 shadow-md"
              />
            </div>

            <ProfileDropdown
              isOpen={profileDropdownOpen}
              onProfileClick={() => navigateTo('/perfil')}
              onSettingsClick={() => navigateTo('/configuracoes')}
              onSupportClick={() => navigateTo('/suporte')}
              onToggleTheme={toggleTheme}
              isDarkMode={isDarkMode}
              showPrinterAccess={isAdmin || hasPrinterAccess}
              onPrinterClick={() => navigateTo('/printers/login')}
              showAdminAccess={hasCrmAccess}
              onAdminClick={() => navigateTo('/portal-ultra-secreto-thoth-crm/monitoramento')}
              onLogoutClick={handleLogout}
            />
          </div>
        </div>

        <nav className={`flex flex-col gap-1 px-3 overflow-hidden transition-all duration-500 ${menuOpen ? "max-h-[85vh] py-4 border-t border-slate-100 dark:border-white/10" : "max-h-0 py-0"}`}>
          {mobileMenuItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={idx}
                to={item.path}
                onClick={closeAll}
                className={({ isActive }) =>
                  `flex items-center gap-3 py-3 px-4 rounded-xl transition-all ${isActive ? 'bg-[#006c55]/5 dark:bg-emerald-400/10 text-[#006c55] dark:text-emerald-400 font-bold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`
                }
              >
                <Icon size={20} />
                <span className="text-[15px]">{item.label}</span>
                {item.label.includes('Mensagens') && unreadCount > 0 && (
                  <span className="ml-auto bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">{unreadCount}</span>
                )}
              </NavLink>
            );
          })}

          {/* Rodapé Mobile: Tema + Área Gráfica + Painel Admin */}
          <div className="mt-2 pt-3 border-t border-slate-200/70 dark:border-white/10 flex flex-col gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-slate-100/80 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 transition-all active:scale-[0.99]"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-amber-300 shadow-sm">
                  {isDarkMode ? <Sun size={15} /> : <Moon size={15} />}
                </div>
                <span className="text-[13px] font-semibold">
                  {isDarkMode ? 'Modo Claro' : 'Modo Escuro'}
                </span>
              </div>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/90 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-white/10">
                {isDarkMode ? 'Dark' : 'Light'}
              </span>
            </button>

            {(isAdmin || hasPrinterAccess) && (
              <button
                type="button"
                onClick={() => navigateTo('/printers/login')}
                className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/75 dark:bg-white/[0.04] hover:bg-[#006c55]/10 dark:hover:bg-emerald-500/10 border border-slate-200/70 dark:border-white/[0.08] transition-all active:scale-[0.99]"
              >
                <div className="w-9 h-9 rounded-xl bg-[#006c55]/10 dark:bg-emerald-400/15 flex items-center justify-center text-[#006c55] dark:text-emerald-400 shrink-0">
                  <Printer size={18} />
                </div>
                <div className="flex flex-col text-left overflow-hidden">
                  <span className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight truncate">Área Gráfica</span>
                  <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">CRM & Portal Parceiro</span>
                </div>
              </button>
            )}

            {hasCrmAccess && (
              <button
                type="button"
                onClick={() => navigateTo('/portal-ultra-secreto-thoth-crm/monitoramento')}
                className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/75 dark:bg-white/[0.04] hover:bg-slate-900/5 dark:hover:bg-white/[0.09] border border-slate-200/70 dark:border-white/[0.08] transition-all active:scale-[0.99]"
              >
                <div className="w-9 h-9 rounded-xl bg-slate-900/10 dark:bg-white/10 flex items-center justify-center text-slate-800 dark:text-white shrink-0">
                  <ShieldCheck size={18} />
                </div>
                <div className="flex flex-col text-left overflow-hidden">
                  <span className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight truncate">Painel Admin</span>
                  <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">CRM Geral Thoth</span>
                </div>
              </button>
            )}
          </div>
        </nav>
      </header>
    </>
  );
};

export default Topbar;
