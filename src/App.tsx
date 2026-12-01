import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Crown,
  History,
  LayoutGrid,
  MapPin,
  Menu,
  MessageSquare,
  Phone,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { AIAssistantView } from './components/AIAssistantView';
import { AppShareModal } from './components/AppShareModal';
import { Avatar } from './components/Avatar';
import { BharatConnectLogo } from './components/BharatConnectLogo';
import { CallOverlay } from './components/CallOverlay';
import { CallsView } from './components/CallsView';
import { ChatView } from './components/ChatView';
import { DiscoverView } from './components/DiscoverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileModal } from './components/ProfileModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportModal } from './components/ReportModal';
import { SettingsView } from './components/SettingsView';
import { SuperHubView } from './components/SuperHubView';
import { PaymentPlanContent, UpgradePlanModal } from './components/UpgradePlanModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { useWebRTCCall } from './hooks/useWebRTCCall';
import {
  ensureDirectConversation,
  fetchAllUsers,
  fetchHubState,
  fetchUserCalls,
  fetchUserConversations,
  FREE_CALL_LIMIT,
  hydrateCall,
  hydrateConversation,
  hydrateMessage,
  hydrateUser,
  joinLiveMatch,
  leaveLiveMatch,
  lookupUserByNumberOrHandle,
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
  UserProfile,
} from './types';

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
  const [reportTarget, setReportTarget] = useState<{
    user: UserProfile;
    conversationId?: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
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
    switchCamera,
    setVideoQuality,
    sendInCallReaction,
    handleIncomingCallSignal,
    handleCallUpdatedSignal,
    handleIceCandidateSignal,
  } = useWebRTCCall(profile, true, callCallbacks);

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

  // Initial fetch & real-time SSE stream
  useEffect(() => {
    if (!profile?.uid) return;
    const uid = profile.uid;
    let disposed = false;

    const loadInitial = async () => {
      try {
        const [userList, convList, callList, initialHub] = await Promise.all([
          fetchAllUsers(),
          fetchUserConversations(uid),
          fetchUserCalls(uid),
          fetchHubState(),
        ]);
        if (disposed) return;
        setUsers(userList);
        setConversations(convList);
        setCalls(callList);
        setHubState(initialHub);
      } catch {
        // Ignore offline initial fetch
      }
    };
    void loadInitial();

    const evtSource = new EventSource(`/api/events?uid=${encodeURIComponent(uid)}`);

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
          setLiveMessageTick({
            conversationId: data.conversationId,
            message: hydrateMessage(data.message),
          });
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

  if (!profile) return null;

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
    { id: 'discover', label: 'India & Nearby', icon: MapPin },
    { id: 'hub', label: 'Super Arena', icon: LayoutGrid },
    { id: 'chat', label: 'Messages', icon: MessageSquare, badge: unreadMessagesCount },
    { id: 'calls', label: 'Recents', icon: History },
    { id: 'assistant', label: 'AI Finder', icon: Sparkles },
    { id: 'upgrade', label: 'Plans', icon: Crown },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const mobileTabs = navItems.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#F5F7FC] dark:bg-[#0B0F24] text-[#10152F] dark:text-slate-100 flex flex-col">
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
                />
              )}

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

              {view === 'upgrade' && (
                <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8">
                  <PaymentPlanContent
                    currentUser={profile}
                    calls={calls}
                    reason={callsLeft === 0 && !isPro ? 'limit_reached' : 'voluntary'}
                    onUpgraded={(updatedUser) => {
                      refreshSessionUser(updatedUser);
                      showToast('BharatConnect Pro activated! Unlimited calling unlocked.');
                      setView('home');
                    }}
                  />
                </div>
              )}

              {view === 'settings' && (
                <SettingsView
                  onNavigate={setView}
                  onOpenUpgrade={() => setView('upgrade')}
                />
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
                  <span className="mt-1">{item.label}</span>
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
            username={profile.username}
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
        onSwitchCamera={() => void switchCamera()}
        onChangeVideoQuality={(preset) => void setVideoQuality(preset)}
        onSendReaction={sendInCallReaction}
      />

      {/* Action Feedback Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-4 right-4 z-50 rounded-xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 text-sm shadow-xl border border-slate-700"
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
