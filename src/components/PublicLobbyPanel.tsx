import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { MessageSquare, Phone, Reply, Send, Users, Video, X } from 'lucide-react';
import { formatTimeAgo } from '../lib/validation';
import { postLobbyMessage } from '../services/connectService';
import type { CallType, LobbyMessage, UserProfile } from '../types';

interface PublicLobbyPanelProps {
  currentUser: UserProfile;
  messages: LobbyMessage[];
  users: UserProfile[];
  activeVisitorsCount: number;
  onMessagePosted: (msg: LobbyMessage) => void;
  onOpenChat: (user: UserProfile) => void;
  onStartCall: (user: UserProfile, type: CallType) => void;
}

const QUICK_STARTERS = [
  'Namaste sabhi ko! Kaun-kaun online hai?',
  'Voice ya Video Call ke liye connect karein!',
  'Apne city se Hello — aao dosti karein!',
];

export const PublicLobbyPanel: React.FC<PublicLobbyPanelProps> = ({
  currentUser,
  messages,
  users,
  activeVisitorsCount,
  onMessagePosted,
  onOpenChat,
  onStartCall,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<LobbyMessage | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const userMap = new Map(users.map((u) => [u.uid, u]));

  const sendMessageText = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    setSending(true);
    setError(null);
    try {
      const saved = await postLobbyMessage({
        uid: currentUser.uid,
        text: clean,
        replyTo: replyTarget
          ? {
              id: replyTarget.id,
              senderName: replyTarget.senderName,
              text: replyTarget.text.slice(0, 100),
            }
          : undefined,
      });
      onMessagePosted(saved);
      setDraft('');
      setReplyTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message send failed. Dobara try karein.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessageText(draft);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-[#6C4DFF] dark:text-indigo-300 shrink-0">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#10152F] dark:text-white">
              Live All-India Public Lobby
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>{activeVisitorsCount} log abhi live hain</span>
              <span aria-hidden="true"> · </span>
              <span>Hello bolein aur turant 1-on-1 Chat, Voice ya Video Call shuru karein</span>
            </p>
          </div>
        </div>
      </div>

      {/* 1-Tap Quick Conversation Starters */}
      <div className="flex flex-wrap gap-2">
        {QUICK_STARTERS.map((starter) => (
          <button
            key={starter}
            type="button"
            disabled={sending}
            onClick={() => void sendMessageText(starter)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-[#6C4DFF] hover:text-[#6C4DFF] dark:hover:text-indigo-300 transition-colors text-left"
          >
            {starter}
          </button>
        ))}
      </div>

      {/* Live Messages Feed */}
      <div className="max-h-72 overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 p-3.5 space-y-2.5">
        {messages.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[#10152F] dark:text-white">
              Welcome to the Live Public Lobby!
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tap a quick greeting above or type a message so everyone online sees you right away.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderUid === currentUser.uid;
            const peerUser = userMap.get(msg.senderUid);
            const genderLabel =
              msg.senderGender === 'female'
                ? 'Girl'
                : msg.senderGender === 'male'
                  ? 'Boy'
                  : 'Member';

            return (
              <div
                key={msg.id}
                className={`rounded-2xl border p-3 transition-colors ${
                  isMine
                    ? 'border-[#6C4DFF]/30 bg-indigo-50/70 dark:bg-indigo-950/35'
                    : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#10152F]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
                    <span className="font-semibold text-[#10152F] dark:text-white truncate">
                      {isMine ? 'You' : msg.senderName}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span
                      className={
                        msg.senderGender === 'female'
                          ? 'font-medium text-[#F45B9A]'
                          : msg.senderGender === 'male'
                            ? 'font-medium text-[#3287FF]'
                            : 'font-medium text-slate-500'
                      }
                    >
                      {genderLabel}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      {msg.district}, {msg.state}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {formatTimeAgo(new Date(msg.createdAtMs))}
                    </span>
                  </div>

                  {!isMine && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setReplyTarget(msg)}
                        aria-label={`Reply to ${msg.senderName}`}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Reply className="h-3.5 w-3.5" />
                      </button>
                      {peerUser && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenChat(peerUser)}
                            aria-label={`Private chat with ${msg.senderName}`}
                            className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <MessageSquare className="h-3 w-3" />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartCall(peerUser, 'audio')}
                            aria-label={`Voice call ${msg.senderName}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartCall(peerUser, 'video')}
                            aria-label={`Video call ${msg.senderName}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[#6C4DFF] text-white hover:bg-[#5938EE]"
                          >
                            <Video className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {msg.replyTo && (
                  <p className="mt-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-400 truncate">
                    Replying to <strong>{msg.replyTo.senderName}</strong>: {msg.replyTo.text}
                  </p>
                )}

                <p className="mt-1.5 text-sm text-[#10152F] dark:text-slate-100 break-words leading-relaxed">
                  {msg.text}
                </p>
              </div>
            );
          })
        )}
        <div ref={feedEndRef} />
      </div>

      {replyTarget && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 px-3 py-2 text-xs text-indigo-800 dark:text-indigo-200">
          <span className="truncate">
            Replying to <strong>{replyTarget.senderName}</strong>: {replyTarget.text}
          </span>
          <button
            type="button"
            onClick={() => setReplyTarget(null)}
            aria-label="Cancel reply"
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          maxLength={400}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Say hello in Live All-India Lobby..."
          className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 px-3.5 text-sm text-[#10152F] dark:text-white focus:border-[#6C4DFF] focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 transition-opacity whitespace-nowrap shrink-0"
        >
          <Send className="h-4 w-4" />
          <span>{sending ? 'Sending...' : 'Send'}</span>
        </button>
      </form>
    </motion.section>
  );
};
