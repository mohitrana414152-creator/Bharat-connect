import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Crown,
  Download,
  ExternalLink,
  PhoneOff,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import {
  fetchPaymentIntent,
  FREE_CALL_LIMIT,
  type PaymentIntentPayload,
  upgradeCallingPlan,
} from '../services/connectService';
import type { CallSession, UserProfile } from '../types';
import { CallUsageChart } from './CallUsageChart';

interface PaymentPlanContentProps {
  currentUser: UserProfile;
  calls?: CallSession[];
  reason?: 'limit_reached' | 'voluntary';
  onUpgraded: (updatedUser: UserProfile) => void;
  onClose?: () => void;
}

const PLANS = [
  {
    id: 'starter_20' as const,
    name: 'Starter Pass',
    price: '₹20',
    amount: 20,
    duration: '7 Days',
    detail: 'Unlimited voice & HD video calls for a full week',
  },
  {
    id: 'pro_50' as const,
    name: 'Monthly Pro',
    price: '₹50',
    amount: 50,
    duration: '30 Days',
    detail: 'Best value · Full month unlimited calling & priority HD video',
  },
];

export const PaymentPlanContent: React.FC<PaymentPlanContentProps> = ({
  currentUser,
  calls = [],
  reason = 'voluntary',
  onUpgraded,
  onClose,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<'starter_20' | 'pro_50'>('starter_20');
  const [paymentIntent, setPaymentIntent] = useState<PaymentIntentPayload | null>(null);
  const [loadingIntent, setLoadingIntent] = useState(true);
  const [utr, setUtr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);
  const [launchedApp, setLaunchedApp] = useState<string | null>(null);
  const [returnedFromApp, setReturnedFromApp] = useState<string | null>(null);
  const [activatedMessage, setActivatedMessage] = useState<string | null>(null);

  const utrInputRef = useRef<HTMLInputElement | null>(null);

  const callsUsed = currentUser.callsUsed ?? 0;
  const isPro = currentUser.planTier === 'pro';

  const envFlags = useMemo(() => {
    if (typeof window === 'undefined') {
      return { isAndroid: false, isIOS: false, isMobile: false, inIframe: false };
    }
    const ua = navigator.userAgent || '';
    const isAndroid = /Android/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    let inIframe = false;
    try {
      inIframe = window.self !== window.top;
    } catch {
      inIframe = true;
    }
    return { isAndroid, isIOS, isMobile: isAndroid || isIOS, inIframe };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingIntent(true);
    fetchPaymentIntent(selectedPlan)
      .then((payload) => {
        if (!cancelled) {
          setPaymentIntent(payload);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPaymentIntent(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingIntent(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPlan]);

  // Detect return from external UPI app (PhonePe / Google Pay / Paytm) and focus UTR input
  useEffect(() => {
    if (!launchedApp) return;
    const onReturn = () => {
      if (document.visibilityState === 'visible') {
        setReturnedFromApp(launchedApp);
        setLaunchedApp(null);
        window.setTimeout(() => {
          utrInputRef.current?.focus();
          utrInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 180);
      }
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [launchedApp]);

  const activePlanObj = PLANS.find((p) => p.id === selectedPlan) || PLANS[0];

  const handleUpiAppClick = (appName: string) => {
    setError(null);
    setReturnedFromApp(null);
    setLaunchedApp(appName);
    if (!envFlags.isMobile) {
      setLaunchNotice(
        `${appName} aapke mobile phone par seedhe open hota hai. Desktop par left side wala QR code ${appName} se scan karein, ya mobile browser mein open karke pay karein.`
      );
      return;
    }
    setLaunchNotice(
      `Seedhe ${appName} (${activePlanObj.price}) khul raha hai — payment complete karke waapas aayein aur neeche 12-digit UTR daalein.`
    );
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanUtr = utr.trim().replace(/[^a-zA-Z0-9]/g, '');
    if (cleanUtr.length < 6) {
      setError('Payment karne ke baad kam se kam 6 digit/letter ka UTR ya Transaction ID daalein.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await upgradeCallingPlan(currentUser.uid, selectedPlan, cleanUtr);
      setActivatedMessage(
        `${activePlanObj.name} (${activePlanObj.price}) activate ho gaya hai! Ab unlimited voice & video calling chalu hai.`
      );
      setReturnedFromApp(null);
      onUpgraded(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify transaction reference.');
    } finally {
      setSubmitting(false);
    }
  };

  // In iframes, link to top-level /api/payment/launch (target="_blank") which escapes iframe blocks and launches the exact chosen UPI app directly.
  const phonepeHref = paymentIntent
    ? envFlags.inIframe
      ? paymentIntent.launchUrls?.phonepe || `/api/payment/launch?app=phonepe&planId=${selectedPlan}`
      : envFlags.isAndroid
        ? paymentIntent.androidPhonepeIntent
        : paymentIntent.phonepeUrl
    : '#';

  const gpayHref = paymentIntent
    ? envFlags.inIframe
      ? paymentIntent.launchUrls?.gpay || `/api/payment/launch?app=gpay&planId=${selectedPlan}`
      : envFlags.isAndroid
        ? paymentIntent.androidGpayIntent
        : paymentIntent.gpayUrl
    : '#';

  const paytmHref = paymentIntent
    ? envFlags.inIframe
      ? paymentIntent.launchUrls?.paytm || `/api/payment/launch?app=paytm&planId=${selectedPlan}`
      : envFlags.isAndroid
        ? paymentIntent.androidPaytmIntent
        : paymentIntent.paytmUrl
    : '#';

  const anyUpiHref = paymentIntent
    ? envFlags.inIframe
      ? paymentIntent.launchUrls?.upi || `/api/payment/launch?app=upi&planId=${selectedPlan}`
      : paymentIntent.upiUrl
    : '#';

  const linkTarget = envFlags.inIframe ? '_blank' : '_top';
  const qrImageSrc = paymentIntent?.qrDataUrl || '/assets/payment_qr.png';

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/src/assets/images/upgrade_pro_emblem_1795959721945.jpg"
            alt="BharatConnect Pro Emblem"
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div>
            <h2
              id="upgrade-plan-title"
              className="font-display text-xl font-bold text-[#10152F] dark:text-white [text-wrap:balance]"
            >
              {reason === 'limit_reached'
                ? '10 Free Calls Completed'
                : isPro
                  ? 'BharatConnect Pro Active'
                  : 'Upgrade Plans (₹20 / ₹50) & Usage'}
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {reason === 'limit_reached'
                ? `You have used ${callsUsed} of ${FREE_CALL_LIMIT} free calls. Choose ₹20 or ₹50 below to continue calling.`
                : 'Select your UPI app to jump directly to PhonePe, Google Pay, Paytm, or scan the QR.'}
            </p>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {reason === 'limit_reached' && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:text-amber-300">
          <PhoneOff className="h-4 w-4 shrink-0" />
          <span className="tabular-nums">
            Free calling paused after {callsUsed}/{FREE_CALL_LIMIT} calls. Text chat remains free.
          </span>
        </div>
      )}

      {activatedMessage && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{activatedMessage}</span>
        </motion.div>
      )}

      {/* Interactive Recharts Usage Graph */}
      <CallUsageChart currentUser={currentUser} calls={calls} />

      {/* 2 Simple Affordable Plans: ₹20 and ₹50 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {PLANS.map((plan) => {
          const active = selectedPlan === plan.id;
          return (
            <motion.button
              key={plan.id}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setSelectedPlan(plan.id)}
              className={`text-left rounded-2xl border p-4 sm:p-5 transition-colors ${
                active
                  ? 'border-[#6C4DFF] bg-indigo-50/70 dark:bg-indigo-950/35 dark:border-[#6C4DFF]'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-base font-bold text-[#10152F] dark:text-white">
                  {plan.name}
                </span>
                {active && <Check className="h-4 w-4 text-[#6C4DFF] shrink-0" />}
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <p className="font-display text-3xl font-bold text-[#10152F] dark:text-white tabular-nums">
                  {plan.price}
                </p>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  / {plan.duration}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{plan.detail}</p>
            </motion.button>
          );
        })}
      </div>

      {/* Direct UPI App Payment Buttons + Amount-Locked QR Code */}
      <div className="pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 items-start">
        <div className="mx-auto md:mx-0 flex flex-col items-center">
          <div className="relative p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white shadow-sm overflow-hidden">
            <img
              src={qrImageSrc}
              alt={`Scan to pay ${activePlanObj.price} via UPI`}
              referrerPolicy="no-referrer"
              className={`h-48 w-48 object-contain select-none transition-opacity ${
                loadingIntent ? 'opacity-60' : 'opacity-100'
              }`}
            />
            <motion.div
              aria-hidden="true"
              animate={{ y: [0, 184, 0] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute left-3 right-3 top-3 h-0.5 bg-[#6C4DFF]/80 shadow-sm"
            />
          </div>

          <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
            <QrCode className="h-3.5 w-3.5 text-[#6C4DFF]" />
            <span>Amount pre-filled: {activePlanObj.price}</span>
          </div>

          <a
            href={qrImageSrc}
            download={`BharatConnect-QR-${activePlanObj.amount}.png`}
            className="mt-2.5 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-[#3287FF]" />
            <span>Download QR (Gallery Pay)</span>
          </a>
        </div>

        <div className="space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#10152F] dark:text-white flex items-center gap-2">
              <Crown className="h-4 w-4 text-[#6C4DFF]" />
              <span>Tap App to Pay Directly ({activePlanObj.price})</span>
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Jis app ko choose karenge (PhonePe, Google Pay, Paytm, ya Any UPI), seedhe usi app par{' '}
              <strong className="text-[#10152F] dark:text-white">{activePlanObj.price}</strong> pay screen khulegi. Payment ke baad UTR daalein.
            </p>
          </div>

          {/* Direct App Launch Buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={phonepeHref}
              target={linkTarget}
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!paymentIntent) e.preventDefault();
                handleUpiAppClick('PhonePe');
              }}
              className="min-h-[48px] inline-flex items-center justify-between gap-2 rounded-xl bg-[#5F259F] hover:bg-[#4e1d84] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0" />
                <span>PhonePe</span>
              </span>
              <ArrowUpRight className="h-4 w-4 opacity-80 shrink-0" />
            </a>

            <a
              href={gpayHref}
              target={linkTarget}
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!paymentIntent) e.preventDefault();
                handleUpiAppClick('Google Pay');
              }}
              className="min-h-[48px] inline-flex items-center justify-between gap-2 rounded-xl bg-[#10152F] hover:bg-[#192149] dark:bg-slate-800 dark:hover:bg-slate-700 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Smartphone className="h-4 w-4 shrink-0" />
                <span>Google Pay</span>
              </span>
              <ArrowUpRight className="h-4 w-4 opacity-80 shrink-0" />
            </a>

            <a
              href={paytmHref}
              target={linkTarget}
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!paymentIntent) e.preventDefault();
                handleUpiAppClick('Paytm');
              }}
              className="min-h-[48px] inline-flex items-center justify-between gap-2 rounded-xl bg-[#00BAF2] hover:bg-[#00a2d4] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 shadow-sm transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Smartphone className="h-4 w-4 shrink-0" />
                <span>Paytm</span>
              </span>
              <ArrowUpRight className="h-4 w-4 opacity-80 shrink-0" />
            </a>

            <a
              href={anyUpiHref}
              target={linkTarget}
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!paymentIntent) e.preventDefault();
                handleUpiAppClick('UPI App');
              }}
              className="min-h-[48px] inline-flex items-center justify-between gap-2 rounded-xl border border-[#6C4DFF]/40 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#6C4DFF] dark:text-indigo-200 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <ExternalLink className="h-4 w-4 shrink-0" />
                <span>Other UPI</span>
              </span>
              <ArrowUpRight className="h-4 w-4 opacity-80 shrink-0" />
            </a>
          </div>

          {returnedFromApp && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200"
            >
              Welcome back from {returnedFromApp}! Neeche apna 12-digit UTR / Transaction ID daal kar plan activate karein.
            </motion.div>
          )}

          {launchNotice && !returnedFromApp && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 px-3.5 py-2.5 text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
              {launchNotice}
            </div>
          )}

          {/* UTR / Transaction Verification Form */}
          <form onSubmit={handleActivate} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Step 2: Payment ke baad UTR / Transaction ID daalein
              </label>
              <input
                ref={utrInputRef}
                type="text"
                required
                minLength={6}
                maxLength={24}
                value={utr}
                onChange={(e) => setUtr(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                placeholder="e.g. 432198765432 (12-digit UTR)"
                className={`mt-1.5 w-full min-h-[44px] rounded-xl border bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-sm text-[#10152F] dark:text-white focus:outline-none tabular-nums ${
                  returnedFromApp
                    ? 'border-emerald-500 ring-2 ring-emerald-500/30'
                    : 'border-slate-300 dark:border-slate-700 focus:border-[#6C4DFF]'
                }`}
              />
            </div>

            <motion.button
              type="submit"
              whileTap={{ scale: 0.98 }}
              disabled={submitting}
              className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Verifying Payment...'
                  : `Verify & Activate (${activePlanObj.price})`}
              </span>
            </motion.button>
          </form>
        </div>
      </div>
    </div>
  );
};

interface UpgradePlanModalProps {
  currentUser: UserProfile;
  calls?: CallSession[];
  reason?: 'limit_reached' | 'voluntary';
  onClose: () => void;
  onUpgraded: (updatedUser: UserProfile) => void;
}

export const UpgradePlanModal: React.FC<UpgradePlanModalProps> = ({
  currentUser,
  calls = [],
  reason = 'voluntary',
  onClose,
  onUpgraded,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-plan-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#10152F]/75 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 14 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-7 my-6 shadow-2xl"
      >
        <PaymentPlanContent
          currentUser={currentUser}
          calls={calls}
          reason={reason}
          onClose={onClose}
          onUpgraded={onUpgraded}
        />
      </motion.div>
    </div>
  );
};
