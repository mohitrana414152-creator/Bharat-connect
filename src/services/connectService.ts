import type { Timestamp } from 'firebase/firestore';
import type {
  AndroidReadinessStatus,
  AudioRoom,
  CallSession,
  CallType,
  ChatMessage,
  CommunityGroup,
  Conversation,
  DebateRoom,
  HubListing,
  HubStateSnapshot,
  LiveVisitorNotification,
  LobbyMessage,
  MarriageInterestRecord,
  MessageReply,
  MessageType,
  SocialPost,
  StateLeaderboardEntry,
  UserProfile,
  VisitorStats,
} from '../types';

export const FREE_CALL_LIMIT = 10;

function toTimestamp(ms?: number): Timestamp | undefined {
  if (!ms) return undefined;
  return {
    seconds: Math.floor(ms / 1000),
    nanoseconds: (ms % 1000) * 1_000_000,
    toDate: () => new Date(ms),
    toMillis: () => ms,
    isEqual: () => false,
    toJSON: () => ({ seconds: Math.floor(ms / 1000), nanoseconds: 0 }),
    valueOf: () => String(ms),
  } as unknown as Timestamp;
}

export function hydrateUser(raw: Record<string, unknown>): UserProfile {
  return {
    uid: String(raw.uid || ''),
    connectNumber: raw.connectNumber ? String(raw.connectNumber) : undefined,
    callsUsed: typeof raw.callsUsed === 'number' ? raw.callsUsed : 0,
    planTier: raw.planTier === 'pro' ? 'pro' : 'free',
    planExpiresAt: typeof raw.planExpiresAt === 'number' ? raw.planExpiresAt : undefined,
    fullName: String(raw.fullName || 'BharatConnect Member'),
    username: String(raw.username || 'member'),
    usernameLower: String(raw.usernameLower || 'member').toLowerCase(),
    photoURL: raw.photoURL ? String(raw.photoURL) : '',
    ageVerified18Plus: raw.ageVerified18Plus !== false,
    gender: (raw.gender as UserProfile['gender']) || 'prefer_not_to_say',
    country: String(raw.country || 'India'),
    state: String(raw.state || 'Maharashtra'),
    district: String(raw.district || 'Mumbai Suburban'),
    city: String(raw.city || 'Mumbai'),
    language: String(raw.language || 'Hindi'),
    bio: raw.bio ? String(raw.bio) : '',
    age: typeof raw.age === 'number' ? raw.age : 24,
    interests: Array.isArray(raw.interests)
      ? raw.interests.map((x) => String(x)).filter(Boolean)
      : ['Music', 'Cricket', 'Travel'],
    education: raw.education ? String(raw.education) : 'Graduate',
    profession: raw.profession ? String(raw.profession) : 'Member',
    lookingForMarriage: Boolean(raw.lookingForMarriage),
    hideLocationDiscovery: Boolean(raw.hideLocationDiscovery),
    isOnline: Boolean(raw.isOnline),
    lastSeen: toTimestamp(typeof raw.lastSeenMs === 'number' ? raw.lastSeenMs : undefined),
    isVerified: Boolean(raw.isVerified),
    accountStatus: raw.accountStatus === 'suspended' ? 'suspended' : 'active',
    referralCount: typeof raw.referralCount === 'number' ? raw.referralCount : 0,
    referredByUid: raw.referredByUid ? String(raw.referredByUid) : undefined,
    moodStatus: raw.moodStatus ? String(raw.moodStatus) : 'Free to Talk',
    voiceIntroUrl: raw.voiceIntroUrl ? String(raw.voiceIntroUrl) : undefined,
    dailyStreak: typeof raw.dailyStreak === 'number' ? raw.dailyStreak : 1,
    privacy: {
      profileVisibility: 'everyone',
      showOnlineStatus: true,
      allowCallsFrom: 'everyone',
      allowMessagesFrom: 'everyone',
    },
  };
}

