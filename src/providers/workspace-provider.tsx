import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';
import {
  getEpsSession,
  toAuthUser,
  type EpsRoleBadge,
} from '@/features/eps/api/eps-auth.api';
import { useAuthStore } from '@/stores/auth.store';
import { useQuery } from '@tanstack/react-query';
import { useUser } from './user-provider';

export interface WorkspaceContextValue {
  accountRoles: EpsRoleBadge[];
  isPending: boolean;
  isPermissionsPending: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => Promise<unknown>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const EMPTY_ROLES: EpsRoleBadge[] = [];

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { userId } = useUser();
  const setUser = useAuthStore((state) => state.setUser);
  const { data, error, isError, isPending, refetch } = useQuery({
    queryKey: ['project', 'session', userId],
    queryFn: ({ signal }) => getEpsSession(signal),
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  // Quyền và vai trò có thể đổi sau lần đăng nhập đã lưu trong store.
  useEffect(() => {
    if (data) setUser(toAuthUser(data));
  }, [data, setUser]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      accountRoles: data?.roleDetails ?? EMPTY_ROLES,
      isPending: Boolean(userId) && isPending,
      isPermissionsPending: Boolean(userId) && isPending,
      isError,
      error,
      refetch,
    }),
    [data, error, isError, isPending, refetch, userId],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error(
      'useWorkspace phải được sử dụng bên trong WorkspaceProvider.',
    );
  }
  return context;
}
