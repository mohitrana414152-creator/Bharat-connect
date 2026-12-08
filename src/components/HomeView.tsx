import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import {
  ArrowRight,
  Bell,
  BellOff,
  Check,
  Compass,
  Crown,
  Eye,
  Flame,
  Gamepad2,
  Heart,
  History,
  Link2,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Newspaper,
  Phone,
  QrCode,
  Radio,
  Share2,
  Sparkles,
  Trophy,
  User,
  Users,
  Video,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ALL_INDIAN_STATES, INDIAN_STATES_AND_UTS } from '../data/indiaLocations';
import { formatTimeAgo } from '../lib/validation';
import { FREE_CALL_LIMIT } from '../services/connectService';
import type {
  AppView,
  CallType,
  Conversation,
  GenderOption,
  LobbyMessage,
  StateLeaderboardEntry,
  UserProfile,
  VisitorStats,
} from '../types';
import { Avatar } from './Avatar';
import { BharatConnectLogo } from './BharatConnectLogo';
import { PublicLobbyPanel } from './PublicLobbyPanel';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  conversations: Conversation[];
  blockedIds: Set<string>;
  searchingMatchMode: 'audio' | 'video' | 'chat' | null;
  onStartLiveMatch: (
    mode: 'audio' | 'video' | 'chat',
    region?: {
      state?: string;
      district?: string;
      preferredGender?: 'any' | 'male' | 'female';
      myGender?: string;
    }
  ) => void;
  onCancelLiveMatch: () => void;
  onNavigate: (view: AppView) => void;
  onOpenHub?: (
    tab: 'feed' | 'debates' | 'audio_rooms' | 'marriage' | 'communities' | 'games_career'
  ) => void;
  onOpenChat: (user: UserProfile) => void;
  onSelectConversation: (convId: string) => void;
  onStartCall: (user: UserProfile, type: CallType) => void;
  onInspectProfile: (user: UserProfile) => void;
  onOpenUpgrade: () => void;
  onOpenShare?: () => void;
  onQuickConnect?: (
    mode: 'audio' | 'video' | 'chat',
    region?: { state?: string; preferredGender?: 'any' | 'male' | 'female' }
  ) => void;
  lobbyMessages?: LobbyMessage[];
  onLobbyMessagePosted?: (msg: LobbyMessage) => void;
  visitorStats?: VisitorStats;
  leaderboard?: StateLeaderboardEntry[];
  unreadNotifCount?: number;
  notificationsEnabled?: boolean;
  onToggleNotifications?: (enabled: boolean) => void;
}

const QUICK_MOODS = ['Free to Talk', 'Chai & Chat', 'Music & Fun', 'Study Circle'];

const QUICK_CIRCLES: { label: string; state: string; district: string }[] = [
  { label: 'All India', state: 'All', district: 'All' },
  { label: 'Delhi NCR', state: 'Delhi', district: 'New Delhi' },
  { label: 'UP · Lucknow', state: 'Uttar Pradesh', district: 'Lucknow' },
  { label: 'Bihar · Patna', state: 'Bihar', district: 'Patna' },
  { label: 'Rajasthan · Jaipur', state: 'Rajasthan', district: 'Jaipur' },
  { label: 'Maharashtra · Mumbai', state: 'Maharashtra', district: 'Mumbai City' },
];

