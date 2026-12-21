
import React, { useState, useEffect, Suspense, lazy } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ShareToChatProvider } from './contexts/ShareToChatContext';
import { SystemConfigProvider } from './contexts/SystemConfigContext';
import { SystemAccessGuard, GlobalAnnouncementBanner } from './components/shared/SystemGuards';
import ProtectedRoute from './routes/ProtectedRoute';
import AdminRoute from './routes/AdminRoute';
import Sidebar from './components/layout/Sidebar';
import Topbar from './components/layout/Topbar';
import UtilityHeader from './components/layout/UtilityHeader';
import AppLoadingPage from './components/AppLoadingPage';
import InstallPWA from './components/InstallPWA';
import { WifiOff, Wifi, RefreshCcw } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { usePullToRefresh } from './hooks/usePullToRefresh';
import { PushNotificationService } from './modules/notification/push.service';
import { sanitizeInternalRoute } from './modules/notification/push.utils';
import { ErrorBoundary } from './components/ErrorBoundary';

// Pages - Lazy loading para otimização mobile
const Landing = lazy(() => import('./pages/Landing/Landing'));
const Home = lazy(() => import('./pages/Home/Home'));
const Estudos = lazy(() => import('./pages/Estudos/Estudos'));
const Disciplinas = lazy(() => import('./pages/Disciplinas/Disciplinas'));
const SubjectDetail = lazy(() => import('./pages/Disciplinas/SubjectDetail'));
const StudyPreviewPage = lazy(() => import('./pages/Disciplinas/StudyPreview/StudyPreviewPage'));
const StudyNotesWorkspacePage = lazy(() => import('./pages/Disciplinas/StudyNotes/StudyNotesWorkspacePage'));
const MinhaBibliotecaPage = lazy(() => import('./pages/Biblioteca/MinhaBibliotecaPage'));
const Conexoes = lazy(() => import('./pages/Conexoes/Conexoes'));
const SearchPage = lazy(() => import('./pages/Search/SearchPage'));
const Eventos = lazy(() => import('./pages/Eventos/Eventos'));
const EventDetail = lazy(() => import('./pages/Eventos/EventDetail'));
const Pesquisas = lazy(() => import('./pages/Pesquisas/Pesquisas'));
const Vagas = lazy(() => import('./pages/Vagas/Vagas'));
const Login = lazy(() => import('./pages/Auth/Login'));
const Signup = lazy(() => import('./pages/Auth/Signup'));
const BadgeCreator = lazy(() => import('./pages/Badges/BadgeCreator'));
const BadgesPage = lazy(() => import('./pages/Badges/BadgesPage'));
const PrinterLogin = lazy(() => import('./pages/Printers/PrinterLogin'));
const PrinterDashboard = lazy(() => import('./pages/Printers/PrinterDashboard'));
const Profile = lazy(() => import('./pages/Profile/Profile'));
const Settings = lazy(() => import('./pages/Settings/Settings'));
const Support = lazy(() => import('./pages/Support/Support'));
const Mensagens = lazy(() => import('./pages/Mensagens/Mensagens'));
const Notificacoes = lazy(() => import('./pages/Notificacoes/Notificacoes'));
const Onboarding = lazy(() => import('./pages/Auth/Onboarding'));
const AdminPortal = lazy(() => import('./pages/Admin/AdminPortal'));
const Calendario = lazy(() => import('./pages/Calendario/Calendario'));
const Comunidades = lazy(() => import('./pages/Comunidades/Comunidades'));
const CommunityDetail = lazy(() => import('./pages/Comunidades/CommunityDetail'));
const PrintShopPage = lazy(() => import('./pages/Admin/PrintShopPage'));
const MainLayout: React.FC = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { pullDistance, isRefreshing } = usePullToRefresh(() => {
    window.location.reload();
  });

  // Apply authenticated background class
  useEffect(() => {
    document.body.classList.add('auth-bg');
    return () => document.body.classList.remove('auth-bg');
  }, []);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-transparent">
      <Topbar />
      <Sidebar isCollapsed={isCollapsed} setIsCollapsed={setIsCollapsed} />

      {/* Pull to Refresh Indicator */}
      <div
        className="fixed left-0 right-0 z-[9999] flex justify-center pointer-events-none transition-transform duration-200"
        style={{
          top: '0px',
          transform: `translateY(${pullDistance - 40}px)`,
          opacity: pullDistance > 20 ? 1 : 0
        }}
      >
        <div className={`bg-white dark:bg-slate-800 p-2 rounded-full shadow-xl border border-slate-200 dark:border-white/10 ${isRefreshing ? 'animate-spin' : ''}`}>
          <RefreshCcw size={20} className="text-[#006c55] dark:text-emerald-400" />
        </div>
      </div>

      <main className={`flex-1 transition-all duration-300 min-h-screen ${isCollapsed ? 'lg:ml-[80px]' : 'lg:ml-[280px]'} ml-0 flex flex-col items-center overflow-x-hidden pt-[76px] lg:pt-[24px]`} style={{ paddingTop: 'calc(var(--mobile-pt, 76px) + env(safe-area-inset-top))' }}>
        <style>{`
          @media (min-width: 1024px) {
            main { padding-top: 24px !important; }
          }
        `}</style>
        <div className="w-full px-4 md:px-6 lg:px-0 lg:w-[1005px] flex flex-col box-border">
          <UtilityHeader />
          <GlobalAnnouncementBanner />
          <Suspense fallback={<AppLoadingPage />}>
            <Outlet />
          </Suspense>
          <footer className="text-center py-12 mt-auto">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Thoth Creative Suite • 2024</p>
          </footer>
        </div>
      </main>
    </div>
  );
};

