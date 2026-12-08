import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Phone,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Video,
  Volume2,
} from 'lucide-react';
import {
  ALL_INDIAN_STATES,
  GLOBAL_COUNTRIES,
  INDIAN_STATES_AND_UTS,
  LANGUAGES,
} from '../data/indiaLocations';
import type { CallType, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { IndiaRegionalMap } from './IndiaRegionalMap';

interface DiscoverViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  mapsApiKey?: string;
  blockedIds: Set<string>;
  connectedIds: Set<string>;
  pendingSentIds: Set<string>;
  followingIds: Set<string>;
  initialFilters?: {
    state?: string;
    language?: string;
    preferredGender?: 'any' | 'male' | 'female';
    searchTerm?: string;
  } | null;
  onOpenChat: (user: UserProfile) => void;
  onStartCall: (user: UserProfile, type: CallType) => void;
  onSendFriendRequest: (user: UserProfile) => void;
  onToggleFollow: (user: UserProfile) => void;
  onInspectProfile: (user: UserProfile) => void;
  onStartLiveMatch?: (
    mode: 'audio' | 'video' | 'chat',
    region?: {
      state?: string;
      district?: string;
      preferredGender?: 'any' | 'male' | 'female';
      myGender?: string;
    }
  ) => void;
}

const DISTANCE_RADII = [
  'All India',
  '1 KM',
  '5 KM',
  '10 KM',
  '25 KM',
  '50 KM',
  '100 KM',
  '250 KM',
] as const;

