import React, { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Delete,
  MessageSquare,
  Phone,
  Video,
} from 'lucide-react';
import {
  formatConnectNumber,
  FREE_CALL_LIMIT,
  lookupUserByNumberOrHandle,
} from '../services/connectService';
import type { CallType, UserProfile } from '../types';

interface NumberDialerCardProps {
  currentUser: UserProfile;
  onStartCall: (target: UserProfile, type: CallType) => void;
  onOpenChat: (target: UserProfile) => void;
  onOpenUpgrade: () => void;
  compact?: boolean;
}

const DIAL_KEYS = [
  { digit: '1', letters: '' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
  { digit: '*', letters: '' },
  { digit: '0', letters: '+' },
  { digit: '#', letters: '' },
];

export const NumberDialerCard: React.FC<NumberDialerCardProps> = ({
  currentUser,
  onStartCall,
  onOpenChat,
  onOpenUpgrade,
  compact = false,
}) => {
  const [dialInput, setDialInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [dialError, setDialError] = useState<string | null>(null);
  const [copiedOwn, setCopiedOwn] = useState(false);

  const callsUsed = currentUser.callsUsed ?? 0;
  const isPro = currentUser.planTier === 'pro';
  const remaining = Math.max(0, FREE_CALL_LIMIT - callsUsed);
  const progressPct = Math.min(100, Math.round((callsUsed / FREE_CALL_LIMIT) * 100));

  const handleCopyOwnNumber = async () => {
    if (!currentUser.connectNumber) return;
    try {
      await navigator.clipboard.writeText(currentUser.connectNumber);
      setCopiedOwn(true);
      window.setTimeout(() => setCopiedOwn(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleActionByNumber = async (action: 'audio' | 'video' | 'chat') => {
    setDialError(null);
    const trimmed = dialInput.trim();
    if (!trimmed) {
      setDialError('Enter a 10-digit BharatConnect number or @handle.');
      return;
    }

    if ((action === 'audio' || action === 'video') && !isPro && callsUsed >= FREE_CALL_LIMIT) {
      onOpenUpgrade();
      return;
    }

    setLookingUp(true);
    try {
      const target = await lookupUserByNumberOrHandle(trimmed);
      if (target.uid === currentUser.uid) {
        setDialError('That is your own BharatConnect number. Enter a contact number.');
        return;
      }
      if (action === 'chat') {
        onOpenChat(target);
      } else {
        onStartCall(target, action);
      }
    } catch (err) {
      setDialError(
        err instanceof Error
          ? err.message
          : 'No active user found on that number.'
      );
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      {/* Header + Plan Meter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Direct Number Dialer
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Dial any 10-digit BharatConnect number for instant voice, HD video, or chat.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Your Connect Number
            </p>
            <p className="font-mono text-sm font-bold text-indigo-900 dark:text-indigo-300 tabular-nums">
              {formatConnectNumber(currentUser.connectNumber)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyOwnNumber()}
            aria-label="Copy your Connect Number"
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {copiedOwn ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedOwn ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* 10-Call Free Quota Bar */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
            {isPro
              ? 'BharatConnect Pro · Unlimited Calls Active'
              : `Free Plan: ${callsUsed} / ${FREE_CALL_LIMIT} Calls Used (${remaining} left)`}
          </span>
          {!isPro && (
            <button
              type="button"
              onClick={onOpenUpgrade}
              className="inline-flex items-center gap-1 font-semibold text-orange-600 dark:text-orange-400 hover:underline"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>Upgrade to Unlimited</span>
            </button>
          )}
        </div>
        {!isPro && (
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                remaining === 0 ? 'bg-red-600' : remaining <= 3 ? 'bg-amber-500' : 'bg-orange-600'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Number Input */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          inputMode="tel"
          value={dialInput}
          onChange={(e) => {
            setDialError(null);
            setDialInput(e.target.value.slice(0, 24));
          }}
          placeholder="Enter 10-digit Connect Number or @handle..."
          className="flex-1 min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 font-mono text-base tracking-wider text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none tabular-nums"
        />
        {dialInput && (
          <button
            type="button"
            onClick={() => setDialInput((prev) => prev.slice(0, -1))}
            aria-label="Backspace digit"
            className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Delete className="h-5 w-5" />
          </button>
        )}
      </div>

      {dialError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
        >
          {dialError}
        </div>
      )}

      {/* Interactive Numeric Keypad (shown in full mode) */}
      {!compact && (
        <div className="grid grid-cols-3 gap-2.5 max-w-xs mx-auto">
          {DIAL_KEYS.map((item) => (
            <button
              key={item.digit}
              type="button"
              onClick={() => {
                setDialError(null);
                setDialInput((prev) => (prev.length < 16 ? prev + item.digit : prev));
              }}
              className="min-h-[54px] flex flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] transition-all"
            >
              <span className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                {item.digit}
              </span>
              {item.letters && (
                <span className="mt-1 text-[9px] font-medium tracking-widest text-slate-400">
                  {item.letters}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Call & Chat Action Buttons */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          disabled={lookingUp}
          onClick={() => void handleActionByNumber('audio')}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
        >
          <Phone className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">Voice Call</span>
        </button>

        <button
          type="button"
          disabled={lookingUp}
          onClick={() => void handleActionByNumber('video')}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-3 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60 transition-colors"
        >
          <Video className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">Video Call</span>
        </button>

        <button
          type="button"
          disabled={lookingUp}
          onClick={() => void handleActionByNumber('chat')}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-800 dark:bg-indigo-600 px-3 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-900 disabled:opacity-60 transition-colors"
        >
          <MessageSquare className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">Chat</span>
        </button>
      </div>
    </section>
  );
};
