import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NotificationContext } from '../context/notificationContext';
import {
  getNotifications,
  getNotificationsWebSocketUrl,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
} from '../utils/api';
import { PROVIDER_TOKEN_KEY } from '../utils/providerSession';

const PAGE_SIZE = 30;
const PING_MS = 25000;
const TOAST_MS = 6000;

/**
 * Loads the signed-in user's notifications and keeps them current over a WebSocket,
 * so new notifications and the unread badge update without reloading the page.
 */
export default function NotificationProvider({ children }) {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const res = await getNotifications({ limit: PAGE_SIZE });
      setItems(res.data.items);
      setUnreadCount(res.data.unread_count);
      setError('');
    } catch {
      setError('Unable to load notifications.');
    }
  }, []);

  const dismissToast = useCallback((id) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);

  // Live connection with automatic reconnect; reloads the list after each (re)connect
  // so nothing sent while offline is missed.
  const socketRef = useRef(null);
  useEffect(() => {
    let stopped = false;
    let attempt = 0;
    let retryTimer;
    let pingTimer;
    let loadedOnce = false;

    const connect = () => {
      const token = localStorage.getItem(PROVIDER_TOKEN_KEY);
      if (!token || stopped) return;
      const ws = new WebSocket(getNotificationsWebSocketUrl());
      socketRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        ws.send(JSON.stringify({ type: 'auth', token }));
        pingTimer = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), PING_MS);
      };
      ws.onmessage = (event) => {
        let data;
        try { data = JSON.parse(event.data); } catch { return; }
        if (data.type === 'connected') {
          loadedOnce = true;
          setConnected(true);
          setUnreadCount(data.unread_count);
          refresh();
        } else if (data.type === 'notification') {
          const notification = data.notification;
          setItems((current) => [notification, ...current.filter((item) => item.id !== notification.id)].slice(0, PAGE_SIZE));
          setUnreadCount(data.unread_count);
          setToasts((current) => [...current.slice(-2), notification]);
          setTimeout(() => dismissToast(notification.id), TOAST_MS);
        } else if (data.type === 'read_state') {
          const ids = new Set(data.ids);
          setItems((current) => current.map((item) => (ids.has(item.id) ? { ...item, is_read: data.is_read } : item)));
          setUnreadCount(data.unread_count);
        }
      };
      ws.onclose = (event) => {
        clearInterval(pingTimer);
        setConnected(false);
        if (socketRef.current === ws) socketRef.current = null;
        // If live updates are unavailable, still show the stored notifications.
        if (!loadedOnce) { loadedOnce = true; refresh(); }
        // 1008 = authentication refused: do not retry with the same token.
        if (stopped || event.code === 1008) return;
        retryTimer = setTimeout(connect, Math.min(30000, 1000 * 2 ** attempt++));
      };
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearInterval(pingTimer);
      socketRef.current?.close();
    };
  }, [refresh, dismissToast]);

  const setRead = useCallback(async (id, isRead) => {
    // Optimistic update; the server confirms the count over the socket.
    setItems((current) => current.map((item) => (item.id === id ? { ...item, is_read: isRead } : item)));
    setUnreadCount((count) => Math.max(0, count + (isRead ? -1 : 1)));
    try {
      await (isRead ? markNotificationRead(id) : markNotificationUnread(id));
    } catch {
      setError('Could not update the notification. Please try again.');
      refresh();
    }
  }, [refresh]);

  const markAllRead = useCallback(async () => {
    setItems((current) => current.map((item) => ({ ...item, is_read: true })));
    setUnreadCount(0);
    try {
      await markAllNotificationsRead();
    } catch {
      setError('Could not mark notifications as read. Please try again.');
      refresh();
    }
  }, [refresh]);

  const value = useMemo(() => ({
    items, unreadCount, connected, error, toasts, refresh, setRead, markAllRead, dismissToast,
  }), [items, unreadCount, connected, error, toasts, refresh, setRead, markAllRead, dismissToast]);

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
