import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring } from 'motion/react';
import {
  Bell,
  Crown,
  Eye,
  History,
  LayoutGrid,
  Loader2,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  Phone,
  Settings,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { Avatar } from './components/Avatar';
import { BharatConnectLogo } from './components/BharatConnectLogo';
import { CallOverlay } from './components/CallOverlay';
import { EntryGenderGate } from './components/EntryGenderGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { useWebRTCCall } from './hooks/useWebRTCCall';
import {
  confirmVisitorEntry,
  ensureDirectConversation,
  fetchAllUsers,
  fetchHubState,
  fetchLobbyMessages,
  fetchStateLeaderboard,
  fetchUserCalls,
  fetchUserConversations,
  fetchVisitorStats,
  FREE_CALL_LIMIT,
  hydrateCall,
  hydrateConversation,
  hydrateMessage,
  hydrateUser,
  joinLiveMatch,
  leaveLiveMatch,
  lookupUserByNumberOrHandle,
  quickConnectMatch,
} from './services/connectService';
import type {
  AppView,
  BlockedUser,
  CallSession,
  CallType,
  ChatMessage,
  Conversation,
  HubStateSnapshot,
  HubSubTab,
  LiveVisitorNotification,
  LobbyMessage,
  StateLeaderboardEntry,
  UserProfile,
  VisitorStats,
} from './types';
import {
  bindGlobalAudioUnlock,
  playNotificationChime,
  showSystemNotification,
  unlockAlertAudio,
  type ChimeKind,
} from './utils/notifySound';

const DiscoverView = lazy(() =>
  import('./components/DiscoverView').then((m) => ({ default: m.DiscoverView }))
);
const SuperHubView = lazy(() =>
  import('./components/SuperHubView').then((m) => ({ default: m.SuperHubView }))
);
const AIAssistantView = lazy(() =>
  import('./components/AIAssistantView').then((m) => ({ default: m.AIAssistantView }))
);
const CallsView = lazy(() =>
  import('./components/CallsView').then((m) => ({ default: m.CallsView }))
);
const ChatView = lazy(() =>
  import('./components/ChatView').then((m) => ({ default: m.ChatView }))
);
const NotificationsView = lazy(() =>
  import('./components/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const PromoteEarnView = lazy(() =>
  import('./components/PromoteEarnView').then((m) => ({ default: m.PromoteEarnView }))
);
const ProfileModal = lazy(() =>
  import('./components/ProfileModal').then((m) => ({ default: m.ProfileModal }))
);
const ReportModal = lazy(() =>
  import('./components/ReportModal').then((m) => ({ default: m.ReportModal }))
);
const AppShareModal = lazy(() =>
  import('./components/AppShareModal').then((m) => ({ default: m.AppShareModal }))
);
const UpgradePlanModal = lazy(() =>
  import('./components/UpgradePlanModal').then((m) => ({ default: m.UpgradePlanModal }))
);
const PaymentPlanContent = lazy(() =>
  import('./components/UpgradePlanModal').then((m) => ({ default: m.PaymentPlanContent }))
);

const TabFallback = (
  <div className="mx-auto max-w-4xl min-h-[240px] flex items-center justify-center rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-8">
    <Loader2 className="h-6 w-6 animate-spin text-[#6C4DFF]" />
  </div>
);

function readStoredList<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeStoredList<T>(key: string, items: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

const DirectWorkspace: React.FC = () => {
  const { profile, refreshSessionUser } = useAuth();
  const [view, setView] = useState<AppView>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const smoothScrollProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [calls, setCalls] = useState<CallSession[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [connectedIdsList, setConnectedIdsList] = useState<string[]>([]);
  const [followingIdsList, setFollowingIdsList] = useState<string[]>([]);

  const [searchingMatchMode, setSearchingMatchMode] = useState<'audio' | 'video' | 'chat' | null>(
    null
  );
  const [hubTab, setHubTab] = useState<HubSubTab>('feed');
  const [hubState, setHubState] = useState<HubStateSnapshot>({
    posts: [],
    debates: [],
    audioRooms: [],
    communities: [],
    listings: [],
    marriageInterests: [],
  });
  const [discoverPreset, setDiscoverPreset] = useState<{
    state?: string;
    language?: string;
    preferredGender?: 'any' | 'male' | 'female';
    searchTerm?: string;
  } | null>(null);

  const [liveMessageTick, setLiveMessageTick] = useState<{
    conversationId: string;
    message: ChatMessage;
  } | null>(null);
  const [liveTypingEvent, setLiveTypingEvent] = useState<{
    conversationId: string;
    uid: string;
    isTyping: boolean;
  } | null>(null);
  const [liveReadEvent, setLiveReadEvent] = useState<{
    conversationId: string;
    readerUid: string;
  } | null>(null);
  const [liveDeleteEvent, setLiveDeleteEvent] = useState<{
    conversationId: string;
    messageId: string;
  } | null>(null);

  const [upgradeModalState, setUpgradeModalState] = useState<null | 'limit_reached' | 'voluntary'>(
    null
  );
  const [inspectedUser, setInspectedUser] = useState<UserProfile | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [lobbyMessages, setLobbyMessages] = useState<LobbyMessage[]>([]);
  const [stateLeaderboard, setStateLeaderboard] = useState<StateLeaderboardEntry[]>([]);
  const [referredByUid] = useState<string | undefined>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('ref')?.trim() || undefined;
    } catch {
      return undefined;
    }
  });
  const [reportTarget, setReportTarget] = useState<{
    user: UserProfile;
    conversationId?: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [visitorStats, setVisitorStats] = useState<VisitorStats>({
    totalVisits: 0,
    uniqueVisitors: 0,
    activeVisitors: 1,
    boysVisits: 0,
    girlsVisits: 0,
    onlineBoys: 0,
    onlineGirls: 0,
  });
  const [visitorNotifications, setVisitorNotifications] = useState<LiveVisitorNotification[]>([]);
  const [liveAlertPopup, setLiveAlertPopup] = useState<LiveVisitorNotification | null>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('bc_notifications_enabled_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('bc_sound_enabled_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [entryGateOpen, setEntryGateOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('bc_entry_confirmed_v2') !== '1';
    } catch {
      return true;
    }
  });
  const [entrySubmitting, setEntrySubmitting] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);
  const notificationsEnabledRef = useRef(notificationsEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  const livePopupTimerRef = useRef<number | null>(null);
  const viewRef = useRef(view);
  const selectedConvRef = useRef(selectedConversationId);
  const visitorStatsRef = useRef(visitorStats);
  const usersRef = useRef(users);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    selectedConvRef.current = selectedConversationId;
  }, [selectedConversationId]);

  useEffect(() => {
    visitorStatsRef.current = visitorStats;
  }, [visitorStats]);

  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  useEffect(() => {
    return bindGlobalAudioUnlock();
  }, []);

  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
    try {
      window.localStorage.setItem('bc_notifications_enabled_v1', notificationsEnabled ? '1' : '0');
    } catch {
      // Ignore
    }
  }, [notificationsEnabled]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      window.localStorage.setItem('bc_sound_enabled_v1', soundEnabled ? '1' : '0');
    } catch {
      // Ignore
    }
  }, [soundEnabled]);

  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || ''
  );
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    const canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonicalLink) canonicalLink.href = canonicalUrl;
    const ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (ogUrl) ogUrl.content = canonicalUrl;
    const ogImage = document.querySelector<HTMLMetaElement>('meta[property="og:image"]');
    if (ogImage) ogImage.content = `${window.location.origin}/og-preview.jpg`;
    const twitterImage = document.querySelector<HTMLMetaElement>('meta[name="twitter:image"]');
    if (twitterImage) twitterImage.content = `${window.location.origin}/og-preview.jpg`;
  }, []);

  useEffect(() => {
    if (mapsApiKey) return;
    fetch('/api/maps/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { apiKey?: string } | null) => {
        if (d?.apiKey) setMapsApiKey(d.apiKey);
      })
      .catch(() => {});
  }, [mapsApiKey]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const refreshCallsList = useCallback(async (uid: string) => {
    try {
      const list = await fetchUserCalls(uid);
      setCalls(list);
    } catch {
      // Ignore transient error
    }
  }, []);

  const callCallbacks = useMemo(
    () => ({
      onUserUpdated: (updated: UserProfile) => refreshSessionUser(updated),
      onLimitReached: () => setUpgradeModalState('limit_reached'),
      onCallHistoryRefresh: () => {
        if (profile?.uid) void refreshCallsList(profile.uid);
      },
    }),
    [profile?.uid, refreshCallsList, refreshSessionUser]
  );

  const {
    incomingCall,
    activeCall,
    localStream,
    remoteStream,
    inCallEvents,
    callError,
    clearCallError,
    startCall,
    acceptIncomingCall,
    rejectIncomingCall,
    endActiveCall,
    toggleMute,
    toggleCamera,
    toggleSpeaker,
    toggleScreenShare,
    toggleAudioOnlyMode,
    switchCamera,
    setVideoQuality,
    sendInCallReaction,
    handleIncomingCallSignal,
    handleCallUpdatedSignal,
    handleIceCandidateSignal,
  } = useWebRTCCall(profile, soundEnabled, callCallbacks);

  const incomingSignalRef = useRef(handleIncomingCallSignal);
  const updatedSignalRef = useRef(handleCallUpdatedSignal);
  const iceSignalRef = useRef(handleIceCandidateSignal);
  const refreshSessionRef = useRef(refreshSessionUser);
  const startCallRef = useRef(startCall);

  useEffect(() => {
    incomingSignalRef.current = handleIncomingCallSignal;
    updatedSignalRef.current = handleCallUpdatedSignal;
    iceSignalRef.current = handleIceCandidateSignal;
    refreshSessionRef.current = refreshSessionUser;
    startCallRef.current = startCall;
  }, [
    handleIncomingCallSignal,
    handleCallUpdatedSignal,
    handleIceCandidateSignal,
    refreshSessionUser,
    startCall,
  ]);

  useEffect(() => {
    if (!profile?.uid) return;
    setBlockedUsers(readStoredList<BlockedUser>(`bc_blocked_${profile.uid}`));
    setConnectedIdsList(readStoredList<string>(`bc_connected_ids_${profile.uid}`));
    setFollowingIdsList(readStoredList<string>(`bc_following_ids_${profile.uid}`));
  }, [profile?.uid]);

  const upsertConversation = useCallback((conv: Conversation) => {
    setConversations((prev) => {
      const next = prev.filter((item) => item.id !== conv.id);
      next.unshift(conv);
      next.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
      return next;
    });
  }, []);

  // Support invite links (?dial=...) and PWA launcher shortcuts (?tab=...)
  useEffect(() => {
    if (!profile?.uid) return;
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    if (
      requestedTab === 'home' ||
      requestedTab === 'calls' ||
      requestedTab === 'discover' ||
      requestedTab === 'hub' ||
      requestedTab === 'assistant' ||
      requestedTab === 'chat' ||
      requestedTab === 'upgrade' ||
      requestedTab === 'settings'
    ) {
      setView(requestedTab);
    }
    const dialTarget = params.get('dial');
    if (!dialTarget) return;
    void lookupUserByNumberOrHandle(dialTarget)
      .then((target) => {
        if (target.uid !== profile.uid) {
          setInspectedUser(target);
        }
      })
      .catch(() => {});
  }, [profile?.uid]);

  const triggerLiveAlertFeedback = useCallback(
    (notif: LiveVisitorNotification, chimeKind: ChimeKind = 'alert') => {
      if (!notificationsEnabledRef.current) return;
      setLiveAlertPopup(notif);
      if (livePopupTimerRef.current) {
        window.clearTimeout(livePopupTimerRef.current);
      }
      livePopupTimerRef.current = window.setTimeout(() => {
        setLiveAlertPopup((prev) => (prev?.id === notif.id ? null : prev));
      }, 9000);

      if (soundEnabledRef.current) {
        playNotificationChime(chimeKind);
      }

      void showSystemNotification(notif.title, notif.body, {
        tag: notif.id,
        url: notif.type === 'welcome_connect' ? '/?tab=home' : '/?tab=notifications',
        renotify: true,
      });
    },
    []
  );

  // Send an outside-the-browser reminder when user leaves/minimizes + every 1 hour
  useEffect(() => {
    if (!notificationsEnabled) return;

    let exitTimerId: number | null = null;

    const fireHourlyCheck = () => {
      if (!notificationsEnabledRef.current) return;
      const now = Date.now();
      let last1h = now;
      try {
        const stored = window.localStorage.getItem('bc_last_1h_notif_at');
        if (stored) {
          last1h = Number(stored) || now;
        } else {
          window.localStorage.setItem('bc_last_1h_notif_at', String(now));
          return;
        }
      } catch {
        return;
      }

      if (now - last1h >= 60 * 60 * 1000) {
        try {
          window.localStorage.setItem('bc_last_1h_notif_at', String(now));
        } catch {
          // Ignore
        }
        const snap = visitorStatsRef.current;
        const title = 'BharatConnect — Jaldi se Connect Ho Jao!';
        const body = `Abhi ${snap.activeVisitors} log online hain (${snap.onlineGirls} Girls · ${snap.onlineBoys} Boys)! Naye doston se Voice Call, Video Call ya Chat shuru karein.`;

        if (soundEnabledRef.current) {
          playNotificationChime('alert');
        }
        void showSystemNotification(title, body, {
          tag: 'bharatconnect-1h-reminder',
          url: '/?tab=home',
          renotify: true,
        });
      }
    };

    const handleVisibilityOrExit = () => {
      if (document.visibilityState === 'hidden') {
        if (exitTimerId) window.clearTimeout(exitTimerId);
        exitTimerId = window.setTimeout(() => {
          if (document.visibilityState !== 'hidden' || !notificationsEnabledRef.current) return;
          const now = Date.now();
          let lastExit = 0;
          try {
            lastExit = Number(window.localStorage.getItem('bc_last_exit_notif_at') || '0');
          } catch {
            lastExit = 0;
          }
          if (now - lastExit < 90_000) return;
          try {
            window.localStorage.setItem('bc_last_exit_notif_at', String(now));
          } catch {
            // Ignore
          }
          const snap = visitorStatsRef.current;
          const title = 'BharatConnect — Log Online Wait Kar Rahe Hain!';
          const body = `Abhi ${snap.activeVisitors} log live hain (${snap.onlineGirls} Girls · ${snap.onlineBoys} Boys). Wapas aakar turant Voice/Video Call ya Chat karein!`;
          if (soundEnabledRef.current) {
            playNotificationChime('alert');
          }
          void showSystemNotification(title, body, {
            tag: 'bharatconnect-outside-alert',
            url: '/?tab=home',
            renotify: true,
          });
        }, 3000);
      } else {
        if (exitTimerId) {
          window.clearTimeout(exitTimerId);
          exitTimerId = null;
        }
        fireHourlyCheck();
      }
    };

    const intervalId = window.setInterval(fireHourlyCheck, 60_000);
    document.addEventListener('visibilitychange', handleVisibilityOrExit);
    window.addEventListener('pagehide', handleVisibilityOrExit);

    return () => {
      if (exitTimerId) window.clearTimeout(exitTimerId);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrExit);
      window.removeEventListener('pagehide', handleVisibilityOrExit);
    };
  }, [notificationsEnabled]);

  // Initial fetch & real-time SSE stream
  useEffect(() => {
    if (!profile?.uid) return;
    const uid = profile.uid;
    let disposed = false;

    const loadInitial = async () => {
      try {
        const [userList, convList, callList, initialHub, visitorSnap, lobbyList, leaderboardList] =
          await Promise.all([
            fetchAllUsers(),
            fetchUserConversations(uid),
            fetchUserCalls(uid),
            fetchHubState(),
            fetchVisitorStats(uid),
            fetchLobbyMessages(),
            fetchStateLeaderboard(),
          ]);
        if (disposed) return;
        setUsers(userList);
        setConversations(convList);
        setCalls(callList);
        setHubState(initialHub);
        setVisitorStats(visitorSnap.stats);
        setLobbyMessages(lobbyList);
        setStateLeaderboard(leaderboardList);
        if (Array.isArray(visitorSnap.notifications)) {
          setVisitorNotifications((prev) => {
            const seen = new Set(prev.map((n) => n.id));
            const merged = [...prev];
            visitorSnap.notifications.forEach((n) => {
              if (!seen.has(n.id)) merged.push(n);
            });
            return merged.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 60);
          });
        }
      } catch {
        // Ignore offline initial fetch
      }
    };
    void loadInitial();

    const evtSource = new EventSource(`/api/events?uid=${encodeURIComponent(uid)}`);

    evtSource.addEventListener('leaderboard_updated', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          leaderboard?: StateLeaderboardEntry[];
        };
        if (Array.isArray(data.leaderboard)) {
          setStateLeaderboard(data.leaderboard);
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('lobby_sync', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { messages?: LobbyMessage[] };
        if (Array.isArray(data.messages)) {
          setLobbyMessages(data.messages);
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('lobby_message', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { message?: LobbyMessage };
        if (data.message) {
          const incoming = data.message;
          setLobbyMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming].slice(-100);
          });
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('visitor_stats', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { stats?: VisitorStats };
        if (data.stats) {
          setVisitorStats(data.stats);
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('notifications_sync', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          notifications?: LiveVisitorNotification[];
        };
        if (Array.isArray(data.notifications)) {
          setVisitorNotifications((prev) => {
            const seen = new Set(prev.map((n) => n.id));
            const merged = [...prev];
            data.notifications!.forEach((n) => {
              if (!seen.has(n.id)) merged.push(n);
            });
            return merged.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 60);
          });
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('visitor_alert', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          notification?: LiveVisitorNotification;
          visitor?: Record<string, unknown>;
        };
        if (!data.notification) return;
        const notif = data.notification;
        // Skip showing broadcast alert about self; user receives personalized welcome_connect instead
        if (notif.type === 'visitor_entered' && notif.actorUid === uid) return;

        setVisitorNotifications((prev) => {
          if (prev.some((n) => n.id === notif.id)) return prev;
          return [notif, ...prev].slice(0, 60);
        });
        triggerLiveAlertFeedback(notif);
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('users_updated', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { users?: Record<string, unknown>[] };
        if (Array.isArray(data.users)) {
          setUsers(data.users.map(hydrateUser));
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('hub_updated', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as HubStateSnapshot;
        if (data && Array.isArray(data.posts)) {
          setHubState(data);
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('plan_updated', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { user?: Record<string, unknown> };
        if (data.user) {
          refreshSessionRef.current(hydrateUser(data.user));
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('match_found', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          peer?: Record<string, unknown>;
          mode?: 'audio' | 'video' | 'chat';
          initiatorUid?: string;
        };
        setSearchingMatchMode(null);
        if (data.peer) {
          const peer = hydrateUser(data.peer);
          if (data.mode === 'chat') {
            void ensureDirectConversation(uid, peer.uid).then((conv) => {
              upsertConversation(conv);
              setSelectedConversationId(conv.id);
              setView('chat');
              showToast(`Matched with ${peer.fullName} for live chat!`);
            });
          } else {
            showToast(`Matched with ${peer.fullName}! Connecting call...`);
          }
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('conversation_updated', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          conversation?: Record<string, unknown>;
        };
        if (data.conversation) {
          upsertConversation(hydrateConversation(data.conversation));
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('new_message', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          conversationId?: string;
          message?: Record<string, unknown>;
          conversation?: Record<string, unknown>;
        };
        if (data.conversation) {
          upsertConversation(hydrateConversation(data.conversation));
        }
        if (data.conversationId && data.message) {
          const hydratedMsg = hydrateMessage(data.message);
          setLiveMessageTick({
            conversationId: data.conversationId,
            message: hydratedMsg,
          });
          if (hydratedMsg.senderId !== uid && notificationsEnabledRef.current) {
            const sender = usersRef.current.find((u) => u.uid === hydratedMsg.senderId);
            const senderName = sender?.fullName || 'BharatConnect Member';
            const preview =
              hydratedMsg.text?.trim() ||
              (hydratedMsg.type === 'image'
                ? 'Photo bheja hai'
                : hydratedMsg.type === 'audio'
                  ? 'Voice note bheja hai'
                  : 'Naya message aaya hai');
            const lookingAtSameChat =
              document.visibilityState === 'visible' &&
              viewRef.current === 'chat' &&
              selectedConvRef.current === data.conversationId;

            if (soundEnabledRef.current) {
              playNotificationChime('message');
            }

            if (!lookingAtSameChat) {
              const msgNotif: LiveVisitorNotification = {
                id: `notif_msg_${hydratedMsg.id}`,
                targetUid: uid,
                actorUid: hydratedMsg.senderId,
                actorName: senderName,
                actorGender: sender?.gender === 'female' ? 'female' : 'male',
                actorState: sender?.state || 'India',
                actorDistrict: sender?.district || '',
                actorCity: sender?.city || '',
                actorPhoto: sender?.photoURL || '',
                type: 'visitor_entered',
                title: `${senderName} ka Naya Message!`,
                body: preview,
                read: false,
                createdAtMs: Date.now(),
              };
              setLiveAlertPopup(msgNotif);
              if (livePopupTimerRef.current) {
                window.clearTimeout(livePopupTimerRef.current);
              }
              livePopupTimerRef.current = window.setTimeout(() => {
                setLiveAlertPopup((prev) => (prev?.id === msgNotif.id ? null : prev));
              }, 8500);
              void showSystemNotification(msgNotif.title, msgNotif.body, {
                tag: `msg_${data.conversationId}`,
                url: '/?tab=chat',
                renotify: true,
              });
            }
          }
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('typing', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          conversationId: string;
          uid: string;
          isTyping: boolean;
        };
        setLiveTypingEvent(data);
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('messages_read', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          conversationId: string;
          readerUid: string;
          conversation?: Record<string, unknown>;
        };
        setLiveReadEvent({
          conversationId: data.conversationId,
          readerUid: data.readerUid,
        });
        if (data.conversation) {
          upsertConversation(hydrateConversation(data.conversation));
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('message_deleted', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          conversationId: string;
          messageId: string;
        };
        setLiveDeleteEvent(data);
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('incoming_call', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { call?: Record<string, unknown> };
        if (data.call) {
          setSearchingMatchMode(null);
          incomingSignalRef.current(data.call);
          const hydrated = hydrateCall(data.call);
          setCalls((prev) => [hydrated, ...prev.filter((c) => c.id !== hydrated.id)]);
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('call_updated', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { call?: Record<string, unknown> };
        if (data.call) {
          updatedSignalRef.current(data.call);
          const hydrated = hydrateCall(data.call);
          setCalls((prev) => {
            const idx = prev.findIndex((c) => c.id === hydrated.id);
            if (idx === -1) return [hydrated, ...prev];
            const copy = [...prev];
            copy[idx] = hydrated;
            return copy;
          });
        }
      } catch {
        // Ignore
      }
    });

    evtSource.addEventListener('ice_candidate', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          callId: string;
          senderId: string;
          candidate: RTCIceCandidateInit;
        };
        iceSignalRef.current(data);
      } catch {
        // Ignore
      }
    });

    return () => {
      disposed = true;
      evtSource.close();
    };
  }, [profile?.uid, showToast, upsertConversation]);

  const blockedIds = useMemo(
    () => new Set(blockedUsers.map((b) => b.blockedId)),
    [blockedUsers]
  );

  const connectedIds = useMemo(() => new Set(connectedIdsList), [connectedIdsList]);
  const followingIds = useMemo(() => new Set(followingIdsList), [followingIdsList]);

  const unreadMessagesCount = useMemo(() => {
    if (!profile) return 0;
    return conversations.reduce(
      (sum, c) => sum + (c.unreadCounts?.[profile.uid] || 0),
      0
    );
  }, [conversations, profile]);

  const unreadNotifCount = useMemo(
    () => visitorNotifications.filter((n) => !n.read).length,
    [visitorNotifications]
  );

  // If user already confirmed Boy/Girl earlier and opens a fresh tab session, announce visit & welcome
  useEffect(() => {
    if (!profile?.uid || entryGateOpen) return;
    if (profile.gender !== 'male' && profile.gender !== 'female') {
      setEntryGateOpen(true);
      return;
    }
    try {
      if (window.sessionStorage.getItem('bc_tab_announced_v1') === '1') return;
      window.sessionStorage.setItem('bc_tab_announced_v1', '1');
    } catch {
      // Ignore
    }
    const entrySessionId = `${profile.uid}_tab_${Date.now()}`;
    void confirmVisitorEntry({
      uid: profile.uid,
      gender: profile.gender,
      fullName: profile.fullName,
      state: profile.state,
      district: profile.district,
      city: profile.city,
      entrySessionId,
    })
      .then((res) => {
        setVisitorStats(res.stats);
        setVisitorNotifications((prev) => {
          const seen = new Set(prev.map((n) => n.id));
          const next = [...prev];
          [res.welcomeNotification, ...res.recentNotifications].forEach((n) => {
            if (!seen.has(n.id) && !(n.type === 'visitor_entered' && n.actorUid === profile.uid)) {
              seen.add(n.id);
              next.push(n);
            }
          });
          return next.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 60);
        });
        triggerLiveAlertFeedback(res.welcomeNotification, 'welcome');
      })
      .catch(() => {});
  }, [
    entryGateOpen,
    profile?.uid,
    profile?.gender,
    profile?.fullName,
    profile?.state,
    profile?.district,
    profile?.city,
    triggerLiveAlertFeedback,
  ]);

  if (!profile) return null;

  const handleToggleNotifications = async (enabled: boolean) => {
    unlockAlertAudio();
    setNotificationsEnabled(enabled);
    if (enabled) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch {
          // Ignore
        }
      }
      if (soundEnabledRef.current) {
        playNotificationChime('alert');
      }
      void showSystemNotification(
        'BharatConnect Alerts ON!',
        'Ab har naye visitor, message aur 1-hour reminder par aapko sound ke saath notification milega.',
        { tag: 'bc-alerts-on', url: '/?tab=home', renotify: true }
      );
    }
    showToast(enabled ? 'Live alerts & sound ON ho gaya!' : 'Live notifications pause ho gayi.');
  };

  const handleTestNotificationAndSound = async () => {
    unlockAlertAudio();
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore
      }
    }
    playNotificationChime('welcome');
    const testNotif: LiveVisitorNotification = {
      id: `notif_test_${Date.now()}`,
      targetUid: profile.uid,
      actorUid: profile.uid,
      actorName: profile.fullName,
      actorGender: profile.gender === 'female' ? 'female' : 'male',
      actorState: profile.state,
      actorDistrict: profile.district,
      actorCity: profile.city,
      actorPhoto: profile.photoURL,
      type: 'welcome_connect',
      title: 'Test Alert · Sound & Notification Active!',
      body: 'Aapka notification aur sound bilkul sahi kaam kar raha hai — app ke andar aur bahar dono jagah alert aayega.',
      read: false,
      createdAtMs: Date.now(),
    };
    setLiveAlertPopup(testNotif);
    const shown = await showSystemNotification(testNotif.title, testNotif.body, {
      tag: 'bc-test-alert',
      url: '/?tab=notifications',
      renotify: true,
    });
    showToast(
      shown
        ? 'Sound + Browser/Bahar Notification test bheja gaya!'
        : 'Sound baj gaya! Browser Alerts ke liye upar Allow par tap karein.'
    );
  };

  const handleConfirmEntryGate = async (payload: {
    gender: 'male' | 'female';
    fullName: string;
    state: string;
    district: string;
    enableBrowserAlerts: boolean;
  }) => {
    unlockAlertAudio();
    setEntrySubmitting(true);
    setEntryError(null);
    try {
      if (
        payload.enableBrowserAlerts &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'default'
      ) {
        try {
          await Notification.requestPermission();
        } catch {
          // Ignore
        }
      }
      const entrySessionId = `${profile.uid}_entry_${Date.now()}`;
      const res = await confirmVisitorEntry({
        uid: profile.uid,
        gender: payload.gender,
        fullName: payload.fullName,
        state: payload.state,
        district: payload.district,
        city: payload.district,
        entrySessionId,
        referredByUid,
      });
      refreshSessionUser(res.user);
      setVisitorStats(res.stats);
      setVisitorNotifications((prev) => {
        const seen = new Set(prev.map((n) => n.id));
        const next = [...prev];
        [res.welcomeNotification, ...res.recentNotifications].forEach((n) => {
          if (!seen.has(n.id) && !(n.type === 'visitor_entered' && n.actorUid === profile.uid)) {
            seen.add(n.id);
            next.push(n);
          }
        });
        return next.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 60);
      });
      try {
        window.localStorage.setItem('bc_entry_confirmed_v2', '1');
        window.sessionStorage.setItem('bc_tab_announced_v1', '1');
      } catch {
        // Ignore
      }
      setEntryGateOpen(false);
      triggerLiveAlertFeedback(res.welcomeNotification, 'welcome');
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'Abhi entry confirm nahi ho payi. Dobara try karein.');
    } finally {
      setEntrySubmitting(false);
    }
  };

  const callsUsed = profile.callsUsed ?? 0;
  const isPro = profile.planTier === 'pro';
  const callsLeft = Math.max(0, FREE_CALL_LIMIT - callsUsed);

  const handleOpenChat = async (target: UserProfile) => {
    if (blockedIds.has(target.uid)) {
      showToast('Unblock this user first to send messages.');
      return;
    }
    try {
      const conv = await ensureDirectConversation(profile.uid, target.uid);
      upsertConversation(conv);
      setSelectedConversationId(conv.id);
      setView('chat');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start conversation.');
    }
  };

  const handleStartCall = (target: UserProfile, type: CallType) => {
    if (blockedIds.has(target.uid)) {
      showToast('You cannot call a blocked user.');
      return;
    }
    if (!isPro && callsUsed >= FREE_CALL_LIMIT) {
      setUpgradeModalState('limit_reached');
      return;
    }
    void startCall(target, type);
  };

  const handleStartLiveMatch = async (
    mode: 'audio' | 'video' | 'chat',
    region?: {
      state?: string;
      district?: string;
      preferredGender?: 'any' | 'male' | 'female';
      myGender?: string;
    }
  ) => {
    if ((mode === 'audio' || mode === 'video') && !isPro && callsUsed >= FREE_CALL_LIMIT) {
      setUpgradeModalState('limit_reached');
      return;
    }
    setSearchingMatchMode(mode);
    try {
      const result = await joinLiveMatch(profile.uid, mode, region);
      if (result.status === 'matched') {
        setSearchingMatchMode(null);
        if (result.mode === 'chat') {
          await handleOpenChat(result.peer);
          showToast(`Matched with ${result.peer.fullName}!`);
        } else {
          showToast(`Matched with ${result.peer.fullName}! Calling now...`);
          void startCallRef.current(result.peer, result.mode);
        }
      }
    } catch (err) {
      setSearchingMatchMode(null);
      const errCode = (err as Error & { code?: string })?.code;
      if (errCode === 'FREE_LIMIT_REACHED') {
        setUpgradeModalState('limit_reached');
      } else {
        showToast(err instanceof Error ? err.message : 'Unable to start match.');
      }
    }
  };

  const handleCancelLiveMatch = () => {
    setSearchingMatchMode(null);
    void leaveLiveMatch(profile.uid);
  };

  const handleQuickConnect = async (
    mode: 'audio' | 'video' | 'chat',
    region?: { state?: string; preferredGender?: 'any' | 'male' | 'female' }
  ) => {
    try {
      const result = await quickConnectMatch(profile.uid, mode, region);
      if (result.status === 'matched') {
        if (result.mode === 'chat') {
          await handleOpenChat(result.peer);
          showToast(`Connected instantly with ${result.peer.fullName}!`);
        } else {
          showToast(`Connecting ${result.mode} call with ${result.peer.fullName}...`);
          void startCallRef.current(result.peer, result.mode);
        }
      } else {
        setSearchingMatchMode(mode);
        showToast('Waiting for next online visitor — say hello in Live Public Lobby below!');
      }
    } catch (err) {
      const errCode = (err as Error & { code?: string })?.code;
      if (errCode === 'FREE_LIMIT_REACHED') {
        setUpgradeModalState('limit_reached');
      } else {
        showToast(err instanceof Error ? err.message : 'Quick connect failed.');
      }
    }
  };

  const handleConnectUser = (target: UserProfile) => {
    if (connectedIds.has(target.uid)) return;
    const next = [target.uid, ...connectedIdsList];
    setConnectedIdsList(next);
    writeStoredList(`bc_connected_ids_${profile.uid}`, next);
    showToast(`Added ${target.fullName} to Contacts.`);
  };

  const handleToggleFollow = (target: UserProfile) => {
    const exists = followingIds.has(target.uid);
    const next = exists
      ? followingIdsList.filter((id) => id !== target.uid)
      : [target.uid, ...followingIdsList];
    setFollowingIdsList(next);
    writeStoredList(`bc_following_ids_${profile.uid}`, next);
    showToast(exists ? `Unfollowed ${target.fullName}.` : `Following ${target.fullName}.`);
  };

  const handleBlockUser = (target: UserProfile) => {
    const isAlready = blockedIds.has(target.uid);
    if (isAlready) {
      const next = blockedUsers.filter((b) => b.blockedId !== target.uid);
      setBlockedUsers(next);
      writeStoredList(`bc_blocked_${profile.uid}`, next);
      showToast('User unblocked.');
      return;
    }
    const next: BlockedUser[] = [
      {
        id: `${profile.uid}_${target.uid}`,
        blockerId: profile.uid,
        blockedId: target.uid,
        blockedName: target.fullName,
        blockedUsername: target.username,
      },
      ...blockedUsers,
    ];
    setBlockedUsers(next);
    writeStoredList(`bc_blocked_${profile.uid}`, next);
    setInspectedUser(null);
    showToast(`Blocked ${target.fullName}.`);
  };

  // Clean smartphone calling + Super App navigation options
  const navItems: {
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Live Call', icon: Phone },
    { id: 'discover', label: 'India & Aas-Paas', icon: MapPin },
    { id: 'hub', label: 'Super Arena', icon: LayoutGrid },
    { id: 'chat', label: 'Messages', icon: MessageSquare, badge: unreadMessagesCount },
    { id: 'calls', label: 'Call History', icon: History },
    { id: 'promote', label: 'Promote & Earn', icon: Megaphone },
    { id: 'notifications', label: 'Alerts & Sound', icon: Bell, badge: unreadNotifCount },
    { id: 'assistant', label: 'AI Finder', icon: Sparkles },
    { id: 'upgrade', label: 'Plans ₹20/₹50', icon: Crown },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const mobileTabs = navItems.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#F5F7FC] dark:bg-[#0B0F24] text-[#10152F] dark:text-slate-100 flex flex-col">
      {/* Silky Spring-Driven Top Scroll Progress Bar */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothScrollProgress }}
        className="fixed top-0 left-0 right-0 h-[3px] z-50 origin-left bg-gradient-to-r from-[#6C4DFF] via-[#3287FF] to-[#F45B9A] pointer-events-none"
      />
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <div className="flex flex-1">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F]">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <BharatConnectLogo size={36} animated className="shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-[#10152F] dark:text-white whitespace-nowrap">
            BharatConnect
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`relative w-full min-h-[44px] flex items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktopNavPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] shadow-md shadow-[#6C4DFF]/20"
                  />
                )}
                <span className="relative z-10 flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="relative z-10 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-mono font-semibold tabular-nums bg-[#F45B9A] text-white">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F7FC] dark:bg-slate-950 px-3 py-2 text-[11px] border border-slate-200/80 dark:border-slate-800 tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Eye className="h-3.5 w-3.5 text-[#6C4DFF]" />
              <span>{visitorStats.totalVisits} Visits</span>
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{visitorStats.activeVisitors} Live</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setView('upgrade')}
            className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors ${
              isPro
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/50'
                : callsLeft === 0
                  ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/50'
                  : 'bg-[#6C4DFF]/10 dark:bg-[#6C4DFF]/20 text-[#6C4DFF] dark:text-indigo-200 border border-[#6C4DFF]/25 hover:bg-[#6C4DFF]/15'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Crown className="h-4 w-4 shrink-0" />
              <span>{isPro ? 'Pro Unlimited' : `${callsLeft}/${FREE_CALL_LIMIT} Free Left`}</span>
            </span>
            <span className="underline">{isPro ? 'Active' : 'Pay UPI'}</span>
          </button>

          <div className="flex justify-center">
            <PWAInstallButton compact />
          </div>

          <button
            onClick={() => setView('settings')}
            className="w-full flex items-center gap-3 rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
          >
            <Avatar
              name={profile.fullName}
              photoURL={profile.photoURL}
              size="sm"
              isOnline
              showOnline
              isVerified={profile.isVerified}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {profile.fullName}
              </p>
              <p className="text-xs text-[#6C4DFF] dark:text-indigo-300 truncate">
                {profile.gender === 'female' ? 'Girl' : profile.gender === 'male' ? 'Boy' : 'Member'} · {profile.state}
              </p>
            </div>
          </button>

          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            Founded by Rohit Rana
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        {/* Compact Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-30 h-13 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#10152F]/95 backdrop-blur-md px-4">
          <button
            onClick={() => setView('home')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <BharatConnectLogo size={28} />
            <span className="font-display text-base font-bold text-[#10152F] dark:text-white">
              BharatConnect
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setView('notifications')}
              aria-label="Open live notifications"
              className="relative min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F45B9A] px-1 text-[10px] font-mono font-bold text-white tabular-nums">
                  {unreadNotifCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setView('upgrade')}
              className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-2.5 py-1.5 text-[11px] font-semibold text-white tabular-nums shadow-sm"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>{isPro ? 'Pro' : `${callsLeft}/${FREE_CALL_LIMIT}`}</span>
            </button>
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Main View */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 pb-24 md:pb-8">
          {callError && (
            <div
              role="alert"
              className="mx-auto max-w-6xl mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
            >
              <span>{callError}</span>
              <button onClick={clearCallError} aria-label="Dismiss call error">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {view === 'home' && (
                <HomeView
                  currentUser={profile}
                  users={users}
                  conversations={conversations}
                  blockedIds={blockedIds}
                  searchingMatchMode={searchingMatchMode}
                  onStartLiveMatch={(mode, region) => void handleStartLiveMatch(mode, region)}
                  onCancelLiveMatch={handleCancelLiveMatch}
                  onNavigate={setView}
                  onOpenHub={(tab) => {
                    setHubTab(tab);
                    setView('hub');
                  }}
                  onOpenChat={(u) => void handleOpenChat(u)}
                  onSelectConversation={(id) => setSelectedConversationId(id)}
                  onStartCall={handleStartCall}
                  onInspectProfile={setInspectedUser}
                  onOpenUpgrade={() => setView('upgrade')}
                  onOpenShare={() => setShareModalOpen(true)}
                  onQuickConnect={(mode, region) => void handleQuickConnect(mode, region)}
                  lobbyMessages={lobbyMessages}
                  onLobbyMessagePosted={(msg) =>
                    setLobbyMessages((prev) =>
                      prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-100)
                    )
                  }
                  visitorStats={visitorStats}
                  leaderboard={stateLeaderboard}
                  unreadNotifCount={unreadNotifCount}
                  notificationsEnabled={notificationsEnabled}
                  onToggleNotifications={(en) => void handleToggleNotifications(en)}
                />
              )}

              {view !== 'home' && (
                <Suspense fallback={TabFallback}>
                  {view === 'discover' && (
                    <DiscoverView
                      key={JSON.stringify(discoverPreset)}
                      currentUser={profile}
                      users={users}
                      mapsApiKey={mapsApiKey}
                      blockedIds={blockedIds}
                      connectedIds={connectedIds}
                      pendingSentIds={new Set()}
                      followingIds={followingIds}
                      initialFilters={discoverPreset}
                      onOpenChat={(u) => void handleOpenChat(u)}
                      onStartCall={handleStartCall}
                      onSendFriendRequest={handleConnectUser}
                      onToggleFollow={handleToggleFollow}
                      onInspectProfile={setInspectedUser}
                      onStartLiveMatch={(mode, region) => {
                        setView('home');
                        void handleStartLiveMatch(mode, region);
                      }}
                    />
                  )}

                  {view === 'hub' && (
                    <SuperHubView
                      currentUser={profile}
                      users={users}
                      hubState={hubState}
                      activeTab={hubTab}
                      onChangeTab={setHubTab}
                      onHubStateUpdated={setHubState}
                      onStartCall={handleStartCall}
                      onOpenChat={(u) => void handleOpenChat(u)}
                      onInspectProfile={setInspectedUser}
                      onToast={showToast}
                    />
                  )}

                  {view === 'assistant' && (
                    <AIAssistantView
                      currentUser={profile}
                      onApplyDiscoveryFilters={(filters) => {
                        setDiscoverPreset({
                          state: filters.state && filters.state !== 'All' ? filters.state : 'All',
                          language:
                            filters.language && filters.language !== 'All' ? filters.language : 'All',
                          preferredGender:
                            filters.preferredGender === 'male' || filters.preferredGender === 'female'
                              ? filters.preferredGender
                              : 'any',
                          searchTerm: filters.interestKeyword || '',
                        });
                        setView('discover');
                        showToast('AI discovery filters applied.');
                      }}
                      onOpenArenaDebates={() => {
                        setHubTab('debates');
                        setView('hub');
                      }}
                    />
                  )}

                  {view === 'calls' && (
                    <CallsView
                      currentUser={profile}
                      calls={calls}
                      users={users}
                      onStartCall={handleStartCall}
                      onOpenChat={(u) => void handleOpenChat(u)}
                      onOpenUpgrade={() => setView('upgrade')}
                      onGoToLiveMatch={() => setView('home')}
                    />
                  )}

                  {view === 'chat' && (
                    <ChatView
                      currentUser={profile}
                      users={users}
                      conversations={conversations}
                      selectedConversationId={selectedConversationId}
                      blockedIds={blockedIds}
                      liveMessageTick={liveMessageTick}
                      liveTypingEvent={liveTypingEvent}
                      liveReadEvent={liveReadEvent}
                      liveDeleteEvent={liveDeleteEvent}
                      onSelectConversation={setSelectedConversationId}
                      onOpenChat={(u) => void handleOpenChat(u)}
                      onStartCall={handleStartCall}
                      onBlockUser={handleBlockUser}
                      onReportUser={(u, convId) => setReportTarget({ user: u, conversationId: convId })}
                      onInspectProfile={setInspectedUser}
                      onConversationUpdated={upsertConversation}
                    />
                  )}

                  {view === 'promote' && (
                    <PromoteEarnView currentUser={profile} onToast={showToast} />
                  )}

                  {view === 'notifications' && (
                    <NotificationsView
                      currentUser={profile}
                      users={users}
                      visitorStats={visitorStats}
                      notifications={visitorNotifications}
                      notificationsEnabled={notificationsEnabled}
                      soundEnabled={soundEnabled}
                      onToggleNotifications={(en) => void handleToggleNotifications(en)}
                      onToggleSound={(en) => {
                        unlockAlertAudio();
                        setSoundEnabled(en);
                        if (en) playNotificationChime('alert');
                      }}
                      onTestAlertSound={() => void handleTestNotificationAndSound()}
                      onMarkRead={(id) =>
                        setVisitorNotifications((prev) =>
                          prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                        )
                      }
                      onMarkAllRead={() =>
                        setVisitorNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                      }
                      onOpenChat={(u) => void handleOpenChat(u)}
                      onStartCall={handleStartCall}
                      onReopenGenderGate={() => setEntryGateOpen(true)}
                    />
                  )}

                  {view === 'upgrade' && (
                    <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8">
                      <PaymentPlanContent
                        currentUser={profile}
                        calls={calls}
                        reason={callsLeft === 0 && !isPro ? 'limit_reached' : 'voluntary'}
                        onUpgraded={(updatedUser) => {
                          refreshSessionUser(updatedUser);
                          showToast('BharatConnect Pro chalu ho gaya! Ab Unlimited Calling karein.');
                          setView('home');
                        }}
                      />
                    </div>
                  )}

                  {view === 'settings' && (
                    <SettingsView
                      onNavigate={setView}
                      onOpenUpgrade={() => setView('upgrade')}
                      notificationsEnabled={notificationsEnabled}
                      soundEnabled={soundEnabled}
                      onToggleNotifications={(en) => void handleToggleNotifications(en)}
                      onToggleSound={(en) => {
                        unlockAlertAudio();
                        setSoundEnabled(en);
                        if (en) playNotificationChime('alert');
                      }}
                      onTestAlertSound={() => void handleTestNotificationAndSound()}
                      onReopenGenderGate={() => setEntryGateOpen(true)}
                    />
                  )}
                </Suspense>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile Bottom Tab Bar (5 smartphone calling app options) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#10152F]/95 backdrop-blur-md pb-safe"
        >
          <div className="grid grid-cols-5 h-15 items-center">
            {mobileTabs.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  className={`relative flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold transition-colors ${
                    active
                      ? 'text-[#6C4DFF] dark:text-[#3287FF]'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobileBottomTab"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute top-0 h-0.5 w-8 rounded-full bg-gradient-to-r from-[#6C4DFF] to-[#3287FF]"
                    />
                  )}
                  <Icon className="h-5 w-5" />
                  <span className="mt-1 truncate max-w-full px-0.5">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute top-1 right-3 h-2 w-2 rounded-full bg-[#F45B9A]" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Mobile More Menu Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="md:hidden fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="w-72 bg-white dark:bg-[#10152F] h-full p-5 flex flex-col justify-between shadow-2xl"
            >
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <BharatConnectLogo size={28} animated />
                    <span className="font-display text-lg font-bold text-[#10152F] dark:text-white">
                      BharatConnect
                    </span>
                  </div>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close menu"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="mt-4 space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setView(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full min-h-[44px] flex items-center justify-between rounded-xl px-3.5 py-2 text-sm font-medium ${
                          view === item.id
                            ? 'bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] text-white'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="h-4 w-4" />
                          <span>{item.label}</span>
                        </span>
                        {item.badge && item.badge > 0 ? (
                          <span className="rounded-full bg-[#F45B9A] px-2 py-0.5 text-[11px] font-mono text-white tabular-nums">
                            {item.badge}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <PWAInstallButton />
                <div className="flex items-center gap-3">
                  <Avatar name={profile.fullName} photoURL={profile.photoURL} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {profile.fullName}
                    </p>
                    <p className="text-xs text-[#6C4DFF] dark:text-indigo-300 truncate">
                      {profile.gender === 'female' ? 'Girl' : profile.gender === 'male' ? 'Boy' : 'Member'} · {profile.state}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  Founded by Rohit Rana
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Profile Inspection Modal */}
      <Suspense fallback={null}>
        {inspectedUser && (
          <ProfileModal
            currentUser={profile}
            targetUser={inspectedUser}
            isConnected={connectedIds.has(inspectedUser.uid)}
            isFollowing={followingIds.has(inspectedUser.uid)}
            hasPendingOutgoing={false}
            hasPendingIncoming={false}
            isBlocked={blockedIds.has(inspectedUser.uid)}
            onClose={() => setInspectedUser(null)}
            onMessage={(u) => void handleOpenChat(u)}
            onCall={handleStartCall}
            onSendRequest={handleConnectUser}
            onToggleFollow={handleToggleFollow}
            onBlock={handleBlockUser}
            onReport={(u) => {
              setInspectedUser(null);
              setReportTarget({ user: u });
            }}
          />
        )}

        {/* Report Modal */}
        {reportTarget && (
          <ReportModal
            reporterId={profile.uid}
            targetUser={reportTarget.user}
            conversationId={reportTarget.conversationId}
            onClose={() => setReportTarget(null)}
            onSuccess={() => {
              setReportTarget(null);
              showToast('Report submitted. Thank you for keeping BharatConnect safe.');
            }}
          />
        )}

        {/* App Link Share Modal */}
        <AnimatePresence>
          {shareModalOpen && (
            <AppShareModal
              uid={profile.uid}
              connectNumber={profile.connectNumber}
              username={profile.username}
              referralCount={profile.referralCount ?? 0}
              onClose={() => setShareModalOpen(false)}
            />
          )}
        </AnimatePresence>

        {/* Paid Plan QR Upgrade Modal (triggers automatically after 10 free calls) */}
        <AnimatePresence>
          {upgradeModalState && (
            <UpgradePlanModal
              currentUser={profile}
              calls={calls}
              reason={upgradeModalState}
              onClose={() => setUpgradeModalState(null)}
              onUpgraded={(updatedUser) => {
                refreshSessionUser(updatedUser);
                setUpgradeModalState(null);
                showToast('BharatConnect Pro activated! Unlimited calling unlocked.');
              }}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* WebRTC Voice & Video Call Overlay */}
      <CallOverlay
        incomingCall={incomingCall}
        activeCall={activeCall}
        localStream={localStream}
        remoteStream={remoteStream}
        inCallEvents={inCallEvents}
        onAccept={() => void acceptIncomingCall()}
        onReject={() => void rejectIncomingCall()}
        onEnd={() => void endActiveCall()}
        onToggleMute={toggleMute}
        onToggleCamera={toggleCamera}
        onToggleSpeaker={toggleSpeaker}
        onToggleScreenShare={() => void toggleScreenShare()}
        onToggleAudioOnlyMode={() => void toggleAudioOnlyMode()}
        onSwitchCamera={() => void switchCamera()}
        onChangeVideoQuality={(preset) => void setVideoQuality(preset)}
        onSendReaction={sendInCallReaction}
      />

      {/* Mandatory First-Entry Boy / Girl Confirmation Gate */}
      <AnimatePresence>
        {entryGateOpen && (
          <EntryGenderGate
            currentUser={profile}
            visitorStats={visitorStats}
            submitting={entrySubmitting}
            error={entryError}
            notificationsEnabled={notificationsEnabled}
            onToggleNotifications={(en) => void handleToggleNotifications(en)}
            onConfirmEntry={handleConfirmEntryGate}
          />
        )}
      </AnimatePresence>

      {/* Interactive Real-Time Visitor Entry Notification Popup */}
      <AnimatePresence>
        {liveAlertPopup && !entryGateOpen && (
          <motion.div
            key={liveAlertPopup.id}
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            role="status"
            className="fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-[#6C4DFF]/40 bg-[#10152F] text-white p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`mt-0.5 h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                    liveAlertPopup.type === 'welcome_connect'
                      ? 'bg-[#6C4DFF]'
                      : liveAlertPopup.actorGender === 'female'
                        ? 'bg-[#F45B9A]'
                        : 'bg-[#3287FF]'
                  }`}
                >
                  <Bell className="h-4 w-4 text-white" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>{liveAlertPopup.title}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-indigo-100 leading-relaxed">
                    {liveAlertPopup.body}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveAlertPopup(null)}
                aria-label="Close live notification"
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {liveAlertPopup.type === 'visitor_entered' &&
            liveAlertPopup.actorUid !== profile.uid ? (
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const actor =
                      users.find((u) => u.uid === liveAlertPopup.actorUid) || {
                        uid: liveAlertPopup.actorUid,
                        fullName: liveAlertPopup.actorName,
                        username:
                          liveAlertPopup.actorName.toLowerCase().replace(/[^a-z0-9]+/g, '_') ||
                          'member',
                        usernameLower:
                          liveAlertPopup.actorName.toLowerCase().replace(/[^a-z0-9]+/g, '_') ||
                          'member',
                        photoURL: liveAlertPopup.actorPhoto,
                        ageVerified18Plus: true,
                        gender: liveAlertPopup.actorGender,
                        country: 'India',
                        state: liveAlertPopup.actorState || 'Maharashtra',
                        district: liveAlertPopup.actorDistrict || 'Mumbai',
                        city: liveAlertPopup.actorCity || 'Mumbai',
                        language: 'Hindi',
                        isOnline: true,
                        isVerified: false,
                        accountStatus: 'active' as const,
                      };
                    setLiveAlertPopup(null);
                    void handleOpenChat(actor);
                  }}
                  className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 rounded-xl bg-[#3287FF] px-3 text-xs font-semibold text-white hover:bg-blue-600"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Chat Karein</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const actor =
                      users.find((u) => u.uid === liveAlertPopup.actorUid) || {
                        uid: liveAlertPopup.actorUid,
                        fullName: liveAlertPopup.actorName,
                        username:
                          liveAlertPopup.actorName.toLowerCase().replace(/[^a-z0-9]+/g, '_') ||
                          'member',
                        usernameLower:
                          liveAlertPopup.actorName.toLowerCase().replace(/[^a-z0-9]+/g, '_') ||
                          'member',
                        photoURL: liveAlertPopup.actorPhoto,
                        ageVerified18Plus: true,
                        gender: liveAlertPopup.actorGender,
                        country: 'India',
                        state: liveAlertPopup.actorState || 'Maharashtra',
                        district: liveAlertPopup.actorDistrict || 'Mumbai',
                        city: liveAlertPopup.actorCity || 'Mumbai',
                        language: 'Hindi',
                        isOnline: true,
                        isVerified: false,
                        accountStatus: 'active' as const,
                      };
                    setLiveAlertPopup(null);
                    handleStartCall(actor, 'video');
                  }}
                  className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 rounded-xl bg-[#F45B9A] px-3 text-xs font-semibold text-white hover:opacity-95"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Video Call</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setLiveAlertPopup(null);
                    setView('home');
                  }}
                  className="flex-1 min-h-[34px] rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-3 text-xs font-semibold text-white"
                >
                  Jaldi Connect Karein
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLiveAlertPopup(null);
                    setView('notifications');
                  }}
                  className="min-h-[34px] rounded-xl border border-white/20 px-3 text-xs font-semibold text-indigo-100 hover:bg-white/10"
                >
                  Sab Alerts
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action Feedback Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-5 right-4 z-50 rounded-xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 text-sm shadow-xl border border-slate-700"
        >
          {toast}
        </div>
      )}
      </div>
    </div>
  );
};

const AppContent: React.FC = () => {
  const { profile, loading } = useAuth();

  if (loading || !profile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F7FC] dark:bg-[#0B0F24] p-6">
        <motion.div
          initial={{ scale: 0.9, opacity: 0.7 }}
          animate={{ scale: [0.96, 1.03, 0.96], opacity: 1 }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <BharatConnectLogo size={60} animated className="shadow-lg rounded-2xl" />
        </motion.div>
        <p className="mt-4 font-display text-base font-bold text-[#10152F] dark:text-white">
          BharatConnect
        </p>
        <p className="mt-1 text-xs text-slate-500">Connect India. Connect the World.</p>
      </div>
    );
  }

  return <DirectWorkspace />;
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppContent />
          <OfflineIndicator />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