export function hydrateConversation(raw: Record<string, unknown>): Conversation {
  return {
    id: String(raw.id || ''),
    participantIds: Array.isArray(raw.participantIds) ? (raw.participantIds as string[]) : [],
    participantMeta: (raw.participantMeta as Conversation['participantMeta']) || {},
    lastMessageText: raw.lastMessageText ? String(raw.lastMessageText) : undefined,
    lastMessageType: raw.lastMessageType as MessageType | undefined,
    lastMessageAt: toTimestamp(
      typeof raw.lastMessageAtMs === 'number' ? raw.lastMessageAtMs : undefined
    ),
    lastSenderId: raw.lastSenderId ? String(raw.lastSenderId) : undefined,
    typing: (raw.typing as Record<string, boolean>) || {},
    unreadCounts: (raw.unreadCounts as Record<string, number>) || {},
    createdAt: toTimestamp(typeof raw.createdAtMs === 'number' ? raw.createdAtMs : undefined),
    updatedAt: toTimestamp(typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : undefined),
  };
}

export function hydrateMessage(raw: Record<string, unknown>): ChatMessage {
  return {
    id: String(raw.id || ''),
    senderId: String(raw.senderId || ''),
    participantIds: Array.isArray(raw.participantIds) ? (raw.participantIds as string[]) : [],
    type: (raw.type as MessageType) || 'text',
    text: raw.text ? String(raw.text) : undefined,
    mediaUrl: raw.mediaUrl ? String(raw.mediaUrl) : undefined,
    fileName: raw.fileName ? String(raw.fileName) : undefined,
    fileSize: typeof raw.fileSize === 'number' ? raw.fileSize : undefined,
    replyTo: raw.replyTo as MessageReply | undefined,
    readBy: Array.isArray(raw.readBy) ? (raw.readBy as string[]) : [],
    deletedForAll: Boolean(raw.deletedForAll),
    createdAt: toTimestamp(typeof raw.createdAtMs === 'number' ? raw.createdAtMs : undefined),
    updatedAt: toTimestamp(typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : undefined),
  };
}

export function hydrateCall(raw: Record<string, unknown>): CallSession {
  return {
    id: String(raw.id || ''),
    callerId: String(raw.callerId || ''),
    calleeId: String(raw.calleeId || ''),
    participantIds: Array.isArray(raw.participantIds) ? (raw.participantIds as string[]) : [],
    callerName: String(raw.callerName || ''),
    callerPhoto: raw.callerPhoto ? String(raw.callerPhoto) : '',
    calleeName: String(raw.calleeName || ''),
    calleePhoto: raw.calleePhoto ? String(raw.calleePhoto) : '',
    callType: raw.callType === 'video' ? 'video' : 'audio',
    status: (raw.status as CallSession['status']) || 'ringing',
    offer: raw.offer as CallSession['offer'],
    answer: raw.answer as CallSession['answer'],
    callerCandidates: Array.isArray(raw.callerCandidates)
      ? (raw.callerCandidates as RTCIceCandidateInit[])
      : undefined,
    calleeCandidates: Array.isArray(raw.calleeCandidates)
      ? (raw.calleeCandidates as RTCIceCandidateInit[])
      : undefined,
    durationSeconds: typeof raw.durationSeconds === 'number' ? raw.durationSeconds : undefined,
    createdAt: toTimestamp(typeof raw.createdAtMs === 'number' ? raw.createdAtMs : undefined),
    updatedAt: toTimestamp(typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : undefined),
  };
}

