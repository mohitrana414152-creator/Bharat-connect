import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FREE_CALL_LIMIT = 10;
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DEFAULT_PUBLIC_ORIGIN = 'https://ais-pre-wwfzj5sp2s2ayjdj26voxb-619794468521.asia-east1.run.app';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface ServerUser {
  uid: string;
  connectNumber: string;
  callsUsed: number;
  planTier: 'free' | 'pro';
  planExpiresAt?: number;
  fullName: string;
  username: string;
  usernameLower: string;
  photoURL?: string;
  ageVerified18Plus: boolean;
  gender?: string;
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
  lastSeenMs: number;
  isVerified: boolean;
  accountStatus: 'active' | 'suspended';
  referralCount?: number;
  referredByUid?: string;
  moodStatus?: string;
  voiceIntroUrl?: string;
  dailyStreak?: number;
  lastStreakDate?: string;
}

interface ServerMessage {
  id: string;
  conversationId: string;
  senderId: string;
  participantIds: string[];
  type: 'text' | 'image' | 'video' | 'audio' | 'file';
  text?: string;
  mediaUrl?: string;
  fileName?: string;
  fileSize?: number;
  replyTo?: { messageId: string; senderName: string; text: string };
  readBy: string[];
  deletedForAll: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

interface ServerConversation {
  id: string;
  participantIds: string[];
  participantMeta: Record<string, { fullName: string; username: string; photoURL?: string }>;
  lastMessageText?: string;
  lastMessageType?: 'text' | 'image' | 'video' | 'audio' | 'file';
  lastMessageAtMs?: number;
  lastSenderId?: string;
  typing: Record<string, boolean>;
  unreadCounts: Record<string, number>;
  createdAtMs: number;
  updatedAtMs: number;
}

interface ServerCall {
  id: string;
  callerId: string;
  calleeId: string;
  participantIds: string[];
  callerName: string;
  callerPhoto?: string;
  calleeName: string;
  calleePhoto?: string;
  callType: 'audio' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'rejected' | 'missed';
  offer?: { type: string; sdp: string };
  answer?: { type: string; sdp: string };
  callerCandidates?: unknown[];
  calleeCandidates?: unknown[];
  durationSeconds?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

interface StoredMedia {
  id: string;
  mimeType: string;
  fileName: string;
  buffer: Buffer;
}

const users = new Map<string, ServerUser>();
const numberToUid = new Map<string, string>();
const conversations = new Map<string, ServerConversation>();
const messagesByConv = new Map<string, ServerMessage[]>();
const calls = new Map<string, ServerCall>();
const mediaStore = new Map<string, StoredMedia>();
const sseClients = new Map<string, Set<express.Response>>();
const matchQueue = new Map<
  string,
  {
    uid: string;
    mode: 'audio' | 'video' | 'chat';
    state?: string;
    district?: string;
    preferredGender?: 'any' | 'male' | 'female';
    joinedAtMs: number;
  }
>();

interface ServerNotification {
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

const VISITOR_STATS_FILE = path.join('/tmp', 'bharatconnect_visitor_stats.json');
const visitorStats = {
  totalVisits: 0,
  uniqueVisitorIds: new Set<string>(),
  boysVisits: 0,
  girlsVisits: 0,
};
const recordedEntrySessions = new Map<string, number>();
const liveNotifications: ServerNotification[] = [];

interface ServerLobbyMessage {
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
const lobbyMessages: ServerLobbyMessage[] = [];

try {
  if (fs.existsSync(VISITOR_STATS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(VISITOR_STATS_FILE, 'utf-8')) as {
      totalVisits?: number;
      uniqueVisitorIds?: string[];
      boysVisits?: number;
      girlsVisits?: number;
    };
    if (typeof raw.totalVisits === 'number' && raw.totalVisits >= 0) {
      visitorStats.totalVisits = raw.totalVisits;
    }
    if (Array.isArray(raw.uniqueVisitorIds)) {
      raw.uniqueVisitorIds.forEach((id) => {
        if (typeof id === 'string' && id) visitorStats.uniqueVisitorIds.add(id);
      });
    }
    if (typeof raw.boysVisits === 'number' && raw.boysVisits >= 0) {
      visitorStats.boysVisits = raw.boysVisits;
    }
    if (typeof raw.girlsVisits === 'number' && raw.girlsVisits >= 0) {
      visitorStats.girlsVisits = raw.girlsVisits;
    }
  }
} catch {
  // Ignore stats hydration error
}

function persistVisitorStats(): void {
  try {
    fs.writeFileSync(
      VISITOR_STATS_FILE,
      JSON.stringify({
        totalVisits: visitorStats.totalVisits,
        uniqueVisitorIds: Array.from(visitorStats.uniqueVisitorIds).slice(-5000),
        boysVisits: visitorStats.boysVisits,
        girlsVisits: visitorStats.girlsVisits,
      })
    );
  } catch {
    // Ignore read-only filesystem error
  }
}

function getVisitorStatsSnapshot() {
  const activeUsersList = Array.from(users.values()).filter((u) => u.isOnline);
  const activeVisitors = Math.max(sseClients.size, activeUsersList.length);
  return {
    totalVisits: visitorStats.totalVisits,
    uniqueVisitors: visitorStats.uniqueVisitorIds.size,
    activeVisitors,
    boysVisits: visitorStats.boysVisits,
    girlsVisits: visitorStats.girlsVisits,
    onlineBoys: activeUsersList.filter((u) => u.gender === 'male').length,
    onlineGirls: activeUsersList.filter((u) => u.gender === 'female').length,
  };
}

function getRecentNotificationsForUser(uid: string): ServerNotification[] {
  return liveNotifications
    .filter((n) => n.targetUid === 'all' || n.targetUid === uid)
    .slice(0, 40);
}

interface StateActivityBucket {
  state: string;
  districts: Map<string, number>;
  visits: number;
  calls: number;
}

const stateActivity = new Map<string, StateActivityBucket>();

function recordStateActivity(stateRaw: string, districtRaw: string, kind: 'visit' | 'call'): void {
  const state = sanitize(stateRaw, 80);
  if (!state) return;
  const district = sanitize(districtRaw, 80) || state;
  let bucket = stateActivity.get(state);
  if (!bucket) {
    bucket = { state, districts: new Map(), visits: 0, calls: 0 };
    stateActivity.set(state, bucket);
  }
  if (kind === 'visit') bucket.visits += 1;
  if (kind === 'call') bucket.calls += 1;
  bucket.districts.set(district, (bucket.districts.get(district) ?? 0) + 1);
}

function getStateLeaderboardSnapshot() {
  const onlineByState = new Map<string, { count: number; districts: Map<string, number> }>();
  for (const u of users.values()) {
    if (!u.state) continue;
    let entry = onlineByState.get(u.state);
    if (!entry) {
      entry = { count: 0, districts: new Map() };
      onlineByState.set(u.state, entry);
    }
    if (u.isOnline) entry.count += 1;
    if (u.district) {
      entry.districts.set(u.district, (entry.districts.get(u.district) ?? 0) + 1);
    }
  }

  const allStates = new Set<string>([...stateActivity.keys(), ...onlineByState.keys()]);
  const rows = Array.from(allStates).map((state) => {
    const bucket = stateActivity.get(state);
    const online = onlineByState.get(state);
    const onlineCount = online?.count ?? 0;
    const visitsCount = bucket?.visits ?? 0;
    const callsCount = bucket?.calls ?? 0;

    const mergedDistricts = new Map<string, number>();
    bucket?.districts.forEach((v, k) => mergedDistricts.set(k, (mergedDistricts.get(k) ?? 0) + v));
    online?.districts.forEach((v, k) => mergedDistricts.set(k, (mergedDistricts.get(k) ?? 0) + v));

    let topDistrict = state;
    let maxDistrictHits = -1;
    for (const [d, hits] of mergedDistricts.entries()) {
      if (hits > maxDistrictHits) {
        maxDistrictHits = hits;
        topDistrict = d;
      }
    }

    return {
      state,
      topDistrict,
      onlineCount,
      visitsCount,
      callsCount,
      score: onlineCount * 3 + callsCount * 2 + visitsCount,
    };
  });

  return rows
    .filter((r) => r.score > 0 || r.onlineCount > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
}

function computeNextStreak(existing?: ServerUser): { dailyStreak: number; lastStreakDate: string } {
  const todayStr = new Date().toISOString().slice(0, 10);
  if (!existing?.lastStreakDate) {
    return { dailyStreak: existing?.dailyStreak || 1, lastStreakDate: todayStr };
  }
  if (existing.lastStreakDate === todayStr) {
    return { dailyStreak: existing.dailyStreak || 1, lastStreakDate: todayStr };
  }
  const prevMs = Date.parse(`${existing.lastStreakDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  const diffDays = Math.round((todayMs - prevMs) / 86_400_000);
  const nextStreak = diffDays === 1 ? (existing.dailyStreak || 1) + 1 : 1;
  return { dailyStreak: nextStreak, lastStreakDate: todayStr };
}

const socialPosts: {
  id: string;
  authorUid: string;
  authorName: string;
  authorState: string;
  authorPhoto?: string;
  content: string;
  mediaUrl?: string;
  category: string;
  hashtags: string[];
  visibility: 'public' | 'state' | 'friends';
  is24hStory: boolean;
  likedBy: string[];
  comments: { id: string; authorUid: string; authorName: string; text: string; createdAtMs: number }[];
  createdAtMs: number;
}[] = [
  {
    id: 'post_seed_1',
    authorUid: 'system_himachal',
    authorName: 'Himachal Circle',
    authorState: 'Himachal Pradesh',
    content: 'Evening chai weather in Shimla and Dharamshala — looking for language exchange & travel buddies heading towards Spiti.',
    category: 'Travel',
    hashtags: ['#Himachal', '#TravelConnect', '#India'],
    visibility: 'public',
    is24hStory: true,
    likedBy: [],
    comments: [],
    createdAtMs: Date.now() - 1800_000,
  },
  {
    id: 'post_seed_2',
    authorUid: 'system_students',
    authorName: 'UPSC & SSC Study Circle',
    authorState: 'Delhi',
    content: 'Daily current affairs quiz and live speaking practice tonight at 8 PM IST in Audio Rooms.',
    category: 'Education',
    hashtags: ['#Education', '#StudyGroup', '#HindiEnglish'],
    visibility: 'public',
    is24hStory: false,
    likedBy: [],
    comments: [],
    createdAtMs: Date.now() - 3600_000,
  },
];

const debateRooms: {
  id: string;
  title: string;
  category: string;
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
}[] = [
  {
    id: 'debate_ai_india',
    title: 'Will Regional Language AI Transform Rural Education in India?',
    category: 'Education',
    visibility: 'public',
    hostUid: 'system_debate',
    hostName: 'BharatConnect Forum',
    speaker1Name: 'Team Supporting Motion',
    speaker2Name: 'Team Challenging Motion',
    votesFor: 14,
    votesAgainst: 6,
    votedBy: [],
    audienceCount: 28,
    comments: [],
    createdAtMs: Date.now() - 2400_000,
  },
  {
    id: 'debate_remote_work',
    title: 'Tier-2 & Tier-3 Cities Are India’s Next Tech Hubs',
    category: 'Technology',
    visibility: 'public',
    hostUid: 'system_debate',
    hostName: 'Startup Bharat',
    speaker1Name: 'Tier-2 Innovators',
    speaker2Name: 'Metro Hubs Team',
    votesFor: 19,
    votesAgainst: 8,
    votedBy: [],
    audienceCount: 34,
    comments: [],
    createdAtMs: Date.now() - 5400_000,
  },
];

const audioRooms: {
  id: string;
  title: string;
  category: string;
  visibility: 'public' | 'private';
  hostUid: string;
  hostName: string;
  speakers: { uid: string; name: string; muted: boolean }[];
  listeners: { uid: string; name: string }[];
  raisedHands: { uid: string; name: string }[];
  createdAtMs: number;
}[] = [
  {
    id: 'audio_hindi_english',
    title: 'Hindi – English Conversation & Friendship Lounge',
    category: 'Friendship',
    visibility: 'public',
    hostUid: 'system_host_1',
    hostName: 'Rohan Sharma',
    speakers: [{ uid: 'system_host_1', name: 'Rohan Sharma', muted: false }],
    listeners: [],
    raisedHands: [],
    createdAtMs: Date.now() - 1200_000,
  },
  {
    id: 'audio_poetry_night',
    title: 'Shayari, Acoustic Music & Open Mic Stage',
    category: 'Poetry',
    visibility: 'public',
    hostUid: 'system_host_2',
    hostName: 'Ananya Verma',
    speakers: [{ uid: 'system_host_2', name: 'Ananya Verma', muted: false }],
    listeners: [],
    raisedHands: [],
    createdAtMs: Date.now() - 2700_000,
  },
];

const communities: {
  id: string;
  name: string;
  regionOrTopic: string;
  category: string;
  description: string;
  memberIds: string[];
  postsCount: number;
  createdAtMs: number;
}[] = [
  {
    id: 'comm_himachal',
    name: 'Himachal Community',
    regionOrTopic: 'Himachal Pradesh',
    category: 'State',
    description: 'Connect across Shimla, Kangra, Mandi, Kullu & Solan for culture, travel & friendship.',
    memberIds: [],
    postsCount: 18,
    createdAtMs: Date.now() - 86400_000,
  },
  {
    id: 'comm_punjab',
    name: 'Punjab Community',
    regionOrTopic: 'Punjab',
    category: 'State',
    description: 'Chandigarh, Ludhiana, Amritsar & Jalandhar voices, music, and student connect.',
    memberIds: [],
    postsCount: 24,
    createdAtMs: Date.now() - 86400_000,
  },
  {
    id: 'comm_students',
    name: 'Students & Govt Jobs Connect',
    regionOrTopic: 'All India',
    category: 'Govt Jobs',
    description: 'UPSC, SSC, Banking & Engineering doubt solving, study rooms, and exam alerts.',
    memberIds: [],
    postsCount: 41,
    createdAtMs: Date.now() - 86400_000,
  },
  {
    id: 'comm_tech',
    name: 'Indian Tech & Founders',
    regionOrTopic: 'Bengaluru · Hyderabad · NCR',
    category: 'Tech',
    description: 'Software builders, startups, remote careers, and B2B mentorship.',
    memberIds: [],
    postsCount: 33,
    createdAtMs: Date.now() - 86400_000,
  },
];

const hubListings: {
  id: string;
  section: 'education' | 'business' | 'jobs' | 'travel';
  title: string;
  subtitle: string;
  location: string;
  authorUid: string;
  authorName: string;
  createdAtMs: number;
}[] = [
  {
    id: 'list_job_1',
    section: 'jobs',
    title: 'Full-Stack React & Node Developer (Remote India)',
    subtitle: 'Startup engineering team hiring across Tier-1 & Tier-2 cities · Video interviews available.',
    location: 'Bengaluru / Remote',
    authorUid: 'system_hr',
    authorName: 'BharatTech Hiring',
    createdAtMs: Date.now() - 7200_000,
  },
  {
    id: 'list_edu_1',
    section: 'education',
    title: 'Daily Spoken English & Hindi Fluency Study Group',
    subtitle: 'Peer conversation sessions every evening — zero judgement, structured practice.',
    location: 'All India Online',
    authorUid: 'system_edu',
    authorName: 'Bhasha Setu Mentors',
    createdAtMs: Date.now() - 6200_000,
  },
  {
    id: 'list_biz_1',
    section: 'business',
    title: 'MSME Digital Marketing & Exports Network',
    subtitle: 'Connect with verified regional suppliers, D2C founders, and local distributors.',
    location: 'Jaipur & Surat',
    authorUid: 'system_biz',
    authorName: 'Vyapar Bharat',
    createdAtMs: Date.now() - 5200_000,
  },
  {
    id: 'list_trv_1',
    section: 'travel',
    title: 'Manali – Leh Road Trip Companion Group (June)',
    subtitle: 'City-level planning & group meetup without sharing exact home coordinates.',
    location: 'Chandigarh -> Himachal',
    authorUid: 'system_trv',
    authorName: 'Himalayan Riders',
    createdAtMs: Date.now() - 4200_000,
  },
];

const marriageInterests: {
  id: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  toName: string;
  mode: 'interest' | 'five_min_meeting';
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
}[] = [];

function getHubSnapshot() {
  return {
    posts: socialPosts,
    debates: debateRooms,
    audioRooms,
    communities,
    listings: hubListings,
    marriageInterests,
  };
}

const ALLOWED_MEDIA_PREFIXES = ['image/', 'video/', 'audio/'];
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function normalizeDialNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits.slice(0, 10);
}

function generateUniqueConnectNumber(): string {
  for (let i = 0; i < 40; i++) {
    const suffix = crypto.randomInt(10000000, 99999999);
    const candidate = `70${suffix}`;
    if (!numberToUid.has(candidate)) {
      return candidate;
    }
  }
  return `7${Date.now().toString().slice(-9)}`;
}

function sanitize(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[<>]/g, '').slice(0, maxLen);
}

function emitToUser(uid: string, event: string, payload: unknown): void {
  const clients = sseClients.get(uid);
  if (!clients || clients.size === 0) return;
  const serialized = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(serialized);
    } catch {
      clients.delete(res);
    }
  }
}

function emitBroadcast(event: string, payload: unknown): void {
  const serialized = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const clients of sseClients.values()) {
    for (const res of clients) {
      try {
        res.write(serialized);
      } catch {
        clients.delete(res);
      }
    }
  }
}

function getConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

function getPublicUsersList(): ServerUser[] {
  return Array.from(users.values()).sort((a, b) => {
    if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
    return b.lastSeenMs - a.lastSeenMs;
  });
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      freeCallLimit: FREE_CALL_LIMIT,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      version: '2026.12-scroll-ai',
      founder: 'Rohit Rana',
    });
  });

  app.get('/api/maps/config', (_req, res) => {
    const apiKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.MAPS_API_KEY ||
      ''
    ).trim();
    res.json({ apiKey });
  });

  const resolvePublicOrigin = (req: express.Request): string => {
    const customDomain = process.env.PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');
    if (customDomain && /^https?:\/\//i.test(customDomain)) {
      return customDomain;
    }
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
    const host = forwardedHost || req.get('host') || '';
    const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
    const proto = forwardedProto || req.protocol || 'https';
    if (host && !host.startsWith('127.0.0.1') && !host.startsWith('localhost')) {
      return `${proto}://${host}`;
    }
    const envUrl = process.env.APP_URL?.trim().replace(/\/+$/, '');
    if (envUrl && envUrl !== 'MY_APP_URL') return envUrl;
    return DEFAULT_PUBLIC_ORIGIN;
  };

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const urls = [
      { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${origin}/?tab=discover`, changefreq: 'daily', priority: '0.9' },
      { loc: `${origin}/?tab=hub`, changefreq: 'daily', priority: '0.9' },
      { loc: `${origin}/?tab=calls`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${origin}/?tab=chat`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${origin}/?tab=assistant`, changefreq: 'weekly', priority: '0.7' },
      { loc: `${origin}/?tab=upgrade`, changefreq: 'weekly', priority: '0.7' },
    ];
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`);
  });

  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain').send(`User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${origin}/sitemap.xml
`);
  });

  app.get('/opensearch.xml', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/opensearchdescription+xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>BHARATCONNECT</ShortName>
  <Description>Connect India. Connect the World. Discover nearby people, chat live, and make HD voice &amp; video calls across India.</Description>
  <InputEncoding>UTF-8</InputEncoding>
  <Image width="192" height="192" type="image/png">${origin}/pwa-192x192.png</Image>
  <Url type="text/html" method="get" template="${origin}/?tab=discover&amp;q={searchTerms}" />
</OpenSearchDescription>
`);
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const packageName = process.env.ANDROID_PACKAGE_NAME?.trim() || 'in.bharatconnect.app';
    const rawFingerprints = process.env.ANDROID_SHA256_FINGERPRINT?.trim() || '';
    const fingerprints = rawFingerprints
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints:
            fingerprints.length > 0
              ? fingerprints
              : ['REPLACE_WITH_PLAY_CONSOLE_APP_SIGNING_SHA256_FINGERPRINT'],
        },
      },
    ]);
  });

  app.get('/api/android/status', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const packageName = process.env.ANDROID_PACKAGE_NAME?.trim() || 'in.bharatconnect.app';
    const sha256Configured = Boolean(process.env.ANDROID_SHA256_FINGERPRINT?.trim());
    res.json({
      origin,
      isHttps: origin.startsWith('https://'),
      packageName,
      sha256Configured,
      manifestUrl: `${origin}/manifest.webmanifest`,
      assetLinksUrl: `${origin}/.well-known/assetlinks.json`,
    });
  });

  app.get('/llms.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res.type('text/markdown; charset=utf-8').send(`# BharatConnect

> Instant voice calling, HD video matching, and real-time multimedia chat across all 28 Indian States, 8 Union Territories, and Districts—with zero sign-in required.

## Core Features
- [Live Voice & HD Video Match](${origin}/?tab=home): Match live by Boy/Girl preference and Indian State or District.
- [State & District Explorer](${origin}/?tab=discover): Browse online callers across Indian States, Union Territories, and Districts.
- [Recent Calls & Reconnect](${origin}/?tab=calls): Reconnect with past voice and video callers.
- [Real-Time Chat](${origin}/?tab=chat): Free instant messaging with photos, voice notes, and attachments.
- [Usage & Plans](${origin}/?tab=upgrade): Includes 10 free calls followed by optional ₹20 (7-day) or ₹50 (30-day) unlimited calling plans.

## Technical Notes
- Installable Progressive Web App (PWA) for Android Chrome, iOS Safari, and Desktop.
- Works directly in the browser with no account sign-in barrier.
`);
  });

  // SSE stream for real-time signaling, chat & presence
  app.get('/api/events', (req, res) => {
    const uid = sanitize(req.query.uid, 128);
    if (!uid) {
      res.status(400).json({ error: 'Missing uid' });
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ uid })}\n\n`);

    let set = sseClients.get(uid);
    if (!set) {
      set = new Set();
      sseClients.set(uid, set);
    }
    set.add(res);

    const existingUser = users.get(uid);
    if (existingUser) {
      existingUser.isOnline = true;
      existingUser.lastSeenMs = Date.now();
      emitBroadcast('users_updated', { users: getPublicUsersList() });
    }

    // Send live visitor stats, notifications & public lobby messages to newly connected client
    res.write(`event: visitor_stats\ndata: ${JSON.stringify({ stats: getVisitorStatsSnapshot() })}\n\n`);
    res.write(
      `event: leaderboard_updated\ndata: ${JSON.stringify({ leaderboard: getStateLeaderboardSnapshot() })}\n\n`
    );
    res.write(
      `event: notifications_sync\ndata: ${JSON.stringify({ notifications: getRecentNotificationsForUser(uid) })}\n\n`
    );
    res.write(
      `event: lobby_sync\ndata: ${JSON.stringify({ messages: lobbyMessages.slice(-60) })}\n\n`
    );
    emitBroadcast('visitor_stats', { stats: getVisitorStatsSnapshot() });
    emitBroadcast('leaderboard_updated', { leaderboard: getStateLeaderboardSnapshot() });

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(heartbeat);
      set?.delete(res);
      if (set && set.size === 0) {
        sseClients.delete(uid);
        matchQueue.delete(uid);
        const u = users.get(uid);
        if (u) {
          u.isOnline = false;
          u.lastSeenMs = Date.now();
          emitBroadcast('users_updated', { users: getPublicUsersList() });
        }
        emitBroadcast('visitor_stats', { stats: getVisitorStatsSnapshot() });
      }
    });
  });

  // Live Visitor Count & Notifications Endpoints
  app.get('/api/visitors/stats', (req, res) => {
    const uid = sanitize(req.query.uid, 128);
    res.json({
      stats: getVisitorStatsSnapshot(),
      notifications: uid ? getRecentNotificationsForUser(uid) : liveNotifications.slice(0, 25),
    });
  });

  app.get('/api/leaderboard', (_req, res) => {
    res.json({ leaderboard: getStateLeaderboardSnapshot() });
  });

  app.post('/api/visitors/enter', (req, res) => {
    const body = req.body ?? {};
    const uid = sanitize(body.uid, 128);
    const gender = body.gender === 'female' ? 'female' : body.gender === 'male' ? 'male' : null;
    if (!uid || !gender) {
      res.status(400).json({ error: 'Please confirm whether you are Boy (Ladka) or Girl (Ladki).' });
      return;
    }

    const existing = users.get(uid);
    let connectNumber = existing?.connectNumber || generateUniqueConnectNumber();
    if (!existing) {
      numberToUid.set(connectNumber, uid);
    }

    const fullName =
      sanitize(body.fullName, 80) || existing?.fullName || `Member ${connectNumber.slice(-4)}`;
    const state = sanitize(body.state, 80) || existing?.state || 'Maharashtra';
    const district = sanitize(body.district, 80) || existing?.district || state;
    const city = sanitize(body.city, 80) || existing?.city || district;
    const username = existing?.username || `bc_${connectNumber.slice(-6)}`;

    const streakInfo = computeNextStreak(existing);

    const updatedUser: ServerUser = {
      uid,
      connectNumber,
      callsUsed: existing?.callsUsed ?? 0,
      planTier: existing?.planTier ?? 'free',
      planExpiresAt: existing?.planExpiresAt,
      fullName,
      username,
      usernameLower: username.toLowerCase(),
      photoURL: existing?.photoURL || '',
      ageVerified18Plus: existing?.ageVerified18Plus ?? true,
      gender,
      country: existing?.country || 'India',
      state,
      district,
      city,
      language: existing?.language || 'Hindi',
      bio:
        existing?.bio ||
        'Available for instant voice, video, and chat on BharatConnect.',
      age: existing?.age ?? 24,
      interests: existing?.interests ?? ['Music', 'Cricket', 'Travel'],
      education: existing?.education || 'Graduate',
      profession: existing?.profession || 'Member',
      lookingForMarriage: existing?.lookingForMarriage ?? false,
      hideLocationDiscovery: existing?.hideLocationDiscovery ?? false,
      isOnline: true,
      lastSeenMs: Date.now(),
      isVerified: existing?.isVerified ?? false,
      accountStatus: 'active',
      referralCount: existing?.referralCount ?? 0,
      referredByUid: sanitize(body.referredByUid, 128) || existing?.referredByUid,
      moodStatus: existing?.moodStatus || 'Free to Talk',
      voiceIntroUrl: existing?.voiceIntroUrl,
      dailyStreak: streakInfo.dailyStreak,
      lastStreakDate: streakInfo.lastStreakDate,
    };

    users.set(uid, updatedUser);
    numberToUid.set(connectNumber, uid);

    const entrySessionId = sanitize(body.entrySessionId, 128) || `${uid}_${Math.floor(Date.now() / 60000)}`;
    const alreadyCounted = recordedEntrySessions.has(entrySessionId);
    if (!alreadyCounted) {
      recordedEntrySessions.set(entrySessionId, Date.now());
      if (recordedEntrySessions.size > 4000) {
        const oldestKey = recordedEntrySessions.keys().next().value;
        if (oldestKey) recordedEntrySessions.delete(oldestKey);
      }
      visitorStats.totalVisits += 1;
      visitorStats.uniqueVisitorIds.add(uid);
      if (gender === 'female') {
        visitorStats.girlsVisits += 1;
      } else {
        visitorStats.boysVisits += 1;
      }
      recordStateActivity(state, district, 'visit');
      const refUid = sanitize(body.referredByUid, 128);
      if (refUid && refUid !== uid) {
        const inviter = users.get(refUid);
        if (inviter) {
          inviter.referralCount = (inviter.referralCount ?? 0) + 1;
          users.set(refUid, inviter);
          emitToUser(refUid, 'plan_updated', { user: inviter });
        }
      }
      persistVisitorStats();
    }

    const stats = getVisitorStatsSnapshot();
    const genderTag = gender === 'female' ? 'Girl (Ladki)' : 'Boy (Ladka)';

    const welcomeNotification: ServerNotification = {
      id: `notif_welcome_${Date.now()}_${crypto.randomInt(100, 999)}`,
      targetUid: uid,
      actorUid: uid,
      actorName: fullName,
      actorGender: gender,
      actorState: state,
      actorDistrict: district,
      actorCity: city,
      actorPhoto: updatedUser.photoURL,
      type: 'welcome_connect',
      title: 'Swagat Hai! Jaldi se Connect Ho Jao',
      body: `Abhi ${stats.activeVisitors} log live online hain (${stats.onlineGirls} Girls · ${stats.onlineBoys} Boys) aur ab tak ${stats.totalVisits} log visit kar chuke hain. Live Voice/Video Call ya Chat shuru karein!`,
      read: false,
      createdAtMs: Date.now(),
    };

    const broadcastNotification: ServerNotification = {
      id: `notif_visit_${Date.now()}_${crypto.randomInt(100, 999)}`,
      targetUid: 'all',
      actorUid: uid,
      actorName: fullName,
      actorGender: gender,
      actorState: state,
      actorDistrict: district,
      actorCity: city,
      actorPhoto: updatedUser.photoURL,
      type: 'visitor_entered',
      title: `Naye ${genderTag} Online Aaye Hain!`,
      body: `${fullName} (${genderTag} · ${district}, ${state}) ne abhi BharatConnect join kiya hai — jaldi se Call ya Chat karein!`,
      read: false,
      createdAtMs: Date.now(),
    };

    liveNotifications.unshift(broadcastNotification);
    if (liveNotifications.length > 100) {
      liveNotifications.length = 100;
    }

    emitBroadcast('users_updated', { users: getPublicUsersList() });
    emitBroadcast('visitor_stats', { stats });
    emitBroadcast('leaderboard_updated', { leaderboard: getStateLeaderboardSnapshot() });
    emitBroadcast('visitor_alert', { notification: broadcastNotification, visitor: updatedUser });
    emitToUser(uid, 'visitor_alert', { notification: welcomeNotification, visitor: updatedUser });

    res.json({
      user: updatedUser,
      stats,
      welcomeNotification,
      broadcastNotification,
      recentNotifications: getRecentNotificationsForUser(uid),
    });
  });

  // Register or update instant guest session (no sign-in required)
  app.post('/api/session', (req, res) => {
    const body = req.body ?? {};
    const requestedUid = sanitize(body.uid, 128);
    const uid = requestedUid || `bc_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

    const existing = users.get(uid);
    let connectNumber = existing?.connectNumber || normalizeDialNumber(String(body.connectNumber || ''));
    if (connectNumber.length !== 10) {
      connectNumber = generateUniqueConnectNumber();
    } else {
      const owner = numberToUid.get(connectNumber);
      if (owner && owner !== uid) {
        connectNumber = generateUniqueConnectNumber();
      }
    }

    const rawName = sanitize(body.fullName || body.displayName, 80);
    const defaultName = `Member ${connectNumber.slice(-4)}`;
    const fullName = rawName || existing?.fullName || defaultName;
    const rawUsername = sanitize(body.username, 30).replace(/[^a-zA-Z0-9_]/g, '');
    const username = rawUsername || existing?.username || `bc_${connectNumber.slice(-6)}`;

    const parsedAge =
      typeof body.age === 'number' && body.age >= 13 && body.age <= 99
        ? Math.floor(body.age)
        : existing?.age ?? 24;
    const ageVerified18Plus =
      body.ageVerified18Plus === false || parsedAge < 18
        ? false
        : typeof body.ageVerified18Plus === 'boolean'
          ? body.ageVerified18Plus
          : existing?.ageVerified18Plus ?? true;

    const streakInfo = computeNextStreak(existing);

    const user: ServerUser = {
      uid,
      connectNumber,
      callsUsed: existing?.callsUsed ?? (typeof body.callsUsed === 'number' ? Math.max(0, Math.floor(body.callsUsed)) : 0),
      planTier: existing?.planTier ?? (body.planTier === 'pro' ? 'pro' : 'free'),
      planExpiresAt: existing?.planExpiresAt,
      fullName,
      username,
      usernameLower: username.toLowerCase(),
      photoURL: sanitize(body.photoURL, 1000) || existing?.photoURL || '',
      ageVerified18Plus,
      gender: sanitize(body.gender, 30) || existing?.gender || 'prefer_not_to_say',
      country: sanitize(body.country, 64) || existing?.country || 'India',
      state: sanitize(body.state, 80) || existing?.state || 'Maharashtra',
      district: sanitize(body.district, 80) || existing?.district || 'Mumbai Suburban',
      city: sanitize(body.city, 80) || existing?.city || 'Mumbai',
      language: sanitize(body.language, 40) || existing?.language || 'Hindi',
      bio: sanitize(body.bio, 280) || existing?.bio || 'Available for instant voice, video, and chat on BharatConnect.',
      age: parsedAge,
      interests: Array.isArray(body.interests)
        ? body.interests
            .map((item: unknown) => sanitize(item, 40))
            .filter(Boolean)
            .slice(0, 10)
        : existing?.interests ?? ['Music', 'Cricket', 'Travel'],
      education: sanitize(body.education, 80) || existing?.education || 'Graduate',
      profession: sanitize(body.profession, 80) || existing?.profession || 'Member',
      lookingForMarriage:
        typeof body.lookingForMarriage === 'boolean'
          ? body.lookingForMarriage
          : existing?.lookingForMarriage ?? false,
      hideLocationDiscovery:
        typeof body.hideLocationDiscovery === 'boolean'
          ? body.hideLocationDiscovery
          : existing?.hideLocationDiscovery ?? false,
      isOnline: true,
      lastSeenMs: Date.now(),
      isVerified: existing?.isVerified ?? false,
      accountStatus: 'active',
      referralCount: existing?.referralCount ?? 0,
      referredByUid: existing?.referredByUid,
      moodStatus: sanitize(body.moodStatus, 40) || existing?.moodStatus || 'Free to Talk',
      voiceIntroUrl: sanitize(body.voiceIntroUrl, 300) || existing?.voiceIntroUrl,
      dailyStreak: streakInfo.dailyStreak,
      lastStreakDate: streakInfo.lastStreakDate,
    };

    users.set(uid, user);
    numberToUid.set(connectNumber, uid);
    emitBroadcast('users_updated', { users: getPublicUsersList() });
    emitBroadcast('leaderboard_updated', { leaderboard: getStateLeaderboardSnapshot() });

    res.json({ user, freeCallLimit: FREE_CALL_LIMIT });
  });

  app.get('/api/users', (_req, res) => {
    res.json({ users: getPublicUsersList() });
  });

  app.get('/api/lookup', (req, res) => {
    const queryRaw = sanitize(req.query.q, 64);
    const dial = normalizeDialNumber(queryRaw);
    let target: ServerUser | undefined;

    if (dial.length === 10) {
      const uid = numberToUid.get(dial);
      if (uid) target = users.get(uid);
    }

    if (!target && queryRaw) {
      const lower = queryRaw.replace(/^@/, '').toLowerCase();
      target = Array.from(users.values()).find(
        (u) => u.usernameLower === lower || u.connectNumber === dial
      );
    }

    if (!target) {
      res.status(404).json({
        error: 'No active BharatConnect user found on this number. Share the app link so your contact opens BharatConnect and receives a 10-digit Connect Number.',
      });
      return;
    }

    res.json({ user: target });
  });

  const buildUpiLinks = (planRaw: unknown, originBase: string) => {
    const planId = planRaw === 'pro_50' ? 'pro_50' : 'starter_20';
    const amount = planId === 'pro_50' ? '50.00' : '20.00';
    const planLabel = planId === 'pro_50' ? 'Monthly Pro (30 Days)' : 'Starter Pass (7 Days)';
    const note = planId === 'pro_50' ? 'BharatConnect Monthly Pro' : 'BharatConnect Starter Pass';
    const vpa = (process.env.MERCHANT_UPI_VPA || '8091297503@ibl').trim();
    const payeeName = (process.env.MERCHANT_PAYEE_NAME || 'Raj').trim();
    const tr = `BC${Date.now().toString(36).toUpperCase()}`;

    const query = new URLSearchParams({
      pa: vpa,
      pn: payeeName,
      tn: note,
      am: amount,
      cu: 'INR',
      tr,
    }).toString();

    const fallbackEncoded = encodeURIComponent(`${originBase}/?tab=upgrade`);
    const upiUrl = `upi://pay?${query}`;
    const phonepeUrl = `phonepe://pay?${query}`;
    const gpayUrl = `tez://upi/pay?${query}`;
    const paytmUrl = `paytmmp://pay?${query}`;
    const androidPhonepeIntent = `intent://pay?${query}#Intent;scheme=upi;package=com.phonepe.app;S.browser_fallback_url=${fallbackEncoded};end`;
    const androidGpayIntent = `intent://pay?${query}#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;S.browser_fallback_url=${fallbackEncoded};end`;
    const androidPaytmIntent = `intent://pay?${query}#Intent;scheme=upi;package=net.one97.paytm;S.browser_fallback_url=${fallbackEncoded};end`;

    return {
      planId,
      amount,
      planLabel,
      tr,
      upiUrl,
      phonepeUrl,
      gpayUrl,
      paytmUrl,
      androidPhonepeIntent,
      androidGpayIntent,
      androidPaytmIntent,
      launchUrls: {
        phonepe: `/api/payment/launch?app=phonepe&planId=${planId}`,
        gpay: `/api/payment/launch?app=gpay&planId=${planId}`,
        paytm: `/api/payment/launch?app=paytm&planId=${planId}`,
        upi: `/api/payment/launch?app=upi&planId=${planId}`,
      },
    };
  };

  // Generate UPI deep-links (PhonePe, GPay, Paytm, Universal UPI) + amount-locked QR
  app.get('/api/payment/intent', async (req, res) => {
    const originBase = resolvePublicOrigin(req);
    const links = buildUpiLinks(req.query.planId, originBase);

    let qrDataUrl = '/assets/payment_qr.png';
    try {
      qrDataUrl = await QRCode.toDataURL(links.upiUrl, {
        width: 440,
        margin: 4,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#10152F',
          light: '#FFFFFF',
        },
      });
    } catch {
      qrDataUrl = '/assets/payment_qr.png';
    }

    res.json({
      planId: links.planId,
      amount: Number(links.amount),
      planLabel: links.planLabel,
      tr: links.tr,
      upiUrl: links.upiUrl,
      phonepeUrl: links.phonepeUrl,
      gpayUrl: links.gpayUrl,
      paytmUrl: links.paytmUrl,
      androidPhonepeIntent: links.androidPhonepeIntent,
      androidGpayIntent: links.androidGpayIntent,
      androidPaytmIntent: links.androidPaytmIntent,
      launchUrls: links.launchUrls,
      qrDataUrl,
    });
  });

  // Top-level safe redirect page that jumps straight into the selected UPI app (breaks out of iframe restrictions)
  app.get('/api/payment/launch', async (req, res) => {
    const rawApp = sanitize(req.query.app, 16);
    const appKey: 'phonepe' | 'gpay' | 'paytm' | 'upi' =
      rawApp === 'phonepe' || rawApp === 'gpay' || rawApp === 'paytm' ? rawApp : 'upi';
    const originBase = resolvePublicOrigin(req);
    const links = buildUpiLinks(req.query.planId, originBase);
    const ua = String(req.headers['user-agent'] || '');
    const isAndroid = /Android/i.test(ua);

    const appLabels = {
      phonepe: 'PhonePe',
      gpay: 'Google Pay',
      paytm: 'Paytm',
      upi: 'UPI App',
    } as const;

    const targetHref =
      appKey === 'phonepe'
        ? isAndroid
          ? links.androidPhonepeIntent
          : links.phonepeUrl
        : appKey === 'gpay'
          ? isAndroid
            ? links.androidGpayIntent
            : links.gpayUrl
          : appKey === 'paytm'
            ? isAndroid
              ? links.androidPaytmIntent
              : links.paytmUrl
            : links.upiUrl;

    let qrDataUrl = '/assets/payment_qr.png';
    try {
      qrDataUrl = await QRCode.toDataURL(links.upiUrl, {
        width: 320,
        margin: 3,
        color: { dark: '#10152F', light: '#FFFFFF' },
      });
    } catch {
      qrDataUrl = '/assets/payment_qr.png';
    }

    const safeAttrHref = targetHref.replace(/"/g, '&quot;');
    const label = appLabels[appKey];
    const amountText = `₹${Number(links.amount)}`;
    res.type('text/html; charset=utf-8').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Opening ${label} · BharatConnect</title>
  <style>
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#10152F; color:#fff; display:flex; min-height:100vh; align-items:center; justify-content:center; padding:20px; }
    .card { max-width:380px; width:100%; background:#181F44; border:1px solid rgba(255,255,255,.12); border-radius:24px; padding:24px; text-align:center; }
    .btn { display:block; width:100%; box-sizing:border-box; padding:14px 18px; border-radius:14px; font-weight:700; text-decoration:none; margin-top:14px; }
    .primary { background:linear-gradient(90deg,#6C4DFF,#3287FF); color:#fff; }
    .ghost { background:rgba(255,255,255,.08); color:#e2e8f0; border:1px solid rgba(255,255,255,.15); }
    img { width:190px; height:190px; background:#fff; padding:8px; border-radius:16px; margin:16px auto 4px; display:block; }
    p { font-size:13px; color:#cbd5e1; line-height:1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h1 style="margin:0 0 8px;font-size:20px;">Opening ${label} (${amountText})</h1>
    <p>BharatConnect aapko seedhe <strong>${label}</strong> app par bhej raha hai. Payment ke baad waapas aakar apna 12-digit UTR daalein.</p>
    <a id="launchLink" class="btn primary" href="${safeAttrHref}">Open ${label} Now (${amountText})</a>
    <img src="${qrDataUrl}" alt="UPI QR ${amountText}" />
    <p style="font-size:12px;color:#94a3b8;">Agar app automatic na khule toh upar button dabayein ya QR scan karein.</p>
    <a class="btn ghost" href="/?tab=upgrade">Return to BharatConnect</a>
  </div>
  <script>
    setTimeout(function() {
      try { window.location.href = ${JSON.stringify(targetHref)}; } catch (e) {}
    }, 180);
  </script>
</body>
</html>`);
  });

  // Paid plan upgrade (after 10 free calls)
  app.post('/api/plan/upgrade', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const planId = sanitize(req.body?.planId, 32);
    const utr = sanitize(req.body?.utr, 32).replace(/[^a-zA-Z0-9]/g, '');

    const user = users.get(uid);
    if (!user) {
      res.status(404).json({ error: 'Session not found. Refresh and try again.' });
      return;
    }
    if (utr.length < 6) {
      res.status(400).json({ error: 'Please enter a valid UPI Transaction / UTR Reference ID (at least 6 characters).' });
      return;
    }

    const days = planId === 'starter_20' ? 7 : 30;
    user.planTier = 'pro';
    user.planExpiresAt = Date.now() + days * 24 * 60 * 60 * 1000;
    users.set(uid, user);
    emitToUser(uid, 'plan_updated', { user });

    res.json({ user });
  });

  // Instant Live Matchmaking across Indian States, Districts & Boy/Girl preference
  app.post('/api/match/join', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const mode: 'audio' | 'video' | 'chat' =
      req.body?.mode === 'video' ? 'video' : req.body?.mode === 'chat' ? 'chat' : 'audio';
    const rawState = sanitize(req.body?.state, 80);
    const rawDistrict = sanitize(req.body?.district, 80);
    const targetState = rawState && rawState !== 'All' ? rawState : undefined;
    const targetDistrict = rawDistrict && rawDistrict !== 'All' ? rawDistrict : undefined;

    const rawPrefGender = sanitize(req.body?.preferredGender, 20);
    const preferredGender: 'any' | 'male' | 'female' =
      rawPrefGender === 'male' || rawPrefGender === 'female' ? rawPrefGender : 'any';
    const rawMyGender = sanitize(req.body?.myGender, 30);

    const me = users.get(uid);
    if (!me) {
      res.status(404).json({ error: 'Session not ready yet. Please wait a second.' });
      return;
    }

    if (
      rawMyGender === 'male' ||
      rawMyGender === 'female' ||
      rawMyGender === 'prefer_not_to_say'
    ) {
      if (me.gender !== rawMyGender) {
        me.gender = rawMyGender;
        users.set(uid, me);
        emitBroadcast('users_updated', { users: getPublicUsersList() });
      }
    }

    if ((mode === 'audio' || mode === 'video') && me.planTier !== 'pro' && me.callsUsed >= FREE_CALL_LIMIT) {
      res.status(402).json({
        error: 'FREE_LIMIT_REACHED',
        message: 'You have completed 10 free calls. Activate a paid plan to unlock unlimited calls.',
        callsUsed: me.callsUsed,
        freeCallLimit: FREE_CALL_LIMIT,
      });
      return;
    }

    let partnerEntry:
      | {
          uid: string;
          mode: 'audio' | 'video' | 'chat';
          state?: string;
          district?: string;
          preferredGender?: 'any' | 'male' | 'female';
          joinedAtMs: number;
        }
      | undefined;
    let bestScore = -1;

    for (const entry of matchQueue.values()) {
      const candidate = users.get(entry.uid);
      if (entry.uid === uid || !candidate) continue;
      if (entry.mode !== mode) continue;

      // Enforce state/district filter when either caller explicitly selected a region
      if (targetState && candidate.state !== targetState && entry.state !== targetState) continue;
      if (targetDistrict && candidate.district !== targetDistrict && entry.district !== targetDistrict) continue;
      if (entry.state && me.state !== entry.state && targetState !== entry.state) continue;
      if (entry.district && me.district !== entry.district && targetDistrict !== entry.district) continue;

      // Enforce bidirectional Boy / Girl match preference
      if (preferredGender !== 'any' && candidate.gender !== preferredGender) continue;
      if (
        entry.preferredGender &&
        entry.preferredGender !== 'any' &&
        me.gender !== entry.preferredGender
      ) {
        continue;
      }

      let score = 10;
      if (preferredGender !== 'any' && candidate.gender === preferredGender) score += 10;
      if (targetState && candidate.state === targetState) score += 5;
      if (targetDistrict && candidate.district === targetDistrict) score += 8;
      if (entry.state && me.state === entry.state) score += 4;
      if (entry.district && me.district === entry.district) score += 6;

      if (score > bestScore) {
        bestScore = score;
        partnerEntry = entry;
      }
    }

    if (partnerEntry) {
      matchQueue.delete(partnerEntry.uid);
      matchQueue.delete(uid);
      const peer = users.get(partnerEntry.uid)!;

      emitToUser(peer.uid, 'match_found', {
        peer: me,
        mode,
        initiatorUid: uid,
      });

      res.json({
        status: 'matched',
        peer,
        mode,
        initiatorUid: uid,
      });
      return;
    }

    matchQueue.set(uid, {
      uid,
      mode,
      state: targetState,
      district: targetDistrict,
      preferredGender,
      joinedAtMs: Date.now(),
    });
    res.json({
      status: 'searching',
      queueSize: matchQueue.size,
      onlineCount: Array.from(users.values()).filter((u) => u.isOnline && u.uid !== uid).length,
    });
  });

  app.post('/api/match/leave', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    if (uid) matchQueue.delete(uid);
    res.json({ ok: true });
  });

  // 1-Tap Quick Connect: pairs via queue first, then immediately matches with best online active user
  app.post('/api/match/quick', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const mode: 'audio' | 'video' | 'chat' =
      req.body?.mode === 'video' ? 'video' : req.body?.mode === 'audio' ? 'audio' : 'chat';
    const rawState = sanitize(req.body?.state, 80);
    const targetState = rawState && rawState !== 'All' ? rawState : undefined;
    const rawPrefGender = sanitize(req.body?.preferredGender, 20);
    const preferredGender: 'any' | 'male' | 'female' =
      rawPrefGender === 'male' || rawPrefGender === 'female' ? rawPrefGender : 'any';

    const me = users.get(uid);
    if (!me) {
      res.status(404).json({ error: 'Session not ready yet.' });
      return;
    }

    if ((mode === 'audio' || mode === 'video') && me.planTier !== 'pro' && me.callsUsed >= FREE_CALL_LIMIT) {
      res.status(402).json({
        error: 'FREE_LIMIT_REACHED',
        message: 'You have completed 10 free calls. Activate a paid plan to unlock unlimited calls.',
      });
      return;
    }

    // 1) Queue match priority
    for (const entry of matchQueue.values()) {
      const candidate = users.get(entry.uid);
      if (entry.uid === uid || !candidate) continue;
      if (preferredGender !== 'any' && candidate.gender !== preferredGender) continue;
      if (targetState && candidate.state !== targetState) continue;
      matchQueue.delete(entry.uid);
      matchQueue.delete(uid);
      emitToUser(candidate.uid, 'match_found', { peer: me, mode, initiatorUid: uid });
      res.json({ status: 'matched', peer: candidate, mode, source: 'queue' });
      return;
    }

    // 2) Instant online active user fallback (eliminates endless wait spinner)
    const candidates = Array.from(users.values()).filter(
      (u) =>
        u.uid !== uid &&
        u.isOnline &&
        u.accountStatus === 'active' &&
        (preferredGender === 'any' || u.gender === preferredGender)
    );
    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const aState = targetState && a.state === targetState ? 1 : 0;
        const bState = targetState && b.state === targetState ? 1 : 0;
        if (aState !== bState) return bState - aState;
        return b.lastSeenMs - a.lastSeenMs;
      });
      const peer = candidates[0];
      res.json({ status: 'matched', peer, mode, source: 'online_instant' });
      return;
    }

    // 3) No other users online yet — join queue and signal lobby fallback
    matchQueue.set(uid, {
      uid,
      mode,
      state: targetState,
      preferredGender,
      joinedAtMs: Date.now(),
    });
    res.json({
      status: 'searching',
      queueSize: matchQueue.size,
      onlineCount: 0,
    });
  });

  // Live Public Welcome Lobby (real-time multi-user chat room)
  app.get('/api/lobby', (_req, res) => {
    res.json({ messages: lobbyMessages.slice(-80) });
  });

  app.post('/api/lobby', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const text = sanitize(req.body?.text, 400);
    const user = users.get(uid);
    if (!user || !text) {
      res.status(400).json({ error: 'Valid user and non-empty message are required.' });
      return;
    }

    let replyTo: ServerLobbyMessage['replyTo'];
    if (req.body?.replyTo && typeof req.body.replyTo === 'object') {
      const rid = sanitize(req.body.replyTo.id, 64);
      const rName = sanitize(req.body.replyTo.senderName, 80);
      const rText = sanitize(req.body.replyTo.text, 120);
      if (rid && rName && rText) {
        replyTo = { id: rid, senderName: rName, text: rText };
      }
    }

    const msg: ServerLobbyMessage = {
      id: `lobby_${Date.now()}_${crypto.randomInt(100, 999)}`,
      senderUid: user.uid,
      senderName: user.fullName,
      senderGender:
        user.gender === 'female' ? 'female' : user.gender === 'male' ? 'male' : 'other',
      state: user.state,
      district: user.district,
      text,
      replyTo,
      createdAtMs: Date.now(),
    };

    lobbyMessages.push(msg);
    if (lobbyMessages.length > 120) {
      lobbyMessages.shift();
    }
    emitBroadcast('lobby_message', { message: msg });
    res.status(201).json({ message: msg });
  });

  // Conversations & Real-time Messaging
  app.get('/api/conversations', (req, res) => {
    const uid = sanitize(req.query.uid, 128);
    if (!uid) {
      res.status(400).json({ error: 'Missing uid' });
      return;
    }
    const list = Array.from(conversations.values())
      .filter((c) => c.participantIds.includes(uid))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    res.json({ conversations: list });
  });

  app.post('/api/conversations/ensure', (req, res) => {
    const callerUid = sanitize(req.body?.callerUid, 128);
    const targetUid = sanitize(req.body?.targetUid, 128);
    const caller = users.get(callerUid);
    const target = users.get(targetUid);

    if (!caller || !target || callerUid === targetUid) {
      res.status(400).json({ error: 'Valid caller and recipient are required.' });
      return;
    }

    const convId = getConversationId(callerUid, targetUid);
    let conv = conversations.get(convId);
    const now = Date.now();
    if (!conv) {
      conv = {
        id: convId,
        participantIds: [callerUid, targetUid].sort(),
        participantMeta: {
          [callerUid]: { fullName: caller.fullName, username: caller.username, photoURL: caller.photoURL },
          [targetUid]: { fullName: target.fullName, username: target.username, photoURL: target.photoURL },
        },
        typing: { [callerUid]: false, [targetUid]: false },
        unreadCounts: { [callerUid]: 0, [targetUid]: 0 },
        createdAtMs: now,
        updatedAtMs: now,
      };
      conversations.set(convId, conv);
      messagesByConv.set(convId, []);
      emitToUser(callerUid, 'conversation_updated', { conversation: conv });
      emitToUser(targetUid, 'conversation_updated', { conversation: conv });
    }

    res.json({ conversation: conv });
  });

  app.get('/api/conversations/:id/messages', (req, res) => {
    const convId = sanitize(req.params.id, 260);
    const uid = sanitize(req.query.uid, 128);
    const conv = conversations.get(convId);
    if (!conv || !conv.participantIds.includes(uid)) {
      res.status(403).json({ error: 'Not authorized for this conversation.' });
      return;
    }
    res.json({ messages: messagesByConv.get(convId) ?? [] });
  });

  app.post('/api/conversations/:id/messages', (req, res) => {
    const convId = sanitize(req.params.id, 260);
    const senderId = sanitize(req.body?.senderId, 128);
    const conv = conversations.get(convId);
    if (!conv || !conv.participantIds.includes(senderId)) {
      res.status(403).json({ error: 'Not authorized to send in this conversation.' });
      return;
    }

    const type = req.body?.type;
    if (!['text', 'image', 'video', 'audio', 'file'].includes(type)) {
      res.status(400).json({ error: 'Invalid message type.' });
      return;
    }

    const text = sanitize(req.body?.text, 2000);
    const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.slice(0, 2000) : '';
    const fileName = sanitize(req.body?.fileName, 255);
    const fileSize = typeof req.body?.fileSize === 'number' ? req.body.fileSize : undefined;

    if (type === 'text' && !text) {
      res.status(400).json({ error: 'Message text cannot be empty.' });
      return;
    }

    const recipientId = conv.participantIds.find((id) => id !== senderId) || '';
    const now = Date.now();
    const msg: ServerMessage = {
      id: `m_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      conversationId: convId,
      senderId,
      participantIds: conv.participantIds,
      type,
      text,
      mediaUrl: mediaUrl || undefined,
      fileName: fileName || undefined,
      fileSize,
      replyTo: req.body?.replyTo && typeof req.body.replyTo === 'object'
        ? {
            messageId: sanitize(req.body.replyTo.messageId, 100),
            senderName: sanitize(req.body.replyTo.senderName, 80),
            text: sanitize(req.body.replyTo.text, 200),
          }
        : undefined,
      readBy: [senderId],
      deletedForAll: false,
      createdAtMs: now,
      updatedAtMs: now,
    };

    const list = messagesByConv.get(convId) ?? [];
    list.push(msg);
    if (list.length > 250) list.shift();
    messagesByConv.set(convId, list);

    conv.lastMessageText =
      type === 'text'
        ? text.slice(0, 120)
        : type === 'image'
          ? 'Sent a photo'
          : type === 'video'
            ? 'Sent a video'
            : type === 'audio'
              ? 'Sent a voice message'
              : `Sent a file: ${fileName || 'Attachment'}`;
    conv.lastMessageType = type;
    conv.lastMessageAtMs = now;
    conv.lastSenderId = senderId;
    conv.typing[senderId] = false;
    if (recipientId) {
      conv.unreadCounts[recipientId] = (conv.unreadCounts[recipientId] || 0) + 1;
    }
    conv.updatedAtMs = now;

    for (const pid of conv.participantIds) {
      emitToUser(pid, 'new_message', { conversationId: convId, message: msg, conversation: conv });
    }

    res.json({ message: msg, conversation: conv });
  });

  app.post('/api/conversations/:id/read', (req, res) => {
    const convId = sanitize(req.params.id, 260);
    const uid = sanitize(req.body?.uid, 128);
    const conv = conversations.get(convId);
    if (!conv || !conv.participantIds.includes(uid)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const list = messagesByConv.get(convId) ?? [];
    let changed = false;
    for (const msg of list) {
      if (!msg.readBy.includes(uid)) {
        msg.readBy.push(uid);
        changed = true;
      }
    }
    conv.unreadCounts[uid] = 0;
    if (changed) {
      for (const pid of conv.participantIds) {
        emitToUser(pid, 'messages_read', { conversationId: convId, readerUid: uid, conversation: conv });
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/conversations/:id/typing', (req, res) => {
    const convId = sanitize(req.params.id, 260);
    const uid = sanitize(req.body?.uid, 128);
    const isTyping = Boolean(req.body?.isTyping);
    const conv = conversations.get(convId);
    if (!conv || !conv.participantIds.includes(uid)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    conv.typing[uid] = isTyping;
    for (const pid of conv.participantIds) {
      if (pid !== uid) {
        emitToUser(pid, 'typing', { conversationId: convId, uid, isTyping });
      }
    }
    res.json({ ok: true });
  });

  app.delete('/api/conversations/:convId/messages/:msgId', (req, res) => {
    const convId = sanitize(req.params.convId, 260);
    const msgId = sanitize(req.params.msgId, 100);
    const uid = sanitize(req.body?.uid, 128);
    const conv = conversations.get(convId);
    if (!conv || !conv.participantIds.includes(uid)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const list = messagesByConv.get(convId) ?? [];
    const target = list.find((m) => m.id === msgId);
    if (!target || target.senderId !== uid) {
      res.status(403).json({ error: 'Only the sender can delete this message.' });
      return;
    }
    target.deletedForAll = true;
    target.text = 'This message was deleted';
    target.mediaUrl = undefined;
    target.updatedAtMs = Date.now();
    for (const pid of conv.participantIds) {
      emitToUser(pid, 'message_deleted', { conversationId: convId, messageId: msgId });
    }
    res.json({ ok: true });
  });

  // Media upload for chat attachments & voice notes (works with zero external config)
  app.post('/api/upload', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const fileName = sanitize(req.body?.fileName, 160) || 'attachment';
    const mimeType = sanitize(req.body?.mimeType, 120) || 'application/octet-stream';
    const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';

    if (!uid || !dataBase64) {
      res.status(400).json({ error: 'Missing file data.' });
      return;
    }

    const allowed =
      ALLOWED_MEDIA_PREFIXES.some((p) => mimeType.startsWith(p)) ||
      ALLOWED_DOC_MIMES.has(mimeType);
    if (!allowed) {
      res.status(400).json({ error: 'Unsupported file type.' });
      return;
    }

    const buffer = Buffer.from(dataBase64, 'base64');
    if (buffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Attachment exceeds the 10 MB limit.' });
      return;
    }

    const id = crypto.randomUUID().replace(/-/g, '');
    mediaStore.set(id, { id, mimeType, fileName, buffer });
    if (mediaStore.size > 150) {
      const oldestKey = mediaStore.keys().next().value;
      if (oldestKey) mediaStore.delete(oldestKey);
    }

    res.json({ url: `/api/media/${id}` });
  });

  app.get('/api/media/:id', (req, res) => {
    const id = sanitize(req.params.id, 64).replace(/[^a-zA-Z0-9]/g, '');
    const item = mediaStore.get(id);
    if (!item) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', item.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!ALLOWED_MEDIA_PREFIXES.some((p) => item.mimeType.startsWith(p))) {
      res.setHeader('Content-Disposition', `attachment; filename="${item.fileName.replace(/"/g, '')}"`);
    }
    res.send(item.buffer);
  });

  // WebRTC Calls + 10-Call Free Limit Enforcement + ICE Config + Candidate Sync Recovery
  app.get('/api/calls/ice-config', (_req, res) => {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ];

    const customJson = process.env.ICE_SERVERS_JSON?.trim();
    if (customJson) {
      try {
        const parsed = JSON.parse(customJson);
        if (Array.isArray(parsed)) {
          iceServers.push(...parsed);
        }
      } catch {
        // Ignore malformed custom ICE JSON
      }
    }

    const turnUrl = process.env.TURN_URL?.trim();
    if (turnUrl) {
      iceServers.push({
        urls: turnUrl.split(',').map((u) => u.trim()).filter(Boolean),
        username: process.env.TURN_USERNAME?.trim() || undefined,
        credential: process.env.TURN_CREDENTIAL?.trim() || undefined,
      });
    }

    res.json({ iceServers });
  });

  app.get('/api/calls', (req, res) => {
    const uid = sanitize(req.query.uid, 128);
    if (!uid) {
      res.status(400).json({ error: 'Missing uid' });
      return;
    }
    const list = Array.from(calls.values())
      .filter((c) => c.participantIds.includes(uid))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
    res.json({ calls: list });
  });

  app.get('/api/calls/:id', (req, res) => {
    const callId = sanitize(req.params.id, 100);
    const call = calls.get(callId);
    if (!call) {
      res.status(404).json({ error: 'Call not found.' });
      return;
    }
    res.json({ call });
  });

  app.post('/api/calls', (req, res) => {
    const callerId = sanitize(req.body?.callerId, 128);
    const calleeId = sanitize(req.body?.calleeId, 128);
    const callType = req.body?.callType === 'video' ? 'video' : 'audio';

    const caller = users.get(callerId);
    const callee = users.get(calleeId);
    if (!caller || !callee || callerId === calleeId) {
      res.status(400).json({ error: 'Valid caller and recipient are required.' });
      return;
    }

    if (caller.planTier !== 'pro' && caller.callsUsed >= FREE_CALL_LIMIT) {
      res.status(402).json({
        error: 'FREE_LIMIT_REACHED',
        message: 'You have used all 10 free calls. Upgrade to BharatConnect Pro to continue voice & video calling.',
        callsUsed: caller.callsUsed,
        freeCallLimit: FREE_CALL_LIMIT,
      });
      return;
    }

    caller.callsUsed += 1;
    users.set(callerId, caller);
    recordStateActivity(caller.state, caller.district, 'call');
    recordStateActivity(callee.state, callee.district, 'call');

    const now = Date.now();
    const call: ServerCall = {
      id: `call_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      callerId,
      calleeId,
      participantIds: [callerId, calleeId].sort(),
      callerName: caller.fullName,
      callerPhoto: caller.photoURL || '',
      calleeName: callee.fullName,
      calleePhoto: callee.photoURL || '',
      callType,
      status: 'ringing',
      offer: req.body?.offer,
      callerCandidates: [],
      calleeCandidates: [],
      createdAtMs: now,
      updatedAtMs: now,
    };

    calls.set(call.id, call);
    emitToUser(callerId, 'plan_updated', { user: caller });
    emitToUser(calleeId, 'incoming_call', { call });
    emitBroadcast('leaderboard_updated', { leaderboard: getStateLeaderboardSnapshot() });

    res.json({ call, user: caller });
  });

  app.patch('/api/calls/:id', (req, res) => {
    const callId = sanitize(req.params.id, 100);
    const call = calls.get(callId);
    if (!call) {
      res.status(404).json({ error: 'Call not found.' });
      return;
    }

    const body = req.body ?? {};
    if (body.offer) call.offer = body.offer;
    if (body.answer) call.answer = body.answer;
    if (['ringing', 'active', 'ended', 'rejected', 'missed'].includes(body.status)) {
      call.status = body.status;
    }
    if (typeof body.durationSeconds === 'number') {
      call.durationSeconds = Math.max(0, Math.floor(body.durationSeconds));
    }
    call.updatedAtMs = Date.now();
    calls.set(callId, call);

    for (const pid of call.participantIds) {
      emitToUser(pid, 'call_updated', { call });
    }

    res.json({ call });
  });

  app.post('/api/calls/:id/candidate', (req, res) => {
    const callId = sanitize(req.params.id, 100);
    const senderId = sanitize(req.body?.senderId, 128);
    const call = calls.get(callId);
    if (!call || !call.participantIds.includes(senderId)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    if (req.body?.candidate) {
      if (senderId === call.callerId) {
        call.callerCandidates = call.callerCandidates ?? [];
        if (call.callerCandidates.length < 40) {
          call.callerCandidates.push(req.body.candidate);
        }
      } else {
        call.calleeCandidates = call.calleeCandidates ?? [];
        if (call.calleeCandidates.length < 40) {
          call.calleeCandidates.push(req.body.candidate);
        }
      }
      call.updatedAtMs = Date.now();
      calls.set(callId, call);
    }
    const peerId = call.participantIds.find((id) => id !== senderId);
    if (peerId) {
      emitToUser(peerId, 'ice_candidate', {
        callId,
        senderId,
        candidate: req.body?.candidate,
      });
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Super App Arena & Hubs (Feed, Debates, Audio Rooms, Communities, Marriage, Listings)
  // ---------------------------------------------------------------------------
  app.get('/api/hub/state', (_req, res) => {
    res.json(getHubSnapshot());
  });

  app.post('/api/hub/posts', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const author = users.get(uid);
    const content = sanitize(req.body?.content, 800);
    if (!author || !content) {
      res.status(400).json({ error: 'Valid session and post content are required.' });
      return;
    }
    const hashtagsRaw = sanitize(req.body?.hashtags, 120)
      .split(/\s+/)
      .filter((t) => t.startsWith('#') || t.length > 1)
      .map((t) => (t.startsWith('#') ? t : `#${t}`))
      .slice(0, 5);
    const allowedCats = ['Status', 'India Story', 'Friendship', 'Entertainment', 'Education', 'Travel'];
    const category = allowedCats.includes(req.body?.category) ? req.body.category : 'India Story';
    const visibility =
      req.body?.visibility === 'state' || req.body?.visibility === 'friends' ? req.body.visibility : 'public';
    const rawMediaUrl = sanitize(req.body?.mediaUrl, 400);
    const safeMediaUrl =
      rawMediaUrl && (/^https?:\/\//i.test(rawMediaUrl) || rawMediaUrl.startsWith('/api/media/'))
        ? rawMediaUrl
        : undefined;
    const post = {
      id: `post_${crypto.randomUUID().slice(0, 10)}`,
      authorUid: author.uid,
      authorName: author.fullName,
      authorState: author.state,
      authorPhoto: author.photoURL,
      content,
      mediaUrl: safeMediaUrl,
      category,
      hashtags: hashtagsRaw.length > 0 ? hashtagsRaw : ['#BharatConnect'],
      visibility,
      is24hStory: Boolean(req.body?.is24hStory),
      likedBy: [],
      comments: [],
      createdAtMs: Date.now(),
    };
    socialPosts.unshift(post);
    if (socialPosts.length > 80) socialPosts.length = 80;
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ post });
  });

  app.post('/api/hub/posts/:id/like', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const post = socialPosts.find((p) => p.id === req.params.id);
    if (!uid || !post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    if (post.likedBy.includes(uid)) {
      post.likedBy = post.likedBy.filter((x) => x !== uid);
    } else {
      post.likedBy.push(uid);
    }
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ post });
  });

  app.post('/api/hub/posts/:id/comment', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const text = sanitize(req.body?.text, 300);
    const author = users.get(uid);
    const post = socialPosts.find((p) => p.id === req.params.id);
    if (!author || !post || !text) {
      res.status(400).json({ error: 'Comment text and valid post required.' });
      return;
    }
    post.comments.push({
      id: `cmt_${crypto.randomUUID().slice(0, 8)}`,
      authorUid: author.uid,
      authorName: author.fullName,
      text,
      createdAtMs: Date.now(),
    });
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ post });
  });

  app.post('/api/hub/debates', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const title = sanitize(req.body?.title, 180);
    const host = users.get(uid);
    if (!host || !title) {
      res.status(400).json({ error: 'Debate topic and active session required.' });
      return;
    }
    const allowedCats = ['Education', 'Technology', 'Sports', 'Science', 'Business', 'Social', 'Entertainment', 'General Knowledge'];
    const category = allowedCats.includes(req.body?.category) ? req.body.category : 'General Knowledge';
    const room = {
      id: `deb_${crypto.randomUUID().slice(0, 10)}`,
      title,
      category,
      visibility: req.body?.visibility === 'private' ? ('private' as const) : ('public' as const),
      hostUid: host.uid,
      hostName: host.fullName,
      speaker1Name: sanitize(req.body?.speaker1Name, 50) || host.fullName,
      speaker2Name: sanitize(req.body?.speaker2Name, 50) || 'Open Challenger Seat',
      votesFor: 0,
      votesAgainst: 0,
      votedBy: [],
      audienceCount: 1,
      comments: [],
      createdAtMs: Date.now(),
    };
    debateRooms.unshift(room);
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ room });
  });

  app.post('/api/hub/debates/:id/vote', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const side = req.body?.side === 'against' ? 'against' : 'for';
    const room = debateRooms.find((r) => r.id === req.params.id);
    if (!uid || !room) {
      res.status(404).json({ error: 'Debate room not found.' });
      return;
    }
    if (!room.votedBy.includes(uid)) {
      room.votedBy.push(uid);
      if (side === 'for') room.votesFor += 1;
      else room.votesAgainst += 1;
      emitBroadcast('hub_updated', getHubSnapshot());
    }
    res.json({ room });
  });

  app.post('/api/hub/debates/:id/comment', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const text = sanitize(req.body?.text, 240);
    const user = users.get(uid);
    const room = debateRooms.find((r) => r.id === req.params.id);
    if (!user || !room || !text) {
      res.status(400).json({ error: 'Valid debate comment required.' });
      return;
    }
    room.comments.push({
      id: `dc_${crypto.randomUUID().slice(0, 8)}`,
      authorName: user.fullName,
      text,
      createdAtMs: Date.now(),
    });
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ room });
  });

  app.post('/api/hub/audio-rooms', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const title = sanitize(req.body?.title, 140);
    const host = users.get(uid);
    if (!host || !title) {
      res.status(400).json({ error: 'Room title and session required.' });
      return;
    }
    const allowedCats = ['Friendship', 'Music', 'Education', 'Business', 'Motivation', 'Poetry', 'Entertainment', 'General'];
    const category = allowedCats.includes(req.body?.category) ? req.body.category : 'Friendship';
    const room = {
      id: `aud_${crypto.randomUUID().slice(0, 10)}`,
      title,
      category,
      visibility: req.body?.visibility === 'private' ? ('private' as const) : ('public' as const),
      hostUid: host.uid,
      hostName: host.fullName,
      speakers: [{ uid: host.uid, name: host.fullName, muted: false }],
      listeners: [],
      raisedHands: [],
      createdAtMs: Date.now(),
    };
    audioRooms.unshift(room);
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ room });
  });

  app.post('/api/hub/audio-rooms/:id/action', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const action = sanitize(req.body?.action, 32);
    const targetUid = sanitize(req.body?.targetUid, 128);
    const user = users.get(uid);
    const room = audioRooms.find((r) => r.id === req.params.id);
    if (!user || !room) {
      res.status(404).json({ error: 'Audio room or session not found.' });
      return;
    }

    if (action === 'join_listener') {
      if (!room.speakers.some((s) => s.uid === uid) && !room.listeners.some((l) => l.uid === uid)) {
        room.listeners.push({ uid, name: user.fullName });
      }
    } else if (action === 'leave') {
      room.speakers = room.speakers.filter((s) => s.uid !== uid);
      room.listeners = room.listeners.filter((l) => l.uid !== uid);
      room.raisedHands = room.raisedHands.filter((h) => h.uid !== uid);
    } else if (action === 'raise_hand') {
      if (!room.speakers.some((s) => s.uid === uid) && !room.raisedHands.some((h) => h.uid === uid)) {
        room.raisedHands.push({ uid, name: user.fullName });
      }
    } else if (action === 'toggle_mute') {
      const sp = room.speakers.find((s) => s.uid === uid);
      if (sp) sp.muted = !sp.muted;
    } else if (action === 'promote_speaker' && targetUid) {
      const hand = room.raisedHands.find((h) => h.uid === targetUid);
      const listener = room.listeners.find((l) => l.uid === targetUid);
      const name = hand?.name || listener?.name || 'Speaker';
      room.raisedHands = room.raisedHands.filter((h) => h.uid !== targetUid);
      room.listeners = room.listeners.filter((l) => l.uid !== targetUid);
      if (!room.speakers.some((s) => s.uid === targetUid)) {
        room.speakers.push({ uid: targetUid, name, muted: false });
      }
    }
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ room });
  });

  app.post('/api/hub/communities', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const name = sanitize(req.body?.name, 80);
    const regionOrTopic = sanitize(req.body?.regionOrTopic, 80) || 'All India';
    const description = sanitize(req.body?.description, 240);
    const category = sanitize(req.body?.category, 40) || 'State';
    if (!uid || !name || !description) {
      res.status(400).json({ error: 'Community name and description required.' });
      return;
    }
    const group = {
      id: `comm_${crypto.randomUUID().slice(0, 8)}`,
      name,
      regionOrTopic,
      category,
      description,
      memberIds: [uid],
      postsCount: 1,
      createdAtMs: Date.now(),
    };
    communities.unshift(group);
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ community: group });
  });

  app.post('/api/hub/communities/:id/join', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const group = communities.find((c) => c.id === req.params.id);
    if (!uid || !group) {
      res.status(404).json({ error: 'Community not found.' });
      return;
    }
    if (group.memberIds.includes(uid)) {
      group.memberIds = group.memberIds.filter((id) => id !== uid);
    } else {
      group.memberIds.push(uid);
    }
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ community: group });
  });

  app.post('/api/hub/listings', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const user = users.get(uid);
    const section = ['education', 'business', 'jobs', 'travel'].includes(req.body?.section)
      ? (req.body.section as 'education' | 'business' | 'jobs' | 'travel')
      : 'education';
    const title = sanitize(req.body?.title, 120);
    const subtitle = sanitize(req.body?.subtitle, 220);
    const location = sanitize(req.body?.location, 80) || user?.state || 'All India';
    if (!user || !title || !subtitle) {
      res.status(400).json({ error: 'Listing title and details required.' });
      return;
    }
    const listing = {
      id: `lst_${crypto.randomUUID().slice(0, 8)}`,
      section,
      title,
      subtitle,
      location,
      authorUid: user.uid,
      authorName: user.fullName,
      createdAtMs: Date.now(),
    };
    hubListings.unshift(listing);
    emitBroadcast('hub_updated', getHubSnapshot());
    res.json({ listing });
  });

  app.post('/api/hub/marriage-interest', (req, res) => {
    const fromUid = sanitize(req.body?.fromUid, 128);
    const toUid = sanitize(req.body?.toUid, 128);
    const mode = req.body?.mode === 'five_min_meeting' ? ('five_min_meeting' as const) : ('interest' as const);
    const sender = users.get(fromUid);
    const receiver = users.get(toUid);
    if (!sender || !receiver || !sender.ageVerified18Plus || !receiver.ageVerified18Plus) {
      res.status(403).json({ error: 'Marriage Connect requires age-verified 18+ adults.' });
      return;
    }
    const record = {
      id: `mi_${crypto.randomUUID().slice(0, 8)}`,
      fromUid,
      toUid,
      fromName: sender.fullName,
      toName: receiver.fullName,
      mode,
      status: 'pending' as const,
      createdAtMs: Date.now(),
    };
    marriageInterests.unshift(record);
    emitToUser(toUid, 'hub_updated', getHubSnapshot());
    emitToUser(fromUid, 'hub_updated', getHubSnapshot());
    res.json({ record });
  });

  app.post('/api/hub/marriage-interest/:id/respond', (req, res) => {
    const uid = sanitize(req.body?.uid, 128);
    const status = req.body?.status === 'accepted' ? ('accepted' as const) : ('declined' as const);
    const record = marriageInterests.find((m) => m.id === req.params.id);
    if (!record || record.toUid !== uid) {
      res.status(403).json({ error: 'Not authorized to respond to this proposal.' });
      return;
    }
    record.status = status;
    emitToUser(record.fromUid, 'hub_updated', getHubSnapshot());
    emitToUser(record.toUid, 'hub_updated', getHubSnapshot());
    res.json({ record });
  });

  // ---------------------------------------------------------------------------
  // Server-Side Gemini AI Smart Assistant & Multilingual Translation
  // ---------------------------------------------------------------------------
  async function generateAiText(
    ai: GoogleGenAI,
    contents: string,
    extraConfig?: Record<string, unknown>
  ): Promise<string> {
    const primaryParams = {
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        ...(extraConfig ?? {}),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    };

    try {
      const response = await ai.models.generateContent(primaryParams);
      const text = (response.text ?? '').trim();
      if (text) return text;
      throw new Error('Empty response from primary AI model.');
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      const isAuthError =
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('GEMINI_API_KEY') ||
        msg.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT');
      if (isAuthError) {
        throw primaryErr;
      }

      // Brief backoff and fast fallback to gemini-3.1-flash-lite on transient load/503/timeout
      await new Promise((r) => setTimeout(r, 350));
      const fallbackResponse = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents,
        ...(extraConfig ? { config: extraConfig } : {}),
      });
      return (fallbackResponse.text ?? '').trim();
    }
  }

  app.post('/api/ai/assist', async (req, res) => {
    const mode = sanitize(req.body?.mode, 32);
    const text = sanitize(req.body?.text, 1500);
    const targetLanguage = sanitize(req.body?.targetLanguage, 40) || 'Hindi';

    if (!text) {
      res.status(400).json({ error: 'Please enter text or a query for AI Smart Assistant.' });
      return;
    }

    try {
      const ai = getGeminiClient();

      if (mode === 'translate') {
        const translatedText = await generateAiText(
          ai,
          `Translate the following message naturally into ${targetLanguage}. Keep tone friendly and accurate, and return only the translated text.\n\nMessage:\n${text}`
        );
        res.json({
          mode,
          translatedText,
          targetLanguage,
          aiLabeled: true,
        });
        return;
      }

      if (mode === 'smart_search') {
        const rawJson = await generateAiText(
          ai,
          `Convert this natural-language BharatConnect people search into structured discovery filters: "${text}". Use standard Indian state names if mentioned (or "All"), standard language names if mentioned (or "All"), gender ("any", "male", or "female"), and a concise interest keyword.`,
          {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                state: { type: Type.STRING, description: 'Indian state or union territory name, or All' },
                language: { type: Type.STRING, description: 'Preferred language name, or All' },
                preferredGender: { type: Type.STRING, description: 'any, male, or female' },
                interestKeyword: { type: Type.STRING, description: 'Topic/interest search term or empty string' },
                summary: { type: Type.STRING, description: '1-sentence human explanation of applied filters' },
              },
            },
          }
        );
        const cleaned = rawJson.replace(/^```(?:json)?\s*|\s*```$/g, '').trim() || '{}';
        const parsed = JSON.parse(cleaned) as Record<string, string>;
        res.json({ mode, filters: parsed, aiLabeled: true });
        return;
      }

      if (mode === 'debate_topics') {
        const result = await generateAiText(
          ai,
          `Suggest 4 balanced, engaging 5-minute debate motions in simple English/Hindi mix relevant to: "${text}". Return plain numbered items.`
        );
        res.json({ mode, result, aiLabeled: true });
        return;
      }

      const result = await generateAiText(
        ai,
        `You are BharatConnect AI Smart Assistant helping Indian and global users craft friendly bios, suggest conversation starters, or explore state/district communities safely without ever asking for or exposing private contact numbers or home addresses.\n\nUser prompt:\n${text}`
      );
      res.json({ mode: mode || 'chat', result, aiLabeled: true });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'AI Assistant temporarily unavailable.';
      const isMissingOrInvalidKey =
        rawMsg.includes('GEMINI_API_KEY') ||
        rawMsg.includes('API_KEY_INVALID') ||
        rawMsg.includes('PERMISSION_DENIED');
      const friendlyMsg = isMissingOrInvalidKey
        ? 'AI key is missing or invalid on the server. Add GEMINI_API_KEY in AI Studio Secrets or Render Environment Variables.'
        : 'AI service is busy right now. Please tap Retry in a moment.';
      res.status(isMissingOrInvalidKey ? 503 : 502).json({ error: friendlyMsg });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const code = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;'
          );
        res.type('application/javascript').send(code);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distPath, 'index.html');
    const cachedIndexHtml = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, 'utf-8')
      : '';
    app.use(express.static(distPath, { index: false }));
    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.setHeader('X-Robots-Tag', 'index, follow');
      if (cachedIndexHtml) {
        const origin = resolvePublicOrigin(req);
        let localizedHtml =
          origin === DEFAULT_PUBLIC_ORIGIN
            ? cachedIndexHtml
            : cachedIndexHtml.split(DEFAULT_PUBLIC_ORIGIN).join(origin);
        const verificationCode = process.env.GOOGLE_SITE_VERIFICATION?.trim();
        if (verificationCode) {
          const escapedCode = verificationCode.replace(/"/g, '&quot;');
          localizedHtml = localizedHtml.replace(
            '</head>',
            `    <meta name="google-site-verification" content="${escapedCode}" />\n  </head>`
          );
        }
        res.type('text/html; charset=utf-8').send(localizedHtml);
        return;
      }
      if (fs.existsSync(distIndexPath)) {
        res.sendFile(distIndexPath);
        return;
      }
      res.status(503).send('BharatConnect build not found. Run npm run build first.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BharatConnect server listening on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
