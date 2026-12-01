import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import {
  checkRateLimit,
  getConversationId,
  normalizeUsername,
  sanitizeText,
  VALIDATION_LIMITS,
} from '../lib/validation';
import type {
  AbuseReport,
  AdminSetting,
  ChatMessage,
  FriendRequest,
  GenderOption,
  MessageReply,
  MessageType,
  NotificationType,
  ReportReason,
  UserNotificationPrefs,
  UserPrivacySettings,
  UserProfile,
} from '../types';

export interface SaveProfileInput {
  uid: string;
  email: string;
  fullName: string;
  username: string;
  photoURL?: string;
  age: number;
  gender: GenderOption;
  country: string;
  state: string;
  district: string;
  city: string;
  language: string;
  bio: string;
  privacy?: UserPrivacySettings;
  notificationPrefs?: UserNotificationPrefs;
  previousUsernameLower?: string;
  isNewProfile?: boolean;
}

export async function isUsernameAvailable(username: string, currentUid?: string): Promise<boolean> {
  const lower = normalizeUsername(username).toLowerCase();
  if (lower.length < VALIDATION_LIMITS.USERNAME_MIN) return false;
  const path = `usernames/${lower}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', lower));
    if (!snap.exists()) return true;
    const data = snap.data() as { uid: string };
    return data.uid === currentUid;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfile(input: SaveProfileInput): Promise<void> {
  const cleanUsername = normalizeUsername(input.username);
  const usernameLower = cleanUsername.toLowerCase();
  if (
    cleanUsername.length < VALIDATION_LIMITS.USERNAME_MIN ||
    !VALIDATION_LIMITS.USERNAME_PATTERN.test(cleanUsername)
  ) {
    throw new Error('Username must be 3–30 characters using only letters, numbers, or underscores.');
  }
  if (input.age < VALIDATION_LIMITS.MIN_AGE || input.age > 120) {
    throw new Error('Please enter a valid age (13 or older).');
  }

  const userRef = doc(db, 'users', input.uid);
  const privateRef = doc(db, 'users', input.uid, 'private', 'info');
  const newClaimRef = doc(db, 'usernames', usernameLower);
  const oldClaimRef =
    input.previousUsernameLower && input.previousUsernameLower !== usernameLower
      ? doc(db, 'usernames', input.previousUsernameLower)
      : null;

  try {
    await runTransaction(db, async (tx) => {
      const claimSnap = await tx.get(newClaimRef);
      if (claimSnap.exists() && claimSnap.data()?.uid !== input.uid) {
        throw new Error('This username is already taken. Please choose another.');
      }

      if (oldClaimRef) {
        tx.delete(oldClaimRef);
      }

      tx.set(newClaimRef, {
        uid: input.uid,
        username: cleanUsername,
        createdAt: serverTimestamp(),
      });

      const privacy: UserPrivacySettings = input.privacy ?? {
        profileVisibility: 'everyone',
        showOnlineStatus: true,
        allowCallsFrom: 'everyone',
        allowMessagesFrom: 'everyone',
      };

      const profilePayload: Record<string, unknown> = {
        uid: input.uid,
        fullName: sanitizeText(input.fullName, VALIDATION_LIMITS.FULL_NAME_MAX),
        username: cleanUsername,
        usernameLower,
        ageVerified18Plus: input.age >= VALIDATION_LIMITS.CALLING_MIN_AGE,
        gender: input.gender,
        country: sanitizeText(input.country, VALIDATION_LIMITS.COUNTRY_MAX),
        state: sanitizeText(input.state, VALIDATION_LIMITS.STATE_MAX),
        district: sanitizeText(input.district, VALIDATION_LIMITS.DISTRICT_MAX),
        city: sanitizeText(input.city, VALIDATION_LIMITS.CITY_MAX),
        language: sanitizeText(input.language, VALIDATION_LIMITS.LANGUAGE_MAX),
        bio: sanitizeText(input.bio, VALIDATION_LIMITS.BIO_MAX),
        privacy,
        updatedAt: serverTimestamp(),
      };

      if (input.photoURL && input.photoURL.trim().length > 0) {
        profilePayload.photoURL = input.photoURL.trim().slice(0, 1000);
      }

      if (input.isNewProfile) {
        profilePayload.isOnline = true;
        profilePayload.lastSeen = serverTimestamp();
        profilePayload.isVerified = false;
        profilePayload.accountStatus = 'active';
        profilePayload.createdAt = serverTimestamp();
        tx.set(userRef, profilePayload);
      } else {
        tx.update(userRef, profilePayload);
      }

      const privPayload: Record<string, unknown> = {
        uid: input.uid,
        email: input.email.slice(0, 254),
        age: Math.floor(input.age),
        notificationPrefs: input.notificationPrefs ?? {
          browserNotifications: true,
          messages: true,
          calls: true,
          friendRequests: true,
          soundEnabled: true,
        },
        updatedAt: serverTimestamp(),
      };

      tx.set(privateRef, privPayload, { merge: true });
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('already taken')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${input.uid}`);
  }
}

