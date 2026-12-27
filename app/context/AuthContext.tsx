'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';

interface UserPermission {
  module: string;
  action: string;
  scope: 'ALL' | 'DEPARTMENT' | 'SELF';
}

interface User {
  id: string;
  email: string;
  role: 'ADMIN' | 'HR' | 'EMPLOYEE' | 'MANAGER';
  permissions: UserPermission[];
  employee?: {
    id: string;
    firstName: string;
    lastName: string;
    avatar?: string;
    autoPresentAttendance?: boolean;
    department?: { id: string; name: string };
    designation?: { title: string };
    appRole?: { id: string; name: string; color: string };
  };
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ requiresOtp?: boolean; otpToken?: string }>;
  verifyLoginOtp: (otpToken: string, code: string) => Promise<void>;
  resendLoginOtp: (otpToken: string) => Promise<void>;
  logout: () => Promise<void>;
  applyToken: (authToken: string) => Promise<void>;
  isAuthenticated: boolean;
  hasPermission: (module: string, action: string) => boolean;
  getPermissionScope: (module: string, action: string) => 'ALL' | 'DEPARTMENT' | 'SELF' | null;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const fetchUser = useCallback(async (authToken: string) => {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUser({
          ...data.user,
          permissions: data.user.permissions || [],
        });
      } else {
        localStorage.removeItem('token');
        setToken(null);
        setUser(null);
      }
    } catch {
      localStorage.removeItem('token');
      setToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    if (storedToken) {
      setToken(storedToken);
      fetchUser(storedToken).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [fetchUser]);

  const applyToken = async (authToken: string) => {
    localStorage.setItem('token', authToken);
    setToken(authToken);
    await fetchUser(authToken);
  };

  const login = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await res.json();
    
    if (!res.ok) {
      throw new Error(data.error || 'Login failed');
    }

    if (data.requiresOtp && data.otpToken) {
      return { requiresOtp: true, otpToken: data.otpToken as string };
    }

    if (!data.token) {
      throw new Error(data.error || 'Login failed');
    }

    await applyToken(data.token);
    router.push('/dashboard');
    return {};
  };

  const verifyLoginOtp = async (otpToken: string, code: string) => {
    const res = await fetch('/api/auth/verify-login-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ otpToken, code }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Invalid verification code');
    }
    await applyToken(data.token);
    router.push('/dashboard');
  };

  const resendLoginOtp = async (otpToken: string) => {
    const res = await fetch('/api/auth/resend-login-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ otpToken }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not resend code');
    }
  };

  const logout = async () => {
    const authToken = typeof window !== 'undefined' ? localStorage.getItem('token') : token;
    try {
      if (authToken) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      }
    } catch {
      // Still clear local session
    }
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    router.push('/');
  };

  // Check if user has a specific permission
  const hasPermission = useCallback((module: string, action: string): boolean => {
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    return user.permissions?.some(p => p.module === module && p.action === action) ?? false;
  }, [user]);

  // Get the scope of a permission (ALL, DEPARTMENT, SELF)
  const getPermissionScope = useCallback((module: string, action: string): 'ALL' | 'DEPARTMENT' | 'SELF' | null => {
    if (!user) return null;
    if (user.role === 'ADMIN') return 'ALL';
    const perm = user.permissions?.find(p => p.module === module && p.action === action);
    return perm?.scope || null;
  }, [user]);

  return (
    <AuthContext.Provider value={{ 
      user, token, loading, login, verifyLoginOtp, resendLoginOtp, logout, applyToken, 
      isAuthenticated: !!user, 
      hasPermission,
      getPermissionScope,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
