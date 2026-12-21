
import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
    LayoutDashboard,
    BookOpen,
    Library,
    Users,
    Calendar,
    Search,
    Briefcase,
    ChevronLeft,
    ChevronRight,
    Globe
} from 'lucide-react';
import PlatformAdSlot from '../shared/PlatformAdSlot';

interface SidebarProps {
    isCollapsed: boolean;
    setIsCollapsed: (collapsed: boolean) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ isCollapsed, setIsCollapsed }) => {
    const navigate = useNavigate();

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

    const menuItems = [
        { icon: LayoutDashboard, label: 'Página Inicial', path: '/home' },
        { icon: BookOpen, label: 'Disciplinas', path: '/disciplinas' },
        { icon: Library, label: 'Minha Biblioteca', path: '/biblioteca' },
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

            {/* Rodapé do Sidebar: exclusivamente o anúncio lateral quando expandida */}
            {!isCollapsed && (
                <div className="sidebar-profile pt-2">
                    <PlatformAdSlot placement="sidebar_card" />
                </div>
            )}
        </aside>
    );
};

export default Sidebar;
