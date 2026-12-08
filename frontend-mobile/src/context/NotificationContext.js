import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getNotifications,
  getAuthToken,
  getNotificationsWebSocketUrl,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
} from '../utils/api';

const NotificationContext = createContext(null);
export const useNotifications = () => useContext(NotificationContext);

const PAGE_SIZE = 30;
const PING_MS = 25000;
const BANNER_MS = 5000;

/**
 * Keeps the patient's notifications current over a WebSocket so new notifications
 * and the unread badge appear without refreshing.
 */
export function NotificationProvider({ children }) {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const [banner, setBanner] = useState(null);
  const [error, setError] = useState('');
  const bannerTimer = useRef(null);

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

  const dismissBanner = useCallback(() => {
    clearTimeout(bannerTimer.current);
    setBanner(null);
  }, []);

  useEffect(() => {
    let stopped = false;
    let attempt = 0;
    let retryTimer;
    let pingTimer;
    let socket = null;
    let loadedOnce = false;

    const connect = async () => {
      const token = await getAuthToken();
      if (stopped || !token) return;
      const ws = new WebSocket(getNotificationsWebSocketUrl());
      socket = ws;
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
          clearTimeout(bannerTimer.current);
          setBanner(notification);
          bannerTimer.current = setTimeout(() => setBanner(null), BANNER_MS);
        } else if (data.type === 'read_state') {
          const ids = new Set(data.ids);
          setItems((current) => current.map((item) => (ids.has(item.id) ? { ...item, is_read: data.is_read } : item)));
          setUnreadCount(data.unread_count);
        }
      };
      ws.onclose = (event) => {
        clearInterval(pingTimer);
        setConnected(false);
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
      clearTimeout(bannerTimer.current);
      socket?.close();
    };
  }, [refresh]);

  const setRead = useCallback(async (id, isRead) => {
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
    items, unreadCount, connected, error, banner, refresh, setRead, markAllRead, dismissBanner,
  }), [items, unreadCount, connected, error, banner, refresh, setRead, markAllRead, dismissBanner]);

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
