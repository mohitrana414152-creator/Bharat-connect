import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  Eye,
  MessageSquare,
  Phone,
  Sparkles,
  User,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTimeAgo } from '../lib/validation';
import type { LiveVisitorNotification, UserProfile, VisitorStats } from '../types';
import { Avatar } from './Avatar';

interface NotificationsViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  visitorStats: VisitorStats;
  notifications: LiveVisitorNotification[];
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  onToggleNotifications: (enabled: boolean) => void;
  onToggleSound: (enabled: boolean) => void;
  onTestAlertSound?: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenChat: (user: UserProfile) => void;
  onStartCall: (user: UserProfile, type: 'audio' | 'video') => void;
  onReopenGenderGate: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  currentUser,
  users,
  visitorStats,
  notifications,
  notificationsEnabled,
  soundEnabled,
  onToggleNotifications,
  onToggleSound,
  onTestAlertSound,
  onMarkRead,
  onMarkAllRead,
  onOpenChat,
  onStartCall,
  onReopenGenderGate,
}) => {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const sorted = useMemo(
    () => [...notifications].sort((a, b) => b.createdAtMs - a.createdAtMs),
    [notifications]
  );

  const unreadCount = sorted.filter((n) => !n.read).length;

  const requestBrowserPermission = async () => {
    if (typeof Notification === 'undefined') return;
    const res = await Notification.requestPermission();
    setPermission(res);
    if (res === 'granted') {
      onToggleNotifications(true);
    }
  };

  const resolveActorProfile = (item: LiveVisitorNotification): UserProfile => {
    const existing = userMap.get(item.actorUid);
    if (existing) return existing;
    return {
      uid: item.actorUid,
      fullName: item.actorName,
      username: item.actorName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'member',
      usernameLower: item.actorName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'member',
      photoURL: item.actorPhoto,
      ageVerified18Plus: true,
      gender: item.actorGender,
      country: 'India',
      state: item.actorState || 'Maharashtra',
      district: item.actorDistrict || item.actorState || 'Mumbai',
      city: item.actorCity || item.actorDistrict || 'Mumbai',
      language: 'Hindi',
      isOnline: true,
      isVerified: false,
      accountStatus: 'active',
    };
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#10152F] dark:text-white">
            Live Alerts, Messages &amp; Sound
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Jab bhi koi Boy ya Girl enter karega, message aayega, ya aap link se bahar jayenge — notification sound ke saath alert milega.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleNotifications(!notificationsEnabled)}
            className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              notificationsEnabled
                ? 'bg-[#6C4DFF] text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {notificationsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            <span>{notificationsEnabled ? 'Alerts ON' : 'Alerts OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSound(!soundEnabled)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-600" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            <span>{soundEnabled ? 'Sound ON' : 'Muted'}</span>
          </button>

          {onTestAlertSound && (
            <button
              type="button"
              onClick={onTestAlertSound}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              <BellRing className="h-4 w-4" />
              <span>Test Sound &amp; Alert</span>
            </button>
          )}

          {permission === 'default' && (
            <button
              type="button"
              onClick={() => void requestBrowserPermission()}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-300 whitespace-nowrap"
            >
              <BellRing className="h-4 w-4" />
              <span>Browser Push ON Karein</span>
            </button>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <CheckCheck className="h-4 w-4" />
              <span>Sab Read Karein</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Visitor Stats Summary */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-2 sm:grid-cols-4 gap-3"
      >
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5 text-[#6C4DFF]" />
            Kul Visits (Total)
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#10152F] dark:text-white tabular-nums">
            {visitorStats.totalVisits}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Abhi Live Hai
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {visitorStats.activeVisitors}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 text-[#3287FF]" />
            Boys Visited / Online
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-[#3287FF] tabular-nums">
            {visitorStats.boysVisits} / {visitorStats.onlineBoys} live
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-[#F45B9A]" />
            Girls Visited / Online
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-[#F45B9A] tabular-nums">
            {visitorStats.girlsVisits} / {visitorStats.onlineGirls} live
          </p>
        </div>
      </motion.section>

      {/* Current Identity Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-3 text-xs">
        <span className="text-[#10152F] dark:text-slate-200">
          Aapki confirmed identity:{' '}
          <strong className="text-[#6C4DFF] dark:text-indigo-300">
            {currentUser.gender === 'female'
              ? 'Girl (Ladki)'
              : currentUser.gender === 'male'
                ? 'Boy (Ladka)'
                : 'Not Confirmed'}
          </strong>{' '}
          · {currentUser.district}, {currentUser.state}
        </span>
        <button
          type="button"
          onClick={onReopenGenderGate}
          className="font-semibold text-[#6C4DFF] dark:text-indigo-300 underline"
        >
          Boy / Girl Entry Badlein
        </button>
      </div>

      {/* Live Alerts Feed */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {sorted.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Bell className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="font-display text-base font-semibold text-[#10152F] dark:text-white">
              Agle Live Visitor Alert ka Wait Hai
            </p>
            <p className="text-sm text-slate-500">
              Jaise hi koi naya Boy ya Girl website open karega, aapko turant sound ke saath notification milega.
            </p>
          </div>
        ) : (
          sorted.map((item, idx) => {
            const isSelf = item.actorUid === currentUser.uid;
            const actor = resolveActorProfile(item);
            const isGirl = item.actorGender === 'female';
            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.18) }}
                onClick={() => onMarkRead(item.id)}
                className={`flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors ${
                  !item.read ? 'bg-[#6C4DFF]/[0.04] dark:bg-[#6C4DFF]/10' : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {item.type === 'welcome_connect' ? (
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6C4DFF] to-[#3287FF] text-white">
                      <Sparkles className="h-5 w-5" />
                    </div>
                  ) : (
                    <Avatar
                      name={item.actorName}
                      photoURL={item.actorPhoto}
                      size="sm"
                      isOnline
                      showOnline
                    />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#10152F] dark:text-white">
                        {item.title}
                      </p>
                      <span
                        className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                          isGirl
                            ? 'bg-[#F45B9A]/15 text-[#F45B9A]'
                            : 'bg-[#3287FF]/15 text-[#3287FF]'
                        }`}
                      >
                        {isGirl ? 'Girl' : 'Boy'}
                      </span>
                      {!item.read && <span className="h-2 w-2 rounded-full bg-[#F45B9A]" />}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.body}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {formatTimeAgo(new Date(item.createdAtMs))} · {item.actorState}
                    </p>
                  </div>
                </div>

                {!isSelf && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkRead(item.id);
                        onOpenChat(actor);
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#3287FF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-600"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkRead(item.id);
                        onStartCall(actor, 'audio');
                      }}
                      aria-label={`Voice call ${actor.fullName}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <Phone className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkRead(item.id);
                        onStartCall(actor, 'video');
                      }}
                      aria-label={`Video call ${actor.fullName}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#6C4DFF] text-white hover:bg-[#5938EE]"
                    >
                      <Video className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </motion.div>
            );
          })
        )}
      </section>
    </div>
  );
};
