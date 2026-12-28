'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import type { AuthUser, BranchOption } from '@erp/shared';
import { apiFetch, getStoredToken, setStoredToken } from '@/lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  branches: BranchOption[];
  activeBranchId: number | null;
  setActiveBranchId: (id: number | null) => void;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  hasPermission: (perm: string) => boolean;
  hasAnyPermission: (perms: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AppProviders');
  return ctx;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 5_000 },
        },
      }),
  );

  const [user, setUser] = useState<AuthUser | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [activeBranchId, setActiveBranchIdState] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const setActiveBranchId = (id: number | null) => {
    setActiveBranchIdState(id);
    if (typeof window !== 'undefined') {
      if (id !== null) localStorage.setItem('erp_branch_id', String(id));
      else localStorage.removeItem('erp_branch_id');
    }
  };

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      if (pathname !== '/login') router.replace('/login');
      return;
    }

    Promise.all([
      apiFetch<AuthUser>('/auth/me'),
      apiFetch<BranchOption[]>('/branches'),
    ])
      .then(([me, branchList]) => {
        setUser(me);
        setBranches(branchList);
        const savedBranch = typeof window !== 'undefined' ? localStorage.getItem('erp_branch_id') : null;
        if (savedBranch && branchList.some((b) => b.id === Number(savedBranch))) {
          setActiveBranchIdState(Number(savedBranch));
        } else if (me.branchId) {
          setActiveBranchIdState(me.branchId);
        } else if (branchList[0]) {
          setActiveBranchIdState(branchList[0].id);
        }
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
        if (pathname !== '/login') router.replace('/login');
      })
      .finally(() => setLoading(false));
  }, [pathname, router]);

  const login = async (username: string, password: string) => {
    const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setStoredToken(res.accessToken);
    setUser(res.user);
    const branchList = await apiFetch<BranchOption[]>('/branches');
    setBranches(branchList);
    setActiveBranchId(res.user.branchId ?? branchList[0]?.id ?? null);
    router.replace('/');
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    router.replace('/login');
  };

  const hasPermission = (perm: string) => {
    if (!user) return false;
    const role = user.roleName.toLowerCase();
    if (role === 'admin' || role === 'superadmin') return true;
    return user.permissions.includes(perm);
  };

  const hasAnyPermission = (perms: string[]) => {
    if (!perms || perms.length === 0) return true;
    return perms.some((p) => hasPermission(p));
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{
          user,
          branches,
          activeBranchId,
          setActiveBranchId,
          loading,
          login,
          logout,
          hasPermission,
          hasAnyPermission,
        }}
      >
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}
