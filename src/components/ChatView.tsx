import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  FileText,
  Flag,
  Languages,
  MessageSquarePlus,
  Mic,
  Paperclip,
  Phone,
  Reply,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { formatTimeAgo, isValidSafeUrl } from '../lib/validation';
import {
  callAiAssistant,
  deleteDirectMessage,
  fetchMessages,
  lookupUserByNumberOrHandle,
  markDirectMessagesRead,
  sendDirectMessage,
  setDirectTyping,
  uploadDirectMedia,
} from '../services/connectService';
import type {
  CallType,
  ChatMessage,
  Conversation,
  MessageReply,
  MessageType,
  UserProfile,
} from '../types';
import { Avatar } from './Avatar';

const QUICK_EMOJIS = ['🙏', '😊', '👍', '❤️', '🔥', '🎉', '😂', '👏', '🇮🇳', '✨', '🤝', '🙌'];

interface ChatViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  conversations: Conversation[];
  selectedConversationId: string | null;
  blockedIds: Set<string>;
  liveMessageTick: { conversationId: string; message: ChatMessage } | null;
  liveTypingEvent: { conversationId: string; uid: string; isTyping: boolean } | null;
  liveReadEvent: { conversationId: string; readerUid: string } | null;
  liveDeleteEvent: { conversationId: string; messageId: string } | null;
  onSelectConversation: (convId: string | null) => void;
  onOpenChat: (user: UserProfile) => void;
  onStartCall: (user: UserProfile, type: CallType) => void;
  onBlockUser: (user: UserProfile) => void;
  onReportUser: (user: UserProfile, conversationId?: string) => void;
  onInspectProfile: (user: UserProfile) => void;
  onConversationUpdated: (conv: Conversation) => void;
}

