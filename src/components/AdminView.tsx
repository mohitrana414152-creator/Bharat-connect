import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Megaphone,
  Search,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatTimeAgo } from '../lib/validation';
import {
  resolveAbuseReport,
  saveAdminSettings,
  updateUserByAdmin,
} from '../services/firestoreService';
import type { AbuseReport, AdminSetting, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface AdminViewProps {
  users: UserProfile[];
  announcement: AdminSetting | null;
  rtcConfig: AdminSetting | null;
}

export const AdminView: React.FC<AdminViewProps> = ({ users, announcement, rtcConfig }) => {
  const { profile, isAdmin } = useAuth();
  const [reports, setReports] = useState<AbuseReport[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [announcementText, setAnnouncementText] = useState(announcement?.announcementText || '');
  const [announcementActive, setAnnouncementActive] = useState(
    Boolean(announcement?.announcementActive)
  );
  const [turnUrls, setTurnUrls] = useState(rtcConfig?.turnUrls || '');
  const [turnUsername, setTurnUsername] = useState(rtcConfig?.turnUsername || '');
  const [turnCredential, setTurnCredential] = useState(rtcConfig?.turnCredential || '');
  const [savingSettings, setSavingSettings] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setAnnouncementText(announcement?.announcementText || '');
    setAnnouncementActive(Boolean(announcement?.announcementActive));
  }, [announcement?.announcementText, announcement?.announcementActive]);

  useEffect(() => {
    setTurnUrls(rtcConfig?.turnUrls || '');
    setTurnUsername(rtcConfig?.turnUsername || '');
    setTurnCredential(rtcConfig?.turnCredential || '');
  }, [rtcConfig?.turnUrls, rtcConfig?.turnUsername, rtcConfig?.turnCredential]);

  useEffect(() => {
    if (!isAdmin) return;
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setReports(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AbuseReport)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );
    return () => unsub();
  }, [isAdmin]);

  if (!isAdmin || !profile) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-8 text-center">
        <p className="font-display text-lg font-semibold text-red-600 dark:text-red-400">
          Authorized Administrators Only
        </p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          You do not have permission to view the BharatConnect Admin Dashboard.
        </p>
      </div>
    );
  }

  const totalUsers = users.length;
  const activeUsers = users.filter((u) => u.accountStatus === 'active').length;
  const onlineUsers = users.filter((u) => u.isOnline && u.accountStatus === 'active').length;
  const openReports = reports.filter((r) => r.status === 'open').length;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.state.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setStatusMsg(null);
    try {
      await saveAdminSettings(
        'announcements',
        { announcementText, announcementActive },
        profile.uid
      );
      setStatusMsg('Platform announcement updated.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveRtc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setStatusMsg(null);
    try {
      await saveAdminSettings(
        'rtc',
        { turnUrls, turnUsername, turnCredential },
        profile.uid
      );
      setStatusMsg('WebRTC TURN configuration saved.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          BharatConnect Admin Console
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Live platform analytics, user moderation, report resolution, announcements, and TURN
          configuration.
        </p>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <Check className="h-4 w-4" />
          {statusMsg}
        </div>
      )}

      {/* Analytics KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Registered Users
          </p>
          <p className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {totalUsers}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Accounts</p>
          <p className="mt-2 font-mono text-3xl font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
            {activeUsers}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Online Now</p>
          <p className="mt-2 font-mono text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {onlineUsers}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Open Reports</p>
          <p className="mt-2 font-mono text-3xl font-bold text-orange-600 dark:text-orange-400 tabular-nums">
            {openReports}
          </p>
        </div>
      </div>

      {/* Announcements & TURN Server Config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveAnnouncement}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Platform Announcement
            </h2>
          </div>
          <textarea
            rows={3}
            maxLength={500}
            value={announcementText}
            onChange={(e) => setAnnouncementText(e.target.value)}
            placeholder="Write a notice shown on every user's Home dashboard..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
          />
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={announcementActive}
              onChange={(e) => setAnnouncementActive(e.target.checked)}
              className="h-4 w-4 accent-orange-600"
            />
            Display announcement banner to all users
          </label>
          <button
            type="submit"
            disabled={savingSettings}
            className="min-h-[44px] rounded-xl bg-indigo-800 dark:bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-900"
          >
            Save Announcement
          </button>
        </form>

        <form
          onSubmit={handleSaveRtc}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-orange-600 dark:text-orange-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              WebRTC TURN Server Settings
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Public Google STUN is enabled by default. Add comma-separated TURN URLs for strict
            enterprise or mobile NAT traversal.
          </p>
          <input
            type="text"
            value={turnUrls}
            onChange={(e) => setTurnUrls(e.target.value)}
            placeholder="turn:relay.example.com:3478, turns:relay.example.com:5349"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={turnUsername}
              onChange={(e) => setTurnUsername(e.target.value)}
              placeholder="TURN username"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="password"
              value={turnCredential}
              onChange={(e) => setTurnCredential(e.target.value)}
              placeholder="TURN credential"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="min-h-[44px] rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Save RTC Configuration
          </button>
        </form>
      </div>

      {/* User Management */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            User Management
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users..."
              className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="py-2.5 pr-4">User</th>
                <th className="py-2.5 pr-4">Location</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredUsers.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={u.fullName} photoURL={u.photoURL} size="xs" isVerified={u.isVerified} />
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{u.fullName}</p>
                        <p className="text-xs text-slate-500">@{u.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-400">
                    {u.district}, {u.state}
                  </td>
                  <td className="py-3 pr-4 text-xs">
                    <span
                      className={
                        u.accountStatus === 'suspended'
                          ? 'text-red-600 font-semibold'
                          : u.isOnline
                            ? 'text-emerald-600 font-medium'
                            : 'text-slate-500'
                      }
                    >
                      {u.accountStatus === 'suspended'
                        ? 'Suspended'
                        : u.isOnline
                          ? 'Online'
                          : 'Active'}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        onClick={() => void updateUserByAdmin(u.uid, { isVerified: !u.isVerified })}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {u.isVerified ? 'Unverify' : 'Verify'}
                      </button>
                      {u.uid !== profile.uid && (
                        <button
                          onClick={() =>
                            void updateUserByAdmin(u.uid, {
                              accountStatus:
                                u.accountStatus === 'active' ? 'suspended' : 'active',
                            })
                          }
                          className={`min-h-[34px] inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            u.accountStatus === 'active'
                              ? 'bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-400'
                              : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-400'
                          }`}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          {u.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Report Queue */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-orange-600 dark:text-orange-400" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Report Management ({reports.length})
          </h2>
        </div>

        {reports.length === 0 ? (
          <p className="text-sm text-slate-500">No abuse or spam reports submitted.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reports.map((rep) => (
              <div key={rep.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Reported: {rep.reportedName} · {rep.reason.replace('_', ' ')}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{rep.details}</p>
                  <p className="text-xs text-slate-400 font-mono tabular-nums">
                    Status: {rep.status} · {rep.createdAt ? formatTimeAgo(rep.createdAt.toDate()) : ''}
                  </p>
                </div>

                {rep.status === 'open' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() =>
                        void resolveAbuseReport(rep.id, profile.uid, 'dismissed', 'No violation')
                      }
                      className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                    >
                      Dismiss
                    </button>
                    <button
                      onClick={async () => {
                        await updateUserByAdmin(rep.reportedUid, { accountStatus: 'suspended' });
                        await resolveAbuseReport(
                          rep.id,
                          profile.uid,
                          'action_taken',
                          'Account suspended'
                        );
                      }}
                      className="min-h-[36px] rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      Suspend & Resolve
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
