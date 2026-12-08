import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  BellOff,
  Camera,
  Check,
  Crown,
  FileText,
  HelpCircle,
  MapPin,
  Mic,
  Moon,
  RefreshCw,
  Shield,
  ShieldCheck,
  Square,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  ALL_INDIAN_STATES,
  GLOBAL_COUNTRIES,
  INDIAN_STATES_AND_UTS,
  LANGUAGES,
} from '../data/indiaLocations';
import { normalizeUsername } from '../lib/validation';
import { FREE_CALL_LIMIT, uploadDirectMedia } from '../services/connectService';
import type { AppView, GenderOption } from '../types';
import {
  getAllPermissionStates,
  requestAllEasyPermissions,
  requestSinglePermission,
  type AllPermissionStates,
  type BrowserPermissionKind,
} from '../utils/permissions';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  onNavigate: (view: AppView) => void;
  onOpenUpgrade: () => void;
  notificationsEnabled?: boolean;
  soundEnabled?: boolean;
  onToggleNotifications?: (enabled: boolean) => void;
  onToggleSound?: (enabled: boolean) => void;
  onTestAlertSound?: () => void;
  onReopenGenderGate?: () => void;
}

type InfoModalType = 'help' | 'terms' | 'privacy' | null;

const MOOD_OPTIONS = ['Free to Talk', 'Chai & Chat', 'Music & Fun', 'Study Circle'];