export function formatConnectNumber(num?: string): string {
  const digits = (num || '').replace(/\D/g, '');
  if (digits.length !== 10) return num || '';
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 10)}`;
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = new Error(
      typeof data.message === 'string'
        ? data.message
        : typeof data.error === 'string'
          ? data.error
          : `Request failed (${res.status})`
    ) as Error & { code?: string; status?: number };
    if (typeof data.error === 'string') err.code = data.error;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function registerOrSyncSession(
  payload: Partial<UserProfile>
): Promise<UserProfile> {
  const data = await apiJson<{ user: Record<string, unknown> }>('/api/session', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return hydrateUser(data.user);
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  const data = await apiJson<{ users: Record<string, unknown>[] }>('/api/users');
  return data.users.map(hydrateUser);
}

export async function lookupUserByNumberOrHandle(query: string): Promise<UserProfile> {
  const data = await apiJson<{ user: Record<string, unknown> }>(
    `/api/lookup?q=${encodeURIComponent(query.trim())}`
  );
  return hydrateUser(data.user);
}

export async function upgradeCallingPlan(
  uid: string,
  planId: 'starter_20' | 'pro_50',
  utr: string
): Promise<UserProfile> {
  const data = await apiJson<{ user: Record<string, unknown> }>('/api/plan/upgrade', {
    method: 'POST',
    body: JSON.stringify({ uid, planId, utr }),
  });
  return hydrateUser(data.user);
}

export async function joinLiveMatch(
  uid: string,
  mode: 'audio' | 'video' | 'chat',
  region?: {
    state?: string;
    district?: string;
    preferredGender?: 'any' | 'male' | 'female';
    myGender?: string;
  }
): Promise<
  | { status: 'matched'; peer: UserProfile; mode: 'audio' | 'video' | 'chat'; initiatorUid: string }
  | { status: 'searching'; queueSize: number; onlineCount: number }
> {
  const data = await apiJson<Record<string, unknown>>('/api/match/join', {
    method: 'POST',
    body: JSON.stringify({
      uid,
      mode,
      state: region?.state && region.state !== 'All' ? region.state : undefined,
      district: region?.district && region.district !== 'All' ? region.district : undefined,
      preferredGender: region?.preferredGender || 'any',
      myGender: region?.myGender,
    }),
  });
  if (data.status === 'matched' && data.peer && typeof data.peer === 'object') {
    return {
      status: 'matched',
      peer: hydrateUser(data.peer as Record<string, unknown>),
      mode: (data.mode as 'audio' | 'video' | 'chat') || mode,
      initiatorUid: String(data.initiatorUid || uid),
    };
  }
  return {
    status: 'searching',
    queueSize: typeof data.queueSize === 'number' ? data.queueSize : 1,
    onlineCount: typeof data.onlineCount === 'number' ? data.onlineCount : 0,
  };
}

export async function leaveLiveMatch(uid: string): Promise<void> {
  await apiJson('/api/match/leave', {
    method: 'POST',
    body: JSON.stringify({ uid }),
  }).catch(() => {});
}

export async function fetchUserConversations(uid: string): Promise<Conversation[]> {
  const data = await apiJson<{ conversations: Record<string, unknown>[] }>(
    `/api/conversations?uid=${encodeURIComponent(uid)}`
  );
  return data.conversations.map(hydrateConversation);
}

export async function ensureDirectConversation(
  callerUid: string,
  targetUid: string
): Promise<Conversation> {
  const data = await apiJson<{ conversation: Record<string, unknown> }>(
    '/api/conversations/ensure',
    {
      method: 'POST',
      body: JSON.stringify({ callerUid, targetUid }),
    }
  );
  return hydrateConversation(data.conversation);
}

export async function fetchMessages(conversationId: string, uid: string): Promise<ChatMessage[]> {
  const data = await apiJson<{ messages: Record<string, unknown>[] }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages?uid=${encodeURIComponent(uid)}`
  );
  return data.messages.map(hydrateMessage);
}

