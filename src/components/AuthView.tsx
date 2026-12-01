import React, { useState } from 'react';
import { ShieldCheck, MessageSquare, Video, MapPin, Globe2, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { PWAInstallButton } from './PWAInstallButton';

export const AuthView: React.FC = () => {
  const { signInWithGoogle, authError, clearAuthError } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [signingIn, setSigningIn] = useState(false);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    clearAuthError();
    await signInWithGoogle();
    setSigningIn(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top 3-zone bar */}
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <img
              src="/src/assets/images/bharatconnect_emblem_1795942570220.jpg"
              alt="BharatConnect logo"
              className="h-9 w-9 rounded-xl object-cover"
            />
            <span className="font-display text-xl font-bold tracking-tight text-indigo-900 dark:text-white">
              BharatConnect
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </button>
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      {/* Main Split Showcase */}
      <main className="mx-auto flex-1 w-full max-w-7xl px-4 sm:px-6 py-10 lg:py-16 flex items-center">
        <div className="grid w-full grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-semibold text-orange-600 dark:text-orange-400">
              Connect India. Connect the World.
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              Real-time messaging, voice, and video across every Indian district.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Discover people by Indian state, district, and language without sharing exact
              residential addresses. Chat live, share media, and connect on encrypted HD voice and
              video calls.
            </p>

            {authError && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
              >
                {authError}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                onClick={handleGoogleLogin}
                disabled={signingIn}
                className="inline-flex min-h-[48px] items-center justify-center gap-3 rounded-xl bg-orange-600 px-6 py-3 text-base font-semibold text-white hover:bg-orange-700 disabled:opacity-60 transition-colors shadow-sm whitespace-nowrap shrink-0"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
              </button>

              <PWAInstallButton />
            </div>

            {/* Clean unboxed feature highlights */}
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-slate-200 dark:border-slate-800 pt-8">
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    All 28 States & 8 UTs
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                    Filter by state, district, city, and 20 Indian languages.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Video className="h-5 w-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    HD WebRTC Calling
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                    Peer-to-peer audio and video with front/rear camera switching.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MessageSquare className="h-5 w-5 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Real-Time Messaging
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                    Replies, typing indicators, read receipts, voice notes & files.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    18+ Safety & Privacy
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                    Protected PII isolation, blocking, reporting, and age gates.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex items-stretch">
            <div className="relative w-full overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900 min-h-[340px]">
              <img
                src="/src/assets/images/bharatconnect_hero_1795942570709.jpg"
                alt="People across India connecting via BharatConnect video calls"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-white">
                <div className="flex items-center gap-2 text-xs font-medium text-orange-300">
                  <Globe2 className="h-4 w-4" />
                  <span>India & Global Diaspora · PWA Ready</span>
                </div>
                <p className="mt-1.5 font-display text-lg sm:text-xl font-semibold">
                  Built for Android, iPhone, Tablet, and Desktop browsers.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
