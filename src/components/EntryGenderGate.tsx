import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  BellOff,
  Camera,
  Check,
  Eye,
  Loader2,
  MapPin,
  Mic,
  ShieldCheck,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { ALL_INDIAN_STATES, INDIAN_STATES_AND_UTS } from '../data/indiaLocations';
import type { UserProfile, VisitorStats } from '../types';
import {
  getAllPermissionStates,
  requestAllEasyPermissions,
  type AllPermissionStates,
} from '../utils/permissions';
import { BharatConnectLogo } from './BharatConnectLogo';
import { unlockAlertAudio } from '../utils/notifySound';

interface EntryGenderGateProps {
  currentUser: UserProfile;
  visitorStats: VisitorStats;
  submitting: boolean;
  error: string | null;
  notificationsEnabled: boolean;
  onToggleNotifications: (enabled: boolean) => void;
  onConfirmEntry: (payload: {
    gender: 'male' | 'female';
    fullName: string;
    state: string;
    district: string;
    enableBrowserAlerts: boolean;
  }) => Promise<void>;
}

export const EntryGenderGate: React.FC<EntryGenderGateProps> = ({
  currentUser,
  visitorStats,
  submitting,
  error,
  notificationsEnabled,
  onToggleNotifications,
  onConfirmEntry,
}) => {
  const [selectedGender, setSelectedGender] = useState<'male' | 'female' | null>(
    currentUser.gender === 'male' || currentUser.gender === 'female' ? currentUser.gender : null
  );
  const [fullName, setFullName] = useState(currentUser.fullName || '');
  const [stateName, setStateName] = useState(currentUser.state || 'Maharashtra');
  const [district, setDistrict] = useState(currentUser.district || 'Mumbai Suburban');
  const [localError, setLocalError] = useState<string | null>(null);
  const [permStates, setPermStates] = useState<AllPermissionStates | null>(null);
  const [requestingPerms, setRequestingPerms] = useState(false);

  useEffect(() => {
    void getAllPermissionStates().then(setPermStates);
  }, []);

  const districts = useMemo(
    () => INDIAN_STATES_AND_UTS[stateName] || [],
    [stateName]
  );

  const handleEasyPermissions = async () => {
    unlockAlertAudio();
    setRequestingPerms(true);
    try {
      const res = await requestAllEasyPermissions();
      setPermStates(res.states);
      if (res.states.notifications === 'granted' && !notificationsEnabled) {
        onToggleNotifications(true);
      }
      if (res.detectedRegion) {
        setStateName(res.detectedRegion.state);
        setDistrict(res.detectedRegion.district);
      }
    } finally {
      setRequestingPerms(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAlertAudio();
    if (!selectedGender) {
      setLocalError('Pehle batayein aap Ladka (Boy) hain ya Ladki (Girl).');
      return;
    }
    setLocalError(null);
    await onConfirmEntry({
      gender: selectedGender,
      fullName: fullName.trim() || currentUser.fullName,
      state: stateName,
      district: district || stateName,
      enableBrowserAlerts: notificationsEnabled,
    });
  };

  const allGranted =
    permStates &&
    permStates.notifications === 'granted' &&
    permStates.location === 'granted' &&
    permStates.microphone === 'granted' &&
    permStates.camera === 'granted';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0B0F24]/85 backdrop-blur-md flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg rounded-3xl border border-white/15 bg-white dark:bg-[#10152F] shadow-2xl overflow-hidden"
      >
        {/* Top Hero Banner */}
        <div className="relative bg-gradient-to-br from-[#10152F] via-[#2B226E] to-[#6C4DFF] p-6 text-white overflow-hidden">
          <motion.div
            aria-hidden="true"
            animate={{ x: ['-15%', '15%', '-15%'] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-[#F45B9A]/35 blur-3xl"
          />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BharatConnectLogo size={42} animated className="shrink-0" />
              <div>
                <p className="text-[11px] font-semibold text-blue-200">
                  Connect India. Connect the World.
                </p>
                <h2 className="font-display text-xl font-bold leading-tight">
                  BharatConnect mein Swagat Hai
                </h2>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold tabular-nums">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{visitorStats.activeVisitors} Live</span>
            </span>
          </div>

          {/* Live Visitor Counter Strip */}
          <div className="relative z-10 mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 backdrop-blur-sm p-3 text-center">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-indigo-200 flex items-center justify-center gap-1">
                <Eye className="h-3 w-3" />
                Kul Visits
              </p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums">
                {visitorStats.totalVisits}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-blue-200">Boys Joined</p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums">
                {visitorStats.boysVisits}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-pink-200">Girls Joined</p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums">
                {visitorStats.girlsVisits}
              </p>
            </div>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <p className="font-display text-base font-bold text-[#10152F] dark:text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-[#6C4DFF]" />
              <span>Aap Kaun Hain? (Select Boy or Girl)</span>
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Confirm karte hi sabhi live visitors ko alert milega aur aap turant Voice Call, Video Call ya Chat shuru kar sakte hain.
            </p>
          </div>

          {/* Mandatory Boy / Girl Selector */}
          <div className="grid grid-cols-2 gap-3">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                setSelectedGender('male');
                setLocalError(null);
              }}
              className={`relative min-h-[72px] flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 p-3 text-sm font-bold transition-all ${
                selectedGender === 'male'
                  ? 'border-[#3287FF] bg-[#3287FF] text-white shadow-lg shadow-[#3287FF]/25'
                  : 'border-slate-200 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 text-[#10152F] dark:text-white hover:border-[#3287FF]/60'
              }`}
            >
              {selectedGender === 'male' && (
                <span className="absolute top-2 right-2 h-5 w-5 rounded-full bg-white/25 flex items-center justify-center">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
              <User className="h-6 w-6" />
              <span>Boy (Ladka)</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                setSelectedGender('female');
                setLocalError(null);
              }}
              className={`relative min-h-[72px] flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 p-3 text-sm font-bold transition-all ${
                selectedGender === 'female'
                  ? 'border-[#F45B9A] bg-[#F45B9A] text-white shadow-lg shadow-[#F45B9A]/25'
                  : 'border-slate-200 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 text-[#10152F] dark:text-white hover:border-[#F45B9A]/60'
              }`}
            >
              {selectedGender === 'female' && (
                <span className="absolute top-2 right-2 h-5 w-5 rounded-full bg-white/25 flex items-center justify-center">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
              <User className="h-6 w-6" />
              <span>Girl (Ladki)</span>
            </motion.button>
          </div>

          {/* Display Name & Quick State */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="entry-name-input"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                Aapka Naam (Optional)
              </label>
              <input
                id="entry-name-input"
                type="text"
                maxLength={60}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Apna naam likhein..."
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-sm text-[#10152F] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="entry-state-select"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-[#6C4DFF]" />
                  Apna State Chunein
                </span>
              </label>
              <select
                id="entry-state-select"
                value={stateName}
                onChange={(e) => {
                  const st = e.target.value;
                  setStateName(st);
                  setDistrict((INDIAN_STATES_AND_UTS[st] || [])[0] || st);
                }}
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-sm text-[#10152F] dark:text-white"
              >
                {ALL_INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {districts.length > 0 && (
            <div>
              <label
                htmlFor="entry-district-select"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                Apna District Chunein
              </label>
              <select
                id="entry-district-select"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-sm text-[#10152F] dark:text-white"
              >
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Easy 1-Tap Browser Permissions Bar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#10152F] dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>1-Tap Easy Setup (Permissions)</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Alerts, Location, Mic aur Camera 1 click mein Allow karein
                </p>
              </div>
              <button
                type="button"
                disabled={requestingPerms || Boolean(allGranted)}
                onClick={() => void handleEasyPermissions()}
                className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-bold transition-colors ${
                  allGranted
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#6C4DFF] text-white hover:bg-indigo-700'
                }`}
              >
                {requestingPerms ? 'Allowing...' : allGranted ? 'Sab Ready' : 'Allow All'}
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-[10px] font-semibold">
              {[
                { key: 'notifications' as const, label: 'Alerts', Icon: Bell },
                { key: 'location' as const, label: 'Region', Icon: MapPin },
                { key: 'microphone' as const, label: 'Mic', Icon: Mic },
                { key: 'camera' as const, label: 'Camera', Icon: Camera },
              ].map(({ key, label, Icon }) => {
                const st = permStates?.[key];
                const granted = st === 'granted';
                return (
                  <div
                    key={key}
                    className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 border ${
                      granted
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Notification Option ON/OFF */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                  notificationsEnabled
                    ? 'bg-[#6C4DFF] text-white'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                }`}
              >
                {notificationsEnabled ? (
                  <Bell className="h-4 w-4" />
                ) : (
                  <BellOff className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#10152F] dark:text-white">
                  Live Alerts &amp; Sound {notificationsEnabled ? 'ON' : 'OFF'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Enter karne, bahar jaane aur har 1 ghante par alert + sound
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={notificationsEnabled}
              onClick={() => onToggleNotifications(!notificationsEnabled)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                notificationsEnabled ? 'bg-[#6C4DFF]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  notificationsEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {(localError || error) && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {localError || error}
            </div>
          )}

          <motion.button
            type="submit"
            disabled={submitting}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#6C4DFF] via-[#3287FF] to-[#F45B9A] px-5 py-3 text-sm font-bold text-white shadow-lg hover:opacity-95 disabled:opacity-60 transition-opacity"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {submitting ? 'Connect Ho Rahe Hain...' : 'Confirm Karein & Jaldi Connect Ho Jao'}
            </span>
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </motion.button>
        </form>
      </motion.div>
    </div>
  );
};
