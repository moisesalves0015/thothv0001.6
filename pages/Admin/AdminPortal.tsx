import React, { useState } from 'react';
import {
  NavLink,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  ShieldAlert,
  Sliders,
  Megaphone,
  Bell,
  Users,
  Activity,
  Lock,
  Database,
  Printer,
  Landmark,
  FileText,
  BookOpen,
  GraduationCap,
  Calendar,
  FlaskConical,
  Award,
  X,
  Menu,
  Sun,
  Moon,
  LogOut,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { toast } from 'sonner';
import { auth } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { isUserAdmin } from '../../modules/admin/admin.utils';
import AdminRoute from '../../routes/AdminRoute';
import OverviewAdmin from './OverviewAdmin';
import ModerationAdmin from './ModerationAdmin';
import SystemConfigAdmin from './SystemConfigAdmin';
import UsersAdmin from './UsersAdmin';
import PrintHubAdmin from './PrintHubAdmin';
import MarketingAdmin from './MarketingAdmin';
import NotificationsAdmin from './NotificationsAdmin';
import PlatformModuleAdmin from './PlatformModuleAdmin';
import GovernanceAdmin from './GovernanceAdmin';
import AcademicCatalogAdmin from './AcademicCatalogAdmin';

const CRM_BASE = '/portal-ultra-secreto-thoth-crm';

interface NavItem {
  slug: string;
  label: string;
  shortLabel: string;
  group: 'Geral' | 'Trust & Safety' | 'Módulos (Sob Demanda)' | 'Operação' | 'Sistema';
  description: string;
  icon: React.ReactNode;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    slug: 'monitoramento',
    label: 'Monitoramento Global',
    shortLabel: 'Geral',
    group: 'Geral',
    description: 'Agregações server-side em escala, saúde da rede e busca direta O(1).',
    icon: <Activity size={15} />,
  },
  {
    slug: 'moderacao',
    label: 'Moderação & Denúncias',
    shortLabel: 'Moderação',
    group: 'Trust & Safety',
    description: 'Fila de denúncias, verificação de contas, suspensões e remoção direta por ID.',
    icon: <ShieldAlert size={15} />,
  },
  {
    slug: 'usuarios',
    label: 'Contas & Usuários',
    shortLabel: 'Usuários',
    group: 'Trust & Safety',
    description: 'Gestão de perfis, papéis (Admin/Moderador/Prof/Aluno) e exclusão segura.',
    icon: <Users size={15} />,
  },
  {
    slug: 'notificacoes',
    label: 'Central de Notificações',
    shortLabel: 'Notif.',
    group: 'Trust & Safety',
    description: 'Disparo oficial de notificações individuais ou por grupo e auditoria.',
    icon: <Bell size={15} />,
  },
  {
    slug: 'posts',
    label: 'Feed & Posts',
    shortLabel: 'Posts',
    group: 'Módulos (Sob Demanda)',
    description: 'Métricas agregadas, consulta direta por ID e amostra paginada do feed.',
    icon: <FileText size={15} />,
  },
  {
    slug: 'disciplinas',
    label: 'Disciplinas',
    shortLabel: 'Disciplinas',
    group: 'Módulos (Sob Demanda)',
    description: 'Contagem global, consulta por ID e controle de turmas acadêmicas.',
    icon: <BookOpen size={15} />,
  },
  {
    slug: 'eventos',
    label: 'Eventos',
    shortLabel: 'Eventos',
    group: 'Módulos (Sob Demanda)',
    description: 'Contagem global, consulta por ID e moderação da agenda de eventos.',
    icon: <Calendar size={15} />,
  },
  {
    slug: 'pesquisas',
    label: 'Pesquisas',
    shortLabel: 'Pesquisas',
    group: 'Módulos (Sob Demanda)',
    description: 'Contagem global, consulta por ID e gestão de pesquisas científicas.',
    icon: <FlaskConical size={15} />,
  },
  {
    slug: 'emblemas',
    label: 'Emblemas',
    shortLabel: 'Badges',
    group: 'Módulos (Sob Demanda)',
    description: 'Contagem global, consulta por ID e catálogo de emblemas.',
    icon: <Award size={15} />,
  },
  {
    slug: 'graficas',
    label: 'Gráficas & Ganhos',
    shortLabel: 'Gráficas',
    group: 'Operação',
    description: 'Estações parceiras, pedidos globais, receita, comissões e fluxo operacional.',
    icon: <Landmark size={15} />,
    adminOnly: true,
  },
  {
    slug: 'marketing',
    label: 'Marketing & Anúncios',
    shortLabel: 'Marketing',
    group: 'Operação',
    description: 'Gerenciador completo de banners, campanhas patrocinadas, segmentação e CTR.',
    icon: <Megaphone size={15} />,
    adminOnly: true,
  },
  {
    slug: 'configuracoes',
    label: 'Feature Flags & Sistema',
    shortLabel: 'Controles',
    group: 'Sistema',
    description: 'Modo manutenção, aviso global, feature flags, anti-spam e regras de disciplinas.',
    icon: <Sliders size={15} />,
    adminOnly: true,
  },
  {
    slug: 'catalogo-academico',
    label: 'Catálogo Acadêmico',
    shortLabel: 'Catálogo',
    group: 'Sistema',
    description: 'Gestão de universidades (UERJ), cursos e interesses sugeridos no cadastro e onboarding.',
    icon: <GraduationCap size={15} />,
    adminOnly: true,
  },
  {
    slug: 'governanca',
    label: 'Governança & Acesso',
    shortLabel: 'Acesso',
    group: 'Sistema',
    description: 'Matriz RBAC, políticas de segurança e controle de permissões.',
    icon: <Lock size={15} />,
    adminOnly: true,
  },
  {
    slug: 'auditoria',
    label: 'Auditoria & Logs',
    shortLabel: 'Logs',
    group: 'Sistema',
    description: 'Trilha de auditoria administrativa e diagnóstico técnico.',
    icon: <Database size={15} />,
    adminOnly: true,
  },
];