export const ChatView: React.FC<ChatViewProps> = ({
  currentUser,
  users,
  conversations,
  selectedConversationId,
  blockedIds,
  liveMessageTick,
  liveTypingEvent,
  liveReadEvent,
  liveDeleteEvent,
  onSelectConversation,
  onOpenChat,
  onStartCall,
  onBlockUser,
  onReportUser,
  onInspectProfile,
  onConversationUpdated,
}) => {
  const [threadSearch, setThreadSearch] = useState('');
  const [dialChatInput, setDialChatInput] = useState('');
  const [dialChatError, setDialChatError] = useState<string | null>(null);
  const [messageSearch, setMessageSearch] = useState('');
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageReply | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [peerTypingOverride, setPeerTypingOverride] = useState<Record<string, boolean>>({});
  const [translatedByMsgId, setTranslatedByMsgId] = useState<Record<string, string>>({});
  const [translatingMsgId, setTranslatingMsgId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId]
  );

  const activePeerId = useMemo(
    () => activeConversation?.participantIds.find((id) => id !== currentUser.uid) ?? '',
    [activeConversation, currentUser.uid]
  );

  const activePeer: UserProfile | null = useMemo(() => {
    if (!activePeerId) return null;
    const found = userMap.get(activePeerId);
    if (found) return found;
    const meta = activeConversation?.participantMeta?.[activePeerId];
    if (!meta) return null;
    return {
      uid: activePeerId,
      fullName: meta.fullName,
      username: meta.username,
      usernameLower: meta.username.toLowerCase(),
      photoURL: meta.photoURL,
      ageVerified18Plus: true,
      country: 'India',
      state: 'India',
      district: '',
      city: '',
      language: 'Hindi',
      isOnline: false,
      isVerified: false,
      accountStatus: 'active',
    };
  }, [activePeerId, activeConversation, userMap]);

  const isPeerBlocked = activePeerId ? blockedIds.has(activePeerId) : false;

  const filteredConversations = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    return conversations.filter((conv) => {
      const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
      if (blockedIds.has(peerId)) return false;
      if (!q) return true;
      const peer = userMap.get(peerId);
      const name = (peer?.fullName || conv.participantMeta?.[peerId]?.fullName || '').toLowerCase();
      const handle = (peer?.username || conv.participantMeta?.[peerId]?.username || '').toLowerCase();
      return name.includes(q) || handle.includes(q);
    });
  }, [conversations, currentUser.uid, blockedIds, threadSearch, userMap]);

  // Initial load of messages when thread changes
  useEffect(() => {
    if (!selectedConversationId) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    setLoadingMsgs(true);
    setChatError(null);

    void fetchMessages(selectedConversationId, currentUser.uid)
      .then((list) => {
        if (cancelled) return;
        setMessages(list);
        void markDirectMessagesRead(selectedConversationId, currentUser.uid);
      })
      .catch((err) => {
        if (!cancelled) {
          setChatError(err instanceof Error ? err.message : 'Could not load messages.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMsgs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedConversationId, currentUser.uid]);

  // Apply real-time incoming message
  useEffect(() => {
    if (!liveMessageTick || liveMessageTick.conversationId !== selectedConversationId) return;
    setMessages((prev) => {
      if (prev.some((m) => m.id === liveMessageTick.message.id)) return prev;
      return [...prev, liveMessageTick.message];
    });
    if (liveMessageTick.message.senderId !== currentUser.uid) {
      void markDirectMessagesRead(selectedConversationId, currentUser.uid);
    }
  }, [liveMessageTick, selectedConversationId, currentUser.uid]);

  // Apply real-time typing status
  useEffect(() => {
    if (!liveTypingEvent) return;
    setPeerTypingOverride((prev) => ({
      ...prev,
      [`${liveTypingEvent.conversationId}_${liveTypingEvent.uid}`]: liveTypingEvent.isTyping,
    }));
  }, [liveTypingEvent]);

  // Apply real-time read receipts
  useEffect(() => {
    if (!liveReadEvent || liveReadEvent.conversationId !== selectedConversationId) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.readBy.includes(liveReadEvent.readerUid)
          ? m
          : { ...m, readBy: [...m.readBy, liveReadEvent.readerUid] }
      )
    );
  }, [liveReadEvent, selectedConversationId]);

  // Apply real-time message delete
  useEffect(() => {
    if (!liveDeleteEvent || liveDeleteEvent.conversationId !== selectedConversationId) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === liveDeleteEvent.messageId
          ? { ...m, deletedForAll: true, text: 'This message was deleted', mediaUrl: undefined }
          : m
      )
    );
  }, [liveDeleteEvent, selectedConversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedConversationId]);

  const handleStartChatByNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    setDialChatError(null);
    const trimmed = dialChatInput.trim();
    if (!trimmed) return;
    try {
      const target = await lookupUserByNumberOrHandle(trimmed);
      if (target.uid === currentUser.uid) {
        setDialChatError('Enter someone else’s 10-digit Connect Number.');
        return;
      }
      setDialChatInput('');
      onOpenChat(target);
    } catch (err) {
      setDialChatError(
        err instanceof Error ? err.message : 'No active user found for that number.'
      );
    }
  };

  const handleDraftChange = (value: string) => {
    setDraftText(value);
    if (!selectedConversationId) return;

    void setDirectTyping(selectedConversationId, currentUser.uid, value.trim().length > 0);
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      void setDirectTyping(selectedConversationId, currentUser.uid, false);
    }, 2500);
  };

  const handleSendText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeConversation || !activePeerId || isPeerBlocked) return;
    const text = draftText.trim();
    if (!text) return;

    setChatError(null);
    setDraftText('');
    setShowEmojiPicker(false);
    const currentReply = replyTo;
    setReplyTo(null);

    try {
      const { message, conversation } = await sendDirectMessage({
        conversationId: activeConversation.id,
        senderId: currentUser.uid,
        type: 'text',
        text,
        replyTo: currentReply ?? undefined,
      });
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      onConversationUpdated(conversation);
    } catch (err) {
      setDraftText(text);
      setChatError(err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeConversation || !activePeerId || isPeerBlocked) return;

    setChatError(null);
    setUploading(true);
    try {
      const url = await uploadDirectMedia(currentUser.uid, file, file.name);
      let msgType: MessageType = 'file';
      if (file.type.startsWith('image/')) msgType = 'image';
      else if (file.type.startsWith('video/')) msgType = 'video';
      else if (file.type.startsWith('audio/')) msgType = 'audio';

      const { message, conversation } = await sendDirectMessage({
        conversationId: activeConversation.id,
        senderId: currentUser.uid,
        type: msgType,
        mediaUrl: url,
        fileName: file.name,
        fileSize: file.size,
        replyTo: replyTo ?? undefined,
      });
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      onConversationUpdated(conversation);
      setReplyTo(null);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Attachment upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const toggleVoiceRecording = async () => {
    if (!activeConversation || !activePeerId || isPeerBlocked) return;

    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    setChatError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (blob.size < 500) return;

        setUploading(true);
        try {
          const url = await uploadDirectMedia(
            currentUser.uid,
            blob,
            `voice_${Date.now()}.webm`
          );
          const { message, conversation } = await sendDirectMessage({
            conversationId: activeConversation.id,
            senderId: currentUser.uid,
            type: 'audio',
            mediaUrl: url,
            fileName: 'Voice message',
            fileSize: blob.size,
          });
          setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
          onConversationUpdated(conversation);
        } catch (err) {
          setChatError(err instanceof Error ? err.message : 'Voice message upload failed.');
        } finally {
          setUploading(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setChatError('Microphone permission is required to record voice messages.');
    }
  };

  const visibleMessages = useMemo(() => {
    const q = messageSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        (m.text && m.text.toLowerCase().includes(q)) ||
        (m.fileName && m.fileName.toLowerCase().includes(q))
    );
  }, [messages, messageSearch]);

  const peerIsTyping = Boolean(
    activeConversation &&
      activePeerId &&
      (peerTypingOverride[`${activeConversation.id}_${activePeerId}`] ??
        activeConversation.typing?.[activePeerId])
  );

  return (
    <div className="mx-auto max-w-6xl h-[calc(100vh-140px)] md:h-[calc(100vh-110px)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex">
      {/* Left Pane: Conversations List + Chat by Number */}
      <aside
        className={`w-full md:w-80 lg:w-96 border-r border-slate-200 dark:border-slate-800 flex flex-col ${
          selectedConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Messages
          </h1>

          {/* Start Chat by Connect Number */}
          <form onSubmit={handleStartChatByNumber} className="flex items-center gap-2">
            <input
              type="text"
              inputMode="tel"
              value={dialChatInput}
              onChange={(e) => {
                setDialChatError(null);
                setDialChatInput(e.target.value.slice(0, 24));
              }}
              placeholder="Enter Connect Number to chat..."
              className="flex-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-xs text-slate-900 dark:text-white tabular-nums"
            />
            <button
              type="submit"
              aria-label="Start chat by number"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#6C4DFF] text-white hover:bg-[#5938EE]"
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
          </form>
          {dialChatError && (
            <p className="text-xs text-red-600 dark:text-red-400">{dialChatError}</p>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={threadSearch}
              onChange={(e) => setThreadSearch(e.target.value)}
              placeholder="Search chats..."
              className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {filteredConversations.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              No active chats yet. Enter a 10-digit Connect Number above or pick an online user from
              Home.
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
              const peer = userMap.get(peerId);
              const meta = conv.participantMeta?.[peerId];
              const name = peer?.fullName || meta?.fullName || 'BharatConnect Member';
              const photo = peer?.photoURL || meta?.photoURL;
              const unread = conv.unreadCounts?.[currentUser.uid] || 0;
              const isSelected = conv.id === selectedConversationId;
              const isTypingHere =
                peerTypingOverride[`${conv.id}_${peerId}`] ?? conv.typing?.[peerId];

              return (
                <button
                  key={conv.id}
                  onClick={() => onSelectConversation(conv.id)}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={name}
                      photoURL={photo}
                      size="sm"
                      isOnline={Boolean(peer?.isOnline)}
                      showOnline
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {isTypingHere ? 'Typing...' : conv.lastMessageText || 'Say namaste'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {conv.lastMessageAt ? formatTimeAgo(conv.lastMessageAt.toDate()) : ''}
                    </span>
                    {unread > 0 && (
                      <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#F45B9A] px-1.5 text-[11px] font-mono font-semibold text-white tabular-nums">
                        {unread}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Pane: Active Chat Thread */}
      <section
        className={`flex-1 flex flex-col min-w-0 ${
          selectedConversationId ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!activeConversation || !activePeer ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <img
              src="/src/assets/images/video_call_showcase_1795959721901.jpg"
              alt="Connect with people across India"
              className="h-44 w-64 rounded-2xl object-cover border border-slate-200 dark:border-slate-800 mb-5"
            />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Select a conversation or dial a Connect Number
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-sm">
              Choose a chat on the left or enter any 10-digit Connect Number to start real-time
              messaging, voice notes, and HD video calls.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => onSelectConversation(null)}
                  className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  onClick={() => onInspectProfile(activePeer)}
                  className="flex items-center gap-3 min-w-0 text-left"
                >
                  <Avatar
                    name={activePeer.fullName}
                    photoURL={activePeer.photoURL}
                    size="sm"
                    isOnline={activePeer.isOnline}
                    showOnline
                    isVerified={activePeer.isVerified}
                  />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {activePeer.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                      {peerIsTyping
                        ? 'Typing...'
                        : activePeer.connectNumber
                          ? `${activePeer.connectNumber} · ${activePeer.isOnline ? 'Online' : 'Offline'}`
                          : `@${activePeer.username}`}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => setShowMessageSearch((v) => !v)}
                  aria-label="Search messages"
                  title="Search in conversation"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Search className="h-4 w-4" />
                </button>
                {!isPeerBlocked && (
                  <>
                    <button
                      onClick={() => onStartCall(activePeer, 'audio')}
                      aria-label="Voice call"
                      title="Voice call"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Phone className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => onStartCall(activePeer, 'video')}
                      aria-label="Video call"
                      title="Video call"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-indigo-700 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                    >
                      <Video className="h-4 w-4" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => onBlockUser(activePeer)}
                  aria-label="Block user"
                  title="Block user"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Ban className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onReportUser(activePeer, activeConversation.id)}
                  aria-label="Report user"
                  title="Report user"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Flag className="h-4 w-4" />
                </button>
              </div>
            </header>

            {showMessageSearch && (
              <div className="border-b border-slate-200 dark:border-slate-800 px-4 py-2 bg-slate-50 dark:bg-slate-950 flex items-center gap-2">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={messageSearch}
                  onChange={(e) => setMessageSearch(e.target.value)}
                  placeholder="Search messages in this chat..."
                  className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
                />
                {messageSearch && (
                  <button
                    onClick={() => setMessageSearch('')}
                    className="text-xs text-slate-500 hover:text-slate-700"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/60 dark:bg-slate-950/40">
              {loadingMsgs ? (
                <p className="text-center text-sm text-slate-500 py-8">Loading messages...</p>
              ) : visibleMessages.length === 0 ? (
                <p className="text-center text-sm text-slate-500 py-8">
                  {messageSearch ? 'No matching messages.' : 'No messages yet. Say namaste!'}
                </p>
              ) : (
                visibleMessages.map((msg) => {
                  const isMine = msg.senderId === currentUser.uid;
                  const isRead = msg.readBy.length > 1;
                  const safeMedia =
                    msg.mediaUrl && (msg.mediaUrl.startsWith('/api/media/') || isValidSafeUrl(msg.mediaUrl))
                      ? msg.mediaUrl
                      : undefined;

                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`relative max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm ${
                          isMine
                            ? 'bg-gradient-to-br from-[#6C4DFF] to-[#3287FF] text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {msg.replyTo && !msg.deletedForAll && (
                          <div
                            className={`mb-2 rounded-lg px-2.5 py-1.5 text-xs ${
                              isMine
                                ? 'bg-indigo-900/70 text-indigo-100'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <p className="font-semibold">{msg.replyTo.senderName}</p>
                            <p className="truncate">{msg.replyTo.text}</p>
                          </div>
                        )}

                        {msg.deletedForAll ? (
                          <p className="italic opacity-75">This message was deleted</p>
                        ) : (
                          <>
                            {msg.type === 'image' && safeMedia && (
                              <a href={safeMedia} target="_blank" rel="noreferrer">
                                <img
                                  src={safeMedia}
                                  alt={msg.fileName || 'Shared photo'}
                                  className="mb-1.5 max-h-64 rounded-xl object-cover"
                                />
                              </a>
                            )}

                            {msg.type === 'video' && safeMedia && (
                              <video
                                src={safeMedia}
                                controls
                                className="mb-1.5 max-h-64 rounded-xl w-full"
                              />
                            )}

                            {msg.type === 'audio' && safeMedia && (
                              <audio src={safeMedia} controls className="mb-1.5 max-w-full" />
                            )}

                            {msg.type === 'file' && safeMedia && (
                              <a
                                href={safeMedia}
                                target="_blank"
                                rel="noreferrer"
                                className="mb-1.5 inline-flex items-center gap-2 rounded-xl bg-black/10 dark:bg-white/10 px-3 py-2 text-xs font-medium underline"
                              >
                                <FileText className="h-4 w-4 shrink-0" />
                                <span className="truncate max-w-[200px]">
                                  {msg.fileName || 'Download file'}
                                </span>
                              </a>
                            )}

                            {msg.text && (
                              <p className="whitespace-pre-wrap break-words leading-relaxed">
                                {msg.text}
                              </p>
                            )}
                            {translatedByMsgId[msg.id] && (
                              <div className="mt-2 pt-2 border-t border-black/10 dark:border-white/15 text-xs opacity-90">
                                <p className="text-[10px] font-semibold">
                                  Translated with AI ({currentUser.language})
                                </p>
                                <p>{translatedByMsgId[msg.id]}</p>
                              </div>
                            )}
                          </>
                        )}

                        <div
                          className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] font-mono tabular-nums ${
                            isMine ? 'text-indigo-200' : 'text-slate-400'
                          }`}
                        >
                          <span>
                            {msg.createdAt
                              ? msg.createdAt
                                  .toDate()
                                  .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                              : 'Sent'}
                          </span>
                          {isMine &&
                            (isRead ? (
                              <CheckCheck className="h-3.5 w-3.5 text-cyan-200" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            ))}
                        </div>
                      </div>

                      {!msg.deletedForAll && (
                        <div className="mt-1 flex items-center gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity px-1">
                          <button
                            onClick={() =>
                              setReplyTo({
                                messageId: msg.id,
                                senderName: isMine ? 'You' : activePeer.fullName,
                                text: msg.text || msg.fileName || msg.type,
                              })
                            }
                            className="text-xs text-slate-500 hover:text-indigo-700 dark:hover:text-indigo-400 inline-flex items-center gap-1"
                          >
                            <Reply className="h-3 w-3" />
                            Reply
                          </button>
                          {msg.text && (
                            <button
                              type="button"
                              disabled={translatingMsgId === msg.id}
                              onClick={async () => {
                                setTranslatingMsgId(msg.id);
                                try {
                                  const res = await callAiAssistant({
                                    mode: 'translate',
                                    text: msg.text || '',
                                    targetLanguage: currentUser.language || 'Hindi',
                                  });
                                  if (res.translatedText) {
                                    setTranslatedByMsgId((prev) => ({
                                      ...prev,
                                      [msg.id]: res.translatedText!,
                                    }));
                                  }
                                } catch (err) {
                                  setChatError(
                                    err instanceof Error ? err.message : 'Unable to translate.'
                                  );
                                } finally {
                                  setTranslatingMsgId(null);
                                }
                              }}
                              className="text-xs text-slate-500 hover:text-[#6C4DFF] inline-flex items-center gap-1"
                            >
                              <Languages className="h-3 w-3" />
                              {translatingMsgId === msg.id ? 'Translating...' : 'Translate'}
                            </button>
                          )}
                          {isMine && (
                            <button
                              onClick={() =>
                                void deleteDirectMessage(activeConversation.id, msg.id, currentUser.uid)
                              }
                              className="text-xs text-slate-500 hover:text-red-600 inline-flex items-center gap-1"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <div className="border-t border-slate-200 dark:border-slate-800 p-3 bg-white dark:bg-slate-900">
              {chatError && (
                <div className="mb-2 flex items-center justify-between rounded-xl bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  <span>{chatError}</span>
                  <button onClick={() => setChatError(null)} aria-label="Dismiss error">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {replyTo && (
                <div className="mb-2 flex items-center justify-between rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-indigo-700 dark:text-indigo-400">
                      Replying to {replyTo.senderName}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 truncate">{replyTo.text}</p>
                  </div>
                  <button
                    onClick={() => setReplyTo(null)}
                    aria-label="Cancel reply"
                    className="p-1 text-slate-500"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {showEmojiPicker && (
                <div className="mb-2 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => handleDraftChange(draftText + em)}
                      className="h-9 w-9 rounded-lg text-lg hover:bg-slate-200 dark:hover:bg-slate-800"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {isPeerBlocked ? (
                <p className="py-2 text-center text-xs text-slate-500">
                  You blocked this user. Unblock them in Connections or Settings to send messages.
                </p>
              ) : (
                <form onSubmit={handleSendText} className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker((v) => !v)}
                    aria-label="Emoji picker"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Smile className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Attach photo, video, audio or file"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Paperclip className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    disabled={uploading}
                    onClick={toggleVoiceRecording}
                    aria-label={recording ? 'Stop voice recording' : 'Record voice message'}
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                      recording
                        ? 'bg-red-600 text-white'
                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
                  </button>

                  <input
                    type="text"
                    maxLength={2000}
                    value={draftText}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    placeholder={
                      uploading
                        ? 'Uploading attachment...'
                        : recording
                          ? 'Recording voice message... tap stop to send'
                          : 'Type a message...'
                    }
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
                  />

                  <button
                    type="submit"
                    disabled={!draftText.trim() || uploading}
                    aria-label="Send message"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] text-white hover:opacity-95 disabled:opacity-50 transition-opacity"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
