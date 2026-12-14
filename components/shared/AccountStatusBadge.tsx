import React from 'react';
import { UserX, ShieldAlert } from 'lucide-react';

export type AccountLifecycleStatus = 'active' | 'suspended' | 'deleted';

export function getAccountStatus(entity?: {
  deleted?: boolean;
  suspended?: boolean;
  status?: string;
  peerDeleted?: boolean;
  peerSuspended?: boolean;
  peerStatus?: string;
} | null): AccountLifecycleStatus {
  if (!entity) return 'active';
  if (
    entity.deleted === true ||
    entity.status === 'deleted' ||
    entity.peerDeleted === true ||
    entity.peerStatus === 'deleted'
  ) {
    return 'deleted';
  }
  if (
    entity.suspended === true ||
    entity.status === 'suspended' ||
    entity.peerSuspended === true ||
    entity.peerStatus === 'suspended'
  ) {
    return 'suspended';
  }
  return 'active';
}

interface AccountStatusBadgeProps {
  status: AccountLifecycleStatus;
  size?: 'xs' | 'sm';
  inverted?: boolean;
  className?: string;
}

export const AccountStatusBadge: React.FC<AccountStatusBadgeProps> = ({
  status,
  size = 'xs',
  inverted = false,
  className = '',
}) => {
  if (status === 'active') return null;

  const isDeleted = status === 'deleted';
  const sizeCls =
    size === 'sm'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : 'px-1.5 py-0.5 text-[8.5px] gap-0.5';

  const colorCls = inverted
    ? isDeleted
      ? 'bg-rose-500/30 text-white border-rose-300/50'
      : 'bg-amber-400/25 text-white border-amber-200/50'
    : isDeleted
      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-300/70 dark:border-rose-500/35'
      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300/70 dark:border-amber-500/35';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-bold uppercase tracking-wider shrink-0 leading-none ${sizeCls} ${colorCls} ${className}`}
      title={isDeleted ? 'Conta excluída pela administração' : 'Conta temporariamente suspensa'}
    >
      {isDeleted ? (
        <UserX size={size === 'sm' ? 11 : 9} strokeWidth={2.2} />
      ) : (
        <ShieldAlert size={size === 'sm' ? 11 : 9} strokeWidth={2.2} />
      )}
      <span>{isDeleted ? 'Excluído' : 'Suspenso'}</span>
    </span>
  );
};
