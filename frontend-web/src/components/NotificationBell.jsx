import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../context/notificationContext';

const SEVERITY_DOT = { warning: 'bg-amber-500', success: 'bg-emerald-500', info: 'bg-sky-500' };

function timeAgo(value) {
  const seconds = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const BellIcon = ({ className }) => (
  <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
);

function NotificationPanel({ onClose }) {
  const { items, unreadCount, connected, error, setRead, markAllRead } = useNotifications();
  const [filter, setFilter] = useState('all');
  const navigate = useNavigate();
  const closeRef = useRef(null);
  const visible = filter === 'unread' ? items.filter((item) => !item.is_read) : items;

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const open = (item) => {
    if (!item.is_read) setRead(item.id, true);
    if (item.link?.startsWith('/medical/')) {
      navigate(item.link);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label="Notifications" onClick={(event) => event.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col bg-white text-slate-900 shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold">Notifications</h2>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-300'}`} />
              {connected ? 'Live updates on' : 'Reconnecting…'} · {unreadCount} unread
            </p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close notifications"
            className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 hover:bg-slate-100">✕</button>
        </header>
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-2.5">
          <div role="tablist" className="flex gap-1 rounded-xl bg-slate-100 p-1 text-xs font-medium">
            {['all', 'unread'].map((value) => (
              <button key={value} type="button" role="tab" aria-selected={filter === value} onClick={() => setFilter(value)}
                className={`rounded-lg px-3 py-1.5 capitalize ${filter === value ? 'bg-white text-sky-800 shadow-sm' : 'text-slate-600'}`}>
                {value}
              </button>
            ))}
          </div>
          <button type="button" onClick={markAllRead} disabled={!unreadCount}
            className="rounded-lg px-2 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-40">
            Mark all as read
          </button>
        </div>
        {error && <p role="alert" className="mx-5 mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-700">{error}</p>}
        <ul className="flex-1 overflow-y-auto">
          {visible.length === 0 && (
            <li className="px-5 py-16 text-center text-sm text-slate-500">
              {filter === 'unread' ? 'You are all caught up.' : 'No notifications yet.'}
            </li>
          )}
          {visible.map((item) => (
            <li key={item.id} className={`border-b border-slate-100 ${item.is_read ? '' : 'bg-sky-50/60'}`}>
              <div className="flex gap-3 px-5 py-3.5">
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${item.is_read ? 'bg-slate-200' : SEVERITY_DOT[item.severity] || SEVERITY_DOT.info}`} />
                <button type="button" onClick={() => open(item)} className="min-w-0 flex-1 text-left">
                  <p className={`text-sm ${item.is_read ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>{item.title}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-slate-600">{item.message}</p>
                  <p className="mt-1 text-xs text-slate-400">{timeAgo(item.created_at)}</p>
                </button>
                <button type="button" onClick={() => setRead(item.id, !item.is_read)}
                  className="h-fit shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100">
                  {item.is_read ? 'Mark unread' : 'Mark read'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function NotificationToasts() {
  const { toasts, dismissToast } = useNotifications();
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-5 right-5 z-[60] flex w-[min(380px,calc(100vw-2.5rem))] flex-col gap-2">
      {toasts.map((toast) => (
        <div key={toast.id} role="status" className="pointer-events-auto flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl">
          <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${SEVERITY_DOT[toast.severity] || SEVERITY_DOT.info}`} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{toast.title}</p>
            <p className="mt-0.5 text-[13px] text-slate-600">{toast.message}</p>
          </div>
          <button type="button" aria-label="Dismiss" onClick={() => dismissToast(toast.id)} className="h-fit text-slate-400 hover:text-slate-700">✕</button>
        </div>
      ))}
    </div>
  );
}

export default function NotificationBell() {
  const { unreadCount } = useNotifications();
  const [open, setOpen] = useState(false);
  const label = unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications';
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={label} title={label}
        className="group flex min-h-[65px] w-full items-center justify-center gap-[15px] rounded-[20px] border border-transparent text-[15px] text-slate-300 transition-colors hover:bg-slate-700/60 hover:text-white md:justify-start md:px-[14px]">
        <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-slate-700 text-slate-400">
          <BellIcon className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white ring-2 ring-[#1c2637]">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </span>
        <span className="hidden md:inline">Notifications</span>
      </button>
      {open && <NotificationPanel onClose={() => setOpen(false)} />}
    </>
  );
}
