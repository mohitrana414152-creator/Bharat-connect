import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  Phone,
  PhoneOff,
  RefreshCw,
  Send,
  Signal,
  Sparkles,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ActiveCallState,
  InCallLiveEvent,
  VideoQualityPreset,
} from '../hooks/useWebRTCCall';
import { formatDuration } from '../lib/validation';
import type { CallSession } from '../types';
import { Avatar } from './Avatar';

interface CallOverlayProps {
  incomingCall: CallSession | null;
  activeCall: ActiveCallState | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  inCallEvents?: InCallLiveEvent[];
  onAccept: () => void;
  onReject: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleSpeaker: () => void;
  onToggleScreenShare?: () => void;
  onToggleAudioOnlyMode?: () => void;
  onSwitchCamera: () => void;
  onChangeVideoQuality?: (preset: VideoQualityPreset) => void;
  onSendReaction?: (emoji?: string, text?: string) => void;
}

const REACTION_EMOJIS = ['👍', '❤️', '😂', '👏', '🙏'];
const ICEBREAKERS = [
  'Aapke city ki sabse special jagah kaunsi hai?',
  'Aaj ka din kaisa raha?',
  'Favourite song ya movie kaunsi hai?',
  'Chai ya Coffee — kya pasand hai?',
];

export const CallOverlay: React.FC<CallOverlayProps> = ({
  incomingCall,
  activeCall,
  localStream,
  remoteStream,
  inCallEvents = [],
  onAccept,
  onReject,
  onEnd,
  onToggleMute,
  onToggleCamera,
  onToggleSpeaker,
  onToggleScreenShare,
  onToggleAudioOnlyMode,
  onSwitchCamera,
  onChangeVideoQuality,
  onSendReaction,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [swappedView, setSwappedView] = useState(false);
  const [quickNote, setQuickNote] = useState('');
  const [showEffectsTray, setShowEffectsTray] = useState(false);
  const [audioEnergy, setAudioEnergy] = useState(0);

  const supportsScreenShare =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);

  useEffect(() => {
    if (!activeCall || activeCall.session.callType !== 'video' || activeCall.isAudioOnlyMode) {
      return;
    }
    const mainEl = swappedView ? localVideoRef.current : remoteVideoRef.current;
    const pipEl = swappedView ? remoteVideoRef.current : localVideoRef.current;
    if (mainEl) {
      mainEl.srcObject = swappedView ? localStream : remoteStream;
      void mainEl.play().catch(() => {});
    }
    if (pipEl) {
      pipEl.srcObject = swappedView ? remoteStream : localStream;
      void pipEl.play().catch(() => {});
    }
  }, [localStream, remoteStream, swappedView, activeCall]);

  useEffect(() => {
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      void remoteAudioRef.current.play().catch(() => {});
    }
  }, [remoteStream, activeCall?.isSpeakerOn, activeCall?.isAudioOnlyMode]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Real microphone/remote stream voice energy meter for smooth waveform reaction
  useEffect(() => {
    if (!activeCall) {
      setAudioEnergy(0);
      return;
    }
    const stream =
      (remoteStream && remoteStream.getAudioTracks().length > 0 ? remoteStream : null) ||
      (localStream && localStream.getAudioTracks().length > 0 ? localStream : null);
    if (!stream) return;

    let rafId = 0;
    let ctx: AudioContext | null = null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(buffer);
        const avg = buffer.reduce((sum, v) => sum + v, 0) / buffer.length;
        setAudioEnergy(Math.min(1, avg / 90));
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    } catch {
      // Ignore AudioContext restriction
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ctx) void ctx.close().catch(() => {});
    };
  }, [activeCall, localStream, remoteStream]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen not supported
    }
  };

  if (incomingCall && !activeCall) {
    return (
      <div className="fixed inset-0 h-[100dvh] w-screen z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-8 text-center text-white shadow-2xl"
        >
          <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
            <motion.span
              aria-hidden="true"
              animate={{ scale: [1, 1.4], opacity: [0.6, 0] }}
              transition={{ duration: 1.7, repeat: Infinity, ease: 'easeOut' }}
              className="absolute inset-0 rounded-full border-2 border-orange-500"
            />
            <motion.span
              aria-hidden="true"
              animate={{ scale: [1, 1.25], opacity: [0.45, 0] }}
              transition={{ duration: 1.7, delay: 0.45, repeat: Infinity, ease: 'easeOut' }}
              className="absolute inset-2 rounded-full border-2 border-emerald-400"
            />
            <Avatar name={incomingCall.callerName} photoURL={incomingCall.callerPhoto} size="xl" />
          </div>
          <p className="mt-5 text-xs font-medium tracking-wide text-orange-400">
            {incomingCall.callType === 'video' ? 'Aapko HD Video Call aa rahi hai' : 'Aapko Voice Call aa rahi hai'}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">
            {incomingCall.callerName}
          </h2>
          <p className="mt-1 text-sm text-slate-400">BharatConnect Private Call</p>

          <div className="mt-8 flex items-center justify-center gap-6">
            <motion.button
              whileTap={{ scale: 0.93 }}
              onClick={onReject}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-700 transition-colors shadow-lg"
              aria-label="Decline call"
            >
              <PhoneOff className="h-7 w-7" />
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.93 }}
              animate={{ scale: [1, 1.06, 1] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
              onClick={onAccept}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-lg"
              aria-label="Accept call"
            >
              {incomingCall.callType === 'video' ? (
                <Video className="h-7 w-7" />
              ) : (
                <Phone className="h-7 w-7" />
              )}
            </motion.button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (!activeCall) return null;

  const peerName =
    activeCall.role === 'caller'
      ? activeCall.session.calleeName
      : activeCall.session.callerName;
  const peerPhoto =
    activeCall.role === 'caller'
      ? activeCall.session.calleePhoto
      : activeCall.session.callerPhoto;
  const isVideo = activeCall.session.callType === 'video' && !activeCall.isAudioOnlyMode;

  const statusText = activeCall.isReconnecting
    ? 'Reconnecting signal...'
    : activeCall.connectionState === 'connected' || activeCall.durationSeconds > 0
      ? formatDuration(activeCall.durationSeconds)
      : activeCall.role === 'caller'
        ? 'Ringing...'
        : 'Connecting...';

  const signalLabel =
    activeCall.signalQuality === 'excellent'
      ? 'HD Signal'
      : activeCall.signalQuality === 'good'
        ? 'Good Signal'
        : 'Low Signal';

  const handleSendNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickNote.trim();
    if (!cleaned || !onSendReaction) return;
    onSendReaction(undefined, cleaned);
    setQuickNote('');
  };

  // Prevent dual-audio echo when video element already outputs audio
  const muteHiddenRemoteAudio = !activeCall.isSpeakerOn || (isVideo && !swappedView);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 h-[100dvh] w-screen z-50 flex flex-col bg-slate-950 text-white select-none overflow-hidden"
    >
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        muted={muteHiddenRemoteAudio}
        className="hidden"
      />

      {/* Top Header Bar */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar name={peerName} photoURL={peerPhoto} size="sm" />
          <div className="min-w-0">
            <p className="font-display text-base font-semibold truncate">{peerName}</p>
            <div className="flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
              <span>{isVideo ? 'HD Video' : 'Voice'}</span>
              <span>·</span>
              <span className={activeCall.isReconnecting ? 'text-amber-400 font-semibold' : ''}>
                {statusText}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Signal className="h-3 w-3" />
                <span>{signalLabel}</span>
                {activeCall.rttMs !== null && <span>({activeCall.rttMs}ms)</span>}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isVideo && onChangeVideoQuality && (
            <div className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-white/10 p-1">
              {(['hd', 'balanced', 'saver'] as VideoQualityPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChangeVideoQuality(preset)}
                  className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                    activeCall.videoQuality === preset
                      ? 'bg-[#6C4DFF] text-white'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {preset === 'hd' ? 'HD 720p' : preset === 'balanced' ? '480p' : 'Saver'}
                </button>
              ))}
            </div>
          )}

          {activeCall.session.callType === 'video' && onToggleAudioOnlyMode && (
            <button
              type="button"
              onClick={onToggleAudioOnlyMode}
              className={`min-h-[40px] px-2.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                activeCall.isAudioOnlyMode
                  ? 'bg-amber-500/90 text-slate-950'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
              title="Switch to Voice-Only Saver mode on slow network"
            >
              <Headphones className="h-4 w-4" />
              <span className="hidden sm:inline">
                {activeCall.isAudioOnlyMode ? 'Voice Saver' : 'Voice Only'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
            aria-label="Toggle fullscreen"
            title="Full Screen"
          >
            {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Main Media Area */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        {activeCall.isReconnecting && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 rounded-xl bg-amber-500/90 text-slate-950 px-3.5 py-1.5 text-xs font-semibold shadow-lg">
            Network weak hai — auto-reconnect ho raha hai...
          </div>
        )}

        {isVideo ? (
          <>
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted={swappedView || !activeCall.isSpeakerOn}
              className="h-full w-full object-cover"
            />
            {((!swappedView && (!remoteStream || remoteStream.getVideoTracks().length === 0)) ||
              (swappedView && activeCall.isCameraOff)) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900">
                <Avatar name={peerName} photoURL={peerPhoto} size="xl" />
                <p className="mt-4 text-sm text-slate-300">
                  {swappedView ? 'Camera paused' : 'Waiting for caller video stream...'}
                </p>
              </div>
            )}

            {/* Tap PiP to swap Local & Remote screen */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setSwappedView((prev) => !prev)}
              title="Tap to swap camera view"
              aria-label="Swap video view"
              className="absolute bottom-4 right-4 h-40 w-28 sm:h-48 sm:w-36 overflow-hidden rounded-2xl border border-white/25 bg-slate-900 shadow-2xl"
            >
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted={!swappedView || !activeCall.isSpeakerOn}
                className={`h-full w-full object-cover ${
                  !swappedView && activeCall.isCameraOff ? 'hidden' : ''
                }`}
              />
              {!swappedView && activeCall.isCameraOff && (
                <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                  Camera Off
                </div>
              )}
            </motion.button>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center px-6 text-center">
            <div className="relative flex items-center justify-center">
              <motion.span
                aria-hidden="true"
                animate={{
                  scale: [1, 1.35 + audioEnergy * 0.35],
                  opacity: [0.48 + audioEnergy * 0.3, 0],
                }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                className="absolute h-28 w-28 rounded-full border-2 border-[#6C4DFF]"
              />
              <div className="rounded-full p-2 ring-4 ring-[#3287FF]/35">
                <Avatar name={peerName} photoURL={peerPhoto} size="xl" />
              </div>
            </div>
            <h2 className="mt-6 font-display text-2xl font-bold">{peerName}</h2>
            <p className="mt-2 font-mono text-lg text-[#3287FF] tabular-nums">{statusText}</p>
            <div className="mt-4 flex items-center justify-center gap-1.5 h-7" aria-hidden="true">
              {[0.4, 0.9, 0.6, 1, 0.5, 0.85, 0.45].map((scale, idx) => (
                <motion.span
                  key={idx}
                  animate={{
                    scaleY: [
                      0.3,
                      Math.min(1.2, scale * (0.65 + audioEnergy * 0.7)),
                      0.3,
                    ],
                  }}
                  transition={{
                    duration: 0.75,
                    repeat: Infinity,
                    delay: idx * 0.08,
                    ease: 'easeInOut',
                  }}
                  className="w-1.5 h-6 rounded-full bg-gradient-to-t from-[#6C4DFF] to-[#3287FF] origin-center"
                />
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-400">
              {activeCall.isAudioOnlyMode
                ? 'Audio Saver Mode Active · Clear Voice'
                : `HD Echo & Noise Cancelling Active · ${activeCall.connectionState}`}
            </p>
          </div>
        )}

        {/* Floating Live Reactions & In-Call Quick Messages Overlay */}
        <div className="pointer-events-none absolute left-4 right-4 bottom-4 flex flex-col items-start gap-2">
          <AnimatePresence>
            {inCallEvents.map((ev) => (
              <motion.div
                key={ev.id}
                initial={{ opacity: 0, y: 18, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -24, scale: 0.95 }}
                transition={{ duration: 0.2 }}
                className="inline-flex items-center gap-2 rounded-2xl bg-black/70 backdrop-blur-md border border-white/15 px-3.5 py-2 text-sm text-white shadow-lg"
              >
                {ev.emoji && <span className="text-xl leading-none">{ev.emoji}</span>}
                <span className="text-xs font-semibold text-[#F45B9A]">
                  {ev.isMine ? 'You' : ev.senderName}:
                </span>
                {ev.text && <span className="text-xs text-white">{ev.text}</span>}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {/* Expandable Reactions, Conversation Icebreakers & Quick Note Bar */}
      <AnimatePresence>
        {showEffectsTray && onSendReaction && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="relative z-10 mx-auto mb-2 w-full max-w-md px-4"
          >
            <div className="rounded-2xl border border-white/15 bg-slate-900/95 backdrop-blur-md p-3 space-y-2.5 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {REACTION_EMOJIS.map((emoji) => (
                    <motion.button
                      key={emoji}
                      type="button"
                      whileTap={{ scale: 0.85 }}
                      onClick={() => onSendReaction(emoji)}
                      className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 text-lg flex items-center justify-center transition-colors"
                      aria-label={`Send ${emoji} reaction`}
                    >
                      {emoji}
                    </motion.button>
                  ))}
                </div>
                {isVideo && onChangeVideoQuality && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoQuality(
                        activeCall.videoQuality === 'hd'
                          ? 'balanced'
                          : activeCall.videoQuality === 'balanced'
                            ? 'saver'
                            : 'hd'
                      )
                    }
                    className="sm:hidden min-h-[36px] rounded-xl bg-white/15 px-2.5 text-[11px] font-semibold text-white"
                  >
                    {activeCall.videoQuality.toUpperCase()}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {ICEBREAKERS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendReaction('💬', prompt)}
                    className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-[11px] text-slate-100 text-left transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSendNote} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={120}
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder="Send instant message during call..."
                  className="flex-1 min-h-[38px] rounded-xl border border-white/15 bg-white/10 px-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#3287FF]"
                />
                <button
                  type="submit"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] text-white hover:opacity-95"
                  aria-label="Send live call note"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Call Controls Bar */}
      <div className="relative z-10 pb-safe bg-gradient-to-t from-black/90 to-transparent px-4 py-5">
        <div className="mx-auto flex max-w-lg flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
          <button
            onClick={onToggleMute}
            className={`flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full transition-colors ${
              activeCall.isMuted
                ? 'bg-red-600/90 text-white'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
            aria-label={activeCall.isMuted ? 'Unmute microphone' : 'Mute microphone'}
            title={activeCall.isMuted ? 'Unmute' : 'Mute'}
          >
            {activeCall.isMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
          </button>

          <button
            onClick={onToggleSpeaker}
            className={`flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full transition-colors ${
              !activeCall.isSpeakerOn
                ? 'bg-amber-600/90 text-white'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
            aria-label={activeCall.isSpeakerOn ? 'Mute speaker' : 'Enable speaker'}
            title={activeCall.isSpeakerOn ? 'Speaker On' : 'Speaker Muted'}
          >
            {activeCall.isSpeakerOn ? (
              <Volume2 className="h-6 w-6" />
            ) : (
              <VolumeX className="h-6 w-6" />
            )}
          </button>

          {onSendReaction && (
            <button
              type="button"
              onClick={() => setShowEffectsTray((prev) => !prev)}
              className={`flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full transition-colors ${
                showEffectsTray
                  ? 'bg-[#6C4DFF] text-white'
                  : 'bg-white/15 text-white hover:bg-white/25'
              }`}
              aria-label="Icebreakers and reactions"
              title="Icebreakers & Reactions"
            >
              <Sparkles className="h-5 w-5" />
            </button>
          )}

          {isVideo && (
            <>
              <button
                onClick={onToggleCamera}
                className={`flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full transition-colors ${
                  activeCall.isCameraOff
                    ? 'bg-red-600/90 text-white'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
                aria-label={activeCall.isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                title={activeCall.isCameraOff ? 'Camera On' : 'Camera Off'}
              >
                {activeCall.isCameraOff ? (
                  <VideoOff className="h-6 w-6" />
                ) : (
                  <Video className="h-6 w-6" />
                )}
              </button>

              <button
                onClick={onSwitchCamera}
                className="flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
                aria-label="Switch camera"
                title="Switch Front/Rear Camera"
              >
                <RefreshCw className="h-5 w-5" />
              </button>

              {supportsScreenShare && onToggleScreenShare && (
                <button
                  type="button"
                  onClick={onToggleScreenShare}
                  className={`flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full transition-colors ${
                    activeCall.isScreenSharing
                      ? 'bg-[#3287FF] text-white'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                  aria-label="Share screen"
                  title={activeCall.isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
                >
                  {activeCall.isScreenSharing ? (
                    <MonitorOff className="h-5 w-5" />
                  ) : (
                    <MonitorUp className="h-5 w-5" />
                  )}
                </button>
              )}
            </>
          )}

          <button
            onClick={onEnd}
            className="flex h-14 w-16 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-700 transition-colors shadow-lg"
            aria-label="End call"
            title="End Call"
          >
            <PhoneOff className="h-6 w-6" />
          </button>
        </div>
      </div>
    </div>
  );
};
