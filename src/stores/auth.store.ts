import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Auth store (global client state). Chỉ giữ người dùng, persist vào localStorage để
 * biết có cần hiện trang đăng nhập không. Phiên thật nằm trong cookie HttpOnly của BE.
 * Server state (danh sách, chi tiết...) KHÔNG để ở đây — dùng React Query.
 *
 * Permission check ở frontend chỉ là UX (xem docs/03). Backend vẫn phải kiểm tra quyền.
 */
export interface AuthUser {
  /** `employeeId` của BE. */
  id: string;
  name: string;
  userName: string;
  permissions: string[];
  /** `true` thì bỏ qua kiểm tra quyền: BE không trả đủ mã quyền cho ADMIN. */
  isAdmin: boolean;
}

interface AuthState {
  user: AuthUser | null;
  setUser: (user: AuthUser) => void;
  logout: () => void;
  hasPermission: (permission: string) => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      setUser: (user) => set({ user }),
      logout: () => set({ user: null }),
      hasPermission: (permission) => {
        const user = get().user;
        return Boolean(user?.isAdmin || user?.permissions.includes(permission));
      },
    }),
    { name: 'auth-storage', partialize: ({ user }) => ({ user }) },
  ),
);
