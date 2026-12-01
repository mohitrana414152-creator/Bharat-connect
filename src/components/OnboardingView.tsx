import React, { useMemo, useState } from 'react';
import { Check, Loader2, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ALL_INDIAN_STATES,
  GLOBAL_COUNTRIES,
  INDIAN_STATES_AND_UTS,
  LANGUAGES,
} from '../data/indiaLocations';
import { normalizeUsername, VALIDATION_LIMITS } from '../lib/validation';
import { isUsernameAvailable, saveUserProfile } from '../services/firestoreService';
import type { GenderOption } from '../types';

export const OnboardingView: React.FC = () => {
  const { firebaseUser, logout } = useAuth();
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [username, setUsername] = useState(() =>
    normalizeUsername((firebaseUser?.email?.split('@')[0] || 'bharat_user').toLowerCase())
  );
  const [age, setAge] = useState('22');
  const [gender, setGender] = useState<GenderOption>('prefer_not_to_say');
  const [country, setCountry] = useState('India');
  const [stateName, setStateName] = useState('Maharashtra');
  const [district, setDistrict] = useState('Mumbai Suburban');
  const [city, setCity] = useState('Mumbai');
  const [language, setLanguage] = useState('Hindi');
  const [bio, setBio] = useState('');
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const districtsForState = useMemo(() => {
    if (country !== 'India') return [];
    return INDIAN_STATES_AND_UTS[stateName] || [];
  }, [country, stateName]);

  const handleStateChange = (nextState: string) => {
    setStateName(nextState);
    const list = INDIAN_STATES_AND_UTS[nextState] || [];
    setDistrict(list[0] || nextState);
    setCity(list[0]?.split(' (')[0] || nextState);
  };

  const handleCheckUsername = async (value: string) => {
    const normalized = normalizeUsername(value);
    setUsername(normalized);
    if (normalized.length < VALIDATION_LIMITS.USERNAME_MIN) {
      setUsernameAvailable(null);
      return;
    }
    setCheckingUsername(true);
    try {
      const ok = await isUsernameAvailable(normalized, firebaseUser?.uid);
      setUsernameAvailable(ok);
    } catch {
      setUsernameAvailable(null);
    } finally {
      setCheckingUsername(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);

    const parsedAge = Number(age);
    if (!Number.isFinite(parsedAge) || parsedAge < 13 || parsedAge > 120) {
      setError('Please enter a valid age (minimum 13).');
      return;
    }

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    if (username.length < 3) {
      setError('Username must be at least 3 characters (letters, numbers, underscores).');
      return;
    }

    setSubmitting(true);
    try {
      await saveUserProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName: fullName.trim(),
        username,
        photoURL: firebaseUser.photoURL || '',
        age: parsedAge,
        gender,
        country,
        state: country === 'India' ? stateName : stateName || country,
        district: district.trim() || city.trim() || country,
        city: city.trim() || district.trim() || country,
        language,
        bio: bio.trim(),
        isNewProfile: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Complete your BharatConnect profile
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Your exact email and age remain private. Only your city/district and public profile
              are visible for discovery.
            </p>
          </div>
          <button
            onClick={logout}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Full Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Unique Username
              </label>
              <div className="relative mt-1.5">
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={30}
                  value={username}
                  onChange={(e) => void handleCheckUsername(e.target.value)}
                  placeholder="aarav_sharma"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 pr-10 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
                />
                <div className="absolute right-3 top-3">
                  {checkingUsername && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                  {!checkingUsername && usernameAvailable === true && (
                    <Check className="h-4 w-4 text-emerald-600" />
                  )}
                </div>
              </div>
              {usernameAvailable === false && (
                <p className="mt-1 text-xs text-red-600">That username is already taken.</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Age
              </label>
              <input
                type="number"
                required
                min={13}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none tabular-nums"
              />
              <p className="mt-1 text-xs text-slate-500">18+ required for calling & discovery</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Gender (Optional)
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as GenderOption)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
              >
                <option value="prefer_not_to_say">Prefer not to say</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="non_binary">Non-binary</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Primary Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Country
              </label>
              <select
                value={country}
                onChange={(e) => {
                  const val = e.target.value;
                  setCountry(val);
                  if (val !== 'India') {
                    setStateName(val);
                    setDistrict(val);
                    setCity('');
                  } else {
                    handleStateChange('Maharashtra');
                  }
                }}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
              >
                {GLOBAL_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {country === 'India' ? 'State / Union Territory' : 'State / Region'}
              </label>
              {country === 'India' ? (
                <select
                  value={stateName}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
                >
                  {ALL_INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Region or State"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                District
              </label>
              {country === 'India' && districtsForState.length > 0 ? (
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
                >
                  {districtsForState.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="District"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
                />
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                City / Town
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              About / Bio
            </label>
            <textarea
              rows={3}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share your interests, profession, or languages you enjoy speaking..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
            />
            <p className="mt-1 text-right text-xs text-slate-500 tabular-nums">
              {bio.length}/280
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting || usernameAvailable === false}
            className="w-full min-h-[48px] rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Creating profile...' : 'Save and Enter BharatConnect'}
          </button>
        </form>
      </div>
    </div>
  );
};
