import React from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Ban,
  CheckCircle2,
  Flag,
  Globe,
  MapPin,
  MessageSquare,
  Phone,
  UserCheck,
  UserPlus,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { formatTimeAgo } from '../lib/validation';
import type { CallType, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface ProfileModalProps {
  currentUser: UserProfile;
  targetUser: UserProfile;
  isConnected: boolean;
  isFollowing: boolean;
  hasPendingOutgoing: boolean;
  hasPendingIncoming: boolean;
  isBlocked: boolean;
  onClose: () => void;
  onMessage: (user: UserProfile) => void;
  onCall: (user: UserProfile, type: CallType) => void;
  onSendRequest: (user: UserProfile) => void;
  onToggleFollow: (user: UserProfile) => void;
  onBlock: (user: UserProfile) => void;
  onReport: (user: UserProfile) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  currentUser,
  targetUser,
  isConnected,
  isFollowing,
  hasPendingOutgoing,
  hasPendingIncoming,
  isBlocked,
  onClose,
  onMessage,
  onCall,
  onSendRequest,
  onToggleFollow,
  onBlock,
  onReport,
}) => {
  const showOnline = targetUser.privacy?.showOnlineStatus !== false;
  const canSeeDetails =
    targetUser.privacy?.profileVisibility !== 'connections_only' || isConnected;
  const canCall =
    currentUser.ageVerified18Plus &&
    targetUser.ageVerified18Plus &&
    !isBlocked &&
    (targetUser.privacy?.allowCallsFrom !== 'connections_only' || isConnected);
  const canMessage =
    !isBlocked &&
    (targetUser.privacy?.allowMessagesFrom !== 'connections_only' || isConnected);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Profile Details
          </h3>
          <button
            onClick={onClose}
            aria-label="Close profile"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          <div className="flex items-start gap-4">
            <Avatar
              name={targetUser.fullName}
              photoURL={targetUser.photoURL}
              size="lg"
              isOnline={targetUser.isOnline}
              showOnline={showOnline}
              isVerified={targetUser.isVerified}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h4 className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                  {targetUser.fullName}
                </h4>
                {targetUser.isVerified && (
                  <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                )}
                {(targetUser.referralCount ?? 0) >= 3 && (
                  <span
                    title="Circle Ambassador"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 shrink-0"
                  >
                    <Award className="h-3.5 w-3.5" />
                    Ambassador
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {`@${targetUser.username}`}
                {targetUser.moodStatus && ` · ${targetUser.moodStatus}`}
                {showOnline && (
                  <>
                    {' · '}
                    <span className={targetUser.isOnline ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                      {targetUser.isOnline
                        ? 'Online now'
                        : targetUser.lastSeen
                          ? `Last seen ${formatTimeAgo(targetUser.lastSeen.toDate())}`
                          : 'Offline'}
                    </span>
                  </>
                )}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {targetUser.city}, {targetUser.district}, {targetUser.state}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5" />
                  {targetUser.country} · {targetUser.language}
                </span>
              </div>
            </div>
          </div>

          {canSeeDetails ? (
            <div className="mt-5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {targetUser.bio || 'No bio added yet.'}
              </p>
              {targetUser.voiceIntroUrl && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-[#6C4DFF] dark:text-indigo-300 flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>10-Second Voice Intro</span>
                  </p>
                  <audio controls src={targetUser.voiceIntroUrl} className="w-full h-9" />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>{targetUser.ageVerified18Plus ? '18+ Verified' : 'Under 18'}</span>
                {targetUser.gender && targetUser.gender !== 'prefer_not_to_say' && (
                  <span>· {targetUser.gender.replace('_', ' ')}</span>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-500">
              This user restricts full profile details to connections only.
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-6 flex flex-wrap gap-2.5">
            {canMessage && (
              <button
                onClick={() => {
                  onMessage(targetUser);
                  onClose();
                }}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#3287FF] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600 transition-colors whitespace-nowrap"
              >
                <MessageSquare className="h-4 w-4" />
                Message
              </button>
            )}

            {canCall && (
              <>
                <button
                  onClick={() => {
                    onCall(targetUser, 'audio');
                    onClose();
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
                >
                  <Phone className="h-4 w-4" />
                  Voice Call
                </button>
                <button
                  onClick={() => {
                    onCall(targetUser, 'video');
                    onClose();
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#6C4DFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5938EE] transition-colors whitespace-nowrap"
                >
                  <Video className="h-4 w-4" />
                  Video Call
                </button>
              </>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              {!isConnected && !hasPendingOutgoing && !hasPendingIncoming && (
                <button
                  onClick={() => onSendRequest(targetUser)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add Friend
                </button>
              )}
              {isConnected && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <UserCheck className="h-4 w-4" />
                  Friends
                </span>
              )}
              {hasPendingOutgoing && (
                <span className="text-xs text-slate-500">Request sent</span>
              )}
              {hasPendingIncoming && (
                <span className="text-xs text-indigo-600 dark:text-indigo-400">
                  Sent you a request
                </span>
              )}

              <button
                onClick={() => onToggleFollow(targetUser)}
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {isFollowing ? 'Following' : 'Follow'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onBlock(targetUser)}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Ban className="h-3.5 w-3.5" />
                {isBlocked ? 'Blocked' : 'Block'}
              </button>
              <button
                onClick={() => onReport(targetUser)}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
              >
                <Flag className="h-3.5 w-3.5" />
                Report
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
