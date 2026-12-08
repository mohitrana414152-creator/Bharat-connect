import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Briefcase,
  Building2,
  Check,
  Clock,
  Compass,
  Gamepad2,
  GraduationCap,
  Hand,
  Heart,
  Languages,
  MessageSquare,
  Mic,
  MicOff,
  Newspaper,
  Plus,
  Radio,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Users,
  Video,
} from 'lucide-react';
import { ALL_INDIAN_STATES, LANGUAGES } from '../data/indiaLocations';
import { formatTimeAgo } from '../lib/validation';
import {
  audioRoomAction,
  callAiAssistant,
  commentDebateRoom,
  commentSocialPost,
  createAudioRoom,
  createCommunityGroup,
  createDebateRoom,
  createHubListing,
  createSocialPost,
  respondMarriageInterest,
  sendMarriageInterest,
  toggleCommunityJoin,
  toggleSocialPostLike,
  voteDebateRoom,
} from '../services/connectService';
import type {
  AudioRoom,
  CallType,
  DebateRoom,
  HubListing,
  HubStateSnapshot,
  HubSubTab,
  SocialPost,
  UserProfile,
} from '../types';
import { Avatar } from './Avatar';

interface SuperHubViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  hubState: HubStateSnapshot;
  activeTab: HubSubTab;
  onChangeTab: (tab: HubSubTab) => void;
  onHubStateUpdated: (next: HubStateSnapshot) => void;
  onStartCall: (user: UserProfile, type: CallType) => void;
  onOpenChat: (user: UserProfile) => void;
  onInspectProfile: (user: UserProfile) => void;
  onToast: (msg: string) => void;
}

const QUIZ_QUESTIONS: {
  q: string;
  options: string[];
  answerIdx: number;
}[] = [
  {
    q: 'Which Indian state is known as Dev Bhoomi and has Shimla as its capital?',
    options: ['Uttarakhand', 'Himachal Pradesh', 'Sikkim', 'Arunachal Pradesh'],
    answerIdx: 1,
  },
  {
    q: 'How many states and union territories are currently in India?',
    options: ['29 States & 7 UTs', '28 States & 8 UTs', '27 States & 9 UTs', '28 States & 7 UTs'],
    answerIdx: 1,
  },
  {
    q: 'Which city is called the Silicon Valley of India?',
    options: ['Hyderabad', 'Pune', 'Bengaluru', 'Noida'],
    answerIdx: 2,
  },
  {
    q: 'Loktak Lake, famous for floating phumdis, is located in which state?',
    options: ['Manipur', 'Assam', 'Odisha', 'Kerala'],
    answerIdx: 0,
  },
];

const WORD_SCRAMBLES: { scrambled: string; answer: string; hint: string }[] = [
  { scrambled: 'THABRA', answer: 'BHARAT', hint: 'Our nation' },
  { scrambled: 'HIMLSA', answer: 'SHIMLA', hint: 'Capital of Himachal Pradesh' },
  { scrambled: 'IPUAJR', answer: 'JAIPUR', hint: 'Pink City of Rajasthan' },
  { scrambled: 'UMMBIA', answer: 'MUMBAI', hint: 'Financial capital of India' },
];

