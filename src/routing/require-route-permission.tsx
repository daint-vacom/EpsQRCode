import type { ReactNode } from 'react';
import { NotFoundPage } from '@/pages/not-found/page';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { PageLoading } from '@/components/ui/loading';

interface RequireRoutePermissionProps {
  permissions: readonly string[];
  children: ReactNode;
}

export function RequireRoutePermission({
  permissions,
  children,
}: RequireRoutePermissionProps) {
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();

  if (isPermissionsPending) {
    return <PageLoading />;
  }

  if (!permissions.some(hasPermission)) {
    return <NotFoundPage />;
  }

  return <>{children}</>;
}
