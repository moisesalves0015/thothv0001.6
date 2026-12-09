import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Loader2 } from 'lucide-react';
import { isUserAdmin, isUserModerator } from '../modules/admin/admin.utils';

interface AdminRouteProps {
  children: React.ReactNode;
  allowedRoles?: Array<'admin' | 'moderator'>;
}

const AdminRoute: React.FC<AdminRouteProps> = ({
  children,
  allowedRoles = ['admin', 'moderator'],
}) => {
  const { user, userProfile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-[36px] font-black text-[#006c55] tracking-tighter mb-4">thoth</div>
        <Loader2 className="animate-spin text-[#006c55]" size={28} />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const isAdmin = isUserAdmin(userProfile);
  const isMod = isUserModerator(userProfile);
  const authorized =
    (allowedRoles.includes('admin') && isAdmin) ||
    (allowedRoles.includes('moderator') && isMod);

  if (!authorized) {
    // Se for moderador tentando acessar rota exclusiva de Admin, redireciona para a home do CRM
    if (isMod && !allowedRoles.includes('moderator')) {
      return <Navigate to="/portal-ultra-secreto-thoth-crm/monitoramento" replace />;
    }
    return <Navigate to="/home" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default AdminRoute;