const AppRoutes: React.FC = () => {
  const { user, userProfile, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationPathRef = React.useRef(location.pathname);

  useEffect(() => {
    locationPathRef.current = location.pathname;
  }, [location.pathname]);

  // Sincroniza token silenciosamente APENAS se o usuário tiver perfil ativo (não excluído) e já concedeu permissão antes
  // (nunca solicita permissão no primeiro carregamento da página nem recria doc de conta excluída)
  useEffect(() => {
    const hasActiveProfile = Boolean(
      userProfile &&
      userProfile.deleted !== true &&
      userProfile.status !== 'deleted' &&
      (userProfile.email || userProfile.fullName || userProfile.name || userProfile.username)
    );
    if (!user?.uid || !hasActiveProfile) return;

    if (
      PushNotificationService.isSupported() &&
      PushNotificationService.getPermissionStatus() === 'granted'
    ) {
      PushNotificationService.syncTokenSilently(user.uid).catch(() => { });
    }

    const seenPushIds = new Set<string>();
    const showForegroundToast = (raw: {
      title?: string;
      body?: string;
      route?: string;
      category?: string;
      correlationId?: string;
      idempotencyKey?: string;
    }) => {
      const dedupKey = raw.correlationId || raw.idempotencyKey || '';
      if (dedupKey) {
        if (seenPushIds.has(dedupKey)) return;
        seenPushIds.add(dedupKey);
      }

      const category = raw.category || 'notice';
      const safeRoute = sanitizeInternalRoute(raw.route || '/notificacoes');

      // Evita toast redundante se o usuário já estiver com o chat aberto e visível
      if (category === 'chat' && locationPathRef.current === '/mensagens') {
        return;
      }

      toast.info(raw.title || 'Nova notificação', {
        description: raw.body || '',
        action: {
          label: 'Abrir',
          onClick: () => navigate(safeRoute),
        },
      });
    };

    // Escuta mensagens em foreground via SDK Firebase Messaging
    const unsubscribe = PushNotificationService.onForegroundMessage((payload) => {
      const data = payload?.data || {};
      showForegroundToast({
        title: data.title || payload?.notification?.title,
        body: data.body || payload?.notification?.body,
        route: data.route || data.url,
        category: data.category || data.type,
        correlationId: data.correlationId,
        idempotencyKey: data.idempotencyKey,
      });
    });

    // Escuta mensagens encaminhadas pelo Service Worker único (foreground + clique em notificação)
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'THOTH_PUSH_NAVIGATE' && event.data?.route) {
        navigate(sanitizeInternalRoute(event.data.route));
      } else if (event.data?.type === 'THOTH_PUSH_FOREGROUND' && event.data?.payload) {
        showForegroundToast(event.data.payload);
      }
    };
    navigator.serviceWorker?.addEventListener?.('message', handleSwMessage);

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
      navigator.serviceWorker?.removeEventListener?.('message', handleSwMessage);
    };
  }, [user?.uid, userProfile?.deleted, userProfile?.status, userProfile?.email, navigate]);

  if (loading) return <AppLoadingPage />;

  return (
    <Suspense fallback={<AppLoadingPage />}>
      <ErrorBoundary>
        <SystemAccessGuard>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/pd/:stationId" element={<PrintShopPage />} />
            <Route path="/printers/login" element={<PrinterLogin />} />
            <Route path="/printers/dashboard" element={<PrinterDashboard />} />
            <Route
              path="/portal-ultra-secreto-thoth-crm/*"
              element={
                <AdminRoute allowedRoles={['admin', 'moderator']}>
                  <AdminPortal />
                </AdminRoute>
              }
            />
            <Route
              path="/biblioteca/estudar/:materialId"
              element={
                <ProtectedRoute>
                  <StudyPreviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/disciplinas/:disciplineId/estudar/:materialId"
              element={
                <ProtectedRoute>
                  <StudyPreviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/disciplinas/:disciplineId/preview/:materialId"
              element={
                <ProtectedRoute>
                  <StudyPreviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/disciplinas/:disciplineId/touch-preview/:materialId"
              element={
                <ProtectedRoute>
                  <StudyPreviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/touch-preview/:materialId"
              element={
                <ProtectedRoute>
                  <StudyPreviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/toti-preview/:materialId"
              element={
                <ProtectedRoute>
                  <StudyPreviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/disciplinas/:disciplineId/notas"
              element={
                <ProtectedRoute>
                  <StudyNotesWorkspacePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notas"
              element={
                <ProtectedRoute>
                  <StudyNotesWorkspacePage />
                </ProtectedRoute>
              }
            />
            <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
              <Route path="/home" element={<Home />} />
              <Route path="/estudos" element={<Estudos />} />
              <Route path="/biblioteca" element={<MinhaBibliotecaPage />} />
              <Route path="/disciplinas" element={<Disciplinas />} />
              <Route path="/disciplinas/:id" element={<SubjectDetail />} />
              <Route path="/explorar" element={<SearchPage />} />
              <Route path="/conexoes" element={<Conexoes />} />
              <Route path="/eventos" element={<Eventos />} />
              <Route path="/eventos/:id" element={<EventDetail />} />
              <Route path="/pesquisas" element={<Pesquisas />} />
              <Route path="/vagas" element={<Vagas />} />
              <Route path="/badges" element={<BadgesPage />} />
              <Route path="/badges/create" element={<BadgeCreator />} />
              <Route path="/perfil" element={<Profile />} />
              <Route path="/comunidades" element={<Comunidades />} />
              <Route path="/comunidades/:id" element={<CommunityDetail />} />

              {/* Rota dinâmica para perfis de usuário (ex: thoth.com/moises) */}
              <Route path="/:username" element={<Profile />} />

              <Route path="/mensagens" element={<Mensagens />} />
              <Route path="/notificacoes" element={<Notificacoes />} />
              <Route path="/onboarding" element={<Onboarding />} />
              <Route path="/configuracoes" element={<Settings />} />
              <Route path="/suporte" element={<Support />} />
              <Route path="/calendario" element={<Calendario />} />
            </Route>
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Routes>
        </SystemAccessGuard>
      </ErrorBoundary>
    </Suspense>
  );
};

const OfflineNotification: React.FC = () => {
  useEffect(() => {
    const handleOnline = () => {
      toast.success('Conexão restabelecida', {
        icon: <Wifi size={16} />,
        description: 'Você está online novamente.'
      });
    };

    const handleOffline = () => {
      toast.error('Sem conexão com a internet', {
        icon: <WifiOff size={16} />,
        description: 'Você está navegando em modo offline.'
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return null;
};

const App: React.FC = () => {
  return (
    <AuthProvider>
      <SystemConfigProvider>
        <ThemeProvider>
          <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <ShareToChatProvider>
              <OfflineNotification />
              <InstallPWA />
              <Toaster richColors position="top-center" />
              <AppRoutes />
            </ShareToChatProvider>
          </Router>
        </ThemeProvider>
      </SystemConfigProvider>
    </AuthProvider>
  );
};

export default App;
