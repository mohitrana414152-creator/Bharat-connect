import React, { useMemo, useState } from 'react';
import { Bell, BellRing, CheckCheck, MessageSquare, PhoneMissed, ShieldAlert, UserPlus } from 'lucide-react';
import { formatTimeAgo } from '../lib/validation';
import { markNotificationRead } from '../services/firestoreService';
import type { AppNotification, AppView } from '../types';

interface NotificationsViewProps {
  notifications: AppNotification[];
  onNavigate: (view: AppView) => void;
  onSelectConversation: (convId: string) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onNavigate,
  onSelectConversation,
}) => {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const sorted = useMemo(() => {
    return [...notifications].sort((a, b) => {
      const ta = a.createdAt?.toMillis() ?? 0;
      const tb = b.createdAt?.toMillis() ?? 0;
      return tb - ta;
    });
  }, [notifications]);

  const unreadCount = sorted.filter((n) => !n.read).length;

  const requestBrowserPermission = async () => {
    if (typeof Notification === 'undefined') return;
    const res = await Notification.requestPermission();
    setPermission(res);
  };

  const markAllRead = async () => {
    await Promise.all(sorted.filter((n) => !n.read).map((n) => markNotificationRead(n.id)));
  };

  const handleOpen = async (item: AppNotification) => {
    if (!item.read) {
      await markNotificationRead(item.id);
    }
    if (item.type === 'message' && item.relatedId) {
      onSelectConversation(item.relatedId);
      onNavigate('chat');
    } else if (item.type === 'friend_request' || item.type === 'request_accepted') {
      onNavigate('connections');
    } else if (item.type === 'incoming_call' || item.type === 'missed_call') {
      onNavigate('calls');
    }
  };

  const renderIcon = (type: AppNotification['type']) => {
    switch (type) {
      case 'message':
        return <MessageSquare className="h-4 w-4 text-orange-600 dark:text-orange-400" />;
      case 'missed_call':
      case 'incoming_call':
        return <PhoneMissed className="h-4 w-4 text-indigo-700 dark:text-indigo-400" />;
      case 'friend_request':
      case 'request_accepted':
        return <UserPlus className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
      default:
        return <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Real-time alerts for messages, calls, friend requests, and safety updates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {permission === 'default' && (
            <button
              onClick={requestBrowserPermission}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-300"
            >
              <BellRing className="h-4 w-4" />
              Enable Browser Alerts
            </button>
          )}
          {unreadCount > 0 && (
            <button
              onClick={markAllRead}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <CheckCheck className="h-4 w-4" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {sorted.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
              All caught up
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Notifications for new messages, calls, and friend requests appear here live.
            </p>
          </div>
        ) : (
          sorted.map((item) => (
            <button
              key={item.id}
              onClick={() => void handleOpen(item)}
              className={`w-full flex items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                !item.read ? 'bg-orange-50/40 dark:bg-orange-950/15' : ''
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                  {renderIcon(item.type)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                    {item.body}
                  </p>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {item.createdAt ? formatTimeAgo(item.createdAt.toDate()) : ''}
                </span>
                {!item.read && <span className="h-2 w-2 rounded-full bg-orange-600" />}
              </div>
            </button>
          ))
        )}
      </section>
    </div>
  );
};
