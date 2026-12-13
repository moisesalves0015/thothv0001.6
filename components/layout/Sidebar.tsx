
import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
    LayoutDashboard,
    BookOpen,
    Users,
    Calendar,
    Search,
    Briefcase,
    ChevronLeft,
    ChevronRight,
    Printer,
    Globe,
    Sun,
    Moon,
    ShieldCheck
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { PrinterService } from '../../modules/print/printer.service';
import PlatformAdSlot from '../shared/PlatformAdSlot';

interface SidebarProps {
    isCollapsed: boolean;
    setIsCollapsed: (collapsed: boolean) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ isCollapsed, setIsCollapsed }) => {
    const navigate = useNavigate();
    const { user, userProfile } = useAuth();
    const { isDarkMode, toggleTheme } = useTheme();
    const [hasPrinterAccess, setHasPrinterAccess] = React.useState(false);
    const roleLower = userProfile?.role?.toLowerCase() || '';
    const isAdmin = roleLower === 'admin';
    const hasCrmAccess = isAdmin || roleLower === 'moderador' || roleLower === 'moderator';

    // Sincroniza o deslocamento da sidebar no :root para centralizar todos os pop-ups no espaço útil
    React.useEffect(() => {
        document.documentElement.style.setProperty(
            '--active-sidebar-offset',
            isCollapsed ? 'var(--sidebar-collapsed-width, 90px)' : 'var(--sidebar-width, 280px)'
        );
        return () => {
            document.documentElement.style.setProperty('--active-sidebar-offset', '0px');
        };
    }, [isCollapsed]);

    React.useEffect(() => {
        const checkAccess = async () => {
            const role = userProfile?.role ? String(userProfile.role).toLowerCase() : '';

            if (role === 'admin' || role === 'administrator' || userProfile?.isAdmin === true) {
                setHasPrinterAccess(true);
                return;
            }
            if (user?.email) {
                const access = await PrinterService.checkUserPrinterAccess(user.email);
                setHasPrinterAccess(access);
            }
        };
        checkAccess();
    }, [user, userProfile]);

    const menuItems = [
        { icon: LayoutDashboard, label: 'Página Inicial', path: '/home' },
        { icon: BookOpen, label: 'Disciplinas', path: '/disciplinas' },
        { icon: Users, label: 'Conexões', path: '/conexoes' },
        { icon: Calendar, label: 'Eventos', path: '/eventos' },
        { icon: Search, label: 'Pesquisas', path: '/pesquisas' },
        { icon: Globe, label: 'Comunidades', path: '/comunidades' },
        { icon: Briefcase, label: 'Vagas', path: '/vagas' },
    ];

    return (
        <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''} hidden lg:flex`}>
            {/* Cabeçalho do Sidebar */}
            <div className="sidebar-header">
                {!isCollapsed && (
                    <button
                        onClick={() => navigate('/home')}
                        className="flex items-center gap-2 hover:opacity-80 transition-opacity active:scale-95"
                    >
                        <span className="sidebar-logo">thoth</span>
                        <span className="w-1.5 h-1.5 rounded-full bg-[#006c55] dark:bg-emerald-400 mt-1" />
                    </button>
                )}
                <button
                    className="sidebar-toggle"
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    aria-label={isCollapsed ? "Expandir sidebar" : "Recolher sidebar"}
                    title={isCollapsed ? "Expandir menu" : "Recolher menu"}
                >
                    {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                </button>
            </div>

            {/* Menu de Navegação */}
            <nav className="sidebar-nav no-scrollbar">
                {!isCollapsed && (
                    <span className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                        Navegação
                    </span>
                )}
                {menuItems.map((item) => {
                    const Icon = item.icon;

                    return (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            title={isCollapsed ? item.label : undefined}
                            className={({ isActive }) =>
                                `sidebar-item group ${isActive ? 'active' : ''}`
                            }
                        >
                            {({ isActive }) => (
                                <>
                                    {isActive && (
                                        <motion.div
                                            layoutId="sidebar-active-pill"
                                            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                                            className="absolute inset-0 rounded-[14px] bg-gradient-to-r from-[#006c55] to-[#007e64] dark:from-[#006c55] dark:to-emerald-700 shadow-[0_8px_22px_-6px_rgba(0,108,85,0.5)]"
                                        />
                                    )}
                                    <div className="sidebar-item-content">
                                        <Icon
                                            className={`sidebar-icon transition-transform duration-200 ${isActive ? 'scale-105' : 'group-hover:scale-105'}`}
                                            size={19}
                                            strokeWidth={isActive ? 2.2 : 1.85}
                                        />
                                        {!isCollapsed && (
                                            <span className="sidebar-item-label">{item.label}</span>
                                        )}
                                    </div>
                                </>
                            )}
                        </NavLink>
                    );
                })}
            </nav>

            {/* Anúncio Lateral (Sidebar Card) quando expandida */}
            {!isCollapsed && (
                <div className="px-2.5 pb-2">
                    <PlatformAdSlot placement="sidebar_card" />
                </div>
            )}

            {/* Rodapé do Sidebar */}
            <div className="sidebar-profile flex flex-col gap-2">
                {/* Alternador Rápido de Tema */}
                <button
                    onClick={toggleTheme}
                    title={isDarkMode ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
                    className={`w-full flex items-center ${isCollapsed ? 'justify-center px-0' : 'justify-between px-3'} py-2.5 rounded-2xl bg-slate-100/80 dark:bg-white/[0.05] hover:bg-slate-200/75 dark:hover:bg-white/[0.1] border border-slate-200/70 dark:border-white/[0.08] transition-all group`}
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-amber-300 shadow-sm shrink-0">
                            {isDarkMode ? <Sun size={14} /> : <Moon size={14} />}
                        </div>
                        {!isCollapsed && (
                            <span className="text-[12px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                                {isDarkMode ? 'Modo Claro' : 'Modo Escuro'}
                            </span>
                        )}
                    </div>
                    {!isCollapsed && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/90 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-white/10">
                            {isDarkMode ? 'Dark' : 'Light'}
                        </span>
                    )}
                </button>

                {(isAdmin || hasPrinterAccess) && (
                    <button
                        onClick={() => navigate('/printers/login')}
                        title={isCollapsed ? 'Área Gráfica' : undefined}
                        className={`w-full flex items-center ${isCollapsed ? 'justify-center p-2' : 'gap-2.5 p-2.5'} rounded-2xl bg-white/75 dark:bg-white/[0.04] hover:bg-[#006c55]/10 dark:hover:bg-emerald-500/10 border border-slate-200/70 dark:border-white/[0.08] transition-all group`}
                    >
                        <div className="w-9 h-9 rounded-xl bg-[#006c55]/10 dark:bg-emerald-400/15 flex items-center justify-center text-[#006c55] dark:text-emerald-400 group-hover:bg-[#006c55] group-hover:text-white transition-all shrink-0">
                            <Printer size={17} />
                        </div>
                        {!isCollapsed && (
                            <div className="flex flex-col text-left overflow-hidden">
                                <span className="text-[12px] font-semibold text-slate-900 dark:text-white leading-tight truncate">Área Gráfica</span>
                                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">Portal Parceiro</span>
                            </div>
                        )}
                    </button>
                )}

                {hasCrmAccess && (
                    <button
                        onClick={() => navigate('/portal-ultra-secreto-thoth-crm/monitoramento')}
                        title={isCollapsed ? 'Painel Admin' : undefined}
                        className={`w-full flex items-center ${isCollapsed ? 'justify-center p-2' : 'gap-2.5 p-2.5'} rounded-2xl bg-white/75 dark:bg-white/[0.04] hover:bg-slate-900/5 dark:hover:bg-white/[0.09] border border-slate-200/70 dark:border-white/[0.08] transition-all group`}
                    >
                        <div className="w-9 h-9 rounded-xl bg-slate-900/10 dark:bg-white/10 flex items-center justify-center text-slate-800 dark:text-white group-hover:bg-slate-900 dark:group-hover:bg-white group-hover:text-white dark:group-hover:text-slate-900 transition-all shrink-0">
                            <ShieldCheck size={17} />
                        </div>
                        {!isCollapsed && (
                            <div className="flex flex-col text-left overflow-hidden">
                                <span className="text-[12px] font-semibold text-slate-900 dark:text-white leading-tight truncate">Painel Admin</span>
                                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">Gestão Thoth</span>
                            </div>
                        )}
                    </button>
                )}
            </div>
        </aside>
    );
};

export default Sidebar;