export async function deleteOwnProfileData(uid: string, usernameLower?: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'private', 'info'));
    batch.delete(doc(db, 'users', uid, 'security', 'totp'));
    batch.delete(doc(db, 'users', uid));
    if (usernameLower) {
      batch.delete(doc(db, 'usernames', usernameLower));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

export async function enableTotpSecurity(uid: string, secret: string): Promise<void> {
  const path = `users/${uid}/security/totp`;
  try {
    await setDoc(doc(db, 'users', uid, 'security', 'totp'), {
      uid,
      totpEnabled: true,
      totpSecret: secret.trim().toUpperCase().slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function disableTotpSecurity(uid: string): Promise<void> {
  const path = `users/${uid}/security/totp`;
  try {
    await setDoc(doc(db, 'users', uid, 'security', 'totp'), {
      uid,
      totpEnabled: false,
      totpSecret: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createNotification(params: {
  userId: string;
  actorUid: string;
  actorName: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedId?: string;
}): Promise<void> {
  try {
    await addDoc(collection(db, 'notifications'), {
      userId: params.userId,
      actorUid: params.actorUid,
      actorName: sanitizeText(params.actorName, 80),
      type: params.type,
      title: sanitizeText(params.title, 120),
      body: sanitizeText(params.body, 300),
      relatedId: params.relatedId ? params.relatedId.slice(0, 200) : '',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function ensureConversation(
  currentUser: UserProfile,
  targetUser: UserProfile
): Promise<string> {
  const convId = getConversationId(currentUser.uid, targetUser.uid);
  const convRef = doc(db, 'conversations', convId);
  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      const sortedIds = [currentUser.uid, targetUser.uid].sort();
      await setDoc(convRef, {
        participantIds: sortedIds,
        participantMeta: {
          [currentUser.uid]: {
            fullName: currentUser.fullName,
            username: currentUser.username,
            photoURL: currentUser.photoURL ?? '',
          },
          [targetUser.uid]: {
            fullName: targetUser.fullName,
            username: targetUser.username,
            photoURL: targetUser.photoURL ?? '',
          },
        },
        typing: {
          [currentUser.uid]: false,
          [targetUser.uid]: false,
        },
        unreadCounts: {
          [currentUser.uid]: 0,
          [targetUser.uid]: 0,
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return convId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function sendChatMessage(params: {
  conversationId: string;
  participantIds: string[];
  sender: UserProfile;
  recipientUid: string;
  type: MessageType;
  text?: string;
  mediaUrl?: string;
  fileName?: string;
  fileSize?: number;
  replyTo?: MessageReply;
  currentUnreadForRecipient: number;
}): Promise<void> {
  if (!checkRateLimit(`msg_${params.sender.uid}`, 30, 60000)) {
    throw new Error('You are sending messages too quickly. Please wait a moment.');
  }

  const cleanText = params.text ? sanitizeText(params.text, VALIDATION_LIMITS.MESSAGE_TEXT_MAX) : '';
  if (params.type === 'text' && !cleanText) {
    throw new Error('Message cannot be empty.');
  }

  const msgPayload: Record<string, unknown> = {
    senderId: params.sender.uid,
    participantIds: params.participantIds,
    type: params.type,
    text: cleanText,
    readBy: [params.sender.uid],
    deletedForAll: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.mediaUrl) msgPayload.mediaUrl = params.mediaUrl.slice(0, 2000);
  if (params.fileName) msgPayload.fileName = sanitizeText(params.fileName, 255);
  if (typeof params.fileSize === 'number') msgPayload.fileSize = params.fileSize;
  if (params.replyTo) msgPayload.replyTo = params.replyTo;

  const summaryText =
    params.type === 'text'
      ? cleanText.slice(0, 120)
      : params.type === 'image'
        ? 'Sent a photo'
        : params.type === 'video'
          ? 'Sent a video'
          : params.type === 'audio'
            ? 'Sent a voice message'
            : `Sent a file: ${params.fileName ?? 'Attachment'}`;

  try {
    await addDoc(collection(db, 'conversations', params.conversationId, 'messages'), msgPayload);
    await updateDoc(doc(db, 'conversations', params.conversationId), {
      lastMessageText: summaryText,
      lastMessageType: params.type,
      lastMessageAt: serverTimestamp(),
      lastSenderId: params.sender.uid,
      [`typing.${params.sender.uid}`]: false,
      [`unreadCounts.${params.recipientUid}`]: (params.currentUnreadForRecipient || 0) + 1,
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      userId: params.recipientUid,
      actorUid: params.sender.uid,
      actorName: params.sender.fullName,
      type: 'message',
      title: `New message from ${params.sender.fullName}`,
      body: summaryText,
      relatedId: params.conversationId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${params.conversationId}/messages`);
  }
}

export async function markConversationMessagesRead(
  conversationId: string,
  currentUid: string,
  messages: ChatMessage[]
): Promise<void> {
  const unread = messages.filter((m) => m.senderId !== currentUid && !m.readBy.includes(currentUid));
  try {
    if (unread.length > 0) {
      const batch = writeBatch(db);
      for (const msg of unread.slice(0, 25)) {
        batch.update(doc(db, 'conversations', conversationId, 'messages', msg.id), {
          readBy: arrayUnion(currentUid),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    await updateDoc(doc(db, 'conversations', conversationId), {
      [`unreadCounts.${currentUid}`]: 0,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking read receipt sync
  }
}

export async function setTypingIndicator(
  conversationId: string,
  uid: string,
  isTyping: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      [`typing.${uid}`]: isTyping,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient typing indicator error
  }
}

export async function deleteMessageForEveryone(
  conversationId: string,
  messageId: string
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      deletedForAll: true,
      text: 'This message was deleted',
      mediaUrl: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function uploadMediaFile(
  uid: string,
  file: File | Blob,
  fileName: string,
  folder: 'avatars' | 'chat_media'
): Promise<string> {
  if (file.size > VALIDATION_LIMITS.MAX_FILE_SIZE_BYTES) {
    throw new Error('File size exceeds the 25 MB limit.');
  }
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const storageRef = ref(storage, `${folder}/${uid}/${Date.now()}_${safeName}`);
  try {
    const snap = await uploadBytes(storageRef, file);
    return await getDownloadURL(snap.ref);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('storage/unauthorized') || msg.includes('retry-limit')) {
      throw new Error(
        'Firebase Storage upload failed. Ensure Firebase Storage and Storage rules are enabled in your Firebase Console.'
      );
    }
    throw new Error(`Upload failed: ${msg}`);
  }
}

export async function sendFriendRequest(
  fromUser: UserProfile,
  toUser: UserProfile
): Promise<void> {
  const pairIds = [fromUser.uid, toUser.uid].sort();
  const reqId = `${fromUser.uid}_to_${toUser.uid}`;
  try {
    await setDoc(doc(db, 'friend_requests', reqId), {
      fromUid: fromUser.uid,
      toUid: toUser.uid,
      participantIds: pairIds,
      fromName: fromUser.fullName,
      fromUsername: fromUser.username,
      fromPhoto: fromUser.photoURL ?? '',
      toName: toUser.fullName,
      toUsername: toUser.username,
      toPhoto: toUser.photoURL ?? '',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      userId: toUser.uid,
      actorUid: fromUser.uid,
      actorName: fromUser.fullName,
      type: 'friend_request',
      title: 'New friend request',
      body: `${fromUser.fullName} (@${fromUser.username}) wants to connect with you.`,
      relatedId: reqId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friend_requests/${reqId}`);
  }
}

export async function respondToFriendRequest(
  req: FriendRequest,
  status: 'accepted' | 'rejected',
  responder: UserProfile
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'friend_requests', req.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'accepted') {
      const connId = getConversationId(req.fromUid, req.toUid);
      batch.set(doc(db, 'connections', connId), {
        userIds: [req.fromUid, req.toUid].sort(),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();

    if (status === 'accepted') {
      await createNotification({
        userId: req.fromUid,
        actorUid: responder.uid,
        actorName: responder.fullName,
        type: 'request_accepted',
        title: 'Friend request accepted',
        body: `${responder.fullName} accepted your friend request.`,
        relatedId: responder.uid,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friend_requests/${req.id}`);
  }
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friend_requests', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friend_requests/${requestId}`);
  }
}

export async function removeConnection(uidA: string, uidB: string): Promise<void> {
  const connId = getConversationId(uidA, uidB);
  try {
    await deleteDoc(doc(db, 'connections', connId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `connections/${connId}`);
  }
}

export async function toggleFollow(
  followerId: string,
  followingId: string,
  isFollowing: boolean
): Promise<void> {
  const followId = `${followerId}_follows_${followingId}`;
  try {
    if (isFollowing) {
      await deleteDoc(doc(db, 'follows', followId));
    } else {
      await setDoc(doc(db, 'follows', followId), {
        followerId,
        followingId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function blockUser(blockerId: string, target: UserProfile): Promise<void> {
  const blockId = `${blockerId}_blocks_${target.uid}`;
  try {
    await setDoc(doc(db, 'blocked_users', blockId), {
      blockerId,
      blockedId: target.uid,
      blockedName: target.fullName,
      blockedUsername: target.username,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `blocked_users/${blockId}`);
  }
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  const blockId = `${blockerId}_blocks_${blockedId}`;
  try {
    await deleteDoc(doc(db, 'blocked_users', blockId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blocked_users/${blockId}`);
  }
}

export async function submitAbuseReport(params: {
  reporterId: string;
  target: UserProfile;
  reason: ReportReason;
  details: string;
  conversationId?: string;
}): Promise<void> {
  const cleanDetails = sanitizeText(params.details, VALIDATION_LIMITS.REPORT_DETAILS_MAX);
  if (cleanDetails.length < VALIDATION_LIMITS.REPORT_DETAILS_MIN) {
    throw new Error('Please provide at least 5 characters describing the issue.');
  }
  try {
    await addDoc(collection(db, 'reports'), {
      reporterId: params.reporterId,
      reportedUid: params.target.uid,
      reportedName: params.target.fullName,
      reason: params.reason,
      details: cleanDetails,
      conversationId: params.conversationId ?? '',
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'reports');
  }
}

export async function updateUserByAdmin(
  targetUid: string,
  updates: Partial<Pick<UserProfile, 'isVerified' | 'accountStatus'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function resolveAbuseReport(
  reportId: string,
  adminUid: string,
  status: AbuseReport['status'],
  adminNotes: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      reviewedBy: adminUid,
      adminNotes: sanitizeText(adminNotes, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function saveAdminSettings(
  settingId: 'announcements' | 'rtc',
  payload: Partial<AdminSetting>,
  adminUid: string
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'admin_settings', settingId),
      {
        ...payload,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admin_settings/${settingId}`);
  }
}
