export type BrowserPermissionKind = 'notifications' | 'location' | 'microphone' | 'camera';

export type BrowserPermissionStatus = 'granted' | 'prompt' | 'denied' | 'unsupported';

export type AllPermissionStates = Record<BrowserPermissionKind, BrowserPermissionStatus>;

const INDIA_STATE_CENTROIDS: { state: string; district: string; lat: number; lng: number }[] = [
  { state: 'Delhi', district: 'New Delhi', lat: 28.6139, lng: 77.209 },
  { state: 'Maharashtra', district: 'Mumbai Suburban', lat: 19.076, lng: 72.8777 },
  { state: 'Maharashtra', district: 'Pune', lat: 18.5204, lng: 73.8567 },
  { state: 'Karnataka', district: 'Bengaluru Urban', lat: 12.9716, lng: 77.5946 },
  { state: 'Telangana', district: 'Hyderabad', lat: 17.385, lng: 78.4867 },
  { state: 'Tamil Nadu', district: 'Chennai', lat: 13.0827, lng: 80.2707 },
  { state: 'West Bengal', district: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  { state: 'Gujarat', district: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
  { state: 'Rajasthan', district: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { state: 'Uttar Pradesh', district: 'Lucknow', lat: 26.8467, lng: 80.9462 },
  { state: 'Uttar Pradesh', district: 'Varanasi', lat: 25.3176, lng: 82.9739 },
  { state: 'Bihar', district: 'Patna', lat: 25.5941, lng: 85.1376 },
  { state: 'Madhya Pradesh', district: 'Bhopal', lat: 23.2599, lng: 77.4126 },
  { state: 'Madhya Pradesh', district: 'Indore', lat: 22.7196, lng: 75.8577 },
  { state: 'Punjab', district: 'Ludhiana', lat: 30.901, lng: 75.8573 },
  { state: 'Haryana', district: 'Gurugram', lat: 28.4595, lng: 77.0266 },
  { state: 'Himachal Pradesh', district: 'Shimla', lat: 31.1048, lng: 77.1734 },
  { state: 'Uttarakhand', district: 'Dehradun', lat: 30.3165, lng: 78.0322 },
  { state: 'Kerala', district: 'Ernakulam', lat: 9.9312, lng: 76.2673 },
  { state: 'Assam', district: 'Kamrup Metropolitan', lat: 26.1445, lng: 91.7362 },
  { state: 'Odisha', district: 'Khordha', lat: 20.2961, lng: 85.8245 },
  { state: 'Jharkhand', district: 'Ranchi', lat: 23.3441, lng: 85.3096 },
  { state: 'Chhattisgarh', district: 'Raipur', lat: 21.2514, lng: 81.6296 },
  { state: 'Jammu and Kashmir', district: 'Srinagar', lat: 34.0837, lng: 74.7973 },
  { state: 'Goa', district: 'North Goa', lat: 15.4909, lng: 73.8278 },
  { state: 'Chandigarh', district: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
];

export function matchNearestIndianRegion(lat: number, lng: number): {
  state: string;
  district: string;
} {
  let best = INDIA_STATE_CENTROIDS[0];
  let bestDist = Infinity;
  for (const item of INDIA_STATE_CENTROIDS) {
    const dLat = lat - item.lat;
    const dLng = lng - item.lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDist) {
      bestDist = distSq;
      best = item;
    }
  }
  return { state: best.state, district: best.district };
}

async function queryNavigatorPermission(
  name: PermissionName
): Promise<BrowserPermissionStatus> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'prompt';
  }
  try {
    const res = await navigator.permissions.query({ name });
    if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
      return res.state;
    }
    return 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function getAllPermissionStates(): Promise<AllPermissionStates> {
  const notifStatus: BrowserPermissionStatus =
    typeof Notification === 'undefined'
      ? 'unsupported'
      : Notification.permission === 'granted'
        ? 'granted'
        : Notification.permission === 'denied'
          ? 'denied'
          : 'prompt';

  const locStatus: BrowserPermissionStatus =
    typeof navigator === 'undefined' || !navigator.geolocation
      ? 'unsupported'
      : await queryNavigatorPermission('geolocation');

  const hasMedia =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  const [micStatus, camStatus] = hasMedia
    ? await Promise.all([
        queryNavigatorPermission('microphone' as PermissionName),
        queryNavigatorPermission('camera' as PermissionName),
      ])
    : (['unsupported', 'unsupported'] as BrowserPermissionStatus[]);

  return {
    notifications: notifStatus,
    location: locStatus,
    microphone: micStatus,
    camera: camStatus,
  };
}

export async function requestSinglePermission(
  kind: BrowserPermissionKind
): Promise<{
  status: BrowserPermissionStatus;
  detectedRegion?: { state: string; district: string };
}> {
  if (kind === 'notifications') {
    if (typeof Notification === 'undefined') return { status: 'unsupported' };
    try {
      const res = await Notification.requestPermission();
      return {
        status: res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt',
      };
    } catch {
      return { status: 'denied' };
    }
  }

  if (kind === 'location') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return { status: 'unsupported' };
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const region = matchNearestIndianRegion(pos.coords.latitude, pos.coords.longitude);
          resolve({ status: 'granted', detectedRegion: region });
        },
        (err) => {
          resolve({ status: err.code === 1 ? 'denied' : 'prompt' });
        },
        { enableHighAccuracy: false, timeout: 7000, maximumAge: 600_000 }
      );
    });
  }

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { status: 'unsupported' };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia(
      kind === 'camera' ? { video: true, audio: false } : { audio: true, video: false }
    );
    stream.getTracks().forEach((t) => t.stop());
    return { status: 'granted' };
  } catch (err) {
    const msg = err instanceof Error ? err.name : '';
    return { status: msg === 'NotAllowedError' || msg === 'PermissionDeniedError' ? 'denied' : 'prompt' };
  }
}

export async function requestAllEasyPermissions(): Promise<{
  states: AllPermissionStates;
  detectedRegion?: { state: string; district: string };
}> {
  await requestSinglePermission('notifications');
  const loc = await requestSinglePermission('location');

  if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        audioOnly.getTracks().forEach((t) => t.stop());
      } catch {
        // Ignore gracefully; user can still continue without mic/camera until calling
      }
    }
  }

  const states = await getAllPermissionStates();
  return {
    states,
    detectedRegion: loc.detectedRegion,
  };
}