export const SettingsView: React.FC<SettingsViewProps> = ({
  onNavigate,
  onOpenUpgrade,
  notificationsEnabled = true,
  soundEnabled = true,
  onToggleNotifications,
  onToggleSound,
  onTestAlertSound,
  onReopenGenderGate,
}) => {
  const { profile, updateInstantProfile, logout } = useAuth();
  const { theme, setTheme } = useTheme();

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || '');
  const [gender, setGender] = useState<GenderOption>(profile?.gender || 'prefer_not_to_say');
  const [country, setCountry] = useState(profile?.country || 'India');
  const [stateName, setStateName] = useState(profile?.state || 'Maharashtra');
  const [district, setDistrict] = useState(profile?.district || 'Mumbai Suburban');
  const [city, setCity] = useState(profile?.city || 'Mumbai');
  const [language, setLanguage] = useState(profile?.language || 'Hindi');
  const [bio, setBio] = useState(profile?.bio || '');
  const [age, setAge] = useState(String(profile?.age ?? 24));
  const [education, setEducation] = useState(profile?.education || 'Graduate');
  const [profession, setProfession] = useState(profile?.profession || 'Member');
  const [interestsInput, setInterestsInput] = useState(
    (profile?.interests || ['Music', 'Cricket', 'Travel']).join(', ')
  );
  const [moodStatus, setMoodStatus] = useState(profile?.moodStatus || 'Free to Talk');
  const [voiceIntroUrl, setVoiceIntroUrl] = useState(profile?.voiceIntroUrl || '');
  const [hideLocationDiscovery, setHideLocationDiscovery] = useState(
    Boolean(profile?.hideLocationDiscovery)
  );

  const [permStates, setPermStates] = useState<AllPermissionStates | null>(null);
  const [busyPerm, setBusyPerm] = useState<BrowserPermissionKind | 'all' | null>(null);

  const [recordingIntro, setRecordingIntro] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [uploadingVoice, setUploadingVoice] = useState(false);

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    void getAllPermissionStates().then(setPermStates);
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (recordStreamRef.current) {
        recordStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const districtsForState = useMemo(() => {
    if (country !== 'India') return [];
    return INDIAN_STATES_AND_UTS[stateName] || [];
  }, [country, stateName]);

  if (!profile) return null;

  const callsUsed = profile.callsUsed ?? 0;
  const isPro = profile.planTier === 'pro';

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const url = await uploadDirectMedia(profile.uid, file, file.name);
      setPhotoURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload avatar.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRequestPermission = async (kind: BrowserPermissionKind) => {
    setBusyPerm(kind);
    try {
      const res = await requestSinglePermission(kind);
      if (kind === 'notifications' && res.status === 'granted' && onToggleNotifications) {
        onToggleNotifications(true);
      }
      if (res.detectedRegion && country === 'India') {
        setStateName(res.detectedRegion.state);
        setDistrict(res.detectedRegion.district);
      }
      setPermStates(await getAllPermissionStates());
    } finally {
      setBusyPerm(null);
    }
  };

  const handleAllowAllPermissions = async () => {
    setBusyPerm('all');
    try {
      const res = await requestAllEasyPermissions();
      setPermStates(res.states);
      if (res.states.notifications === 'granted' && onToggleNotifications) {
        onToggleNotifications(true);
      }
      if (res.detectedRegion && country === 'India') {
        setStateName(res.detectedRegion.state);
        setDistrict(res.detectedRegion.district);
      }
    } finally {
      setBusyPerm(null);
    }
  };

  const stopVoiceIntroRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecordingIntro(false);
  };

  const startVoiceIntroRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser.');
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      recordChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recordStreamRef.current = null;
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) return;
        setUploadingVoice(true);
        try {
          const url = await uploadDirectMedia(
            profile.uid,
            blob,
            `voice_intro_${Date.now()}.webm`
          );
          setVoiceIntroUrl(url);
          await updateInstantProfile({ voiceIntroUrl: url });
          setSavedBanner(true);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to upload voice intro.');
        } finally {
          setUploadingVoice(false);
        }
      };

      recorder.start();
      setRecordingIntro(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev >= 9) {
            stopVoiceIntroRecording();
            return 10;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setError('Microphone access is needed to record your 10-second voice intro.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedBanner(false);
    setSaving(true);
    try {
      await updateInstantProfile({
        fullName: fullName.trim() || profile.fullName,
        username: normalizeUsername(username) || profile.username,
        photoURL,
        gender,
        country,
        state: stateName,
        district,
        city,
        language,
        bio,
        age: Math.min(99, Math.max(18, Number.parseInt(age, 10) || 24)),
        education: education.trim() || 'Graduate',
        profession: profession.trim() || 'Member',
        interests: interestsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
        moodStatus,
        voiceIntroUrl,
        hideLocationDiscovery,
      });
      setSavedBanner(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Profile, Permissions &amp; Plan Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Apni permissions aasani se allow karein, 10s Voice Intro record karein aur apni profile manage karein.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <button
            onClick={() => void logout()}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
            New Session
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <Check className="h-4 w-4" />
          Profile and preferences saved.
        </div>
      )}

      {/* Calling Plan Summary */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Calling Plan Status
          </p>
          <p className="font-display text-lg font-bold text-indigo-900 dark:text-indigo-300 tabular-nums">
            {isPro
              ? 'BharatConnect Pro · Unlimited Calls'
              : `${Math.max(0, FREE_CALL_LIMIT - callsUsed)} of ${FREE_CALL_LIMIT} Free Calls Remaining`}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {isPro
              ? 'Unlimited voice & HD video calls active'
              : `Free Tier · ${callsUsed} of ${FREE_CALL_LIMIT} free calls used · Text chat always free`}
          </p>
        </div>

        {!isPro && (
          <button
            type="button"
            onClick={onOpenUpgrade}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
          >
            <Crown className="h-4 w-4" />
            <span>Plans (₹20 / ₹50)</span>
          </button>
        )}
      </motion.section>

      {/* Unified Easy Browser Permissions Center */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span>Easy Browser Permissions</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Ek click mein Notifications, Location (State detect), Mic aur Camera enable karein.
            </p>
          </div>

          <button
            type="button"
            disabled={busyPerm !== null}
            onClick={() => void handleAllowAllPermissions()}
            className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
          >
            {busyPerm === 'all' ? 'Requesting...' : '1-Tap Allow All'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              key: 'notifications' as const,
              title: 'Notifications',
              desc: '1-hr & live alerts',
              Icon: Bell,
            },
            {
              key: 'location' as const,
              title: 'Region Detect',
              desc: 'Auto State/District',
              Icon: MapPin,
            },
            {
              key: 'microphone' as const,
              title: 'Microphone',
              desc: 'Clear HD voice',
              Icon: Mic,
            },
            {
              key: 'camera' as const,
              title: 'Camera',
              desc: 'HD video calls',
              Icon: Camera,
            },
          ].map(({ key, title, desc, Icon }) => {
            const status = permStates?.[key] || 'prompt';
            const granted = status === 'granted';
            const denied = status === 'denied';
            return (
              <div
                key={key}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon
                      className={`h-4 w-4 ${
                        granted ? 'text-emerald-500' : denied ? 'text-red-500' : 'text-[#6C4DFF]'
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{desc}</p>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase ${
                      granted
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : denied
                          ? 'text-red-500'
                          : 'text-amber-600'
                    }`}
                  >
                    {status}
                  </span>
                </div>

                {granted ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                    Allowed
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busyPerm !== null}
                    onClick={() => void handleRequestPermission(key)}
                    className="min-h-[34px] w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {busyPerm === key ? 'Opening...' : denied ? 'Retry Allow' : 'Allow'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </motion.section>

      <form onSubmit={handleSave} className="space-y-6">
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Edit Display Profile, Mood & Voice Intro
          </h2>

          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={fullName || profile.fullName} photoURL={photoURL} size="lg" />
            <div className="space-y-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Camera className="h-4 w-4" />
                {uploadingPhoto ? 'Uploading...' : 'Change Profile Picture'}
              </button>
              <p className="text-xs text-slate-500">Instant access mode · No login required</p>
            </div>
          </div>

          {/* Live Availability Mood + 10-Second Voice Intro Recorder */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-4">
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Live Availability Mood
              </p>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMoodStatus(m)}
                    className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                      moodStatus === m
                        ? 'bg-[#6C4DFF] text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                10-Second Voice Intro Greeting
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {recordingIntro ? (
                  <button
                    type="button"
                    onClick={stopVoiceIntroRecording}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 text-xs font-semibold text-white"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>Stop ({recordSeconds}s / 10s)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={uploadingVoice}
                    onClick={() => void startVoiceIntroRecording()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#3287FF] px-3.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>{uploadingVoice ? 'Saving...' : voiceIntroUrl ? 'Re-record Intro' : 'Record 10s Intro'}</span>
                  </button>
                )}

                {voiceIntroUrl && (
                  <button
                    type="button"
                    onClick={() => setVoiceIntroUrl('')}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-xs text-red-600 dark:text-red-400"
                    title="Remove voice intro"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {voiceIntroUrl && (
                <audio controls src={voiceIntroUrl} className="w-full h-9 mt-1" />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Display Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Handle
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={30}
                value={username}
                onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as GenderOption)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              >
                <option value="prefer_not_to_say">Prefer not to say</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="non_binary">Non-binary</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Country
              </label>
              <select
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  if (e.target.value === 'India') {
                    setStateName('Maharashtra');
                    setDistrict('Mumbai Suburban');
                  }
                }}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              >
                {GLOBAL_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                State / UT
              </label>
              {country === 'India' ? (
                <select
                  value={stateName}
                  onChange={(e) => {
                    const st = e.target.value;
                    setStateName(st);
                    setDistrict((INDIAN_STATES_AND_UTS[st] || [])[0] || st);
                  }}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                >
                  {ALL_INDIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                />
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                District
              </label>
              {districtsForState.length > 0 ? (
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                >
                  {districtsForState.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                />
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Age (18+)
              </label>
              <input
                type="number"
                min={18}
                max={99}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Education
              </label>
              <input
                type="text"
                maxLength={80}
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Profession
              </label>
              <input
                type="text"
                maxLength={80}
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Interests (comma separated)
            </label>
            <input
              type="text"
              value={interestsInput}
              onChange={(e) => setInterestsInput(e.target.value)}
              placeholder="Cricket, Music, Travel, Startups"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              About / Bio
            </label>
            <textarea
              rows={3}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={hideLocationDiscovery}
              onChange={(e) => setHideLocationDiscovery(e.target.checked)}
              className="h-4 w-4 rounded accent-[#6C4DFF]"
            />
            <span>Hide my approximate distance in Nearby People discovery (State only)</span>
          </label>
        </motion.section>

        {/* Theme & Appearance */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
            Appearance
          </h2>
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="h-4 w-4" />
              Light Mode
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="h-4 w-4" />
              Dark Mode
            </button>
          </div>
        </motion.section>

        {/* Live Visitor Alerts & Sound */}
        {onToggleNotifications && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Visitor Alerts, Exit Reminders &amp; Sound
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Naye visitor aane par, message aane par, bahar jaane par aur har 1 ghante baad sound ke saath alert paayein.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onToggleNotifications(!notificationsEnabled)}
                className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  notificationsEnabled
                    ? 'bg-[#6C4DFF] text-white'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {notificationsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                <span>{notificationsEnabled ? 'Live Alerts ON' : 'Live Alerts OFF'}</span>
              </button>

              {onToggleSound && (
                <button
                  type="button"
                  onClick={() => onToggleSound(!soundEnabled)}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-600" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
                  <span>{soundEnabled ? 'Alert Sound ON' : 'Alert Sound Muted'}</span>
                </button>
              )}

              {onTestAlertSound && (
                <button
                  type="button"
                  onClick={onTestAlertSound}
                  className="min-h-[42px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Test Sound &amp; Alert
                </button>
              )}

              {onReopenGenderGate && (
                <button
                  type="button"
                  onClick={onReopenGenderGate}
                  className="min-h-[42px] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                >
                  Boy / Girl Entry Screen
                </button>
              )}
            </div>
          </motion.section>
        )}

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-6 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity"
          >
            {saving ? 'Saving Changes...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Support & Legal */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Support & Privacy
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => onNavigate('home')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Shield className="h-4 w-4" />
            Back to Live Call
          </button>
          <button
            onClick={() => setInfoModal('help')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <HelpCircle className="h-4 w-4" />
            Help & Support
          </button>
          <button
            onClick={() => setInfoModal('terms')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileText className="h-4 w-4" />
            Terms & Conditions
          </button>
          <button
            onClick={() => setInfoModal('privacy')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Shield className="h-4 w-4" />
            Privacy Policy
          </button>
        </div>
        <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          BharatConnect · Connect India. Connect the World. · Founded by Rohit Rana
        </p>
      </motion.section>

      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {infoModal === 'help'
                  ? 'Help & Support'
                  : infoModal === 'terms'
                    ? 'Terms & Conditions'
                    : 'Privacy Policy'}
              </h3>
              <button
                onClick={() => setInfoModal(null)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {infoModal === 'help' && (
                <p>
                  Share your 10-digit BharatConnect Connect Number with anyone to start instant
                  voice, HD video, or real-time chat without creating an account. First 10 calls are
                  free; upgrade anytime using the UPI QR screen.
                </p>
              )}
              {infoModal === 'terms' && (
                <p>
                  BharatConnect requires respectful communication across all Indian states and
                  global communities. First 10 voice or video calls are included free per session;
                  continued calling requires an active Pro plan.
                </p>
              )}
              {infoModal === 'privacy' && (
                <p>
                  Your Connect Number is a virtual BharatConnect calling ID. Exact residential
                  addresses and personal phone numbers are never shared publicly.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