function estimateApproxKm(me: UserProfile, other: UserProfile): number {
  if (me.district && other.district && me.district === other.district) {
    let hash = 0;
    for (let i = 0; i < other.uid.length; i++) hash = (hash * 31 + other.uid.charCodeAt(i)) % 19;
    return 1 + hash;
  }
  if (me.state && other.state && me.state === other.state) {
    let hash = 0;
    for (let i = 0; i < other.uid.length; i++) hash = (hash * 31 + other.uid.charCodeAt(i)) % 180;
    return 25 + hash;
  }
  let hash = 0;
  for (let i = 0; i < other.uid.length; i++) hash = (hash * 31 + other.uid.charCodeAt(i)) % 1200;
  return 260 + hash;
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  currentUser,
  users,
  mapsApiKey = '',
  blockedIds,
  connectedIds,
  pendingSentIds,
  followingIds,
  initialFilters,
  onOpenChat,
  onStartCall,
  onSendFriendRequest,
  onToggleFollow,
  onInspectProfile,
  onStartLiveMatch,
}) => {
  const [searchTerm, setSearchTerm] = useState(initialFilters?.searchTerm || '');
  const [countryFilter, setCountryFilter] = useState('India');
  const [stateFilter, setStateFilter] = useState(initialFilters?.state || 'All');
  const [districtFilter, setDistrictFilter] = useState('All');
  const [cityQuery, setCityQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState(initialFilters?.language || 'All');
  const [genderFilter, setGenderFilter] = useState<'any' | 'male' | 'female'>(
    initialFilters?.preferredGender || 'any'
  );
  const [distanceFilter, setDistanceFilter] = useState<string>('All India');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [showMap, setShowMap] = useState(true);

  const districts = useMemo(() => {
    if (countryFilter !== 'India' || stateFilter === 'All') return [];
    return INDIAN_STATES_AND_UTS[stateFilter] || [];
  }, [countryFilter, stateFilter]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const cq = cityQuery.trim().toLowerCase();

    return users.filter((u) => {
      if (u.uid === currentUser.uid) return false;
      if (u.accountStatus !== 'active') return false;
      if (blockedIds.has(u.uid)) return false;

      // 18+ safety separation
      if (currentUser.ageVerified18Plus && !u.ageVerified18Plus) return false;
      if (!currentUser.ageVerified18Plus && u.ageVerified18Plus) return false;

      if (distanceFilter !== 'All India') {
        if (u.hideLocationDiscovery) return false;
        const maxKm = Number.parseInt(distanceFilter, 10);
        if (Number.isFinite(maxKm) && estimateApproxKm(currentUser, u) > maxKm) {
          return false;
        }
      }

      if (countryFilter !== 'All' && u.country !== countryFilter) return false;
      if (countryFilter === 'India' && stateFilter !== 'All' && u.state !== stateFilter) {
        return false;
      }
      if (districtFilter !== 'All' && u.district !== districtFilter) return false;
      if (languageFilter !== 'All' && u.language !== languageFilter) return false;
      if (genderFilter !== 'any' && u.gender !== genderFilter) return false;
      if (onlineOnly && (!u.isOnline || u.privacy?.showOnlineStatus === false)) return false;

      if (cq) {
        const areaText = `${u.city} ${u.district} ${u.state}`.toLowerCase();
        if (!areaText.includes(cq)) return false;
      }

      if (q) {
        const text = `${u.fullName} ${u.username} ${u.bio || ''} ${(u.interests || []).join(' ')} ${u.city} ${u.district} ${u.state}`.toLowerCase();
        if (!text.includes(q)) return false;
      }

      return true;
    });
  }, [
    users,
    currentUser,
    blockedIds,
    countryFilter,
    stateFilter,
    districtFilter,
    languageFilter,
    genderFilter,
    distanceFilter,
    onlineOnly,
    cityQuery,
    searchTerm,
  ]);

  const setMyRegion = () => {
    setCountryFilter(currentUser.country);
    if (currentUser.country === 'India') {
      setStateFilter(currentUser.state);
      setDistrictFilter(currentUser.district);
    } else {
      setStateFilter('All');
      setDistrictFilter('All');
    }
  };

  const resetFilters = () => {
    setSearchTerm('');
    setCountryFilter('All');
    setStateFilter('All');
    setDistrictFilter('All');
    setCityQuery('');
    setLanguageFilter('All');
    setOnlineOnly(false);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            State & District Discovery
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Connect across all 28 Indian states, 8 union territories, and global cities. Exact
            addresses are never exposed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              showMap
                ? 'border-[#6C4DFF] bg-[#6C4DFF] text-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {showMap ? <LayoutGrid className="h-3.5 w-3.5" /> : <MapIcon className="h-3.5 w-3.5" />}
            {showMap ? 'Map Active' : 'Show Google Map'}
          </button>
          <button
            onClick={setMyRegion}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 whitespace-nowrap"
          >
            <MapPin className="h-3.5 w-3.5" />
            Near My District
          </button>
          <button
            onClick={resetFilters}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Reset
          </button>
        </div>
      </div>

      {!currentUser.ageVerified18Plus && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-800 dark:text-amber-300">
          <ShieldCheck className="h-5 w-5 shrink-0" />
          <span>
            You are under 18. Calling and adult regional discovery are restricted for your safety.
          </span>
        </div>
      )}

      {/* Filter Controls */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, @username, bio..."
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <select
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setStateFilter('All');
              setDistrictFilter('All');
            }}
            aria-label="Filter by country"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
          >
            <option value="All">All Countries</option>
            {GLOBAL_COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={stateFilter}
            disabled={countryFilter !== 'India'}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setDistrictFilter('All');
            }}
            aria-label="Filter by Indian state or union territory"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white disabled:opacity-50"
          >
            <option value="All">All States & Union Territories</option>
            {ALL_INDIAN_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={districtFilter}
            disabled={districts.length === 0}
            onChange={(e) => setDistrictFilter(e.target.value)}
            aria-label="Filter by district"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white disabled:opacity-50"
          >
            <option value="All">All Districts</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
          <input
            type="text"
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder="City or nearby area..."
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
          />

          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value as 'any' | 'male' | 'female')}
            aria-label="Filter by Boy or Girl"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
          >
            <option value="any">Boy & Girl (All)</option>
            <option value="male">Boys Only (Ladka)</option>
            <option value="female">Girls Only (Ladki)</option>
          </select>

          <select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            aria-label="Filter by language"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
          >
            <option value="All">All Languages</option>
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>

          <label className="min-h-[44px] flex items-center gap-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlineOnly}
              onChange={(e) => setOnlineOnly(e.target.checked)}
              className="h-4 w-4 rounded accent-[#6C4DFF]"
            />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Show online users only
            </span>
          </label>
        </div>

        {/* Nearby People Distance Radius Chips (Approximate Privacy-Safe Range) */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-500 mr-1">Nearby Radius:</span>
          {DISTANCE_RADII.map((radius) => (
            <button
              key={radius}
              type="button"
              onClick={() => setDistanceFilter(radius)}
              className={`min-h-[34px] rounded-xl px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                distanceFilter === radius
                  ? 'bg-[#6C4DFF] text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {radius}
            </button>
          ))}
        </div>
      </motion.section>

      {/* Regional Live Match Bar */}
      {onStartLiveMatch && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-3.5"
        >
          <div>
            <p className="text-sm font-semibold text-indigo-950 dark:text-white">
              Live Call{' '}
              {genderFilter === 'female' ? '(Girls)' : genderFilter === 'male' ? '(Boys)' : ''}
              {' · '}
              {countryFilter === 'India' && stateFilter !== 'All'
                ? `${districtFilter !== 'All' ? `${districtFilter}, ` : ''}${stateFilter}`
                : 'Across All Indian States & Districts'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Start an instant Voice or HD Video call in the selected state & district with 1 tap.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onStartLiveMatch('audio', {
                  state: countryFilter === 'India' && stateFilter !== 'All' ? stateFilter : undefined,
                  district:
                    countryFilter === 'India' && districtFilter !== 'All'
                      ? districtFilter
                      : undefined,
                  preferredGender: genderFilter,
                  myGender: currentUser.gender,
                })
              }
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Voice Call</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onStartLiveMatch('video', {
                  state: countryFilter === 'India' && stateFilter !== 'All' ? stateFilter : undefined,
                  district:
                    countryFilter === 'India' && districtFilter !== 'All'
                      ? districtFilter
                      : undefined,
                  preferredGender: genderFilter,
                  myGender: currentUser.gender,
                })
              }
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
            >
              <Video className="h-3.5 w-3.5" />
              <span>Video Call</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* Interactive Google Maps Regional View */}
      {showMap && (
        <motion.section
          initial={{ opacity: 0, y: 20, scale: 0.99 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5"
        >
          <IndiaRegionalMap
            apiKey={mapsApiKey}
            selectedState={stateFilter}
            selectedDistrict={districtFilter}
            preferredGender={genderFilter}
            myGender={currentUser.gender}
            filteredUsers={filteredUsers}
            onStartLiveMatch={onStartLiveMatch}
          />
        </motion.section>
      )}

      {/* Results Grid */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
          Showing {filteredUsers.length} {filteredUsers.length === 1 ? 'person' : 'people'}
        </p>
      </div>

      {filteredUsers.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
            No profiles match these filters
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Try clearing the district or language filter to see more members across India and
            worldwide.
          </p>
          <button
            onClick={resetFilters}
            className="mt-4 min-h-[44px] rounded-xl bg-[#6C4DFF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#5938EE]"
          >
            Show All Regions
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredUsers.map((user, idx) => {
            const isConnected = connectedIds.has(user.uid);
            const isSent = pendingSentIds.has(user.uid);
            const isFollowing = followingIds.has(user.uid);
            const showOnline = user.privacy?.showOnlineStatus !== false;
            const canCall =
              currentUser.ageVerified18Plus &&
              user.ageVerified18Plus &&
              (user.privacy?.allowCallsFrom !== 'connections_only' || isConnected);
            const canMsg =
              user.privacy?.allowMessagesFrom !== 'connections_only' || isConnected;

            return (
              <motion.article
                key={user.uid}
                initial={{ opacity: 0, y: 20, scale: 0.98 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 'some' }}
                whileHover={{ y: -4 }}
                transition={{
                  duration: 0.36,
                  delay: Math.min((idx % 6) * 0.04, 0.2),
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-[#6C4DFF]/50 hover:shadow-md transition-all"
              >
                <div>
                  <button
                    onClick={() => onInspectProfile(user)}
                    className="flex items-start gap-3.5 text-left w-full"
                  >
                    <Avatar
                      name={user.fullName}
                      photoURL={user.photoURL}
                      size="md"
                      isOnline={user.isOnline}
                      showOnline={showOnline}
                      isVerified={user.isVerified}
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{user.fullName}</span>
                        {(user.referralCount ?? 0) >= 3 && (
                          <Award
                            aria-label="Circle Ambassador"
                            className="h-3.5 w-3.5 text-amber-500 shrink-0"
                          />
                        )}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                        @{user.username} · {user.language}
                        {user.moodStatus ? ` · ${user.moodStatus}` : ''}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 truncate">
                        {user.hideLocationDiscovery
                          ? `${user.state} · Approx location hidden`
                          : `${user.city}, ${user.district} · ~${estimateApproxKm(currentUser, user)} km away`}
                      </p>
                    </div>
                  </button>

                  {user.voiceIntroUrl && (
                    <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 px-3 py-1.5">
                      <Volume2 className="h-3.5 w-3.5 text-[#6C4DFF] shrink-0" />
                      <audio controls src={user.voiceIntroUrl} className="w-full h-7" />
                    </div>
                  )}

                  {user.bio && (
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                      {user.bio}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {isConnected ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 px-1.5">
                        <UserCheck className="h-4 w-4" />
                        Friends
                      </span>
                    ) : isSent ? (
                      <span className="text-xs text-slate-500 px-1.5">Requested</span>
                    ) : (
                      <button
                        onClick={() => onSendFriendRequest(user)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Connect
                      </button>
                    )}

                    <button
                      onClick={() => onToggleFollow(user)}
                      className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {canMsg && (
                      <button
                        onClick={() => onOpenChat(user)}
                        aria-label={`Message ${user.fullName}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#3287FF] text-white hover:bg-blue-600"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                    )}
                    {canCall && (
                      <>
                        <button
                          onClick={() => onStartCall(user, 'audio')}
                          aria-label={`Audio call ${user.fullName}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Phone className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => onStartCall(user, 'video')}
                          aria-label={`Video call ${user.fullName}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#6C4DFF] text-white hover:bg-[#5938EE]"
                        >
                          <Video className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
};
