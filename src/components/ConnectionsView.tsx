import React, { useMemo, useState } from 'react';
import { Check, MessageSquare, Phone, Trash2, UserMinus, Users, Video, X } from 'lucide-react';
import type {
  BlockedUser,
  CallType,
  Connection,
  FollowRecord,
  FriendRequest,
  UserProfile,
} from '../types';
import { Avatar } from './Avatar';

interface ConnectionsViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  connections: Connection[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  following: FollowRecord[];
  blockedUsers: BlockedUser[];
  onOpenChat: (user: UserProfile) => void;
  onStartCall: (user: UserProfile, type: CallType) => void;
  onInspectProfile: (user: UserProfile) => void;
  onRemoveConnection?: (peerUid: string) => void;
  onRespondRequest?: (req: FriendRequest, status: 'accepted' | 'rejected') => void;
  onCancelRequest?: (reqId: string) => void;
  onToggleFollow?: (user: UserProfile) => void;
  onUnblockUser?: (blockedId: string) => void;
}

type TabKey = 'friends' | 'requests' | 'following' | 'blocked';

export const ConnectionsView: React.FC<ConnectionsViewProps> = ({
  currentUser,
  users,
  connections,
  incomingRequests,
  outgoingRequests,
  following,
  blockedUsers,
  onOpenChat,
  onStartCall,
  onInspectProfile,
  onRemoveConnection,
  onRespondRequest,
  onCancelRequest,
  onToggleFollow,
  onUnblockUser,
}) => {
  const [tab, setTab] = useState<TabKey>(incomingRequests.length > 0 ? 'requests' : 'friends');
  const [actionError, setActionError] = useState<string | null>(null);

  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const friendsList = useMemo(() => {
    return connections
      .map((conn) => {
        const peerId = conn.userIds.find((id) => id !== currentUser.uid) || '';
        return userMap.get(peerId);
      })
      .filter((u): u is UserProfile => Boolean(u));
  }, [connections, currentUser.uid, userMap]);

  const followingList = useMemo(() => {
    return following
      .map((f) => userMap.get(f.followingId))
      .filter((u): u is UserProfile => Boolean(u));
  }, [following, userMap]);

  const handleRespond = (req: FriendRequest, status: 'accepted' | 'rejected') => {
    setActionError(null);
    onRespondRequest?.(req, status);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Friends & Connections
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage your friends, incoming requests, following list, and blocked accounts.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          {(
            [
              { id: 'friends', label: `Friends (${friendsList.length})` },
              { id: 'requests', label: `Requests (${incomingRequests.length + outgoingRequests.length})` },
              { id: 'following', label: `Following (${followingList.length})` },
              { id: 'blocked', label: `Blocked (${blockedUsers.length})` },
            ] as { id: TabKey; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {actionError}
        </div>
      )}

      {tab === 'friends' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {friendsList.length === 0 ? (
            <div className="p-10 text-center">
              <Users className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
              <p className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                No friends connected yet
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Send friend requests from Discover to build your BharatConnect network.
              </p>
            </div>
          ) : (
            friendsList.map((friend) => (
              <div
                key={friend.uid}
                className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5"
              >
                <button
                  onClick={() => onInspectProfile(friend)}
                  className="flex items-center gap-3.5 min-w-0 text-left flex-1"
                >
                  <Avatar
                    name={friend.fullName}
                    photoURL={friend.photoURL}
                    size="md"
                    isOnline={friend.isOnline}
                    showOnline={friend.privacy?.showOnlineStatus !== false}
                    isVerified={friend.isVerified}
                  />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {friend.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      @{friend.username} · {friend.city}, {friend.state}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => onOpenChat(friend)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Message
                  </button>
                  {currentUser.ageVerified18Plus && friend.ageVerified18Plus && (
                    <>
                      <button
                        onClick={() => onStartCall(friend, 'audio')}
                        aria-label={`Voice call ${friend.fullName}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onStartCall(friend, 'video')}
                        aria-label={`Video call ${friend.fullName}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-indigo-800 dark:bg-indigo-600 text-white hover:bg-indigo-900"
                      >
                        <Video className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => onRemoveConnection?.(friend.uid)}
                    title="Remove friend"
                    aria-label={`Remove ${friend.fullName}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {tab === 'requests' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
              Incoming Requests ({incomingRequests.length})
            </h2>
            {incomingRequests.length === 0 ? (
              <p className="text-sm text-slate-500">No pending incoming friend requests.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {incomingRequests.map((req) => (
                  <div key={req.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={req.fromName} photoURL={req.fromPhoto} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {req.fromName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{req.fromUsername}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => void handleRespond(req, 'accepted')}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept
                      </button>
                      <button
                        onClick={() => void handleRespond(req, 'rejected')}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
              Sent Requests ({outgoingRequests.length})
            </h2>
            {outgoingRequests.length === 0 ? (
              <p className="text-sm text-slate-500">No outgoing pending requests.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {outgoingRequests.map((req) => (
                  <div key={req.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={req.toName} photoURL={req.toPhoto} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {req.toName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{req.toUsername}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => onCancelRequest?.(req.id)}
                      className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'following' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {followingList.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              You are not following anyone yet.
            </div>
          ) : (
            followingList.map((user) => (
              <div key={user.uid} className="flex items-center justify-between gap-4 p-4 sm:px-5">
                <button
                  onClick={() => onInspectProfile(user)}
                  className="flex items-center gap-3 min-w-0 text-left flex-1"
                >
                  <Avatar name={user.fullName} photoURL={user.photoURL} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {user.fullName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      @{user.username} · {user.state}
                    </p>
                  </div>
                </button>
                <button
                  onClick={() => onToggleFollow?.(user)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Unfollow
                </button>
              </div>
            ))
          )}
        </section>
      )}

      {tab === 'blocked' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {blockedUsers.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              You have not blocked any accounts.
            </div>
          ) : (
            blockedUsers.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 p-4 sm:px-5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {item.blockedName}
                  </p>
                  <p className="text-xs text-slate-500 truncate">@{item.blockedUsername}</p>
                </div>
                <button
                  onClick={() => onUnblockUser?.(item.blockedId)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Unblock
                </button>
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
};
