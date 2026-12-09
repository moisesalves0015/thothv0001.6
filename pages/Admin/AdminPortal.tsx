import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  Users,
  Activity,
  Lock,
  Database,
  Printer,
  Landmark,
  FileText,
  BookOpen,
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
import OverviewAdmin from './OverviewAdmin';
import UsersAdmin from './UsersAdmin';
import PrintHubAdmin from './PrintHubAdmin';
import PlatformModuleAdmin from './PlatformModuleAdmin';
import GovernanceAdmin from './GovernanceAdmin';

type AdminTab =
  | 'overview'
  | 'users'
  | 'posts'
  | 'disciplines'
  | 'events'
  | 'researches'
  | 'badges'
  | 'graficas'
  | 'rules'
  | 'logs';

interface NavItem {
  id: AdminTab;
  label: string;
  shortLabel: string;
  group: 'Geral' | 'Plataforma' | 'Operação' | 'Sistema';
  description: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'Monitoramento Global',
    shortLabel: 'Geral',
    group: 'Geral',
    description: 'Visão consolidada de toda a rede Thoth em tempo real.',
    icon: <Activity size={15} />,
  },
  {
    id: 'users',
    label: 'Usuários & Papéis',
    shortLabel: 'Usuários',
    group: 'Plataforma',
    description: 'Gestão de contas, funções, edições e auditoria de base.',
    icon: <Users size={15} />,
  },
  {
    id: 'posts',
    label: 'Feed & Posts',
    shortLabel: 'Posts',
    group: 'Plataforma',
    description: 'Moderação, busca e exportação de publicações do feed.',
    icon: <FileText size={15} />,
  },
  {
    id: 'disciplines',
    label: 'Disciplinas',
    shortLabel: 'Disciplinas',
    group: 'Plataforma',
    description: 'Administração de turmas, professores e status acadêmico.',
    icon: <BookOpen size={15} />,
  },
  {
    id: 'events',
    label: 'Eventos',
    shortLabel: 'Eventos',
    group: 'Plataforma',
    description: 'Gestão da agenda de eventos, workshops e inscrições.',
    icon: <Calendar size={15} />,
  },
  {
    id: 'researches',
    label: 'Pesquisas',
    shortLabel: 'Pesquisas',
    group: 'Plataforma',
    description: 'Controle de pesquisas científicas, coleta e respostas.',
    icon: <FlaskConical size={15} />,
  },
  {
    id: 'badges',
    label: 'Emblemas',
    shortLabel: 'Badges',
    group: 'Plataforma',
    description: 'Catálogo global de emblemas e conquistas da rede.',
    icon: <Award size={15} />,
  },
  {
    id: 'graficas',
    label: 'Gráficas & Ganhos',
    shortLabel: 'Gráficas',
    group: 'Operação',
    description: 'Estações parceiras, pedidos globais, receita, comissões e fluxo operacional.',
    icon: <Landmark size={15} />,
  },
  {
    id: 'rules',
    label: 'Governança & Acesso',
    shortLabel: 'Acesso',
    group: 'Sistema',
    description: 'Matriz RBAC, políticas de segurança e controle de acesso.',
    icon: <Lock size={15} />,
  },
  {
    id: 'logs',
    label: 'Auditoria & Logs',
    shortLabel: 'Logs',
    group: 'Sistema',
    description: 'Fluxo de eventos ao vivo e diagnóstico técnico do sistema.',
    icon: <Database size={15} />,
  },
];

const GROUPS: Array<NavItem['group']> = ['Geral', 'Plataforma', 'Operação', 'Sistema'];

const AdminPortal: React.FC = () => {
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const currentItem = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];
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
    if (NAV_ITEMS.some((i) => i.id === tabId)) {
      setActiveTab(tabId as AdminTab);
      setIsMobileMenuOpen(false);
    }
  };

  const renderSidebarNav = () => (
    <div className="space-y-5 flex-1 overflow-y-auto no-scrollbar pr-1">
      {GROUPS.map((groupName) => {
        const items = NAV_ITEMS.filter((i) => i.group === groupName);
        return (
          <div key={groupName}>
            <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
              {groupName}
            </div>
            <div className="space-y-0.5">
              {items.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigateTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12.5px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 font-semibold border-l-2 border-[#006c55] dark:border-emerald-400'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans selection:bg-[#006c55] selection:text-white flex">
      {/* Desktop Fixed Operational Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen px-3.5 py-4">
        <div className="flex items-center gap-2.5 px-2 pb-4 mb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="w-8 h-8 rounded-lg bg-[#006c55] text-white flex items-center justify-center shrink-0">
            <ShieldCheck size={17} />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white leading-none">
              Thoth <span className="text-[#006c55] dark:text-emerald-400">CRM</span>
            </h1>
            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 block mt-0.5">
              Administração Geral
            </span>
          </div>
        </div>

        {renderSidebarNav()}

        {/* Sidebar Footer */}
        <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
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
              <p className="text-[10px] text-slate-500 truncate">Admin Global</p>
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
                  Thoth CRM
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
                Sistema Operacional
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
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#006c55] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {item.icon}
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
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
                className="w-[270px] max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col"
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-[#006c55] text-white flex items-center justify-center">
                      <ShieldCheck size={15} />
                    </div>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      Thoth CRM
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

        {/* Main Workspace */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-5">
          {/* Crisp Operational Page Header */}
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

          {/* Active Module */}
          <div className="w-full min-w-0">
            {activeTab === 'overview' && <OverviewAdmin onNavigateTab={handleNavigateTab} />}
            {activeTab === 'users' && <UsersAdmin />}
            {activeTab === 'posts' && <PlatformModuleAdmin moduleKey="posts" />}
            {activeTab === 'disciplines' && <PlatformModuleAdmin moduleKey="disciplines" />}
            {activeTab === 'events' && <PlatformModuleAdmin moduleKey="events" />}
            {activeTab === 'researches' && <PlatformModuleAdmin moduleKey="researches" />}
            {activeTab === 'badges' && <PlatformModuleAdmin moduleKey="badges" />}
            {activeTab === 'graficas' && <PrintHubAdmin />}
            {activeTab === 'rules' && <GovernanceAdmin mode="rules" />}
            {activeTab === 'logs' && <GovernanceAdmin mode="logs" />}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminPortal;