export async function sendDirectMessage(params: {
  conversationId: string;
  senderId: string;
  type: MessageType;
  text?: string;
  mediaUrl?: string;
  fileName?: string;
  fileSize?: number;
  replyTo?: MessageReply;
}): Promise<{ message: ChatMessage; conversation: Conversation }> {
  const data = await apiJson<{
    message: Record<string, unknown>;
    conversation: Record<string, unknown>;
  }>(`/api/conversations/${encodeURIComponent(params.conversationId)}/messages`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return {
    message: hydrateMessage(data.message),
    conversation: hydrateConversation(data.conversation),
  };
}

export async function markDirectMessagesRead(conversationId: string, uid: string): Promise<void> {
  await apiJson(`/api/conversations/${encodeURIComponent(conversationId)}/read`, {
    method: 'POST',
    body: JSON.stringify({ uid }),
  }).catch(() => {});
}

export async function setDirectTyping(
  conversationId: string,
  uid: string,
  isTyping: boolean
): Promise<void> {
  await apiJson(`/api/conversations/${encodeURIComponent(conversationId)}/typing`, {
    method: 'POST',
    body: JSON.stringify({ uid, isTyping }),
  }).catch(() => {});
}

export async function deleteDirectMessage(
  conversationId: string,
  messageId: string,
  uid: string
): Promise<void> {
  await apiJson(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
    {
      method: 'DELETE',
      body: JSON.stringify({ uid }),
    }
  );
}

export async function uploadDirectMedia(uid: string, file: File | Blob, fileName: string): Promise<string> {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('File size exceeds the 10 MB upload limit.');
  }
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const dataBase64 = btoa(binary);
  const data = await apiJson<{ url: string }>('/api/upload', {
    method: 'POST',
    body: JSON.stringify({
      uid,
      fileName,
      mimeType: file.type || 'application/octet-stream',
      dataBase64,
    }),
  });
  return data.url;
}

export async function fetchUserCalls(uid: string): Promise<CallSession[]> {
  const data = await apiJson<{ calls: Record<string, unknown>[] }>(
    `/api/calls?uid=${encodeURIComponent(uid)}`
  );
  return data.calls.map(hydrateCall);
}