const GROUPS: Array<NavItem['group']> = [
  'Geral',
  'Trust & Safety',
  'Módulos (Sob Demanda)',
  'Operação',
  'Sistema',
];

const TAB_TO_SLUG: Record<string, string> = {
  overview: 'monitoramento',
  moderation: 'moderacao',
  users: 'usuarios',
  notifications: 'notificacoes',
  posts: 'posts',
  disciplines: 'disciplinas',
  events: 'eventos',
  researches: 'pesquisas',
  badges: 'emblemas',
  graficas: 'graficas',
  marketing: 'marketing',
  config: 'configuracoes',
  rules: 'governanca',
  logs: 'auditoria',
};

const AdminPortal: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, userProfile } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const isAdmin = isUserAdmin(userProfile);
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  const activeSlug = location.pathname.replace(`${CRM_BASE}/`, '').split('/')[0] || 'monitoramento';
  const currentItem =
    visibleItems.find((item) => item.slug === activeSlug) || visibleItems[0];

  const adminName =
    userProfile?.fullName || userProfile?.displayName || user?.displayName || 'Administrador';
  const adminAvatar =
    userProfile?.photoURL ||
    user?.photoURL ||
    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(adminName)}`;

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast.success('Sessão administrativa encerrada.');
      navigate('/login');
    } catch (error) {
      console.error('Erro ao encerrar sessão:', error);
      toast.error('Não foi possível encerrar a sessão.');
    }
  };

  const handleNavigateTab = (tabId: string) => {
    const slug = TAB_TO_SLUG[tabId] || tabId;
    navigate(`${CRM_BASE}/${slug}`);
    setIsMobileMenuOpen(false);
  };

  const renderSidebarNav = () => (
    <div className="space-y-4 flex-1 overflow-y-auto no-scrollbar pr-1">
      {GROUPS.map((groupName) => {
        const items = visibleItems.filter((i) => i.group === groupName);
        if (items.length === 0) return null;
        return (
          <div key={groupName}>
            <div className="px-2.5 mb-1 text-[9.5px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
              {groupName}
            </div>
            <div className="space-y-0.5">
              {items.map((item) => (
                <NavLink
                  key={item.slug}
                  to={`${CRM_BASE}/${item.slug}`}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12.5px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 font-semibold border-l-2 border-[#006c55] dark:border-emerald-400'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`
                  }
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans selection:bg-[#006c55] selection:text-white flex">
      {/* Desktop Fixed Operational Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen px-3.5 py-4">
        <div className="flex items-center gap-2.5 px-2 pb-4 mb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="w-8 h-8 rounded-lg bg-[#006c55] text-white flex items-center justify-center shrink-0">
            <ShieldCheck size={17} />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white leading-none">
              Thoth <span className="text-[#006c55] dark:text-emerald-400">Console</span>
            </h1>
            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 block mt-0.5">
              {isAdmin ? 'Administração Master' : 'Equipe de Moderação'}
            </span>
          </div>
        </div>

        {renderSidebarNav()}

        {/* Sidebar Footer */}
        <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/printers/dashboard')}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#006c55] text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Printer size={14} className="text-[#006c55] dark:text-emerald-400" />
                CRM da Gráfica
              </span>
              <ChevronRight size={13} className="text-slate-400" />
            </button>
          )}

          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <img
              src={adminAvatar}
              alt={adminName}
              className="w-7 h-7 rounded-md object-cover shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-semibold text-slate-900 dark:text-white truncate">
                {adminName}
              </p>
              <p className="text-[10px] text-slate-500 truncate">
                {isAdmin ? 'Admin Global' : 'Moderador'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Encerrar Sessão"
              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Operational Command Bar */}
        <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="h-14 px-3 sm:px-6 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(true)}
                aria-label="Abrir navegação CRM"
                className="lg:hidden w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0"
              >
                <Menu size={16} />
              </button>

              {/* Breadcrumb */}
              <div className="flex items-center gap-1.5 text-xs min-w-0">
                <span className="hidden sm:inline text-slate-400 dark:text-slate-500 font-medium">
                  Thoth Console
                </span>
                <ChevronRight size={13} className="hidden sm:inline text-slate-300 dark:text-slate-700" />
                <span className="hidden md:inline text-slate-500 dark:text-slate-400 font-medium">
                  {currentItem.group}
                </span>
                <ChevronRight size={13} className="hidden md:inline text-slate-300 dark:text-slate-700" />
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {currentItem.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {isAdmin ? 'Admin' : 'Moderador'}
              </span>

              <button
                type="button"
                onClick={() => navigate('/home')}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft size={13} />
                <span className="hidden sm:inline">Voltar ao App</span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                title={isDarkMode ? 'Modo Claro' : 'Modo Escuro'}
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {isDarkMode ? <Sun size={14} /> : <Moon size={14} />}
              </button>
            </div>
          </div>

          {/* Mobile Quick Scrollable Strip (< lg) */}
          <div className="lg:hidden px-3 pb-2 flex items-center gap-1 overflow-x-auto no-scrollbar border-t border-slate-100 dark:border-slate-800/80 pt-2">
            {visibleItems.map((item) => (
              <NavLink
                key={item.slug}
                to={`${CRM_BASE}/${item.slug}`}
                className={({ isActive }) =>
                  `px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[#006c55] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`
                }
              >
                {item.icon}
                <span>{item.shortLabel}</span>
              </NavLink>
            ))}
          </div>
        </header>

        {/* Mobile Slide-Over Drawer */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm lg:hidden"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                onClick={(e) => e.stopPropagation()}
                className="w-[275px] max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col"
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-[#006c55] text-white flex items-center justify-center">
                      <ShieldCheck size={15} />
                    </div>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      Thoth Console
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
                  >
                    <X size={16} />
                  </button>
                </div>

                {renderSidebarNav()}

                <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        navigate('/printers/dashboard');
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span className="flex items-center gap-2">
                        <Printer size={14} className="text-[#006c55] dark:text-emerald-400" />
                        CRM da Gráfica
                      </span>
                      <ChevronRight size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold"
                  >
                    <LogOut size={14} />
                    Encerrar Sessão
                  </button>
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Workspace with Real Nested Routes & Per-Route RBAC */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-5">
          <div className="mb-5 pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#006c55] dark:text-emerald-400">
                {currentItem.group}
              </span>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white mt-0.5">
                {currentItem.label}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {currentItem.description}
              </p>
            </div>
          </div>

          <div className="w-full min-w-0">
            <Routes>
              <Route index element={<Navigate to="monitoramento" replace />} />
              <Route path="monitoramento" element={<OverviewAdmin onNavigateTab={handleNavigateTab} />} />
              <Route path="moderacao" element={<ModerationAdmin />} />
              <Route path="usuarios" element={<UsersAdmin />} />
              <Route path="notificacoes" element={<NotificationsAdmin />} />
              <Route path="posts" element={<PlatformModuleAdmin moduleKey="posts" />} />
              <Route path="disciplinas" element={<PlatformModuleAdmin moduleKey="disciplines" />} />
              <Route path="eventos" element={<PlatformModuleAdmin moduleKey="events" />} />
              <Route path="pesquisas" element={<PlatformModuleAdmin moduleKey="researches" />} />
              <Route path="emblemas" element={<PlatformModuleAdmin moduleKey="badges" />} />

              {/* Rotas Exclusivas de Administrador Master */}
              <Route
                path="graficas"
                element={
                  <AdminRoute allowedRoles={['admin']}>
                    <PrintHubAdmin />
                  </AdminRoute>
                }
              />
              <Route
                path="marketing"
                element={
                  <AdminRoute allowedRoles={['admin']}>
                    <MarketingAdmin />
                  </AdminRoute>
                }
              />
              <Route
                path="configuracoes"
                element={
                  <AdminRoute allowedRoles={['admin']}>
                    <SystemConfigAdmin />
                  </AdminRoute>
                }
              />
              <Route
                path="catalogo-academico"
                element={
                  <AdminRoute allowedRoles={['admin']}>
                    <AcademicCatalogAdmin />
                  </AdminRoute>
                }
              />
              <Route
                path="governanca"
                element={
                  <AdminRoute allowedRoles={['admin']}>
                    <GovernanceAdmin mode="rules" />
                  </AdminRoute>
                }
              />
              <Route
                path="auditoria"
                element={
                  <AdminRoute allowedRoles={['admin']}>
                    <GovernanceAdmin mode="logs" />
                  </AdminRoute>
                }
              />

              <Route path="*" element={<Navigate to="monitoramento" replace />} />
            </Routes>
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminPortal;
