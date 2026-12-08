import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createDirectCall,
  fetchCallSession,
  fetchIceConfig,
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
  { urls: 'stun:stun.cloudflare.com:3478' },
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
  isScreenSharing: boolean;
  isAudioOnlyMode: boolean;
  isReconnecting: boolean;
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
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>(DEFAULT_ICE_SERVERS);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const activeCallIdRef = useRef<string | null>(null);
  const activeRoleRef = useRef<'caller' | 'callee' | null>(null);
  const callStartedAtMsRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);
  const durationTimerRef = useRef<number | null>(null);
  const statsTimerRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const iceRestartTimerRef = useRef<number | null>(null);
  const iceFailureTimeoutRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<number | null>(null);

  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const seenCandidateKeysRef = useRef<Set<string>>(new Set());
  const appliedOfferSdpRef = useRef<string>('');
  const appliedAnswerSdpRef = useRef<string>('');
  const iceRestartAttemptsRef = useRef<number>(0);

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

  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !wakeLockRef.current) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Ignore wake lock unsupported/blocked
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  const loadIceServers = useCallback(async (): Promise<RTCIceServer[]> => {
    try {
      const data = await fetchIceConfig();
      if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
        iceServersRef.current = data.iceServers;
      }
    } catch {
      // Fallback to default STUN list
    }
    return iceServersRef.current;
  }, []);

  const cleanupMediaAndPeer = useCallback(() => {
    stopRingtone();
    releaseWakeLock();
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
    if (syncTimerRef.current) {
      window.clearInterval(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    if (iceRestartTimerRef.current) {
      window.clearTimeout(iceRestartTimerRef.current);
      iceRestartTimerRef.current = null;
    }
    if (iceFailureTimeoutRef.current) {
      window.clearTimeout(iceFailureTimeoutRef.current);
      iceFailureTimeoutRef.current = null;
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
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setInCallEvents([]);
    activeCallIdRef.current = null;
    activeRoleRef.current = null;
    callStartedAtMsRef.current = null;
    pendingIceRef.current = [];
    seenCandidateKeysRef.current.clear();
    appliedOfferSdpRef.current = '';
    appliedAnswerSdpRef.current = '';
    iceRestartAttemptsRef.current = 0;
    setActiveCall(null);
  }, [releaseWakeLock, stopRingtone]);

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
            setActiveCall((prev) => (prev ? { ...prev, rttMs, signalQuality } : null));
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

  const addUniqueCandidate = useCallback((candidate?: RTCIceCandidateInit) => {
    if (!candidate || !candidate.candidate) return;
    const key = `${candidate.sdpMid || ''}|${candidate.sdpMLineIndex ?? ''}|${candidate.candidate}`;
    if (seenCandidateKeysRef.current.has(key)) return;
    seenCandidateKeysRef.current.add(key);

    const pc = pcRef.current;
    if (pc && pc.remoteDescription && pc.signalingState !== 'closed') {
      void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    } else {
      pendingIceRef.current.push(candidate);
    }
  }, []);

  const syncCallSessionState = useCallback(
    async (data: CallSession) => {
      if (activeCallIdRef.current !== data.id) return;

      setActiveCall((prev) => (prev ? { ...prev, session: data } : null));

      const pc = pcRef.current;
      const role = activeRoleRef.current;
      if (!pc || pc.signalingState === 'closed') return;

      // Sync buffered peer ICE candidates in case SSE dropped any packet
      const remoteCandidates =
        role === 'caller' ? data.calleeCandidates : data.callerCandidates;
      if (Array.isArray(remoteCandidates)) {
        remoteCandidates.forEach((cand) => addUniqueCandidate(cand));
      }

      // Caller receives initial or renegotiated answer
      if (
        role === 'caller' &&
        data.answer?.sdp &&
        data.answer.sdp !== appliedAnswerSdpRef.current
      ) {
        appliedAnswerSdpRef.current = data.answer.sdp;
        if (ringTimeoutRef.current) {
          window.clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }
        try {
          await pc.setRemoteDescription(
            new RTCSessionDescription({
              type: data.answer.type as RTCSdpType,
              sdp: data.answer.sdp,
            })
          );
          await flushPendingIce(pc);
          startDurationCounter();
        } catch {
          // Ignore invalid SDP state transition
        }
      }

      // Callee receives ICE-restart / renegotiated offer
      if (
        role === 'callee' &&
        data.offer?.sdp &&
        data.offer.sdp !== appliedOfferSdpRef.current
      ) {
        appliedOfferSdpRef.current = data.offer.sdp;
        try {
          await pc.setRemoteDescription(
            new RTCSessionDescription({
              type: data.offer.type as RTCSdpType,
              sdp: data.offer.sdp,
            })
          );
          await flushPendingIce(pc);
          const answerDescription = await pc.createAnswer();
          await pc.setLocalDescription(answerDescription);
          await updateDirectCall(data.id, {
            answer: {
              type: answerDescription.type,
              sdp: answerDescription.sdp ?? '',
            },
            status: 'active',
          });
        } catch {
          // Ignore renegotiation conflict
        }
      }

      if (data.status === 'rejected' || data.status === 'ended' || data.status === 'missed') {
        if (data.status === 'rejected') {
          setCallError(`${data.calleeName} declined the call.`);
        }
        cleanupMediaAndPeer();
      }
    },
    [addUniqueCandidate, cleanupMediaAndPeer, flushPendingIce, startDurationCounter]
  );

  const attachPeerHealthHandlers = useCallback(
    (pc: RTCPeerConnection, callId: string, role: 'caller' | 'callee') => {
      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        setActiveCall((prev) =>
          prev
            ? {
                ...prev,
                connectionState: st,
                isReconnecting: st === 'disconnected' ? true : st === 'connected' ? false : prev.isReconnecting,
              }
            : null
        );
        if (st === 'connected') {
          iceRestartAttemptsRef.current = 0;
          if (iceRestartTimerRef.current) {
            window.clearTimeout(iceRestartTimerRef.current);
            iceRestartTimerRef.current = null;
          }
          if (iceFailureTimeoutRef.current) {
            window.clearTimeout(iceFailureTimeoutRef.current);
            iceFailureTimeoutRef.current = null;
          }
          setActiveCall((prev) => (prev ? { ...prev, isReconnecting: false } : null));
          startDurationCounter();
        }
      };

      pc.oniceconnectionstatechange = () => {
        const iceState = pc.iceConnectionState;
        if (iceState === 'connected' || iceState === 'completed') {
          iceRestartAttemptsRef.current = 0;
          if (iceRestartTimerRef.current) {
            window.clearTimeout(iceRestartTimerRef.current);
            iceRestartTimerRef.current = null;
          }
          if (iceFailureTimeoutRef.current) {
            window.clearTimeout(iceFailureTimeoutRef.current);
            iceFailureTimeoutRef.current = null;
          }
          setActiveCall((prev) => (prev ? { ...prev, isReconnecting: false } : null));
          startDurationCounter();
          return;
        }

        if (iceState === 'disconnected' || iceState === 'failed') {
          setActiveCall((prev) => (prev ? { ...prev, isReconnecting: true } : null));

          if (role === 'caller' && !iceRestartTimerRef.current && iceRestartAttemptsRef.current < 3) {
            iceRestartTimerRef.current = window.setTimeout(async () => {
              iceRestartTimerRef.current = null;
              if (
                activeCallIdRef.current !== callId ||
                pc.signalingState === 'closed' ||
                pc.iceConnectionState === 'connected' ||
                pc.iceConnectionState === 'completed'
              ) {
                return;
              }
              iceRestartAttemptsRef.current += 1;
              try {
                const restartOffer = await pc.createOffer({ iceRestart: true });
                await pc.setLocalDescription(restartOffer);
                await updateDirectCall(callId, {
                  offer: {
                    type: restartOffer.type,
                    sdp: restartOffer.sdp ?? '',
                  },
                });
              } catch {
                // Ignore ICE restart race
              }
            }, 2200);
          }

          if (iceState === 'failed' && !iceFailureTimeoutRef.current) {
            iceFailureTimeoutRef.current = window.setTimeout(() => {
              iceFailureTimeoutRef.current = null;
              if (
                activeCallIdRef.current === callId &&
                pc.iceConnectionState === 'failed'
              ) {
                setCallError('Network dropped. Reconnect or try Voice mode for weaker signal.');
              }
            }, 18000);
          }
        }
      };
    },
    [startDurationCounter]
  );

  const startCallSyncPolling = useCallback(
    (callId: string) => {
      if (syncTimerRef.current) {
        window.clearInterval(syncTimerRef.current);
      }
      syncTimerRef.current = window.setInterval(() => {
        if (activeCallIdRef.current !== callId) {
          if (syncTimerRef.current) {
            window.clearInterval(syncTimerRef.current);
            syncTimerRef.current = null;
          }
          return;
        }
        const pc = pcRef.current;
        const alreadyStable =
          pc &&
          pc.connectionState === 'connected' &&
          (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') &&
          Boolean(appliedAnswerSdpRef.current || activeRoleRef.current === 'callee');
        if (alreadyStable) return;

        void fetchCallSession(callId)
          .then((session) => syncCallSessionState(session))
          .catch(() => {});
      }, 2200);
    },
    [syncCallSessionState]
  );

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

      void syncCallSessionState(data);
    },
    [callbacks, stopRingtone, syncCallSessionState]
  );

  const handleIceCandidateSignal = useCallback(
    (payload: { callId: string; senderId: string; candidate: RTCIceCandidateInit }) => {
      if (activeCallIdRef.current !== payload.callId || !payload.candidate) return;
      addUniqueCandidate(payload.candidate);
    },
    [addUniqueCandidate]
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
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
          },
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

  const attachRemoteTrackHandler = useCallback((pc: RTCPeerConnection, remote: MediaStream) => {
    remoteStreamRef.current = remote;
    pc.ontrack = (event) => {
      const pushTracks = (tracks: MediaStreamTrack[]) => {
        let added = false;
        tracks.forEach((track) => {
          if (!remote.getTracks().some((t) => t.id === track.id)) {
            remote.addTrack(track);
            added = true;
          }
          track.onunmute = () => {
            setRemoteStream(new MediaStream(remote.getTracks()));
          };
        });
        if (added || tracks.length > 0) {
          // Crucial: emit a new MediaStream reference so React effects re-bind srcObject reliably
          setRemoteStream(new MediaStream(remote.getTracks()));
        }
      };

      if (event.streams && event.streams[0]) {
        pushTracks(event.streams[0].getTracks());
      } else if (event.track) {
        pushTracks([event.track]);
      }
    };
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
        const [stream, iceServers] = await Promise.all([
          acquireMedia(callType),
          loadIceServers(),
        ]);

        localStreamRef.current = stream;
        setLocalStream(stream);
        void acquireWakeLock();

        const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 6 });
        pcRef.current = pc;

        const channel = pc.createDataChannel('bharat_live');
        attachDataChannel(channel);

        const remote = new MediaStream();
        setRemoteStream(remote);
        attachRemoteTrackHandler(pc, remote);

        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        if (stream.getTracks().length === 0) {
          pc.addTransceiver('audio', { direction: 'recvonly' });
          if (callType === 'video') {
            pc.addTransceiver('video', { direction: 'recvonly' });
          }
        }

        const { call, user: updatedUser } = await createDirectCall({
          callerId: currentUser.uid,
          calleeId: targetUser.uid,
          callType,
        });
        callbacks?.onUserUpdated?.(updatedUser);
        callbacks?.onCallHistoryRefresh?.();

        const callId = call.id;
        activeCallIdRef.current = callId;
        activeRoleRef.current = 'caller';
        appliedAnswerSdpRef.current = '';
        appliedOfferSdpRef.current = '';

        setActiveCall({
          session: call,
          role: 'caller',
          connectionState: 'ringing',
          isMuted: false,
          isCameraOff: false,
          isSpeakerOn: true,
          isScreenSharing: false,
          isAudioOnlyMode: callType === 'audio',
          isReconnecting: false,
          facingMode: 'user',
          videoQuality: 'hd',
          signalQuality: 'excellent',
          rttMs: null,
          durationSeconds: 0,
        });

        startStatsPolling(pc);
        attachPeerHealthHandlers(pc, callId, 'caller');

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            void sendIceCandidateSignal(callId, currentUser.uid, event.candidate.toJSON());
          }
        };

        const offerDescription = await pc.createOffer();
        await pc.setLocalDescription(offerDescription);
        appliedOfferSdpRef.current = offerDescription.sdp ?? '';

        await updateDirectCall(callId, {
          offer: {
            type: offerDescription.type,
            sdp: offerDescription.sdp ?? '',
          },
        });

        startCallSyncPolling(callId);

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
      acquireWakeLock,
      attachDataChannel,
      attachPeerHealthHandlers,
      attachRemoteTrackHandler,
      callbacks,
      cleanupMediaAndPeer,
      currentUser,
      loadIceServers,
      startCallSyncPolling,
      startStatsPolling,
    ]
  );

  const acceptIncomingCall = useCallback(async () => {
    if (!incomingCall || !currentUser) return;
    stopRingtone();
    setCallError(null);

    const callId = incomingCall.id;
    activeCallIdRef.current = callId;
    activeRoleRef.current = 'callee';
    const targetCall = incomingCall;
    setIncomingCall(null);

    try {
      const [stream, iceServers] = await Promise.all([
        acquireMedia(targetCall.callType),
        loadIceServers(),
      ]);

      localStreamRef.current = stream;
      setLocalStream(stream);
      void acquireWakeLock();

      const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 6 });
      pcRef.current = pc;

      pc.ondatachannel = (event) => {
        attachDataChannel(event.channel);
      };

      const remote = new MediaStream();
      setRemoteStream(remote);
      attachRemoteTrackHandler(pc, remote);

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      if (stream.getTracks().length === 0) {
        pc.addTransceiver('audio', { direction: 'recvonly' });
        if (targetCall.callType === 'video') {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      }

      setActiveCall({
        session: { ...targetCall, status: 'active' },
        role: 'callee',
        connectionState: 'connecting',
        isMuted: false,
        isCameraOff: false,
        isSpeakerOn: true,
        isScreenSharing: false,
        isAudioOnlyMode: targetCall.callType === 'audio',
        isReconnecting: false,
        facingMode: 'user',
        videoQuality: 'hd',
        signalQuality: 'excellent',
        rttMs: null,
        durationSeconds: 0,
      });

      startStatsPolling(pc);
      attachPeerHealthHandlers(pc, callId, 'callee');

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendIceCandidateSignal(callId, currentUser.uid, event.candidate.toJSON());
        }
      };

      // Fetch latest call payload in case offer/candidates updated after ring arrived
      const latestCall = await fetchCallSession(callId).catch(() => targetCall);
      const effectiveOffer = latestCall.offer || targetCall.offer;
      if (!effectiveOffer) {
        throw new Error('Call offer is no longer available.');
      }

      appliedOfferSdpRef.current = effectiveOffer.sdp;
      await pc.setRemoteDescription(
        new RTCSessionDescription({
          type: effectiveOffer.type as RTCSdpType,
          sdp: effectiveOffer.sdp,
        })
      );

      if (Array.isArray(latestCall.callerCandidates)) {
        latestCall.callerCandidates.forEach((cand) => addUniqueCandidate(cand));
      }
      await flushPendingIce(pc);

      const answerDescription = await pc.createAnswer();
      await pc.setLocalDescription(answerDescription);
      appliedAnswerSdpRef.current = answerDescription.sdp ?? '';

      await updateDirectCall(callId, {
        answer: {
          type: answerDescription.type,
          sdp: answerDescription.sdp ?? '',
        },
        status: 'active',
      });

      startCallSyncPolling(callId);
      startDurationCounter();
      callbacks?.onCallHistoryRefresh?.();
    } catch (err) {
      cleanupMediaAndPeer();
      const msg = err instanceof Error ? err.message : String(err);
      setCallError(`Unable to accept call: ${msg}`);
    }
  }, [
    acquireMedia,
    acquireWakeLock,
    addUniqueCandidate,
    attachDataChannel,
    attachPeerHealthHandlers,
    attachRemoteTrackHandler,
    callbacks,
    cleanupMediaAndPeer,
    currentUser,
    flushPendingIce,
    incomingCall,
    loadIceServers,
    startCallSyncPolling,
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

  const toggleAudioOnlyMode = useCallback(async () => {
    if (!activeCall) return;
    const nextAudioOnly = !activeCall.isAudioOnlyMode;
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !nextAudioOnly && !activeCall.isCameraOff;
      });
    }
    if (nextAudioOnly) {
      await setVideoQuality('saver');
    } else {
      await setVideoQuality('balanced');
    }
    setActiveCall((prev) => (prev ? { ...prev, isAudioOnlyMode: nextAudioOnly } : null));
  }, [activeCall, setVideoQuality]);

  const toggleScreenShare = useCallback(async () => {
    if (!pcRef.current || !activeCall || activeCall.session.callType !== 'video') return;
    const pc = pcRef.current;
    const videoSender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');

    if (activeCall.isScreenSharing) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      const cameraTrack = localStreamRef.current?.getVideoTracks()[0];
      if (videoSender && cameraTrack) {
        await videoSender.replaceTrack(cameraTrack).catch(() => {});
      }
      if (localStreamRef.current) {
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      }
      setActiveCall((prev) => (prev ? { ...prev, isScreenSharing: false } : null));
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCallError('Screen sharing is not supported in this browser.');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = displayStream;
      if (videoSender) {
        await videoSender.replaceTrack(screenTrack);
      }

      const audioTracks = localStreamRef.current?.getAudioTracks() ?? [];
      setLocalStream(new MediaStream([...audioTracks, screenTrack]));
      setActiveCall((prev) => (prev ? { ...prev, isScreenSharing: true } : null));

      screenTrack.onended = () => {
        screenStreamRef.current = null;
        const camTrack = localStreamRef.current?.getVideoTracks()[0];
        if (videoSender && camTrack) {
          void videoSender.replaceTrack(camTrack).catch(() => {});
        }
        if (localStreamRef.current) {
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        }
        setActiveCall((prev) => (prev ? { ...prev, isScreenSharing: false } : null));
      };
    } catch {
      // Cancelled screen share picker
    }
  }, [activeCall]);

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
    toggleScreenShare,
    toggleAudioOnlyMode,
    switchCamera,
    setVideoQuality,
    sendInCallReaction,
    handleIncomingCallSignal,
    handleCallUpdatedSignal,
    handleIceCandidateSignal,
  };
}