export async function createDirectCall(params: {
  callerId: string;
  calleeId: string;
  callType: CallType;
}): Promise<{ call: CallSession; user: UserProfile }> {
  const data = await apiJson<{
    call: Record<string, unknown>;
    user: Record<string, unknown>;
  }>('/api/calls', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return {
    call: hydrateCall(data.call),
    user: hydrateUser(data.user),
  };
}

export async function updateDirectCall(
  callId: string,
  payload: Partial<Pick<CallSession, 'offer' | 'answer' | 'status' | 'durationSeconds'>>
): Promise<CallSession> {
  const data = await apiJson<{ call: Record<string, unknown> }>(
    `/api/calls/${encodeURIComponent(callId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return hydrateCall(data.call);
}

export async function sendIceCandidateSignal(
  callId: string,
  senderId: string,
  candidate: RTCIceCandidateInit
): Promise<void> {
  await apiJson(`/api/calls/${encodeURIComponent(callId)}/candidate`, {
    method: 'POST',
    body: JSON.stringify({ senderId, candidate }),
  }).catch(() => {});
}

export async function fetchIceConfig(): Promise<{ iceServers: RTCIceServer[] }> {
  return apiJson<{ iceServers: RTCIceServer[] }>('/api/calls/ice-config');
}

export async function fetchCallSession(callId: string): Promise<CallSession> {
  const data = await apiJson<{ call: Record<string, unknown> }>(
    `/api/calls/${encodeURIComponent(callId)}`
  );
  return hydrateCall(data.call);
}

export async function fetchStateLeaderboard(): Promise<StateLeaderboardEntry[]> {
  const data = await apiJson<{ leaderboard: StateLeaderboardEntry[] }>('/api/leaderboard');
  return Array.isArray(data.leaderboard) ? data.leaderboard : [];
}

export interface PaymentIntentPayload {
  planId: 'starter_20' | 'pro_50';
  amount: number;
  planLabel: string;
  tr: string;
  upiUrl: string;
  phonepeUrl: string;
  gpayUrl: string;
  paytmUrl: string;
  androidPhonepeIntent: string;
  androidGpayIntent: string;
  androidPaytmIntent: string;
  launchUrls?: {
    phonepe: string;
    gpay: string;
    paytm: string;
    upi: string;
  };
  qrDataUrl: string;
}

export async function fetchPaymentIntent(
  planId: 'starter_20' | 'pro_50'
): Promise<PaymentIntentPayload> {
  return apiJson<PaymentIntentPayload>(
    `/api/payment/intent?planId=${encodeURIComponent(planId)}`
  );
}

// -----------------------------------------------------------------------------
// Super App Arena & Hubs API Helpers
// -----------------------------------------------------------------------------
export async function fetchHubState(): Promise<HubStateSnapshot> {
  return apiJson<HubStateSnapshot>('/api/hub/state');
}

export async function createSocialPost(payload: {
  uid: string;
  content: string;
  category: SocialPost['category'];
  hashtags?: string;
  visibility?: SocialPost['visibility'];
  is24hStory?: boolean;
  mediaUrl?: string;
}): Promise<SocialPost> {
  const data = await apiJson<{ post: SocialPost }>('/api/hub/posts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.post;
}

export async function toggleSocialPostLike(postId: string, uid: string): Promise<SocialPost> {
  const data = await apiJson<{ post: SocialPost }>(
    `/api/hub/posts/${encodeURIComponent(postId)}/like`,
    { method: 'POST', body: JSON.stringify({ uid }) }
  );
  return data.post;
}

export async function commentSocialPost(
  postId: string,
  uid: string,
  text: string
): Promise<SocialPost> {
  const data = await apiJson<{ post: SocialPost }>(
    `/api/hub/posts/${encodeURIComponent(postId)}/comment`,
    { method: 'POST', body: JSON.stringify({ uid, text }) }
  );
  return data.post;
}

export async function createDebateRoom(payload: {
  uid: string;
  title: string;
  category: DebateRoom['category'];
  visibility?: 'public' | 'private';
}): Promise<DebateRoom> {
  const data = await apiJson<{ room: DebateRoom }>('/api/hub/debates', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.room;
}

export async function voteDebateRoom(
  roomId: string,
  uid: string,
  side: 'for' | 'against'
): Promise<DebateRoom> {
  const data = await apiJson<{ room: DebateRoom }>(
    `/api/hub/debates/${encodeURIComponent(roomId)}/vote`,
    { method: 'POST', body: JSON.stringify({ uid, side }) }
  );
  return data.room;
}

export async function commentDebateRoom(
  roomId: string,
  uid: string,
  text: string
): Promise<DebateRoom> {
  const data = await apiJson<{ room: DebateRoom }>(
    `/api/hub/debates/${encodeURIComponent(roomId)}/comment`,
    { method: 'POST', body: JSON.stringify({ uid, text }) }
  );
  return data.room;
}

export async function createAudioRoom(payload: {
  uid: string;
  title: string;
  category: AudioRoom['category'];
  visibility?: 'public' | 'private';
}): Promise<AudioRoom> {
  const data = await apiJson<{ room: AudioRoom }>('/api/hub/audio-rooms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.room;
}

export async function audioRoomAction(
  roomId: string,
  uid: string,
  action: 'join_listener' | 'leave' | 'raise_hand' | 'toggle_mute' | 'promote_speaker',
  targetUid?: string
): Promise<AudioRoom> {
  const data = await apiJson<{ room: AudioRoom }>(
    `/api/hub/audio-rooms/${encodeURIComponent(roomId)}/action`,
    { method: 'POST', body: JSON.stringify({ uid, action, targetUid }) }
  );
  return data.room;
}

export async function createCommunityGroup(payload: {
  uid: string;
  name: string;
  regionOrTopic: string;
  category: string;
  description: string;
}): Promise<CommunityGroup> {
  const data = await apiJson<{ community: CommunityGroup }>('/api/hub/communities', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.community;
}

export async function toggleCommunityJoin(
  communityId: string,
  uid: string
): Promise<CommunityGroup> {
  const data = await apiJson<{ community: CommunityGroup }>(
    `/api/hub/communities/${encodeURIComponent(communityId)}/join`,
    { method: 'POST', body: JSON.stringify({ uid }) }
  );
  return data.community;
}

export async function createHubListing(payload: {
  uid: string;
  section: HubListing['section'];
  title: string;
  subtitle: string;
  location: string;
}): Promise<HubListing> {
  const data = await apiJson<{ listing: HubListing }>('/api/hub/listings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.listing;
}

export async function sendMarriageInterest(payload: {
  fromUid: string;
  toUid: string;
  mode: 'interest' | 'five_min_meeting';
}): Promise<MarriageInterestRecord> {
  const data = await apiJson<{ record: MarriageInterestRecord }>('/api/hub/marriage-interest', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function respondMarriageInterest(
  recordId: string,
  uid: string,
  status: 'accepted' | 'declined'
): Promise<MarriageInterestRecord> {
  const data = await apiJson<{ record: MarriageInterestRecord }>(
    `/api/hub/marriage-interest/${encodeURIComponent(recordId)}/respond`,
    { method: 'POST', body: JSON.stringify({ uid, status }) }
  );
  return data.record;
}

export interface AiSmartSearchFilters {
  state?: string;
  language?: string;
  preferredGender?: 'any' | 'male' | 'female';
  interestKeyword?: string;
  summary?: string;
}

export async function callAiAssistant(payload: {
  mode: 'translate' | 'smart_search' | 'debate_topics' | 'chat';
  text: string;
  targetLanguage?: string;
}): Promise<{
  mode: string;
  translatedText?: string;
  targetLanguage?: string;
  filters?: AiSmartSearchFilters;
  result?: string;
  aiLabeled?: boolean;
}> {
  return apiJson('/api/ai/assist', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchVisitorStats(uid: string): Promise<{
  stats: VisitorStats;
  notifications: LiveVisitorNotification[];
}> {
  return apiJson(`/api/visitors/stats?uid=${encodeURIComponent(uid)}`);
}

export async function confirmVisitorEntry(payload: {
  uid: string;
  gender: 'male' | 'female';
  fullName?: string;
  state?: string;
  district?: string;
  city?: string;
  entrySessionId?: string;
  referredByUid?: string;
}): Promise<{
  user: UserProfile;
  stats: VisitorStats;
  welcomeNotification: LiveVisitorNotification;
  broadcastNotification: LiveVisitorNotification;
  recentNotifications: LiveVisitorNotification[];
}> {
  const data = await apiJson<{
    user: Record<string, unknown>;
    stats: VisitorStats;
    welcomeNotification: LiveVisitorNotification;
    broadcastNotification: LiveVisitorNotification;
    recentNotifications: LiveVisitorNotification[];
  }>('/api/visitors/enter', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ...data,
    user: hydrateUser(data.user),
  };
}

export async function quickConnectMatch(
  uid: string,
  mode: 'audio' | 'video' | 'chat',
  region?: {
    state?: string;
    preferredGender?: 'any' | 'male' | 'female';
  }
): Promise<
  | { status: 'matched'; peer: UserProfile; mode: 'audio' | 'video' | 'chat'; source?: string }
  | { status: 'searching'; queueSize: number; onlineCount: number }
> {
  const data = await apiJson<Record<string, unknown>>('/api/match/quick', {
    method: 'POST',
    body: JSON.stringify({
      uid,
      mode,
      state: region?.state && region.state !== 'All' ? region.state : undefined,
      preferredGender: region?.preferredGender || 'any',
    }),
  });
  if (data.status === 'matched' && data.peer && typeof data.peer === 'object') {
    return {
      status: 'matched',
      peer: hydrateUser(data.peer as Record<string, unknown>),
      mode: (data.mode as 'audio' | 'video' | 'chat') || mode,
      source: typeof data.source === 'string' ? data.source : undefined,
    };
  }
  return {
    status: 'searching',
    queueSize: typeof data.queueSize === 'number' ? data.queueSize : 1,
    onlineCount: typeof data.onlineCount === 'number' ? data.onlineCount : 0,
  };
}

export async function fetchLobbyMessages(): Promise<LobbyMessage[]> {
  const data = await apiJson<{ messages: LobbyMessage[] }>('/api/lobby');
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function postLobbyMessage(payload: {
  uid: string;
  text: string;
  replyTo?: { id: string; senderName: string; text: string };
}): Promise<LobbyMessage> {
  const data = await apiJson<{ message: LobbyMessage }>('/api/lobby', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.message;
}

export async function fetchAndroidReadiness(): Promise<AndroidReadinessStatus> {
  return apiJson<AndroidReadinessStatus>('/api/android/status');
}