export const SuperHubView: React.FC<SuperHubViewProps> = ({
  currentUser,
  users,
  hubState,
  activeTab,
  onChangeTab,
  onHubStateUpdated,
  onStartCall,
  onOpenChat,
  onInspectProfile,
  onToast,
}) => {
  // Social Feed composer state
  const [postContent, setPostContent] = useState('');
  const [postCategory, setPostCategory] = useState<SocialPost['category']>('India Story');
  const [postHashtags, setPostHashtags] = useState('#India #Connect');
  const [postVisibility, setPostVisibility] = useState<SocialPost['visibility']>('public');
  const [is24hStory, setIs24hStory] = useState(false);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);

  // Debate Arena state & 5-minute countdown
  const [debateTitle, setDebateTitle] = useState('');
  const [debateCategory, setDebateCategory] = useState<DebateRoom['category']>('Education');
  const [activeDebateId, setActiveDebateId] = useState<string | null>(null);
  const [debateSecondsLeft, setDebateSecondsLeft] = useState<number>(300);
  const [debateRunning, setDebateRunning] = useState(false);
  const [debateComment, setDebateComment] = useState('');
  const [aiDebateIdeas, setAiDebateIdeas] = useState<string | null>(null);

  // Audio Rooms state
  const [audioTitle, setAudioTitle] = useState('');
  const [audioCategory, setAudioCategory] = useState<AudioRoom['category']>('Friendship');

  // Marriage Connect (18+) state + 5-Minute First Meeting countdown
  const [marriageGenderFilter, setMarriageGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [marriageStateFilter, setMarriageStateFilter] = useState('All');
  const [shortlistedIds, setShortlistedIds] = useState<string[]>([]);
  const [meetingPartner, setMeetingPartner] = useState<UserProfile | null>(null);
  const [meetingSecondsLeft, setMeetingSecondsLeft] = useState(300);

  // Communities & Language Translator state
  const [commName, setCommName] = useState('');
  const [commRegion, setCommRegion] = useState('');
  const [commDesc, setCommDesc] = useState('');
  const [translateInput, setTranslateInput] = useState('');
  const [translateLang, setTranslateLang] = useState('Hindi');
  const [translatedResult, setTranslatedResult] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);

  // Casual Games + Career/Jobs/Travel Listings state
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const [wordIdx, setWordIdx] = useState(0);
  const [wordGuess, setWordGuess] = useState('');
  const [wordResult, setWordResult] = useState<string | null>(null);
  const [listingSection, setListingSection] = useState<HubListing['section']>('jobs');
  const [listingTitle, setListingTitle] = useState('');
  const [listingSubtitle, setListingSubtitle] = useState('');
  const [listingLocation, setListingLocation] = useState('');

  // Debate 5-Minute Challenge Timer (2m Speaker 1 / 2m Speaker 2 / 1m Final)
  useEffect(() => {
    if (!debateRunning) return;
    const id = window.setInterval(() => {
      setDebateSecondsLeft((prev) => {
        if (prev <= 1) {
          setDebateRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [debateRunning]);

  // Marriage 5-Minute First Meeting Countdown Timer
  useEffect(() => {
    if (!meetingPartner) return;
    const id = window.setInterval(() => {
      setMeetingSecondsLeft((prev) => {
        if (prev <= 1) {
          setMeetingPartner(null);
          onToast('5-Minute First Meeting timer ended. Request an extension if both wish to continue.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [meetingPartner, onToast]);

  const activeDebate = useMemo(
    () => hubState.debates.find((d) => d.id === activeDebateId) || hubState.debates[0] || null,
    [hubState.debates, activeDebateId]
  );

  const marriageProfiles = useMemo(() => {
    return users.filter((u) => {
      if (u.uid === currentUser.uid || !u.ageVerified18Plus || u.accountStatus !== 'active') {
        return false;
      }
      if (marriageGenderFilter !== 'all' && u.gender !== marriageGenderFilter) return false;
      if (marriageStateFilter !== 'All' && u.state !== marriageStateFilter) return false;
      return true;
    });
  }, [users, currentUser.uid, marriageGenderFilter, marriageStateFilter]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const debatePhaseLabel =
    debateSecondsLeft > 180
      ? 'Speaker 1 Turn (2 min)'
      : debateSecondsLeft > 60
        ? 'Speaker 2 Turn (2 min)'
        : debateSecondsLeft > 0
          ? 'Final Statements (1 min)'
          : 'Debate Complete — Audience Vote Open';

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim()) return;
    try {
      const created = await createSocialPost({
        uid: currentUser.uid,
        content: postContent.trim(),
        category: postCategory,
        hashtags: postHashtags,
        visibility: postVisibility,
        is24hStory,
      });
      onHubStateUpdated({
        ...hubState,
        posts: [created, ...hubState.posts.filter((p) => p.id !== created.id)],
      });
      setPostContent('');
      onToast(is24hStory ? '24-Hour Status shared.' : 'Post published to India Social Feed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to publish post.');
    }
  };

  const handleLikePost = async (postId: string) => {
    try {
      const updated = await toggleSocialPostLike(postId, currentUser.uid);
      onHubStateUpdated({
        ...hubState,
        posts: hubState.posts.map((p) => (p.id === updated.id ? updated : p)),
      });
    } catch {
      // Ignore
    }
  };

  const handleAddPostComment = async (postId: string) => {
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    try {
      const updated = await commentSocialPost(postId, currentUser.uid, text);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      onHubStateUpdated({
        ...hubState,
        posts: hubState.posts.map((p) => (p.id === updated.id ? updated : p)),
      });
    } catch {
      // Ignore
    }
  };

  const handleCreateDebate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!debateTitle.trim()) return;
    try {
      const room = await createDebateRoom({
        uid: currentUser.uid,
        title: debateTitle.trim(),
        category: debateCategory,
        visibility: 'public',
      });
      onHubStateUpdated({
        ...hubState,
        debates: [room, ...hubState.debates.filter((d) => d.id !== room.id)],
      });
      setActiveDebateId(room.id);
      setDebateTitle('');
      setDebateSecondsLeft(300);
      setDebateRunning(true);
      onToast('Live 5-Minute Debate Room started.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to create debate.');
    }
  };

  const handleCreateAudioRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioTitle.trim()) return;
    try {
      const room = await createAudioRoom({
        uid: currentUser.uid,
        title: audioTitle.trim(),
        category: audioCategory,
      });
      onHubStateUpdated({
        ...hubState,
        audioRooms: [room, ...hubState.audioRooms.filter((r) => r.id !== room.id)],
      });
      setAudioTitle('');
      onToast('Live Audio Room opened.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to create audio room.');
    }
  };

  const handleRoomAction = async (
    roomId: string,
    action: 'join_listener' | 'leave' | 'raise_hand' | 'toggle_mute' | 'promote_speaker',
    targetUid?: string
  ) => {
    try {
      const updated = await audioRoomAction(roomId, currentUser.uid, action, targetUid);
      onHubStateUpdated({
        ...hubState,
        audioRooms: hubState.audioRooms.map((r) => (r.id === updated.id ? updated : r)),
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update audio room.');
    }
  };

  const handleTranslate = async () => {
    if (!translateInput.trim()) return;
    setTranslating(true);
    setTranslatedResult(null);
    try {
      const res = await callAiAssistant({
        mode: 'translate',
        text: translateInput.trim(),
        targetLanguage: translateLang,
      });
      setTranslatedResult(res.translatedText || '');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslating(false);
    }
  };

  const handleQuizPick = (idx: number) => {
    const q = QUIZ_QUESTIONS[quizIndex];
    if (idx === q.answerIdx) {
      setQuizScore((s) => s + 10);
      setQuizFeedback('Correct (+10 points)');
    } else {
      setQuizFeedback(`Correct answer: ${q.options[q.answerIdx]}`);
    }
    window.setTimeout(() => {
      setQuizFeedback(null);
      setQuizIndex((prev) => (prev + 1) % QUIZ_QUESTIONS.length);
    }, 1100);
  };

  const handleWordCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const item = WORD_SCRAMBLES[wordIdx];
    if (wordGuess.trim().toUpperCase() === item.answer) {
      setWordResult('Correct!');
      setWordGuess('');
      window.setTimeout(() => {
        setWordResult(null);
        setWordIdx((prev) => (prev + 1) % WORD_SCRAMBLES.length);
      }, 900);
    } else {
      setWordResult(`Hint: ${item.hint}`);
    }
  };

  const subTabs: { id: HubSubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'feed', label: 'Social Feed', icon: Newspaper },
    { id: 'debates', label: 'Debate Arena', icon: Trophy },
    { id: 'audio_rooms', label: 'Audio Rooms', icon: Radio },
    { id: 'marriage', label: 'Marriage 18+', icon: Heart },
    { id: 'communities', label: 'Communities', icon: Users },
    { id: 'games_career', label: 'Games & Careers', icon: Gamepad2 },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#10152F] dark:text-white">
            BharatConnect Arena & Super Hub
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Debates, Audio Rooms, 18+ Marriage Connect, State Communities, Social Stories, and Games.
          </p>
        </div>
      </div>

      {/* Sub-navigation Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-1.5 shadow-sm">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`relative min-h-[40px] inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="hubActiveTab"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] shadow-sm"
                />
              )}
              <Icon className="relative z-10 h-4 w-4 shrink-0" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
      {/* 1. SOCIAL FEED & 24H STORIES */}
      {activeTab === 'feed' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={(e) => void handlePublishPost(e)}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-[#10152F] dark:text-white">
                Share Status or India Story
              </h2>
              <textarea
                rows={3}
                maxLength={800}
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="Share what's happening in your district, travel plan, or thought..."
                className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 p-3.5 text-sm text-[#10152F] dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value as SocialPost['category'])}
                  aria-label="Post category"
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
                >
                  {['India Story', 'Status', 'Friendship', 'Entertainment', 'Education', 'Travel'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={postVisibility}
                  onChange={(e) => setPostVisibility(e.target.value as SocialPost['visibility'])}
                  aria-label="Post privacy"
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
                >
                  <option value="public">Public (All India)</option>
                  <option value="state">My State Only</option>
                  <option value="friends">Friends Only</option>
                </select>
              </div>
              <input
                type="text"
                value={postHashtags}
                onChange={(e) => setPostHashtags(e.target.value)}
                placeholder="#Hashtags e.g. #Delhi #Cricket"
                className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={is24hStory}
                    onChange={(e) => setIs24hStory(e.target.checked)}
                    className="h-4 w-4 accent-[#6C4DFF]"
                  />
                  <span>24-Hour Status</span>
                </label>
                <button
                  type="submit"
                  disabled={!postContent.trim()}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#6C4DFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5938EE] disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>Publish Post</span>
                </button>
              </div>
            </form>

            {/* 24h Stories Row */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#10152F] dark:text-white">
                24-Hour Active Stories
              </h3>
              <div className="space-y-2.5">
                {hubState.posts.filter((p) => p.is24hStory).length === 0 ? (
                  <p className="text-xs text-slate-500">No 24-hour stories yet. Tick &ldquo;24-Hour Status&rdquo; to post one.</p>
                ) : (
                  hubState.posts
                    .filter((p) => p.is24hStory)
                    .slice(0, 4)
                    .map((story) => (
                      <div
                        key={story.id}
                        className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-3 text-xs"
                      >
                        <p className="font-semibold text-[#6C4DFF] dark:text-indigo-300">
                          {story.authorName} · {story.authorState}
                        </p>
                        <p className="mt-1 text-slate-700 dark:text-slate-300">{story.content}</p>
                      </div>
                    ))
                )}
              </div>
            </section>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {hubState.posts.map((post, idx) => {
              const liked = post.likedBy.includes(currentUser.uid);
              const saved = savedPostIds.includes(post.id);
              return (
                <motion.article
                  key={post.id}
                  initial={{ opacity: 0, y: 20, scale: 0.985 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{
                    duration: 0.38,
                    delay: Math.min((idx % 5) * 0.05, 0.2),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-3 hover:border-[#6C4DFF]/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={post.authorName} photoURL={post.authorPhoto} size="sm" />
                      <div>
                        <p className="text-sm font-semibold text-[#10152F] dark:text-white">
                          {post.authorName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {post.authorState} · {post.category} · {post.visibility} ·{' '}
                          {formatTimeAgo(new Date(post.createdAtMs))}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {post.content}
                  </p>

                  <div className="text-xs text-[#3287FF] font-medium space-x-2">
                    {post.hashtags.map((h) => (
                      <span key={h}>{h}</span>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleLikePost(post.id)}
                        className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                          liked
                            ? 'bg-[#F45B9A] text-white'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span>{post.likedBy.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSavedPostIds((prev) =>
                            prev.includes(post.id) ? prev.filter((x) => x !== post.id) : [...prev, post.id]
                          )
                        }
                        className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        {saved ? 'Saved' : 'Save'}
                      </button>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {post.comments.length} comments
                    </span>
                  </div>

                  {post.comments.length > 0 && (
                    <div className="space-y-1.5 pt-2 text-xs">
                      {post.comments.map((c) => (
                        <p key={c.id} className="text-slate-600 dark:text-slate-300">
                          <strong className="text-[#10152F] dark:text-white">{c.authorName}:</strong> {c.text}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={commentDrafts[post.id] || ''}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                      placeholder="Write a comment..."
                      className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddPostComment(post.id)}
                      className="min-h-[38px] rounded-xl bg-[#10152F] dark:bg-[#3287FF] px-3.5 text-xs font-semibold text-white"
                    >
                      Reply
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. LIVE DEBATE ARENA (5-MINUTE CHALLENGE) */}
      {activeTab === 'debates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={(e) => void handleCreateDebate(e)}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-[#10152F] dark:text-white">
                Start 5-Minute Debate Room
              </h2>
              <input
                type="text"
                required
                value={debateTitle}
                onChange={(e) => setDebateTitle(e.target.value)}
                placeholder="Debate topic e.g. EVs vs Public Metro in India"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3.5 text-sm text-[#10152F] dark:text-white"
              />
              <div className="flex gap-2">
                <select
                  value={debateCategory}
                  onChange={(e) => setDebateCategory(e.target.value as DebateRoom['category'])}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
                >
                  {[
                    'Education',
                    'Technology',
                    'Sports',
                    'Science',
                    'Business',
                    'Social',
                    'Entertainment',
                    'General Knowledge',
                  ].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[#6C4DFF] px-4 text-xs font-semibold text-white hover:bg-[#5938EE] whitespace-nowrap"
                >
                  Create Debate
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await callAiAssistant({
                      mode: 'debate_topics',
                      text: debateCategory,
                    });
                    setAiDebateIdeas(res.result || null);
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Unable to fetch AI debate ideas.');
                  }
                }}
                className="text-xs font-semibold text-[#3287FF] hover:underline"
              >
                Get AI Debate Topic Suggestions ({debateCategory})
              </button>
              {aiDebateIdeas && (
                <p className="rounded-xl bg-[#F5F7FC] dark:bg-slate-950 p-3 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                  {aiDebateIdeas}
                </p>
              )}
            </form>

            {/* Rooms List */}
            <div className="space-y-2.5">
              {hubState.debates.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setActiveDebateId(room.id)}
                  className={`w-full text-left rounded-2xl border p-4 transition-colors ${
                    activeDebate?.id === room.id
                      ? 'border-[#6C4DFF] bg-indigo-50/70 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F]'
                  }`}
                >
                  <p className="text-xs font-medium text-[#6C4DFF] dark:text-indigo-300">
                    {room.category} · Host: {room.hostName}
                  </p>
                  <p className="mt-1 font-display text-sm font-bold text-[#10152F] dark:text-white">
                    {room.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    For {room.votesFor} · Against {room.votesAgainst}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {activeDebate && (
            <section className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    5-Minute Debate Challenge · {activeDebate.category}
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#10152F] dark:text-white">
                    {activeDebate.title}
                  </h2>
                </div>

                <div className="text-right">
                  <p className="font-mono text-2xl font-bold text-[#6C4DFF] tabular-nums">
                    {formatTimer(debateSecondsLeft)}
                  </p>
                  <p className="text-xs text-slate-500">{debatePhaseLabel}</p>
                </div>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <motion.div
                  animate={{ width: `${Math.max(0, Math.min(100, (debateSecondsLeft / 300) * 100))}%` }}
                  transition={{ duration: 0.35, ease: 'linear' }}
                  className="h-full rounded-full bg-gradient-to-r from-[#6C4DFF] via-[#3287FF] to-[#F45B9A]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setDebateRunning((r) => !r)}
                  className="min-h-[40px] rounded-xl bg-[#10152F] dark:bg-[#6C4DFF] px-4 text-xs font-semibold text-white"
                >
                  {debateRunning ? 'Pause Timer' : 'Start 5-Min Challenge'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDebateRunning(false);
                    setDebateSecondsLeft(300);
                  }}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Reset 5:00
                </button>
              </div>

              {/* Audience Live Voting */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const r = await voteDebateRoom(activeDebate.id, currentUser.uid, 'for');
                      onHubStateUpdated({
                        ...hubState,
                        debates: hubState.debates.map((d) => (d.id === r.id ? r : d)),
                      });
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : 'Unable to cast vote.');
                    }
                  }}
                  className="min-h-[48px] flex items-center justify-between rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                >
                  <span className="inline-flex items-center gap-2">
                    <ThumbsUp className="h-4 w-4" />
                    Vote For ({activeDebate.speaker1Name})
                  </span>
                  <span className="font-mono text-sm tabular-nums">{activeDebate.votesFor}</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const r = await voteDebateRoom(activeDebate.id, currentUser.uid, 'against');
                      onHubStateUpdated({
                        ...hubState,
                        debates: hubState.debates.map((d) => (d.id === r.id ? r : d)),
                      });
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : 'Unable to cast vote.');
                    }
                  }}
                  className="min-h-[48px] flex items-center justify-between rounded-2xl border border-pink-200 dark:border-pink-900/50 bg-pink-50 dark:bg-pink-950/30 px-4 py-3 text-xs font-semibold text-pink-800 dark:text-pink-300"
                >
                  <span className="inline-flex items-center gap-2">
                    <ThumbsDown className="h-4 w-4" />
                    Vote Against ({activeDebate.speaker2Name})
                  </span>
                  <span className="font-mono text-sm tabular-nums">{activeDebate.votesAgainst}</span>
                </button>
              </div>

              {/* Audience Live Comments */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Live Audience Remarks
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1.5 text-xs">
                  {activeDebate.comments.length === 0 ? (
                    <p className="text-slate-500">Be the first audience member to comment.</p>
                  ) : (
                    activeDebate.comments.map((c) => (
                      <p key={c.id} className="text-slate-700 dark:text-slate-300">
                        <strong>{c.authorName}:</strong> {c.text}
                      </p>
                    ))
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={debateComment}
                    onChange={(e) => setDebateComment(e.target.value)}
                    placeholder="Add audience point..."
                    className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!debateComment.trim()) return;
                      try {
                        const r = await commentDebateRoom(
                          activeDebate.id,
                          currentUser.uid,
                          debateComment.trim()
                        );
                        setDebateComment('');
                        onHubStateUpdated({
                          ...hubState,
                          debates: hubState.debates.map((d) => (d.id === r.id ? r : d)),
                        });
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Unable to post remark.');
                      }
                    }}
                    className="min-h-[40px] rounded-xl bg-[#3287FF] px-4 text-xs font-semibold text-white"
                  >
                    Send
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* 3. LIVE AUDIO ROOMS */}
      {activeTab === 'audio_rooms' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => void handleCreateAudioRoom(e)}
            className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 flex flex-wrap items-center gap-3"
          >
            <input
              type="text"
              required
              value={audioTitle}
              onChange={(e) => setAudioTitle(e.target.value)}
              placeholder="New Audio Room topic (e.g., Late Night Poetry & Acoustic Guitar)"
              className="flex-1 min-w-[220px] min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3.5 text-sm text-[#10152F] dark:text-white"
            />
            <select
              value={audioCategory}
              onChange={(e) => setAudioCategory(e.target.value as AudioRoom['category'])}
              className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
            >
              {[
                'Friendship',
                'Music',
                'Education',
                'Business',
                'Motivation',
                'Poetry',
                'Entertainment',
                'General',
              ].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#6C4DFF] px-5 text-xs font-semibold text-white hover:bg-[#5938EE]"
            >
              Open Room
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {hubState.audioRooms.map((room, idx) => {
              const speakerEntry = room.speakers.find((s) => s.uid === currentUser.uid);
              const isListener = room.listeners.some((l) => l.uid === currentUser.uid);
              const isJoined = Boolean(speakerEntry) || isListener;
              return (
                <motion.article
                  key={room.id}
                  initial={{ opacity: 0, y: 18, scale: 0.985 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 'some' }}
                  whileHover={{ y: -3 }}
                  transition={{
                    duration: 0.36,
                    delay: Math.min((idx % 4) * 0.05, 0.2),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-4 hover:border-[#6C4DFF]/50 hover:shadow-md transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#6C4DFF] dark:text-indigo-300">
                        {room.category} · Host: {room.hostName}
                      </p>
                      <h3 className="mt-1 font-display text-base font-bold text-[#10152F] dark:text-white">
                        {room.title}
                      </h3>
                    </div>
                    <div className="flex items-end gap-0.5 h-5 pt-1" aria-hidden="true">
                      {[0.4, 0.9, 0.55, 0.85].map((h, i) => (
                        <motion.span
                          key={i}
                          animate={{ scaleY: [0.35, h, 0.4] }}
                          transition={{
                            duration: 1.1 + i * 0.18,
                            repeat: Infinity,
                            ease: 'easeInOut',
                          }}
                          style={{ originY: 1 }}
                          className="w-1 h-4 rounded-full bg-gradient-to-t from-[#6C4DFF] to-[#3287FF]"
                        />
                      ))}
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <p className="font-semibold">
                      Speakers ({room.speakers.length}):{' '}
                      <span className="font-normal">
                        {room.speakers.map((s) => `${s.name}${s.muted ? ' (muted)' : ''}`).join(', ')}
                      </span>
                    </p>
                    <p>
                      Listeners ({room.listeners.length}) · Hand raises ({room.raisedHands.length})
                    </p>
                  </div>

                  {room.hostUid === currentUser.uid && room.raisedHands.length > 0 && (
                    <div className="rounded-xl bg-[#F5F7FC] dark:bg-slate-950 p-3 space-y-2">
                      <p className="text-xs font-semibold">Raised Hands — Invite as Speaker:</p>
                      <div className="flex flex-wrap gap-2">
                        {room.raisedHands.map((h) => (
                          <button
                            key={h.uid}
                            type="button"
                            onClick={() => void handleRoomAction(room.id, 'promote_speaker', h.uid)}
                            className="min-h-[34px] rounded-lg bg-[#3287FF] px-3 text-xs font-semibold text-white"
                          >
                            Invite {h.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {!isJoined ? (
                      <button
                        type="button"
                        onClick={() => void handleRoomAction(room.id, 'join_listener')}
                        className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-[#6C4DFF] px-4 text-xs font-semibold text-white"
                      >
                        <Radio className="h-4 w-4" />
                        <span>Join as Listener</span>
                      </button>
                    ) : (
                      <>
                        {speakerEntry ? (
                          <button
                            type="button"
                            onClick={() => void handleRoomAction(room.id, 'toggle_mute')}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-semibold text-[#10152F] dark:text-white"
                          >
                            {speakerEntry.muted ? <MicOff className="h-4 w-4 text-red-500" /> : <Mic className="h-4 w-4 text-emerald-600" />}
                            <span>{speakerEntry.muted ? 'Unmute Mic' : 'Mute Mic'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleRoomAction(room.id, 'raise_hand')}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#3287FF] px-3.5 text-xs font-semibold text-white"
                          >
                            <Hand className="h-4 w-4" />
                            <span>Raise Hand</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRoomAction(room.id, 'leave')}
                          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                        >
                          Leave Room
                        </button>
                      </>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. BHARAT MARRIAGE CONNECT (18+ ONLY + 5-MINUTE FIRST MEETING) */}
      {activeTab === 'marriage' && (
        <div className="space-y-5">
          <div className="rounded-3xl border border-pink-200 dark:border-pink-900/50 bg-white dark:bg-[#10152F] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F45B9A]">
                <ShieldCheck className="h-4 w-4" />
                <span>Bharat Marriage Connect · Age-Verified 18+ Only</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Separate from casual Friendship Connect. Includes mutual 5-Minute First Meeting introductory video option with automatic end & consent.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={marriageGenderFilter}
                onChange={(e) => setMarriageGenderFilter(e.target.value as 'all' | 'male' | 'female')}
                aria-label="Filter Bride or Groom profiles"
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
              >
                <option value="all">Bride & Groom (All)</option>
                <option value="female">Bride Profiles</option>
                <option value="male">Groom Profiles</option>
              </select>

              <select
                value={marriageStateFilter}
                onChange={(e) => setMarriageStateFilter(e.target.value)}
                aria-label="Filter by Indian state"
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
              >
                <option value="All">All Indian States</option>
                {ALL_INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Active 5-Minute First Meeting Banner */}
          {meetingPartner && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl bg-[#10152F] text-white p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <p className="text-xs font-medium text-pink-300">
                  5-Minute First Meeting · Mutual Consent Active
                </p>
                <p className="font-display text-lg font-bold">
                  Introductory Session with {meetingPartner.fullName}
                </p>
                {meetingSecondsLeft <= 60 && (
                  <p className="text-xs text-amber-300 mt-1">
                    One-minute warning: Meeting ends automatically unless both extend.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-xl font-bold tabular-nums text-[#F45B9A]">
                  <Clock className="h-5 w-5" />
                  {formatTimer(meetingSecondsLeft)}
                </span>
                <button
                  type="button"
                  onClick={() => onStartCall(meetingPartner, 'video')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#3287FF] px-4 text-xs font-semibold text-white"
                >
                  <Video className="h-4 w-4" />
                  <span>Open Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMeetingSecondsLeft((s) => s + 300)}
                  className="min-h-[40px] rounded-xl border border-white/25 px-3 text-xs font-semibold"
                >
                  Extend +5m
                </button>
                <button
                  type="button"
                  onClick={() => setMeetingPartner(null)}
                  className="min-h-[40px] rounded-xl bg-red-600 px-3 text-xs font-semibold"
                >
                  End Meeting
                </button>
              </div>
            </motion.div>
          )}

          {/* Pending Marriage Requests */}
          {hubState.marriageInterests.filter(
            (m) => m.toUid === currentUser.uid || m.fromUid === currentUser.uid
          ).length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#10152F] dark:text-white">
                Recent Marriage Proposals & First Meeting Invites
              </p>
              {hubState.marriageInterests
                .filter((m) => m.toUid === currentUser.uid || m.fromUid === currentUser.uid)
                .map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                  >
                    <span>
                      {item.fromName} → {item.toName} ·{' '}
                      {item.mode === 'five_min_meeting' ? '5-Min First Meeting' : 'Marriage Interest'} ({item.status})
                    </span>
                    {item.toUid === currentUser.uid && item.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await respondMarriageInterest(item.id, currentUser.uid, 'accepted');
                              const peer = users.find((u) => u.uid === item.fromUid);
                              if (peer && item.mode === 'five_min_meeting') {
                                setMeetingPartner(peer);
                                setMeetingSecondsLeft(300);
                              }
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : 'Unable to accept request.');
                            }
                          }}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await respondMarriageInterest(item.id, currentUser.uid, 'declined');
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : 'Unable to decline request.');
                            }
                          }}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))}
            </section>
          )}

          {/* Profiles Grid */}
          {marriageProfiles.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-10 text-center text-sm text-slate-500">
              No online 18+ matrimonial profiles match these filters yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {marriageProfiles.map((person, idx) => {
                const shortlisted = shortlistedIds.includes(person.uid);
                return (
                  <motion.article
                    key={person.uid}
                    initial={{ opacity: 0, y: 20, scale: 0.98 }}
                    whileInView={{ opacity: 1, y: 0, scale: 1 }}
                    viewport={{ once: true, amount: 'some' }}
                    whileHover={{ y: -4 }}
                    transition={{
                      duration: 0.36,
                      delay: Math.min((idx % 6) * 0.04, 0.2),
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 flex flex-col justify-between space-y-4 hover:border-[#F45B9A]/50 hover:shadow-md transition-all"
                  >
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => onInspectProfile(person)}
                        className="flex items-start gap-3 text-left w-full"
                      >
                        <Avatar
                          name={person.fullName}
                          photoURL={person.photoURL}
                          size="md"
                          isOnline={person.isOnline}
                          showOnline
                          isVerified={person.isVerified}
                        />
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-bold text-[#10152F] dark:text-white truncate">
                            {person.fullName}, {person.age || 24}
                          </h3>
                          <p className="text-xs text-slate-500 truncate">
                            {person.education || 'Graduate'} · {person.profession || 'Professional'}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                            {person.district}, {person.state} · {person.language}
                          </p>
                        </div>
                      </button>
                      {person.bio && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {person.bio}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await sendMarriageInterest({
                              fromUid: currentUser.uid,
                              toUid: person.uid,
                              mode: 'interest',
                            });
                            onToast(`Marriage interest sent to ${person.fullName}.`);
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : 'Unable to send interest.');
                          }
                        }}
                        className="min-h-[40px] rounded-xl bg-[#F45B9A] px-3 text-xs font-semibold text-white hover:opacity-95"
                      >
                        Send Interest
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            setMeetingPartner(person);
                            setMeetingSecondsLeft(300);
                            await sendMarriageInterest({
                              fromUid: currentUser.uid,
                              toUid: person.uid,
                              mode: 'five_min_meeting',
                            });
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : 'Unable to start 5m meeting.');
                          }
                        }}
                        className="min-h-[40px] rounded-xl bg-[#6C4DFF] px-3 text-xs font-semibold text-white hover:bg-[#5938EE]"
                      >
                        5m Video Meet
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setShortlistedIds((prev) =>
                            prev.includes(person.uid) ? prev.filter((x) => x !== person.uid) : [...prev, person.uid]
                          )
                        }
                        className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        {shortlisted ? 'Shortlisted' : 'Shortlist'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenChat(person)}
                        className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center justify-center gap-1"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>Private Chat</span>
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 5. COMMUNITIES & MULTILINGUAL TRANSLATION */}
      {activeTab === 'communities' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {hubState.communities.map((comm, idx) => {
                const joined = comm.memberIds.includes(currentUser.uid);
                return (
                  <motion.article
                    key={comm.id}
                    initial={{ opacity: 0, y: 18, scale: 0.98 }}
                    whileInView={{ opacity: 1, y: 0, scale: 1 }}
                    viewport={{ once: true, amount: 'some' }}
                    whileHover={{ y: -3 }}
                    transition={{
                      duration: 0.35,
                      delay: Math.min((idx % 6) * 0.04, 0.2),
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 flex flex-col justify-between space-y-3 hover:border-[#6C4DFF]/50 hover:shadow-md transition-all"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#3287FF]">
                        {comm.category} · {comm.regionOrTopic}
                      </p>
                      <h3 className="mt-1 font-display text-base font-bold text-[#10152F] dark:text-white">
                        {comm.name}
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {comm.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-xs text-slate-500 tabular-nums">
                        {comm.memberIds.length + 12} members · {comm.postsCount} topics
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const updated = await toggleCommunityJoin(comm.id, currentUser.uid);
                            onHubStateUpdated({
                              ...hubState,
                              communities: hubState.communities.map((c) =>
                                c.id === updated.id ? updated : c
                              ),
                            });
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : 'Unable to update community.');
                          }
                        }}
                        className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold ${
                          joined
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#6C4DFF] text-white hover:bg-[#5938EE]'
                        }`}
                      >
                        {joined ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        <span>{joined ? 'Joined' : 'Join'}</span>
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            {/* Create Community */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!commName.trim() || !commDesc.trim()) return;
                try {
                  const created = await createCommunityGroup({
                    uid: currentUser.uid,
                    name: commName.trim(),
                    regionOrTopic: commRegion.trim() || currentUser.state,
                    category: 'State',
                    description: commDesc.trim(),
                  });
                  onHubStateUpdated({
                    ...hubState,
                    communities: [created, ...hubState.communities],
                  });
                  setCommName('');
                  setCommRegion('');
                  setCommDesc('');
                  onToast('Community created.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Unable to create community.');
                }
              }}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-[#10152F] dark:text-white">
                Create State / Topic Community
              </h3>
              <input
                type="text"
                required
                value={commName}
                onChange={(e) => setCommName(e.target.value)}
                placeholder="Community name (e.g., Uttarakhand Music Circle)"
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
              />
              <input
                type="text"
                value={commRegion}
                onChange={(e) => setCommRegion(e.target.value)}
                placeholder="State / District (optional)"
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
              />
              <textarea
                rows={2}
                required
                value={commDesc}
                onChange={(e) => setCommDesc(e.target.value)}
                placeholder="Purpose & community rules..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 p-3 text-xs text-[#10152F] dark:text-white"
              />
              <button
                type="submit"
                className="min-h-[40px] w-full rounded-xl bg-[#10152F] dark:bg-[#6C4DFF] text-xs font-semibold text-white"
              >
                Create Community
              </button>
            </form>

            {/* Quick Language Exchange Translator */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#10152F] dark:text-white flex items-center gap-2">
                  <Languages className="h-4 w-4 text-[#3287FF]" />
                  Language Exchange Translator
                </h3>
                <select
                  value={translateLang}
                  onChange={(e) => setTranslateLang(e.target.value)}
                  className="min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-2.5 text-xs"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={translateInput}
                onChange={(e) => setTranslateInput(e.target.value)}
                placeholder="Type any sentence to practice or translate..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 p-3 text-xs text-[#10152F] dark:text-white"
              />
              <button
                type="button"
                disabled={translating || !translateInput.trim()}
                onClick={() => void handleTranslate()}
                className="min-h-[40px] w-full rounded-xl bg-[#3287FF] text-xs font-semibold text-white disabled:opacity-50"
              >
                {translating ? 'Translating...' : `Translate to ${translateLang}`}
              </button>
              {translatedResult && (
                <div className="rounded-xl bg-[#F5F7FC] dark:bg-slate-950 p-3 text-xs space-y-1">
                  <p className="text-[11px] font-semibold text-[#6C4DFF]">Translated with AI ({translateLang})</p>
                  <p className="text-slate-800 dark:text-slate-200">{translatedResult}</p>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* 6. CASUAL MULTIPLAYER GAMES, EDUCATION, BUSINESS, JOBS & TRAVEL CONNECT */}
      {activeTab === 'games_career' && (
        <div className="space-y-6">
          {/* Interactive Fair Play Casual Games (Zero Betting/Gambling) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[#10152F] dark:text-white">
                  India GK & Culture Quiz
                </h2>
                <span className="font-mono text-xs font-semibold text-[#6C4DFF] tabular-nums">
                  Score: {quizScore}
                </span>
              </div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {QUIZ_QUESTIONS[quizIndex].q}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {QUIZ_QUESTIONS[quizIndex].options.map((opt, idx) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleQuizPick(idx)}
                    className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#6C4DFF] hover:text-white hover:border-[#6C4DFF] transition-colors text-left"
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {quizFeedback && (
                <p className="text-xs font-semibold text-[#3287FF]">{quizFeedback}</p>
              )}
            </section>

            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#10152F] dark:text-white">
                  City & Bharat Word Scramble
                </h2>
                <p className="text-xs text-slate-500">Casual fair play · No gambling or real-money betting</p>
              </div>
              <div className="rounded-2xl bg-[#F5F7FC] dark:bg-slate-950 p-4 text-center">
                <p className="font-mono text-2xl font-bold tracking-[0.25em] text-[#6C4DFF]">
                  {WORD_SCRAMBLES[wordIdx].scrambled}
                </p>
              </div>
              <form onSubmit={handleWordCheck} className="flex gap-2">
                <input
                  type="text"
                  value={wordGuess}
                  onChange={(e) => setWordGuess(e.target.value)}
                  placeholder="Unscramble city or word..."
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
                />
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[#3287FF] px-4 text-xs font-semibold text-white"
                >
                  Check
                </button>
              </form>
              {wordResult && <p className="text-xs font-semibold text-emerald-600">{wordResult}</p>}
            </section>
          </div>

          {/* Education, Business, Jobs & Travel Connect */}
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-[#10152F] dark:text-white">
                Education, Business, Jobs & Travel Connect
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'jobs' as const, label: 'Jobs & Career', icon: Briefcase },
                  { id: 'education' as const, label: 'Education', icon: GraduationCap },
                  { id: 'business' as const, label: 'Business', icon: Building2 },
                  { id: 'travel' as const, label: 'Travel', icon: Compass },
                ].map((s) => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setListingSection(s.id)}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${
                        listingSection === s.id
                          ? 'bg-[#10152F] dark:bg-[#6C4DFF] text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{s.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!listingTitle.trim() || !listingSubtitle.trim()) return;
                try {
                  const created = await createHubListing({
                    uid: currentUser.uid,
                    section: listingSection,
                    title: listingTitle.trim(),
                    subtitle: listingSubtitle.trim(),
                    location: listingLocation.trim() || `${currentUser.city}, ${currentUser.state}`,
                  });
                  onHubStateUpdated({
                    ...hubState,
                    listings: [created, ...hubState.listings],
                  });
                  setListingTitle('');
                  setListingSubtitle('');
                  setListingLocation('');
                  onToast('Listing published.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Unable to publish listing.');
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
            >
              <input
                type="text"
                required
                value={listingTitle}
                onChange={(e) => setListingTitle(e.target.value)}
                placeholder={`New ${listingSection} title...`}
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
              />
              <input
                type="text"
                required
                value={listingSubtitle}
                onChange={(e) => setListingSubtitle(e.target.value)}
                placeholder="Details / requirements..."
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
              />
              <input
                type="text"
                value={listingLocation}
                onChange={(e) => setListingLocation(e.target.value)}
                placeholder="City / State / Remote"
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 text-xs text-[#10152F] dark:text-white"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[#6C4DFF] text-xs font-semibold text-white hover:bg-[#5938EE]"
              >
                Post to {listingSection}
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {hubState.listings
                .filter((l) => l.section === listingSection)
                .map((item, idx) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 'some' }}
                    whileHover={{ y: -3 }}
                    transition={{
                      duration: 0.32,
                      delay: Math.min((idx % 6) * 0.04, 0.2),
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-4 space-y-1.5 hover:border-[#6C4DFF]/50 transition-colors"
                  >
                    <p className="text-xs font-medium text-[#3287FF]">
                      {item.location} · By {item.authorName}
                    </p>
                    <h3 className="font-display text-sm font-bold text-[#10152F] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{item.subtitle}</p>
                  </motion.div>
                ))}
            </div>
          </section>
        </div>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
