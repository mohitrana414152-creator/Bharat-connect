import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Globe,
  HelpCircle,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  ALL_INDIAN_STATES,
  GLOBAL_COUNTRIES,
  INDIAN_STATES_AND_UTS,
  LANGUAGES,
} from '../data/indiaLocations';
import { normalizeUsername } from '../lib/validation';
import { FREE_CALL_LIMIT, uploadDirectMedia } from '../services/connectService';
import type { AppView, GenderOption } from '../types';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  onNavigate: (view: AppView) => void;
  onOpenUpgrade: () => void;
}

type InfoModalType = 'help' | 'terms' | 'privacy' | null;

export const SettingsView: React.FC<SettingsViewProps> = ({ onNavigate, onOpenUpgrade }) => {
  const { profile, updateInstantProfile, logout } = useAuth();
  const { theme, setTheme } = useTheme();

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || '');
  const [gender, setGender] = useState<GenderOption>(profile?.gender || 'prefer_not_to_say');
  const [country, setCountry] = useState(profile?.country || 'India');
  const [stateName, setStateName] = useState(profile?.state || 'Maharashtra');
  const [district, setDistrict] = useState(profile?.district || 'Mumbai Suburban');
  const [city, setCity] = useState(profile?.city || 'Mumbai');
  const [language, setLanguage] = useState(profile?.language || 'Hindi');
  const [bio, setBio] = useState(profile?.bio || '');
  const [age, setAge] = useState(String(profile?.age ?? 24));
  const [education, setEducation] = useState(profile?.education || 'Graduate');
  const [profession, setProfession] = useState(profile?.profession || 'Member');
  const [interestsInput, setInterestsInput] = useState(
    (profile?.interests || ['Music', 'Cricket', 'Travel']).join(', ')
  );
  const [hideLocationDiscovery, setHideLocationDiscovery] = useState(
    Boolean(profile?.hideLocationDiscovery)
  );

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [copiedDomainUrl, setCopiedDomainUrl] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const districtsForState = useMemo(() => {
    if (country !== 'India') return [];
    return INDIAN_STATES_AND_UTS[stateName] || [];
  }, [country, stateName]);

  if (!profile) return null;

  const callsUsed = profile.callsUsed ?? 0;
  const isPro = profile.planTier === 'pro';

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const url = await uploadDirectMedia(profile.uid, file, file.name);
      setPhotoURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload avatar.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedBanner(false);
    setSaving(true);
    try {
      await updateInstantProfile({
        fullName: fullName.trim() || profile.fullName,
        username: normalizeUsername(username) || profile.username,
        photoURL,
        gender,
        country,
        state: stateName,
        district,
        city,
        language,
        bio,
        age: Math.min(99, Math.max(18, Number.parseInt(age, 10) || 24)),
        education: education.trim() || 'Graduate',
        profession: profession.trim() || 'Member',
        interests: interestsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
        hideLocationDiscovery,
      });
      setSavedBanner(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Profile, Circle & Plan
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Set whether you are Boy or Girl, choose your Indian State/District, and manage your plan.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <button
            onClick={() => void logout()}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
            New Session
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <Check className="h-4 w-4" />
          Profile and preferences saved.
        </div>
      )}

      {/* Calling Plan Summary */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Calling Plan Status
          </p>
          <p className="font-display text-lg font-bold text-indigo-900 dark:text-indigo-300 tabular-nums">
            {isPro
              ? 'BharatConnect Pro · Unlimited Calls'
              : `${Math.max(0, FREE_CALL_LIMIT - callsUsed)} of ${FREE_CALL_LIMIT} Free Calls Remaining`}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {isPro
              ? 'Unlimited voice & HD video calls active'
              : `Free Tier · ${callsUsed} of ${FREE_CALL_LIMIT} free calls used · Text chat always free`}
          </p>
        </div>

        {!isPro && (
          <button
            type="button"
            onClick={onOpenUpgrade}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
          >
            <Crown className="h-4 w-4" />
            <span>Plans (₹20 / ₹50)</span>
          </button>
        )}
      </section>

      <form onSubmit={handleSave} className="space-y-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Edit Display Profile & Avatar
          </h2>

          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={fullName || profile.fullName} photoURL={photoURL} size="lg" />
            <div className="space-y-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Camera className="h-4 w-4" />
                {uploadingPhoto ? 'Uploading...' : 'Change Profile Picture'}
              </button>
              <p className="text-xs text-slate-500">Instant access mode · No login required</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Display Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Handle
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={30}
                value={username}
                onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as GenderOption)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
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
                Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Country
              </label>
              <select
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  if (e.target.value === 'India') {
                    setStateName('Maharashtra');
                    setDistrict('Mumbai Suburban');
                  }
                }}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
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
                State / UT
              </label>
              {country === 'India' ? (
                <select
                  value={stateName}
                  onChange={(e) => {
                    const st = e.target.value;
                    setStateName(st);
                    setDistrict((INDIAN_STATES_AND_UTS[st] || [])[0] || st);
                  }}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                >
                  {ALL_INDIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                />
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                District
              </label>
              {districtsForState.length > 0 ? (
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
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
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                />
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Age (18+)
              </label>
              <input
                type="number"
                min={18}
                max={99}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Education
              </label>
              <input
                type="text"
                maxLength={80}
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Profession
              </label>
              <input
                type="text"
                maxLength={80}
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Interests (comma separated)
            </label>
            <input
              type="text"
              value={interestsInput}
              onChange={(e) => setInterestsInput(e.target.value)}
              placeholder="Cricket, Music, Travel, Startups"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
            />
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
              className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={hideLocationDiscovery}
              onChange={(e) => setHideLocationDiscovery(e.target.checked)}
              className="h-4 w-4 rounded accent-[#6C4DFF]"
            />
            <span>Hide my approximate distance in Nearby People discovery (State only)</span>
          </label>
        </section>

        {/* Theme & Appearance */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
            Appearance
          </h2>
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="h-4 w-4" />
              Light Mode
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="h-4 w-4" />
              Dark Mode
            </button>
          </div>
        </section>

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-6 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity"
          >
            {saving ? 'Saving Changes...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Custom Domain & Standalone Hosting */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="h-4 w-4 text-indigo-700 dark:text-indigo-400" />
              Custom Domain & Standalone Hosting
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Launch BharatConnect outside AI Studio on your own `.in` / `.com` domain or free Chrome subdomain.
            </p>
          </div>
          {currentOrigin && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(currentOrigin);
                  setCopiedDomainUrl(true);
                  window.setTimeout(() => setCopiedDomainUrl(false), 2000);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {copiedDomainUrl ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedDomainUrl ? 'Copied' : 'Copy Current URL'}</span>
              </button>
              <a
                href={`${currentOrigin}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800"
              >
                <span>Open Standalone</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1.5">
            <p className="font-semibold text-slate-900 dark:text-white">1. Free Hosting Ready</p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Push this repo to GitHub and deploy directly on <strong>Render</strong> (using <code>render.yaml</code>), <strong>Railway</strong>, or <strong>Google Cloud Run</strong> (using <code>Dockerfile</code>) — free HTTPS URL included.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1.5">
            <p className="font-semibold text-slate-900 dark:text-white">2. Connect Custom Domain</p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Buy a domain (Cloudflare Registrar, Namecheap, GoDaddy) and add your host&apos;s <code>CNAME</code> or <code>A</code> DNS record in Cloudflare / DNS settings with automatic SSL.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1.5">
            <p className="font-semibold text-slate-900 dark:text-white">3. Automatic SEO & Previews</p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Set <code>PUBLIC_SITE_URL=https://yourdomain.com</code> in host env vars — canonical tags, WhatsApp previews, <code>sitemap.xml</code>, and <code>llms.txt</code> auto-update.
            </p>
          </div>
        </div>
      </section>

      {/* Support & Legal */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Support & Privacy
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => onNavigate('home')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Shield className="h-4 w-4" />
            Back to Live Call
          </button>
          <button
            onClick={() => setInfoModal('help')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <HelpCircle className="h-4 w-4" />
            Help & Support
          </button>
          <button
            onClick={() => setInfoModal('terms')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileText className="h-4 w-4" />
            Terms & Conditions
          </button>
          <button
            onClick={() => setInfoModal('privacy')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Shield className="h-4 w-4" />
            Privacy Policy
          </button>
        </div>
        <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          BharatConnect · Connect India. Connect the World. · Founded by Rohit Rana
        </p>
      </section>

      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {infoModal === 'help'
                  ? 'Help & Support'
                  : infoModal === 'terms'
                    ? 'Terms & Conditions'
                    : 'Privacy Policy'}
              </h3>
              <button
                onClick={() => setInfoModal(null)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {infoModal === 'help' && (
                <p>
                  Share your 10-digit BharatConnect Connect Number with anyone to start instant
                  voice, HD video, or real-time chat without creating an account. First 10 calls are
                  free; upgrade anytime using the UPI QR screen.
                </p>
              )}
              {infoModal === 'terms' && (
                <p>
                  BharatConnect requires respectful communication across all Indian states and
                  global communities. First 10 voice or video calls are included free per session;
                  continued calling requires an active Pro plan.
                </p>
              )}
              {infoModal === 'privacy' && (
                <p>
                  Your Connect Number is a virtual BharatConnect calling ID. Exact residential
                  addresses and personal phone numbers are never shared publicly.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
