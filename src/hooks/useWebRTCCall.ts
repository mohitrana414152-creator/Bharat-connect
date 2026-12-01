import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createDirectCall,
  FREE_CALL_LIMIT,
  hydrateCall,
  sendIceCandidateSignal,
  updateDirectCall,
} from '../services/connectService';
import type { CallSession, CallType, UserProfile } from '../types';

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

export type VideoQualityPreset = 'hd' | 'balanced' | 'saver';

export interface InCallLiveEvent {
  id: string;
  senderName: string;
  emoji?: string;
  text?: string;
  isMine: boolean;
}

export interface ActiveCallState {
  session: CallSession;
  role: 'caller' | 'callee';
  connectionState: RTCPeerConnectionState | 'ringing' | 'connecting';
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  facingMode: 'user' | 'environment';
  videoQuality: VideoQualityPreset;
  signalQuality: 'excellent' | 'good' | 'fair';
  rttMs: number | null;
  durationSeconds: number;
}

const BITRATE_BY_QUALITY: Record<VideoQualityPreset, number> = {
  hd: 1_500_000,
  balanced: 650_000,
  saver: 250_000,
};

export function useWebRTCCall(
  currentUser: UserProfile | null,
  soundEnabled: boolean = true,
  callbacks?: {
    onUserUpdated?: (user: UserProfile) => void;
    onLimitReached?: () => void;
    onCallHistoryRefresh?: () => void;
  }
) {
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [inCallEvents, setInCallEvents] = useState<InCallLiveEvent[]>([]);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const activeCallIdRef = useRef<string | null>(null);
  const callStartedAtMsRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);
  const durationTimerRef = useRef<number | null>(null);
  const statsTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<number | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const answerAppliedRef = useRef(false);

  const stopRingtone = useCallback(() => {
    if (ringIntervalRef.current) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const startRingtone = useCallback(() => {
    if (!soundEnabled) return;
    stopRingtone();
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;

      const playBeep = () => {
        if (ctx.state === 'closed') return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, ctx.currentTime);
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.45);
      };

      playBeep();
      ringIntervalRef.current = window.setInterval(playBeep, 2400);
    } catch {
      // Ignore autoplay restriction
    }
  }, [soundEnabled, stopRingtone]);

  const cleanupMediaAndPeer = useCallback(() => {
    stopRingtone();
    if (ringTimeoutRef.current) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (durationTimerRef.current) {
      window.clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (statsTimerRef.current) {
      window.clearInterval(statsTimerRef.current);
      statsTimerRef.current = null;
    }
    if (dataChannelRef.current) {
      dataChannelRef.current.onmessage = null;
      dataChannelRef.current.close();
      dataChannelRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.ondatachannel = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setInCallEvents([]);
    activeCallIdRef.current = null;
    callStartedAtMsRef.current = null;
    pendingIceRef.current = [];
    answerAppliedRef.current = false;
    setActiveCall(null);
  }, [stopRingtone]);

  const attachDataChannel = useCallback((channel: RTCDataChannel) => {
    dataChannelRef.current = channel;
    channel.onmessage = (ev) => {
      try {
        const payload = JSON.parse(String(ev.data)) as {
          senderName?: string;
          emoji?: string;
          text?: string;
        };
        const item: InCallLiveEvent = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          senderName: payload.senderName || 'Caller',
          emoji: payload.emoji,
          text: payload.text,
          isMine: false,
        };
        setInCallEvents((prev) => [...prev.slice(-15), item]);
        window.setTimeout(() => {
          setInCallEvents((prev) => prev.filter((e) => e.id !== item.id));
        }, 4200);
      } catch {
        // Ignore malformed datachannel payload
      }
    };
  }, []);

  const startStatsPolling = useCallback((pc: RTCPeerConnection) => {
    if (statsTimerRef.current) return;
    statsTimerRef.current = window.setInterval(() => {
      if (pc.connectionState === 'closed') return;
      void pc
        .getStats()
        .then((stats) => {
          let rttSeconds: number | null = null;
          stats.forEach((report) => {
            if (
              report.type === 'candidate-pair' &&
              'state' in report &&
              report.state === 'succeeded' &&
              'currentRoundTripTime' in report &&
              typeof report.currentRoundTripTime === 'number'
            ) {
              rttSeconds = report.currentRoundTripTime;
            }
          });
          if (rttSeconds !== null) {
            const rttMs = Math.round(rttSeconds * 1000);
            const signalQuality: ActiveCallState['signalQuality'] =
              rttMs <= 120 ? 'excellent' : rttMs <= 280 ? 'good' : 'fair';
            setActiveCall((prev) =>
              prev ? { ...prev, rttMs, signalQuality } : null
            );
          }
        })
        .catch(() => {});
    }, 2000);
  }, []);

  const startDurationCounter = useCallback(() => {
    if (durationTimerRef.current) return;
    callStartedAtMsRef.current = Date.now();
    durationTimerRef.current = window.setInterval(() => {
      if (!callStartedAtMsRef.current) return;
      const elapsed = Math.floor((Date.now() - callStartedAtMsRef.current) / 1000);
      setActiveCall((prev) => (prev ? { ...prev, durationSeconds: elapsed } : null));
    }, 1000);
  }, []);

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription || pc.signalingState === 'closed') return;
    while (pendingIceRef.current.length > 0) {
      const c = pendingIceRef.current.shift();
      if (c) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        } catch {
          // Ignore invalid candidate
        }
      }
    }
  }, []);

  const handleIncomingCallSignal = useCallback(
    (rawCall: Record<string, unknown>) => {
      const call = hydrateCall(rawCall);
      if (!currentUser || call.calleeId !== currentUser.uid) return;
      if (call.id === activeCallIdRef.current) return;
      if (call.status === 'ringing') {
        setIncomingCall(call);
        startRingtone();
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification(`Incoming ${call.callType} call`, {
            body: `${call.callerName} is calling you on BharatConnect`,
            icon: '/pwa-192x192.png',
          });
        }
      }
    },
    [currentUser, startRingtone]
  );

  const handleCallUpdatedSignal = useCallback(
    (rawCall: Record<string, unknown>) => {
      const data = hydrateCall(rawCall);
      callbacks?.onCallHistoryRefresh?.();

      setIncomingCall((prev) => {
        if (prev && prev.id === data.id && data.status !== 'ringing') {
          stopRingtone();
          return null;
        }
        if (prev && prev.id === data.id) return data;
        return prev;
      });

      if (activeCallIdRef.current !== data.id) return;

      setActiveCall((prev) => (prev ? { ...prev, session: data } : null));

      const pc = pcRef.current;
      if (data.answer && !answerAppliedRef.current && pc && pc.signalingState !== 'closed') {
        answerAppliedRef.current = true;
        if (ringTimeoutRef.current) {
          window.clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }
        void pc
          .setRemoteDescription(
            new RTCSessionDescription({
              type: data.answer.type as RTCSdpType,
              sdp: data.answer.sdp,
            })
          )
          .then(() => flushPendingIce(pc));
        startDurationCounter();
      }

      if (data.status === 'rejected' || data.status === 'ended' || data.status === 'missed') {
        if (data.status === 'rejected') {
          setCallError(`${data.calleeName} declined the call.`);
        }
        cleanupMediaAndPeer();
      }
    },
    [callbacks, cleanupMediaAndPeer, flushPendingIce, startDurationCounter, stopRingtone]
  );

  const handleIceCandidateSignal = useCallback(
    (payload: { callId: string; senderId: string; candidate: RTCIceCandidateInit }) => {
      if (activeCallIdRef.current !== payload.callId || !payload.candidate) return;
      const pc = pcRef.current;
      if (pc && pc.remoteDescription && pc.signalingState !== 'closed') {
        void pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
      } else {
        pendingIceRef.current.push(payload.candidate);
      }
    },
    []
  );

  const endActiveCall = useCallback(async () => {
    const callId = activeCallIdRef.current;
    const startedMs = callStartedAtMsRef.current;
    const wasActive = Boolean(startedMs);
    const duration = startedMs ? Math.max(1, Math.floor((Date.now() - startedMs) / 1000)) : 0;
    const currentStatus = activeCall?.session.status;

    cleanupMediaAndPeer();

    if (callId) {
      const nextStatus = currentStatus === 'ringing' && !wasActive ? 'missed' : 'ended';
      await updateDirectCall(callId, { status: nextStatus, durationSeconds: duration }).catch(
        () => {}
      );
      callbacks?.onCallHistoryRefresh?.();
    }
  }, [activeCall?.session.status, callbacks, cleanupMediaAndPeer]);

  const acquireMedia = useCallback(async (callType: CallType): Promise<MediaStream> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      return new MediaStream();
    }
    const hdAudioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };

    if (callType === 'video') {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: hdAudioConstraints,
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        });
      } catch {
        try {
          return await navigator.mediaDevices.getUserMedia({
            audio: hdAudioConstraints,
            video: false,
          });
        } catch {
          return new MediaStream();
        }
      }
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: hdAudioConstraints,
        video: false,
      });
    } catch {
      return new MediaStream();
    }
  }, []);

  const startCall = useCallback(
    async (targetUser: UserProfile, callType: CallType) => {
      if (!currentUser) return;
      setCallError(null);

      const callsUsed = currentUser.callsUsed ?? 0;
      if (currentUser.planTier !== 'pro' && callsUsed >= FREE_CALL_LIMIT) {
        callbacks?.onLimitReached?.();
        return;
      }

      if (activeCallIdRef.current) {
        setCallError('You are already in an active call.');
        return;
      }

      try {
        const stream = await acquireMedia(callType);

        localStreamRef.current = stream;
        setLocalStream(stream);

        const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
        pcRef.current = pc;

        const channel = pc.createDataChannel('bharat_live');
        attachDataChannel(channel);

        const remote = new MediaStream();
        setRemoteStream(remote);

        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        if (stream.getTracks().length === 0) {
          pc.addTransceiver('audio', { direction: 'recvonly' });
          if (callType === 'video') {
            pc.addTransceiver('video', { direction: 'recvonly' });
          }
        }

        pc.ontrack = (event) => {
          event.streams[0]?.getTracks().forEach((track) => {
            remote.addTrack(track);
          });
        };

        const { call, user: updatedUser } = await createDirectCall({
          callerId: currentUser.uid,
          calleeId: targetUser.uid,
          callType,
        });
        callbacks?.onUserUpdated?.(updatedUser);
        callbacks?.onCallHistoryRefresh?.();

        const callId = call.id;
        activeCallIdRef.current = callId;
        answerAppliedRef.current = false;

        setActiveCall({
          session: call,
          role: 'caller',
          connectionState: 'ringing',
          isMuted: false,
          isCameraOff: false,
          isSpeakerOn: true,
          facingMode: 'user',
          videoQuality: 'hd',
          signalQuality: 'excellent',
          rttMs: null,
          durationSeconds: 0,
        });

        startStatsPolling(pc);

        pc.onconnectionstatechange = () => {
          setActiveCall((prev) =>
            prev ? { ...prev, connectionState: pc.connectionState } : null
          );
          if (pc.connectionState === 'connected') {
            startDurationCounter();
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            void sendIceCandidateSignal(callId, currentUser.uid, event.candidate.toJSON());
          }
        };

        const offerDescription = await pc.createOffer();
        await pc.setLocalDescription(offerDescription);

        await updateDirectCall(callId, {
          offer: {
            type: offerDescription.type,
            sdp: offerDescription.sdp ?? '',
          },
        });

        ringTimeoutRef.current = window.setTimeout(async () => {
          if (activeCallIdRef.current === callId && !callStartedAtMsRef.current) {
            await updateDirectCall(callId, { status: 'missed', durationSeconds: 0 }).catch(
              () => {}
            );
            setCallError('No answer.');
            cleanupMediaAndPeer();
            callbacks?.onCallHistoryRefresh?.();
          }
        }, 45000);
      } catch (err) {
        cleanupMediaAndPeer();
        const errWithCode = err as Error & { code?: string };
        if (errWithCode?.code === 'FREE_LIMIT_REACHED') {
          callbacks?.onLimitReached?.();
          return;
        }
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Permission denied') || msg.includes('NotAllowedError')) {
          setCallError(
            'Camera or microphone permission was denied. Please allow access in your browser.'
          );
        } else if (msg.includes('NotFoundError')) {
          setCallError('No microphone or camera device was found on this device.');
        } else {
          setCallError(`Unable to start call: ${msg}`);
        }
      }
    },
    [
      acquireMedia,
      attachDataChannel,
      callbacks,
      cleanupMediaAndPeer,
      currentUser,
      startDurationCounter,
      startStatsPolling,
    ]
  );

  const acceptIncomingCall = useCallback(async () => {
    if (!incomingCall || !currentUser) return;
    stopRingtone();
    setCallError(null);

    const callId = incomingCall.id;
    activeCallIdRef.current = callId;
    const targetCall = incomingCall;
    setIncomingCall(null);

    try {
      const stream = await acquireMedia(targetCall.callType);

      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
      pcRef.current = pc;

      pc.ondatachannel = (event) => {
        attachDataChannel(event.channel);
      };

      const remote = new MediaStream();
      setRemoteStream(remote);

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      if (stream.getTracks().length === 0) {
        pc.addTransceiver('audio', { direction: 'recvonly' });
        if (targetCall.callType === 'video') {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      }

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          remote.addTrack(track);
        });
      };

      setActiveCall({
        session: { ...targetCall, status: 'active' },
        role: 'callee',
        connectionState: 'connecting',
        isMuted: false,
        isCameraOff: false,
        isSpeakerOn: true,
        facingMode: 'user',
        videoQuality: 'hd',
        signalQuality: 'excellent',
        rttMs: null,
        durationSeconds: 0,
      });

      startStatsPolling(pc);

      pc.onconnectionstatechange = () => {
        setActiveCall((prev) =>
          prev ? { ...prev, connectionState: pc.connectionState } : null
        );
        if (pc.connectionState === 'connected') {
          startDurationCounter();
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendIceCandidateSignal(callId, currentUser.uid, event.candidate.toJSON());
        }
      };

      if (!targetCall.offer) {
        throw new Error('Call offer is no longer available.');
      }

      await pc.setRemoteDescription(
        new RTCSessionDescription({
          type: targetCall.offer.type as RTCSdpType,
          sdp: targetCall.offer.sdp,
        })
      );
      await flushPendingIce(pc);

      const answerDescription = await pc.createAnswer();
      await pc.setLocalDescription(answerDescription);

      await updateDirectCall(callId, {
        answer: {
          type: answerDescription.type,
          sdp: answerDescription.sdp ?? '',
        },
        status: 'active',
      });

      startDurationCounter();
      callbacks?.onCallHistoryRefresh?.();
    } catch (err) {
      cleanupMediaAndPeer();
      const msg = err instanceof Error ? err.message : String(err);
      setCallError(`Unable to accept call: ${msg}`);
    }
  }, [
    acquireMedia,
    attachDataChannel,
    callbacks,
    cleanupMediaAndPeer,
    currentUser,
    flushPendingIce,
    incomingCall,
    startDurationCounter,
    startStatsPolling,
    stopRingtone,
  ]);

  const rejectIncomingCall = useCallback(async () => {
    if (!incomingCall) return;
    stopRingtone();
    const callId = incomingCall.id;
    setIncomingCall(null);
    await updateDirectCall(callId, { status: 'rejected', durationSeconds: 0 }).catch(() => {});
    callbacks?.onCallHistoryRefresh?.();
  }, [callbacks, incomingCall, stopRingtone]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !activeCall?.isMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setActiveCall((prev) => (prev ? { ...prev, isMuted: nextMuted } : null));
  }, [activeCall?.isMuted]);

  const toggleCamera = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextOff = !activeCall?.isCameraOff;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setActiveCall((prev) => (prev ? { ...prev, isCameraOff: nextOff } : null));
  }, [activeCall?.isCameraOff]);

  const toggleSpeaker = useCallback(() => {
    setActiveCall((prev) => (prev ? { ...prev, isSpeakerOn: !prev.isSpeakerOn } : null));
  }, []);

  const setVideoQuality = useCallback(async (preset: VideoQualityPreset) => {
    setActiveCall((prev) => (prev ? { ...prev, videoQuality: preset } : null));
    const pc = pcRef.current;
    if (!pc) return;
    const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
    if (!sender) return;
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].maxBitrate = BITRATE_BY_QUALITY[preset];
      await sender.setParameters(params);
    } catch {
      // Ignore if browser disallows live bitrate tuning
    }
  }, []);

  const switchCamera = useCallback(async () => {
    if (!localStreamRef.current || !pcRef.current || !activeCall) return;
    const nextMode = activeCall.facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextMode },
      });
      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const sender = pcRef.current
        .getSenders()
        .find((s) => s.track && s.track.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newVideoTrack);
      }

      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      localStreamRef.current.addTrack(newVideoTrack);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setActiveCall((prev) => (prev ? { ...prev, facingMode: nextMode } : null));
    } catch {
      setCallError('Unable to switch camera on this device.');
    }
  }, [activeCall]);

  const sendInCallReaction = useCallback(
    (emoji?: string, text?: string) => {
      if (!currentUser) return;
      const item: InCallLiveEvent = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        senderName: currentUser.fullName,
        emoji,
        text,
        isMine: true,
      };
      setInCallEvents((prev) => [...prev.slice(-15), item]);
      window.setTimeout(() => {
        setInCallEvents((prev) => prev.filter((e) => e.id !== item.id));
      }, 4200);

      const ch = dataChannelRef.current;
      if (ch && ch.readyState === 'open') {
        try {
          ch.send(JSON.stringify({ senderName: currentUser.fullName, emoji, text }));
        } catch {
          // Ignore send failure
        }
      }
    },
    [currentUser]
  );

  useEffect(() => {
    return () => {
      cleanupMediaAndPeer();
    };
  }, [cleanupMediaAndPeer]);

  return {
    incomingCall,
    activeCall,
    localStream,
    remoteStream,
    inCallEvents,
    callError,
    clearCallError: () => setCallError(null),
    startCall,
    acceptIncomingCall,
    rejectIncomingCall,
    endActiveCall,
    toggleMute,
    toggleCamera,
    toggleSpeaker,
    switchCamera,
    setVideoQuality,
    sendInCallReaction,
    handleIncomingCallSignal,
    handleCallUpdatedSignal,
    handleIceCandidateSignal,
  };
}
