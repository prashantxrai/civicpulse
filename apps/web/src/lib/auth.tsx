'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  API_BASE,
  apiFetch,
  setStoredToken,
  type AppNotification,
  type User,
  type UserRole,
} from './api';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  notifications: AppNotification[];
  unreadCount: number;
  toast: { title: string; body: string } | null;
  loginDemo: (role: UserRole) => Promise<void>;
  loginCredentials: (
    email: string,
    password: string,
    totpCode?: string
  ) => Promise<void>;
  registerAccount: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }) => Promise<void>;
  logout: () => void;
  refreshNotifications: () => Promise<void>;
  markAllRead: () => Promise<void>;
  dismissToast: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toast, setToast] = useState<{ title: string; body: string } | null>(null);

  const seenNotifIdsRef = useRef<Set<string>>(new Set());

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await apiFetch<{ notifications: AppNotification[] }>('/api/notifications');
      const incoming = data.notifications;
      if (seenNotifIdsRef.current.size > 0) {
        const newestUnread = incoming.find(
          (n) => !n.is_read && !seenNotifIdsRef.current.has(n.id)
        );
        if (newestUnread) {
          setToast({ title: newestUnread.title, body: newestUnread.body });
          setTimeout(() => setToast(null), 5500);
        }
      }
      for (const n of incoming) seenNotifIdsRef.current.add(n.id);
      setNotifications(incoming);
    } catch {
      // ignore unauthenticated / offline notification polls
    }
  }, []);

  const hydrateSession = useCallback(async () => {
    // Migrate off client-readable localStorage JWTs cleanly onto HttpOnly session cookies
    setStoredToken(null);
    try {
      const data = await apiFetch<{ user: User }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  useEffect(() => {
    if (user) {
      refreshNotifications();
    } else {
      setNotifications([]);
    }
  }, [user, refreshNotifications]);

  // Real-time SSE notification listener via HttpOnly cookie + visibility-aware polling fallback
  useEffect(() => {
    if (!user) return;
    const es = new EventSource(`${API_BASE}/api/notifications/stream`, { withCredentials: true });

    const onNotif = (e: MessageEvent) => {
      try {
        const notif = JSON.parse(e.data) as AppNotification;
        seenNotifIdsRef.current.add(notif.id);
        setNotifications((prev) => [notif, ...prev.slice(0, 29)]);
        setToast({ title: notif.title, body: notif.body });
        setTimeout(() => setToast(null), 5500);
      } catch {
        // ignore
      }
    };

    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshNotifications();
      }
    }, 20000);

    es.addEventListener('notification', onNotif);
    return () => {
      clearInterval(pollInterval);
      es.removeEventListener('notification', onNotif);
      es.close();
    };
  }, [user, refreshNotifications]);

  const loginDemo = useCallback(async (role: UserRole) => {
    const res = await apiFetch<{ token: string; user: User }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setStoredToken(null);
    setUser(res.user);
    setToast({
      title: `Switched to ${res.user.name}`,
      body: `Active persona: ${res.user.role.replace('_', ' ').toUpperCase()}`,
    });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loginCredentials = useCallback(
    async (email: string, password: string, totpCode?: string) => {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          email,
          password,
          ...(totpCode ? { totp_code: totpCode } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `Sign-in failed (${res.status})`) as Error & {
          mfaRequired?: boolean;
        };
        if (data.mfa_required || res.status === 428) {
          err.mfaRequired = true;
        }
        throw err;
      }
      setStoredToken(null);
      setUser(data.user);
    },
    []
  );

  const registerAccount = useCallback(
    async (payload: { name: string; email: string; password: string; role: UserRole }) => {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setStoredToken(null);
      setUser(res.user);
    },
    []
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setNotifications([]);
    void apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
  }, []);

  const markAllRead = useCallback(async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        notifications,
        unreadCount,
        toast,
        loginDemo,
        loginCredentials,
        registerAccount,
        logout,
        refreshNotifications,
        markAllRead,
        dismissToast: () => setToast(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
