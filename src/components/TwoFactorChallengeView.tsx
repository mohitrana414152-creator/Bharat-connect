import React, { useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const TwoFactorChallengeView: React.FC = () => {
  const { firebaseUser, verifySessionTotp, logout } = useAuth();
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setChecking(true);
    try {
      const ok = await verifySessionTotp(code);
      if (!ok) {
        setError('Invalid 6-digit code. Check your Authenticator app and try again.');
      }
    } catch {
      setError('Unable to verify code. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Authenticator Verification
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {firebaseUser?.email}
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Enter the 6-digit verification code from your Authenticator app (Google Authenticator,
          Microsoft Authenticator, or Authy) to unlock BharatConnect.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleVerify} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              6-Digit Code
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="mt-1.5 w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 text-center font-mono text-2xl tracking-[0.35em] text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none tabular-nums"
            />
          </div>

          <button
            type="submit"
            disabled={checking || code.length !== 6}
            className="w-full min-h-[48px] rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60 transition-colors"
          >
            {checking ? 'Verifying...' : 'Verify & Continue'}
          </button>
        </form>

        <button
          onClick={() => void logout()}
          className="mt-4 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <LogOut className="h-4 w-4" />
          Sign out and switch account
        </button>
      </div>
    </div>
  );
};