export const HomeView: React.FC<HomeViewProps> = ({
  currentUser,
  users,
  conversations,
  blockedIds,
  searchingMatchMode,
  onStartLiveMatch,
  onCancelLiveMatch,
  onNavigate,
  onOpenHub,
  onOpenChat,
  onSelectConversation,
  onStartCall,
  onInspectProfile,
  onOpenShare,
  onQuickConnect,
  lobbyMessages = [],
  onLobbyMessagePosted,
  visitorStats,
  leaderboard = [],
  unreadNotifCount = 0,
  notificationsEnabled = true,
  onToggleNotifications,
}) => {
  const { updateInstantProfile } = useAuth();
  const [selectedState, setSelectedState] = useState('All');
  const [selectedDistrict, setSelectedDistrict] = useState('All');
  const [preferredGender, setPreferredGender] = useState<'any' | 'male' | 'female'>('any');
  const [myGender, setMyGender] = useState<'male' | 'female'>(
    currentUser.gender === 'female' ? 'female' : 'male'
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPromoLink, setCopiedPromoLink] = useState(false);

  const heroStageRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroStageRef,
    offset: ['start end', 'end start'],
  });
  const heroBgY = useTransform(heroScrollProgress, [0, 1], [-16, 22]);
  const heroOverlayY = useTransform(heroScrollProgress, [0, 1], [6, -10]);

  const districtsForSelectedState = useMemo(() => {
    if (selectedState === 'All') return [];
    return INDIAN_STATES_AND_UTS[selectedState] || [];
  }, [selectedState]);

  const callsUsed = currentUser.callsUsed ?? 0;
  const isPro = currentUser.planTier === 'pro';
  const callsLeft = Math.max(0, FREE_CALL_LIMIT - callsUsed);
  const progressPct = Math.min(100, Math.round((callsUsed / FREE_CALL_LIMIT) * 100));

  const onlineUsers = useMemo(() => {
    return users
      .filter((u) => {
        if (
          u.uid === currentUser.uid ||
          u.accountStatus !== 'active' ||
          blockedIds.has(u.uid) ||
          !u.isOnline
        ) {
          return false;
        }
        if (selectedState !== 'All' && u.state !== selectedState) return false;
        if (selectedDistrict !== 'All' && u.district !== selectedDistrict) return false;
        if (preferredGender !== 'any' && u.gender !== preferredGender) return false;
        return true;
      })
      .slice(0, 10);
  }, [users, currentUser.uid, blockedIds, selectedState, selectedDistrict, preferredGender]);

  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const handleSelectMyGender = (g: 'male' | 'female') => {
    setMyGender(g);
    void updateInstantProfile({ gender: g as GenderOption }).catch(() => {});
  };

  const handleCopyInviteLink = async () => {
    const url = `${window.location.origin}/?ref=${encodeURIComponent(currentUser.uid)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Ignore
    }
  };

  const handleCopyPromoQuickLink = async () => {
    const url = `${window.location.origin}/?ref=${encodeURIComponent(currentUser.uid)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPromoLink(true);
      window.setTimeout(() => setCopiedPromoLink(false), 2200);
    } catch {
      // Ignore
    }
  };

  const triggerMatch = (mode: 'audio' | 'video' | 'chat') => {
    onStartLiveMatch(mode, {
      state: selectedState !== 'All' ? selectedState : undefined,
      district: selectedDistrict !== 'All' ? selectedDistrict : undefined,
      preferredGender,
      myGender,
    });
  };

  const preferenceLabel =
    preferredGender === 'female'
      ? 'Girls (Ladki)'
      : preferredGender === 'male'
        ? 'Boys (Ladka)'
        : 'Anyone (Boy / Girl)';

  const quickActions = [
    {
      label: 'Nearby People',
      icon: Compass,
      tileBg: 'bg-blue-50 dark:bg-blue-950/50 text-[#3287FF]',
      action: () => onNavigate('discover'),
    },
    {
      label: 'Live Chat',
      icon: MessageSquare,
      tileBg: 'bg-indigo-50 dark:bg-indigo-950/50 text-[#6C4DFF]',
      action: () => onNavigate('chat'),
    },
    {
      label: 'Video Call',
      icon: Video,
      tileBg: 'bg-pink-50 dark:bg-pink-950/50 text-[#F45B9A]',
      action: () => triggerMatch('video'),
    },
    {
      label: 'Marriage 18+',
      icon: Heart,
      tileBg: 'bg-pink-50 dark:bg-pink-950/50 text-[#F45B9A]',
      action: () => (onOpenHub ? onOpenHub('marriage') : onNavigate('hub')),
    },
    {
      label: 'Debate Arena',
      icon: Trophy,
      tileBg: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400',
      action: () => (onOpenHub ? onOpenHub('debates') : onNavigate('hub')),
    },
    {
      label: 'Audio Rooms',
      icon: Radio,
      tileBg: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400',
      action: () => (onOpenHub ? onOpenHub('audio_rooms') : onNavigate('hub')),
    },
    {
      label: 'Social Feed',
      icon: Newspaper,
      tileBg: 'bg-blue-50 dark:bg-blue-950/50 text-[#3287FF]',
      action: () => (onOpenHub ? onOpenHub('feed') : onNavigate('hub')),
    },
    {
      label: 'Games & Jobs',
      icon: Gamepad2,
      tileBg: 'bg-indigo-50 dark:bg-indigo-950/50 text-[#6C4DFF]',
      action: () => (onOpenHub ? onOpenHub('games_career') : onNavigate('hub')),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Kinetic Welcome & Quick Action Strip */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <BharatConnectLogo size={42} animated className="shrink-0" />
            <div>
              <p className="text-xs font-semibold text-[#6C4DFF] dark:text-indigo-300">
                Connect India. Connect the World.
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#10152F] dark:text-white [text-wrap:balance]">
                BharatConnect mein Swagat Hai
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onQuickConnect && (
              <>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() =>
                    onQuickConnect('audio', {
                      state: selectedState !== 'All' ? selectedState : undefined,
                      preferredGender,
                    })
                  }
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 whitespace-nowrap"
                >
                  <Phone className="h-4 w-4 shrink-0" />
                  <span>1-Tap Voice Match</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() =>
                    onQuickConnect('chat', {
                      state: selectedState !== 'All' ? selectedState : undefined,
                      preferredGender,
                    })
                  }
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#F45B9A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95 whitespace-nowrap"
                >
                  <Zap className="h-4 w-4 shrink-0" />
                  <span>Quick Chat</span>
                </motion.button>
              </>
            )}

            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `Namaste! Main abhi BharatConnect par live hoon — seedhe voice call, video call aur live chat ke liye join karein: ${
                  typeof window !== 'undefined'
                    ? `${window.location.origin}/?ref=${encodeURIComponent(currentUser.uid)}`
                    : '/'
                }`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>WhatsApp Invite</span>
            </a>

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onNavigate('assistant')}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>AI Smart Finder</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </motion.button>
          </div>
        </div>

        {/* Live Visitor Counter & Notification Status Bar */}
        {visitorStats && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950/80 px-4 py-3">
              <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-xs">
                <div className="inline-flex items-center gap-1.5 font-semibold text-[#10152F] dark:text-white tabular-nums">
                  <Eye className="h-4 w-4 text-[#6C4DFF]" />
                  <span>Kul Visits:</span>
                  <span className="font-mono text-sm font-bold text-[#6C4DFF] dark:text-indigo-300">
                    {visitorStats.totalVisits}
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>{visitorStats.activeVisitors} Abhi Live</span>
                </div>

                <div className="text-slate-600 dark:text-slate-400 font-medium tabular-nums">
                  <span className="text-[#3287FF] font-semibold">{visitorStats.onlineBoys} Boys</span>
                  {' · '}
                  <span className="text-[#F45B9A] font-semibold">{visitorStats.onlineGirls} Girls</span>
                  {' online'}
                </div>

                <div className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  <Flame className="h-3.5 w-3.5" />
                  <span>{currentUser.dailyStreak ?? 1} Din Streak</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onToggleNotifications && (
                  <button
                    type="button"
                    onClick={() => onToggleNotifications(!notificationsEnabled)}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      notificationsEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {notificationsEnabled ? (
                      <Bell className="h-3.5 w-3.5" />
                    ) : (
                      <BellOff className="h-3.5 w-3.5" />
                    )}
                    <span>{notificationsEnabled ? 'Alerts ON' : 'Alerts OFF'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('notifications')}
                  className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border border-[#6C4DFF]/30 bg-white dark:bg-[#10152F] px-3 py-1 text-xs font-semibold text-[#6C4DFF] dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>Alerts</span>
                  {unreadNotifCount > 0 && (
                    <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F45B9A] px-1 text-[10px] font-mono font-bold text-white tabular-nums">
                      {unreadNotifCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Inline Live Availability Mood Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400 font-medium mr-1">
                  Aapka Mood:
                </span>
                {QUICK_MOODS.map((mood) => {
                  const active = (currentUser.moodStatus || 'Free to Talk') === mood;
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => void updateInstantProfile({ moodStatus: mood }).catch(() => {})}
                      className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#6C4DFF] text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {mood}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Compact Front-Row Promote & Earn Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-300/70 dark:border-amber-500/35 bg-gradient-to-r from-amber-50 via-pink-50/70 to-indigo-50 dark:from-amber-950/35 dark:via-pink-950/25 dark:to-indigo-950/35 px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => onNavigate('promote')}
            className="flex items-center gap-2.5 text-left min-w-0 flex-1 group"
          >
            <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-amber-500 to-[#F45B9A] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Megaphone className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#10152F] dark:text-white flex items-center gap-1.5 flex-wrap">
                <span>Promote &amp; Earn ₹50–₹500</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-emerald-600 text-white">
                  Live
                </span>
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                Story, Reel ya WhatsApp Status daalein aur direct UPI cash reward payein
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyPromoQuickLink()}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#10152F] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#6C4DFF] transition-colors whitespace-nowrap"
            >
              {copiedPromoLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Link Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-[#6C4DFF]" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('promote')}
              className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#F45B9A] px-3 py-1 text-[11px] font-semibold text-white shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <span>Promote Karein</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {quickActions.map((card, index) => {
            const Icon = card.icon;
            return (
              <motion.button
                key={card.label}
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: Math.min(index * 0.035, 0.25),
                  ease: [0.16, 1, 0.3, 1],
                }}
                whileHover={{ y: -3, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={card.action}
                className="min-h-[86px] flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950/75 p-2.5 text-center hover:border-[#6C4DFF]/70 transition-colors"
              >
                <span
                  className={`h-9 w-9 rounded-xl flex items-center justify-center ${card.tileBg}`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="text-[11px] font-semibold text-[#10152F] dark:text-slate-200 whitespace-nowrap">
                  {card.label}
                </span>
              </motion.button>
            );
          })}
        </div>
      </motion.section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Kinetic Video-Style Stage + Boy/Girl & India Live Match */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] overflow-hidden"
        >
          {/* Animated Scroll-Parallax Motion Stage Header */}
          <div ref={heroStageRef} className="relative h-48 sm:h-56 overflow-hidden bg-[#10152F]">
            {/* Background scenic layer with smooth Ken Burns + scroll-driven vertical parallax */}
            <motion.img
              style={{ y: heroBgY }}
              initial={{ scale: 1.12, x: -6 }}
              animate={{ scale: [1.12, 1.05, 1.1], x: [-6, 6, -6] }}
              transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
              src="/src/assets/images/connect_banner_india_1795959721908.jpg"
              alt="BharatConnect live voice and video across India"
              referrerPolicy="no-referrer"
              className="h-[115%] -top-[7%] relative w-full object-cover opacity-55 will-change-transform"
            />

            {/* Fluid GPU Aurora Light Sweeps */}
            <motion.div
              aria-hidden="true"
              animate={{ x: ['-12%', '12%', '-12%'], y: ['-8%', '8%', '-8%'] }}
              transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -top-16 -left-16 h-60 w-60 rounded-full bg-[#6C4DFF]/45 blur-3xl"
            />
            <motion.div
              aria-hidden="true"
              animate={{ x: ['10%', '-10%', '10%'], y: ['8%', '-8%', '8%'] }}
              transition={{ duration: 13, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -bottom-16 -right-12 h-60 w-60 rounded-full bg-[#3287FF]/40 blur-3xl"
            />

            {/* Animated Signal Arcs Overlay */}
            <svg
              aria-hidden="true"
              viewBox="0 0 600 220"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
              fill="none"
            >
              <motion.path
                d="M40 180 Q 190 40 340 130 T 570 65"
                stroke="#3287FF"
                strokeWidth="2"
                strokeDasharray="8 8"
                animate={{ strokeDashoffset: [0, -64] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
              />
              <motion.path
                d="M20 90 Q 220 200 410 70 T 580 155"
                stroke="#F45B9A"
                strokeWidth="1.6"
                strokeDasharray="6 10"
                animate={{ strokeDashoffset: [0, 64] }}
                transition={{ duration: 5.5, repeat: Infinity, ease: 'linear' }}
              />
            </svg>

            <div className="absolute inset-0 bg-gradient-to-t from-[#10152F] via-[#10152F]/55 to-transparent" />

            <motion.div
              style={{ y: heroOverlayY }}
              className="absolute inset-0 flex flex-col justify-between p-5 sm:p-6 text-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 rounded-xl bg-white/15 backdrop-blur-md px-3 py-1.5 text-xs font-medium text-white">
                  <MapPin className="h-3.5 w-3.5 text-[#3287FF] shrink-0" />
                  <span>@{currentUser.username}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentUser.state}</span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <PWAInstallButton compact />
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      if (onOpenShare) {
                        onOpenShare();
                      } else {
                        void handleCopyInviteLink();
                      }
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition-opacity"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        <span>Link Copied</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Share App Link</span>
                      </>
                    )}
                  </motion.button>
                </div>
              </div>

              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold [text-wrap:balance]">
                  Abhi Live Match &amp; Call Karein
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-indigo-100 max-w-xl">
                  Boy ya Girl chunein, koi bhi Indian State ya District select karein aur 1 tap mein Voice, HD Video ya Live Chat shuru karein.
                </p>
              </div>
            </motion.div>
          </div>

          {/* Animated Radar + Boy/Girl Selector + State/District Controls */}
          <div className="p-5 sm:p-6 space-y-5">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-5 sm:p-6 text-center relative overflow-hidden">
              {/* Animated Orbital & Pulse Rings */}
              <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
                <motion.span
                  aria-hidden="true"
                  animate={{
                    scale: searchingMatchMode ? [1, 1.9] : [1, 1.48],
                    opacity: searchingMatchMode ? [0.75, 0] : [0.35, 0],
                  }}
                  transition={{
                    duration: searchingMatchMode ? 1.3 : 2.6,
                    repeat: Infinity,
                    ease: 'easeOut',
                  }}
                  className="absolute inset-0 rounded-full border-2 border-[#6C4DFF]"
                />
                <motion.span
                  aria-hidden="true"
                  animate={{
                    scale: searchingMatchMode ? [1, 1.6] : [1, 1.3],
                    opacity: searchingMatchMode ? [0.6, 0] : [0.28, 0],
                  }}
                  transition={{
                    duration: searchingMatchMode ? 1.3 : 2.6,
                    delay: 0.45,
                    repeat: Infinity,
                    ease: 'easeOut',
                  }}
                  className="absolute inset-2 rounded-full border-2 border-[#F45B9A]"
                />
                <motion.span
                  aria-hidden="true"
                  animate={{ rotate: 360 }}
                  transition={{ duration: searchingMatchMode ? 3.5 : 10, repeat: Infinity, ease: 'linear' }}
                  className="absolute inset-1 rounded-full border border-dashed border-[#3287FF]/55"
                />

                <motion.div
                  animate={
                    searchingMatchMode
                      ? { scale: [1, 1.08, 1], rotate: [0, 5, -5, 0] }
                      : { scale: [1, 1.04, 1] }
                  }
                  transition={{ duration: searchingMatchMode ? 1.0 : 2.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-10 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#10152F] via-[#6C4DFF] to-[#3287FF] text-white shadow-lg"
                >
                  {searchingMatchMode ? (
                    <Radio className="h-9 w-9 text-white" />
                  ) : (
                    <Video className="h-9 w-9 text-white" />
                  )}
                </motion.div>
              </div>

              {/* Animated Equalizer Bars */}
              <div className="mt-3 flex items-center justify-center gap-1.5 h-5" aria-hidden="true">
                {[0.45, 0.92, 0.42, 1, 0.68, 0.88, 0.45].map((h, i) => (
                  <motion.span
                    key={i}
                    animate={{
                      scaleY: searchingMatchMode ? [0.25, h, 0.25] : [0.25, h * 0.65, 0.25],
                    }}
                    transition={{
                      duration: searchingMatchMode ? 0.65 : 1.35,
                      repeat: Infinity,
                      delay: i * 0.08,
                      ease: 'easeInOut',
                    }}
                    className="w-1 h-4 rounded-full bg-gradient-to-t from-[#6C4DFF] to-[#F45B9A] origin-center"
                  />
                ))}
              </div>

              <AnimatePresence mode="wait">
                {searchingMatchMode ? (
                  <motion.div
                    key="searching"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="mt-3 space-y-3"
                  >
                    <h3 className="font-display text-lg font-bold text-[#10152F] dark:text-white">
                      Finding {preferenceLabel} for{' '}
                      {searchingMatchMode === 'video'
                        ? 'HD Video'
                        : searchingMatchMode === 'audio'
                          ? 'Voice Call'
                          : 'Live Chat'}
                      {selectedState !== 'All'
                        ? ` in ${selectedDistrict !== 'All' ? `${selectedDistrict}, ` : ''}${selectedState}`
                        : ' across India'}
                      ...
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                      Waiting for a matching online user. Share your app link or keep searching to connect immediately.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenShare) {
                            onOpenShare();
                          } else {
                            void handleCopyInviteLink();
                          }
                        }}
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#6C4DFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5938EE] transition-colors"
                      >
                        <Link2 className="h-4 w-4 shrink-0" />
                        <span>Share App Link</span>
                      </button>
                      <button
                        type="button"
                        onClick={onCancelLiveMatch}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <X className="h-4 w-4 shrink-0" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="mt-3 space-y-4"
                  >
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#10152F] dark:text-white">
                        Boy / Girl aur Apna State Chunein
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Aapka Circle: <strong>{currentUser.district}, {currentUser.state}</strong>
                        {' · '}
                        <button
                          type="button"
                          onClick={() => onNavigate('settings')}
                          className="text-[#6C4DFF] dark:text-indigo-300 underline font-semibold"
                        >
                          Profile Edit Karein
                        </button>
                      </p>
                    </div>

                    {/* Self Gender & Call Target Preference */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-3 space-y-2">
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          Aap Kaun Hain (I am)
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => handleSelectMyGender('male')}
                            className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              myGender === 'male'
                                ? 'bg-[#3287FF] text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <User className="h-3.5 w-3.5 shrink-0" />
                            <span>Boy (Ladka)</span>
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => handleSelectMyGender('female')}
                            className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              myGender === 'female'
                                ? 'bg-[#F45B9A] text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <User className="h-3.5 w-3.5 shrink-0" />
                            <span>Girl (Ladki)</span>
                          </motion.button>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-3 space-y-2">
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          Kisse Call Karni Hai (Match With)
                        </p>
                        <div className="grid grid-cols-3 gap-1">
                          {[
                            { id: 'any' as const, label: 'All' },
                            { id: 'male' as const, label: 'Boy' },
                            { id: 'female' as const, label: 'Girl' },
                          ].map((opt) => (
                            <motion.button
                              key={opt.id}
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              onClick={() => setPreferredGender(opt.id)}
                              className={`min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors ${
                                preferredGender === opt.id
                                  ? opt.id === 'female'
                                    ? 'bg-[#F45B9A] text-white'
                                    : opt.id === 'male'
                                      ? 'bg-[#3287FF] text-white'
                                      : 'bg-[#6C4DFF] text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {opt.id === 'any' && <Users className="h-3 w-3 shrink-0" />}
                              <span>{opt.label}</span>
                            </motion.button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Quick State/District Circles */}
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {QUICK_CIRCLES.map((circle) => {
                        const active =
                          selectedState === circle.state && selectedDistrict === circle.district;
                        return (
                          <button
                            key={circle.label}
                            type="button"
                            onClick={() => {
                              setSelectedState(circle.state);
                              setSelectedDistrict(circle.district);
                            }}
                            className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#6C4DFF] text-white'
                                : 'bg-white dark:bg-[#10152F] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {circle.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Full All-India State & District Selectors */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                      <select
                        value={selectedState}
                        onChange={(e) => {
                          setSelectedState(e.target.value);
                          setSelectedDistrict('All');
                        }}
                        aria-label="Select Indian State or UT"
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10152F] px-3 text-xs sm:text-sm text-[#10152F] dark:text-white"
                      >
                        <option value="All">All India (28 States & 8 UTs)</option>
                        {ALL_INDIAN_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>

                      <select
                        value={selectedDistrict}
                        disabled={selectedState === 'All'}
                        onChange={(e) => setSelectedDistrict(e.target.value)}
                        aria-label="Select District"
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10152F] px-3 text-xs sm:text-sm text-[#10152F] dark:text-white disabled:opacity-50"
                      >
                        <option value="All">
                          {selectedState === 'All'
                            ? 'All Districts'
                            : `All Districts in ${selectedState}`}
                        </option>
                        {districtsForSelectedState.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Primary Match CTA Buttons */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <motion.button
                        type="button"
                        whileHover={{ y: -2, scale: 1.01 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => triggerMatch('video')}
                        className="min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#F45B9A] px-4 py-3 text-sm font-semibold text-white hover:opacity-95 transition-opacity shadow-sm"
                      >
                        <Video className="h-4 w-4 shrink-0" />
                        <span>Video Call</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileHover={{ y: -2, scale: 1.01 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => triggerMatch('audio')}
                        className="min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors shadow-sm"
                      >
                        <Phone className="h-4 w-4 shrink-0" />
                        <span>Voice Call</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileHover={{ y: -2, scale: 1.01 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => triggerMatch('chat')}
                        className="min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#3287FF] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1E75F0] transition-colors shadow-sm"
                      >
                        <MessageSquare className="h-4 w-4 shrink-0" />
                        <span>Live Chat</span>
                      </motion.button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.section>

        {/* RIGHT COLUMN: Payment QR Plan Card + Online People + Recent Chats */}
        <div className="lg:col-span-5 space-y-5">
          {/* Free Call Limit + Direct Payment QR Preview */}
          <motion.section
            initial={{ opacity: 0, y: 22, scale: 0.985 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Calling Quota &amp; Pro Plan
                </p>
                <h2 className="font-display text-lg font-bold text-[#10152F] dark:text-white tabular-nums">
                  {isPro ? 'Pro Unlimited Active Hai' : `${callsLeft} of ${FREE_CALL_LIMIT} Free Calls Baki Hain`}
                </h2>
              </div>
              <span
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isPro
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600'
                    : 'bg-indigo-50 dark:bg-indigo-950/50 text-[#6C4DFF]'
                }`}
              >
                <Crown className="h-5 w-5" />
              </span>
            </div>

            {!isPro && (
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  className={`h-full rounded-full ${
                    callsLeft === 0
                      ? 'bg-red-600'
                      : callsLeft <= 3
                        ? 'bg-[#F45B9A]'
                        : 'bg-gradient-to-r from-[#6C4DFF] to-[#3287FF]'
                  }`}
                />
              </div>
            )}

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-3.5">
              <div className="relative p-1.5 rounded-xl bg-white border border-slate-200 shrink-0 overflow-hidden">
                <img
                  src="/assets/payment_qr.png"
                  alt="UPI payment QR"
                  referrerPolicy="no-referrer"
                  className="h-20 w-20 object-contain select-none"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs font-semibold text-[#10152F] dark:text-white">
                  {isPro ? 'Unlimited Calling Chalu Hai' : 'Sirf ₹20 (7 Din) aur ₹50 (30 Din)'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Direct PhonePe, GPay, Paytm ya QR se turant unlock karein.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('upgrade')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#6C4DFF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5938EE] transition-colors"
                >
                  <QrCode className="h-3.5 w-3.5 shrink-0" />
                  <span>{isPro ? 'Plan Details Dekhein' : 'Pay & Upgrade (₹20 / ₹50)'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="min-h-[46px] flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 px-3.5 py-2 text-xs font-semibold text-[#10152F] dark:text-slate-200 hover:border-[#3287FF] transition-colors"
              >
                <MapPin className="h-4 w-4 text-[#3287FF] shrink-0" />
                <span>States & Districts</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calls')}
                className="min-h-[46px] flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 px-3.5 py-2 text-xs font-semibold text-[#10152F] dark:text-slate-200 hover:border-[#6C4DFF] transition-colors"
              >
                <History className="h-4 w-4 text-[#6C4DFF] shrink-0" />
                <span>Recent Calls</span>
              </button>
            </div>
          </motion.section>

          {/* Live Online Users */}
          <motion.section
            initial={{ opacity: 0, y: 22, scale: 0.985 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.45, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#10152F] dark:text-white truncate">
                {selectedState === 'All'
                  ? `Online (${preferenceLabel}) · ${onlineUsers.length}`
                  : `Online in ${selectedDistrict !== 'All' ? selectedDistrict : selectedState} (${onlineUsers.length})`}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="text-xs font-semibold text-[#6C4DFF] dark:text-indigo-300 hover:underline whitespace-nowrap shrink-0"
              >
                All States
              </button>
            </div>

            {onlineUsers.length === 0 ? (
              <div className="rounded-2xl bg-[#F5F7FC] dark:bg-slate-950 p-4 text-center space-y-2">
                <Sparkles className="mx-auto h-5 w-5 text-[#6C4DFF]" />
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Tap <strong>Video Call</strong>, <strong>Voice Call</strong>, or{' '}
                  <strong>Share App Link</strong> on the left to match and talk immediately.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {onlineUsers.slice(0, 5).map((user, idx) => (
                  <motion.div
                    key={user.uid}
                    initial={{ opacity: 0, x: -10 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{ delay: idx * 0.05, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onInspectProfile(user)}
                      className="flex items-center gap-3 min-w-0 text-left flex-1"
                    >
                      <Avatar
                        name={user.fullName}
                        photoURL={user.photoURL}
                        size="sm"
                        isOnline
                        showOnline
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#10152F] dark:text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{user.fullName}</span>
                          {user.voiceIntroUrl && (
                            <Volume2
                              aria-label="Has 10s voice intro"
                              className="h-3.5 w-3.5 text-[#6C4DFF] shrink-0"
                            />
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {user.gender === 'female' ? 'Girl' : user.gender === 'male' ? 'Boy' : 'Member'}
                          {' · '}
                          {user.city}, {user.state}
                          {user.moodStatus ? ` · ${user.moodStatus}` : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenChat(user)}
                        aria-label={`Chat with ${user.fullName}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartCall(user, 'audio')}
                        aria-label={`Voice call ${user.fullName}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartCall(user, 'video')}
                        aria-label={`Video call ${user.fullName}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#6C4DFF] text-white hover:bg-[#5938EE]"
                      >
                        <Video className="h-4 w-4" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </motion.section>

          {/* Recent Chats Quick Strip */}
          {conversations.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#10152F] dark:text-white">
                  Recent Chats
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('chat')}
                  className="text-xs font-semibold text-[#6C4DFF] dark:text-indigo-300 hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {conversations.slice(0, 3).map((conv) => {
                  const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
                  const peer = userMap.get(peerId);
                  const name =
                    peer?.fullName || conv.participantMeta?.[peerId]?.fullName || 'Member';
                  const photo = peer?.photoURL || conv.participantMeta?.[peerId]?.photoURL;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onNavigate('chat');
                      }}
                      className="w-full flex items-center justify-between gap-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-xl px-2 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={name} photoURL={photo} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#10152F] dark:text-white truncate">
                            {name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {conv.lastMessageText || 'Start chatting'}
                          </p>
                        </div>
                      </div>
                      {conv.lastMessageAt && (
                        <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {formatTimeAgo(conv.lastMessageAt.toDate())}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.section>
          )}
          {/* Top Active Indian States Leaderboard (real server activity) */}
          {leaderboard.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#10152F] dark:text-white flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-500" />
                  <span>Top Active States Live</span>
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Click karke match karein
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {leaderboard.slice(0, 5).map((item, idx) => (
                  <button
                    key={item.state}
                    type="button"
                    onClick={() => {
                      setSelectedState(item.state);
                      setSelectedDistrict('All');
                    }}
                    className="w-full flex items-center justify-between gap-3 py-2.5 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 text-xs font-mono font-bold text-[#6C4DFF] dark:text-indigo-300 tabular-nums">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#10152F] dark:text-white truncate">
                          {item.state}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          Top District: {item.topDistrict}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 text-[11px] font-mono tabular-nums">
                      <p className="font-bold text-emerald-600 dark:text-emerald-400">
                        {item.onlineCount} Online
                      </p>
                      <p className="text-slate-500">
                        {item.callsCount} calls · {item.visitsCount} visits
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </motion.section>
          )}
        </div>
      </div>

      {/* Live All-India Public Welcome Lobby (Zero Empty State) */}
      {onLobbyMessagePosted && (
        <PublicLobbyPanel
          currentUser={currentUser}
          messages={lobbyMessages}
          users={users}
          activeVisitorsCount={visitorStats?.activeVisitors ?? Math.max(1, onlineUsers.length)}
          onMessagePosted={onLobbyMessagePosted}
          onOpenChat={onOpenChat}
          onStartCall={onStartCall}
        />
      )}

      {/* Scroll-Triggered All-India Super App Highlights */}
      <motion.section
        initial={{ opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#6C4DFF] dark:text-indigo-300">
              BharatConnect Super App Dekhein
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#10152F] dark:text-white">
              Har State, District aur Bhasha se Seedhe Connect Karein
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Founded by Rohit Rana
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              title: '28 States & 8 UTs Map',
              desc: 'Browse online people nearby by radius (1 KM–250 KM) or exact district.',
              accent: 'from-[#6C4DFF] to-[#3287FF]',
              icon: Compass,
              onClick: () => onNavigate('discover'),
            },
            {
              title: '5-Min Debate & Audio Rooms',
              desc: 'Join live voice stages, raise hand to speak, and vote in timed debates.',
              accent: 'from-[#3287FF] to-emerald-500',
              icon: Radio,
              onClick: () => (onOpenHub ? onOpenHub('debates') : onNavigate('hub')),
            },
            {
              title: 'Marriage Connect (18+)',
              desc: 'Verified matrimonial discovery with mutual 5-minute introductory video meets.',
              accent: 'from-[#F45B9A] to-[#6C4DFF]',
              icon: Heart,
              onClick: () => (onOpenHub ? onOpenHub('marriage') : onNavigate('hub')),
            },
            {
              title: 'AI Smart Finder & Translate',
              desc: 'Find people in Hindi/English and translate across 15+ Indian languages.',
              accent: 'from-[#10152F] to-[#6C4DFF]',
              icon: Sparkles,
              onClick: () => onNavigate('assistant'),
            },
          ].map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.button
                key={item.title}
                type="button"
                initial={{ opacity: 0, y: 20, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{
                  duration: 0.4,
                  delay: idx * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
                whileHover={{ y: -4, scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={item.onClick}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-4 text-left space-y-2.5 hover:border-[#6C4DFF]/60 hover:shadow-md transition-all"
              >
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${item.accent} text-white shadow-sm`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="space-y-1">
                  <p className="font-display text-sm font-bold text-[#10152F] dark:text-white flex items-center justify-between gap-2">
                    <span>{item.title}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-[#6C4DFF] group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </motion.section>
    </div>
  );
};
