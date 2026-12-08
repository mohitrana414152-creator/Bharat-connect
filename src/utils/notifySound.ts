let sharedAudioCtx: AudioContext | null = null;
let globalUnlockBound = false;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function unlockAlertAudio(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function bindGlobalAudioUnlock(): () => void {
  if (typeof window === 'undefined' || globalUnlockBound) return () => {};
  globalUnlockBound = true;
  const handler = () => unlockAlertAudio();
  window.addEventListener('pointerdown', handler, { passive: true });
  window.addEventListener('keydown', handler, { passive: true });
  return () => {
    globalUnlockBound = false;
    window.removeEventListener('pointerdown', handler);
    window.removeEventListener('keydown', handler);
  };
}

export type ChimeKind = 'alert' | 'message' | 'welcome';

export function playNotificationChime(kind: ChimeKind = 'alert'): void {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime + 0.01;
    const notes =
      kind === 'welcome'
        ? [
            { freq: 587.33, offset: 0, dur: 0.16, peak: 0.22 },
            { freq: 783.99, offset: 0.12, dur: 0.18, peak: 0.24 },
            { freq: 1046.5, offset: 0.24, dur: 0.28, peak: 0.22 },
          ]
        : kind === 'message'
          ? [
              { freq: 783.99, offset: 0, dur: 0.12, peak: 0.22 },
              { freq: 1046.5, offset: 0.11, dur: 0.22, peak: 0.24 },
            ]
          : [
              { freq: 659.25, offset: 0, dur: 0.14, peak: 0.22 },
              { freq: 880, offset: 0.13, dur: 0.24, peak: 0.24 },
            ];

    notes.forEach(({ freq, offset, dur, peak }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);

      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    });
  } catch {
    // Ignore restricted autoplay errors
  }
}

export async function showSystemNotification(
  title: string,
  body: string,
  options?: {
    tag?: string;
    url?: string;
    renotify?: boolean;
  }
): Promise<boolean> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return false;
  }

  const tag = options?.tag || `bc_notif_${Date.now()}`;
  const notifOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: options?.renotify ?? true,
    silent: false,
    vibrate: [220, 100, 220],
    data: { url: options?.url || '/?tab=home' },
  } as NotificationOptions & { vibrate?: number[]; renotify?: boolean };

  // Prefer ServiceWorkerRegistration.showNotification (required on Android Chrome & works in background)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, notifOptions);
        return true;
      }
    } catch {
      // Fallback below
    }
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
      silent: false,
    });
    return true;
  } catch {
    return false;
  }
}
