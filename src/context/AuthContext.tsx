import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { registerOrSyncSession } from '../services/connectService';
import type { UserPrivateInfo, UserProfile } from '../types';

const GUEST_STORAGE_KEY = 'bc_instant_profile_v1';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  loading: boolean;
  authError: string | null;
  totpEnabled: boolean;
  totpVerified: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
  deleteCurrentUserAccount: () => Promise<void>;
  verifySessionTotp: (code: string) => Promise<boolean>;
  markTotpVerified: () => void;
  updateInstantProfile: (updates: Partial<UserProfile>) => Promise<UserProfile>;
  refreshSessionUser: (user: UserProfile) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredGuestProfile(): Partial<UserProfile> | null {
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (!parsed || typeof parsed.uid !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

function hydrateOptimisticProfile(stored: Partial<UserProfile>): UserProfile {
  const num = stored.connectNumber || `70${Math.floor(10000000 + Math.random() * 89999999)}`;
  const username = stored.username || `bc_${num.slice(-6)}`;
  return {
    uid: stored.uid || `bc_${Math.random().toString(36).slice(2, 10)}`,
    connectNumber: num,
    callsUsed: stored.callsUsed ?? 0,
    planTier: stored.planTier === 'pro' ? 'pro' : 'free',
    planExpiresAt: stored.planExpiresAt,
    fullName: stored.fullName || `Member ${num.slice(-4)}`,
    username,
    usernameLower: username.toLowerCase(),
    photoURL: stored.photoURL || '',
    ageVerified18Plus: true,
    gender: stored.gender || 'prefer_not_to_say',
    country: stored.country || 'India',
    state: stored.state || 'Maharashtra',
    district: stored.district || 'Mumbai Suburban',
    city: stored.city || 'Mumbai',
    language: stored.language || 'Hindi',
    bio: stored.bio || 'Available for instant voice, video, and chat on BharatConnect.',
    age: stored.age ?? 24,
    interests: stored.interests ?? ['Music', 'Cricket', 'Travel'],
    education: stored.education || 'Graduate',
    profession: stored.profession || 'Member',
    lookingForMarriage: Boolean(stored.lookingForMarriage),
    hideLocationDiscovery: Boolean(stored.hideLocationDiscovery),
    moodStatus: stored.moodStatus || 'Free to Talk',
    voiceIntroUrl: stored.voiceIntroUrl,
    dailyStreak: stored.dailyStreak ?? 1,
    isOnline: true,
    isVerified: false,
    accountStatus: 'active',
  };
}

function saveStoredGuestProfile(profile: UserProfile): void {
  try {
    window.localStorage.setItem(
      GUEST_STORAGE_KEY,
      JSON.stringify({
        uid: profile.uid,
        connectNumber: profile.connectNumber,
        fullName: profile.fullName,
        username: profile.username,
        photoURL: profile.photoURL || '',
        gender: profile.gender,
        country: profile.country,
        state: profile.state,
        district: profile.district,
        city: profile.city,
        language: profile.language,
        bio: profile.bio || '',
        age: profile.age ?? 24,
        interests: profile.interests ?? ['Music', 'Cricket', 'Travel'],
        education: profile.education || 'Graduate',
        profession: profile.profession || 'Member',
        lookingForMarriage: Boolean(profile.lookingForMarriage),
        hideLocationDiscovery: Boolean(profile.hideLocationDiscovery),
        moodStatus: profile.moodStatus || 'Free to Talk',
        voiceIntroUrl: profile.voiceIntroUrl,
        dailyStreak: profile.dailyStreak ?? 1,
        callsUsed: profile.callsUsed ?? 0,
        planTier: profile.planTier ?? 'free',
        planExpiresAt: profile.planExpiresAt,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialStored = typeof window !== 'undefined' ? readStoredGuestProfile() : null;
  const [profile, setProfile] = useState<UserProfile | null>(() =>
    initialStored ? hydrateOptimisticProfile(initialStored) : null
  );
  const [loading, setLoading] = useState<boolean>(() => !initialStored);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const initInstantSession = async () => {
      const stored = readStoredGuestProfile();
      try {
        const synced = await registerOrSyncSession(stored ?? {});
        if (!active) return;
        setProfile(synced);
        saveStoredGuestProfile(synced);
      } catch {
        if (!active) return;
        if (stored) {
          const optimistic = hydrateOptimisticProfile(stored);
          setProfile(optimistic);
          saveStoredGuestProfile(optimistic);
        } else {
          const fallbackProfile = hydrateOptimisticProfile({});
          setProfile(fallbackProfile);
          saveStoredGuestProfile(fallbackProfile);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void initInstantSession();
    return () => {
      active = false;
    };
  }, []);

  const updateInstantProfile = async (updates: Partial<UserProfile>): Promise<UserProfile> => {
    const merged = { ...(profile ?? {}), ...updates };
    const synced = await registerOrSyncSession(merged);
    setProfile(synced);
    saveStoredGuestProfile(synced);
    return synced;
  };

  const refreshSessionUser = (user: UserProfile) => {
    setProfile(user);
    saveStoredGuestProfile(user);
  };

  const resetInstantSession = async () => {
    try {
      window.localStorage.removeItem(GUEST_STORAGE_KEY);
      window.localStorage.removeItem('bc_entry_confirmed_v2');
      window.sessionStorage.removeItem('bc_tab_announced_v1');
    } catch {
      // Ignore
    }
    const fresh = await registerOrSyncSession({});
    setProfile(fresh);
    saveStoredGuestProfile(fresh);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser: null,
        profile,
        privateInfo: null,
        isAdmin: false,
        loading,
        authError,
        totpEnabled: false,
        totpVerified: true,
        signInWithGoogle: async () => {},
        logout: resetInstantSession,
        clearAuthError: () => setAuthError(null),
        deleteCurrentUserAccount: resetInstantSession,
        verifySessionTotp: async () => true,
        markTotpVerified: () => {},
        updateInstantProfile,
        refreshSessionUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
