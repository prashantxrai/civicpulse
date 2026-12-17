'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  API_BASE,
  apiFetch,
  getStoredToken,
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
  loginCredentials: (email: string, password: string) => Promise<void>;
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
    if (!getStoredToken()) {
      setNotifications([]);
      seenNotifIdsRef.current.clear();
      return;
    }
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
      // ignore
    }
  }, []);

  const hydrateSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      // Auto-sign into demo citizen account on first visit so user can test immediately,
      // while still allowing instant role switching or real login/register.
      try {
        const res = await apiFetch<{ token: string; user: User }>('/api/auth/demo-login', {
          method: 'POST',
          body: JSON.stringify({ role: 'citizen' }),
        });
        setStoredToken(res.token);
        setUser(res.user);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const data = await apiFetch<{ user: User }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setStoredToken(null);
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

  // Real-time SSE notification listener + visibility-aware serverless polling fallback
  useEffect(() => {
    if (!user) return;
    const token = getStoredToken();
    if (!token) return;
    const es = new EventSource(`${API_BASE}/api/notifications/stream?token=${encodeURIComponent(token)}`);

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
    setStoredToken(res.token);
    setUser(res.user);
    setToast({
      title: `Switched to ${res.user.name}`,
      body: `Active persona: ${res.user.role.replace('_', ' ').toUpperCase()}`,
    });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loginCredentials = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.token);
    setUser(res.user);
  }, []);

  const registerAccount = useCallback(
    async (payload: { name: string; email: string; password: string; role: UserRole }) => {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setStoredToken(res.token);
      setUser(res.user);
    },
    []
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setNotifications([]);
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
