import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Crown,
  MessageSquare,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Video,
} from 'lucide-react';
import { formatDuration, formatTimeAgo } from '../lib/validation';
import { FREE_CALL_LIMIT } from '../services/connectService';
import type { CallSession, CallType, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface CallsViewProps {
  currentUser: UserProfile;
  calls: CallSession[];
  users: UserProfile[];
  onStartCall: (user: UserProfile, type: CallType) => void;
  onOpenChat: (user: UserProfile) => void;
  onOpenUpgrade: () => void;
  onGoToLiveMatch?: () => void;
}

export const CallsView: React.FC<CallsViewProps> = ({
  currentUser,
  calls,
  users,
  onStartCall,
  onOpenChat,
  onOpenUpgrade,
  onGoToLiveMatch,
}) => {
  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const sortedCalls = useMemo(() => {
    return [...calls].sort((a, b) => {
      const ta = a.createdAt?.toMillis() ?? 0;
      const tb = b.createdAt?.toMillis() ?? 0;
      return tb - ta;
    });
  }, [calls]);

  const callsUsed = currentUser.callsUsed ?? 0;
  const isPro = currentUser.planTier === 'pro';
  const callsLeft = Math.max(0, FREE_CALL_LIMIT - callsUsed);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Visual Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 18, scale: 0.99 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
      >
        <div className="lg:col-span-5 relative h-48 lg:h-full min-h-[200px]">
          <img
            src="/src/assets/images/voice_dial_art_1795959721478.jpg"
            alt="BharatConnect live voice and HD video calling"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-white">
            <p className="font-display text-lg font-bold">Recent Calls &amp; Turant Reconnect</p>
            <p className="text-xs text-slate-200">
              Bina phone number ke · Seedhe 1-tap Voice, HD Video ya Chat karein.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Aapki Call History &amp; Calling Quota
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Poore Bharat ke 28 States &amp; Districts mein Boys ya Girls se seedhe connect karein — koi phone number nahi chahiye.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Calling Quota</p>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {isPro
                  ? 'BharatConnect Pro · Unlimited Calls'
                  : `${callsLeft} of ${FREE_CALL_LIMIT} Free Calls Baki`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {onGoToLiveMatch && (
                <button
                  type="button"
                  onClick={onGoToLiveMatch}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
                >
                  <Video className="h-4 w-4" />
                  <span>Live Match</span>
                </button>
              )}
              {!isPro && (
                <button
                  type="button"
                  onClick={onOpenUpgrade}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#F45B9A] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
                >
                  <Crown className="h-4 w-4" />
                  <span>Plans ₹20 / ₹50</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.section>

      {/* Call History */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
      >
        <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-4 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Recent Call History ({sortedCalls.length})
          </h2>
        </div>

        {sortedCalls.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Phone className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Abhi tak koi call nahi hui hai
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Live Call screen par Boy ya Girl chunein aur turant connect ho jao.
            </p>
            {onGoToLiveMatch && (
              <button
                type="button"
                onClick={onGoToLiveMatch}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
              >
                <Video className="h-4 w-4" />
                <span>Abhi Live Call Shuru Karein</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sortedCalls.map((call, idx) => {
              const isOutgoing = call.callerId === currentUser.uid;
              const peerId = isOutgoing ? call.calleeId : call.callerId;
              const peerName = isOutgoing ? call.calleeName : call.callerName;
              const peerPhoto = isOutgoing ? call.calleePhoto : call.callerPhoto;
              const peerProfile = userMap.get(peerId);
              const isMissed = call.status === 'missed' || call.status === 'rejected';

              return (
                <motion.div
                  key={call.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{
                    duration: 0.3,
                    delay: Math.min((idx % 8) * 0.04, 0.22),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Avatar name={peerName} photoURL={peerPhoto} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {peerName}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {isMissed ? (
                          <PhoneMissed className="h-3.5 w-3.5 text-red-500" />
                        ) : isOutgoing ? (
                          <PhoneOutgoing className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <PhoneIncoming className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        )}
                        <span className={isMissed ? 'text-red-600 dark:text-red-400' : ''}>
                          {isOutgoing ? 'Outgoing' : 'Incoming'} {call.callType}
                        </span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {call.durationSeconds ? formatDuration(call.durationSeconds) : call.status}
                        </span>
                        {call.createdAt && (
                          <>
                            <span>·</span>
                            <span>{formatTimeAgo(call.createdAt.toDate())}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {peerProfile && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => onOpenChat(peerProfile)}
                        aria-label={`Chat with ${peerName}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onStartCall(peerProfile, 'audio')}
                        aria-label={`Voice call ${peerName}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onStartCall(peerProfile, 'video')}
                        aria-label={`Video call ${peerName}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#6C4DFF] text-white hover:bg-[#5938EE]"
                      >
                        <Video className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.section>
    </div>
  );
};
