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
        callsUsed: profile.callsUsed ?? 0,
        planTier: profile.planTier ?? 'free',
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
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
        const fallbackUid =
          stored?.uid || `bc_${Math.random().toString(36).slice(2, 10)}`;
        const fallbackNum =
          stored?.connectNumber ||
          `70${Math.floor(10000000 + Math.random() * 89999999)}`;
        const fallbackProfile: UserProfile = {
          uid: fallbackUid,
          connectNumber: fallbackNum,
          callsUsed: stored?.callsUsed ?? 0,
          planTier: stored?.planTier ?? 'free',
          fullName: stored?.fullName || `Member ${fallbackNum.slice(-4)}`,
          username: stored?.username || `bc_${fallbackNum.slice(-6)}`,
          usernameLower: (stored?.username || `bc_${fallbackNum.slice(-6)}`).toLowerCase(),
          photoURL: stored?.photoURL || '',
          ageVerified18Plus: true,
          gender: stored?.gender || 'prefer_not_to_say',
          country: stored?.country || 'India',
          state: stored?.state || 'Maharashtra',
          district: stored?.district || 'Mumbai Suburban',
          city: stored?.city || 'Mumbai',
          language: stored?.language || 'Hindi',
          bio: stored?.bio || 'Available for instant voice, video, and chat on BharatConnect.',
          isOnline: true,
          isVerified: false,
          accountStatus: 'active',
        };
        setProfile(fallbackProfile);
        saveStoredGuestProfile(fallbackProfile);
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
