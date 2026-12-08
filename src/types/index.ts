import type { Timestamp } from 'firebase/firestore';

export type GenderOption = 'prefer_not_to_say' | 'male' | 'female' | 'non_binary' | 'other';
export type AccountStatus = 'active' | 'suspended';
export type ProfileVisibility = 'everyone' | 'connections_only';

export interface UserPrivacySettings {
  profileVisibility: ProfileVisibility;
  showOnlineStatus: boolean;
  allowCallsFrom: 'everyone' | 'connections_only';
  allowMessagesFrom: 'everyone' | 'connections_only';
}

export type PlanTier = 'free' | 'pro';

export interface UserProfile {
  uid: string;
  connectNumber?: string;
  callsUsed?: number;
  planTier?: PlanTier;
  planExpiresAt?: number;
  fullName: string;
  username: string;
  usernameLower: string;
  photoURL?: string;
  ageVerified18Plus: boolean;
  gender?: GenderOption;
  country: string;
  state: string;
  district: string;
  city: string;
  language: string;
  bio?: string;
  age?: number;
  interests?: string[];
  education?: string;
  profession?: string;
  lookingForMarriage?: boolean;
  hideLocationDiscovery?: boolean;
  isOnline: boolean;
  lastSeen?: Timestamp;
  privacy?: UserPrivacySettings;
  isVerified: boolean;
  accountStatus: AccountStatus;
  referralCount?: number;
  referredByUid?: string;
  moodStatus?: string;
  voiceIntroUrl?: string;
  dailyStreak?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserNotificationPrefs {
  browserNotifications: boolean;
  messages: boolean;
  calls: boolean;
  friendRequests: boolean;
  soundEnabled: boolean;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  age: number;
  fcmToken?: string;
  notificationPrefs?: UserNotificationPrefs;
  updatedAt?: Timestamp;
}

export interface UserSecurityConfig {
  uid: string;
  totpEnabled: boolean;
  totpSecret: string;
  updatedAt?: Timestamp;
}

export interface ParticipantMeta {
  fullName: string;
  username: string;
  photoURL?: string;
}

export type MessageType = 'text' | 'image' | 'video' | 'audio' | 'file';

export interface Conversation {
  id: string;
  participantIds: string[];
  participantMeta: Record<string, ParticipantMeta>;
  lastMessageText?: string;
  lastMessageType?: MessageType;
  lastMessageAt?: Timestamp;
  lastSenderId?: string;
  typing?: Record<string, boolean>;
  unreadCounts?: Record<string, number>;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MessageReply {
  messageId: string;
  senderName: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  participantIds: string[];
  type: MessageType;
  text?: string;
  mediaUrl?: string;
  fileName?: string;
  fileSize?: number;
  replyTo?: MessageReply;
  readBy: string[];
  deletedForAll: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'rejected' | 'missed';

export interface CallSession {
  id: string;
  callerId: string;
  calleeId: string;
  participantIds: string[];
  callerName: string;
  callerPhoto?: string;
  calleeName: string;
  calleePhoto?: string;
  callType: CallType;
  status: CallStatus;
  offer?: { type: string; sdp: string };
  answer?: { type: string; sdp: string };
  callerCandidates?: RTCIceCandidateInit[];
  calleeCandidates?: RTCIceCandidateInit[];
  durationSeconds?: number;
  startedAt?: Timestamp;
  endedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StateLeaderboardEntry {
  state: string;
  topDistrict: string;
  onlineCount: number;
  visitsCount: number;
  callsCount: number;
  score: number;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  toUid: string;
  participantIds: string[];
  fromName: string;
  fromUsername: string;
  fromPhoto?: string;
  toName: string;
  toUsername: string;
  toPhoto?: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Connection {
  id: string;
  userIds: string[];
  createdAt?: Timestamp;
}

export interface FollowRecord {
  id: string;
  followerId: string;
  followingId: string;
  createdAt?: Timestamp;
}

export interface BlockedUser {
  id: string;
  blockerId: string;
  blockedId: string;
  blockedName: string;
  blockedUsername: string;
  createdAt?: Timestamp;
}

export type NotificationType =
  | 'message'
  | 'incoming_call'
  | 'missed_call'
  | 'friend_request'
  | 'request_accepted'
  | 'visitor_entered'
  | 'welcome_connect'
  | 'system_alert';

export interface VisitorStats {
  totalVisits: number;
  uniqueVisitors: number;
  activeVisitors: number;
  boysVisits: number;
  girlsVisits: number;
  onlineBoys: number;
  onlineGirls: number;
}

export interface LiveVisitorNotification {
  id: string;
  targetUid: string;
  actorUid: string;
  actorName: string;
  actorGender: 'male' | 'female';
  actorState: string;
  actorDistrict: string;
  actorCity: string;
  actorPhoto?: string;
  type: 'visitor_entered' | 'welcome_connect' | 'incoming_call' | 'message';
  title: string;
  body: string;
  read: boolean;
  createdAtMs: number;
}

export interface AppNotification {
  id: string;
  userId: string;
  actorUid: string;
  actorName?: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedId?: string;
  read: boolean;
  createdAt?: Timestamp;
}

export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'impersonation'
  | 'inappropriate_content'
  | 'underage'
  | 'other';

export interface AbuseReport {
  id: string;
  reporterId: string;
  reportedUid: string;
  reportedName: string;
  reason: ReportReason;
  details: string;
  conversationId?: string;
  status: 'open' | 'reviewed' | 'dismissed' | 'action_taken';
  reviewedBy?: string;
  adminNotes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdminSetting {
  announcementText?: string;
  announcementActive?: boolean;
  maintenanceMode?: boolean;
  turnUrls?: string;
  turnUsername?: string;
  turnCredential?: string;
  maxMessagesPerMinute?: number;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export type HubSubTab =
  | 'feed'
  | 'debates'
  | 'audio_rooms'
  | 'marriage'
  | 'communities'
  | 'games_career';

export interface SocialPostComment {
  id: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAtMs: number;
}

export interface SocialPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorState: string;
  authorPhoto?: string;
  content: string;
  mediaUrl?: string;
  category: 'Status' | 'India Story' | 'Friendship' | 'Entertainment' | 'Education' | 'Travel';
  hashtags: string[];
  visibility: 'public' | 'state' | 'friends';
  is24hStory: boolean;
  likedBy: string[];
  comments: SocialPostComment[];
  createdAtMs: number;
}

export interface DebateRoom {
  id: string;
  title: string;
  category:
    | 'Education'
    | 'Technology'
    | 'Sports'
    | 'Science'
    | 'Business'
    | 'Social'
    | 'Entertainment'
    | 'General Knowledge';
  visibility: 'public' | 'private';
  hostUid: string;
  hostName: string;
  speaker1Name: string;
  speaker2Name: string;
  votesFor: number;
  votesAgainst: number;
  votedBy: string[];
  audienceCount: number;
  comments: { id: string; authorName: string; text: string; createdAtMs: number }[];
  createdAtMs: number;
}

export interface AudioRoom {
  id: string;
  title: string;
  category:
    | 'Friendship'
    | 'Music'
    | 'Education'
    | 'Business'
    | 'Motivation'
    | 'Poetry'
    | 'Entertainment'
    | 'General';
  visibility: 'public' | 'private';
  hostUid: string;
  hostName: string;
  speakers: { uid: string; name: string; muted: boolean }[];
  listeners: { uid: string; name: string }[];
  raisedHands: { uid: string; name: string }[];
  createdAtMs: number;
}

export interface CommunityGroup {
  id: string;
  name: string;
  regionOrTopic: string;
  category: 'State' | 'District' | 'Students' | 'Business' | 'Tech' | 'Govt Jobs' | 'Travel' | 'Music';
  description: string;
  memberIds: string[];
  postsCount: number;
  createdAtMs: number;
}

export interface HubListing {
  id: string;
  section: 'education' | 'business' | 'jobs' | 'travel';
  title: string;
  subtitle: string;
  location: string;
  authorUid: string;
  authorName: string;
  createdAtMs: number;
}

export interface MarriageInterestRecord {
  id: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  toName: string;
  mode: 'interest' | 'five_min_meeting';
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
}

export interface HubStateSnapshot {
  posts: SocialPost[];
  debates: DebateRoom[];
  audioRooms: AudioRoom[];
  communities: CommunityGroup[];
  listings: HubListing[];
  marriageInterests: MarriageInterestRecord[];
}

export interface LobbyMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderGender: 'male' | 'female' | 'other';
  state: string;
  district: string;
  text: string;
  replyTo?: {
    id: string;
    senderName: string;
    text: string;
  };
  createdAtMs: number;
}

export interface AndroidReadinessStatus {
  origin: string;
  isHttps: boolean;
  packageName: string;
  sha256Configured: boolean;
  manifestUrl: string;
  assetLinksUrl: string;
}

export type AppView =
  | 'home'
  | 'discover'
  | 'hub'
  | 'chat'
  | 'calls'
  | 'assistant'
  | 'connections'
  | 'notifications'
  | 'promote'
  | 'upgrade'
  | 'settings'
  | 'admin';
