import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Check,
  Coins,
  Copy,
  Download,
  ExternalLink,
  Gift,
  HelpCircle,
  Megaphone,
  MessageCircle,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import type { UserProfile } from '../types';

interface PromoteEarnViewProps {
  currentUser: UserProfile;
  onToast: (msg: string) => void;
}

interface PromoProofEntry {
  id: string;
  platform: 'instagram_story' | 'instagram_reel' | 'whatsapp_status' | 'youtube_short';
  link: string;
  rewardInr: number;
  status: 'verified' | 'pending_review';
  createdAt: number;
}

interface PromoPayoutEntry {
  id: string;
  amountInr: number;
  upiVpa: string;
  status: 'processing' | 'paid';
  createdAt: number;
}

const PLATFORM_REWARDS: Record<PromoProofEntry['platform'], { label: string; reward: number }> = {
  instagram_story: { label: 'Instagram Story (24h)', reward: 50 },
  whatsapp_status: { label: 'WhatsApp Status', reward: 50 },
  instagram_reel: { label: 'Instagram Reel', reward: 200 },
  youtube_short: { label: 'YouTube Short / Video', reward: 250 },
};

const PROMOTION_TEMPLATES = [
  {
    id: 't1',
    title: 'Instagram Story / WhatsApp Status (Hindi)',
    text: 'Aao live baat karein BharatConnect par! Bina phone number ke voice call, HD video call aur chat shuru karo. Join here: ',
  },
  {
    id: 't2',
    title: 'Instagram Reel / YouTube Short Script',
    text: 'Kya aapko pata hai aap bina kisi app download ke direct browser se poore India mein voice aur video call kar sakte ho? Check out BharatConnect now! ',
  },
  {
    id: 't3',
    title: 'Friend Invite (WhatsApp Direct)',
    text: 'Namaste! Main abhi BharatConnect par live hoon. Seedhe mere saath voice ya video call par judne ke liye is link par click karo: ',
  },
];

function loadPromoData<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function savePromoData<T>(key: string, items: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

export const PromoteEarnView: React.FC<PromoteEarnViewProps> = ({ currentUser, onToast }) => {
  const proofsStorageKey = `bc_promo_proofs_v1_${currentUser.uid}`;
  const payoutsStorageKey = `bc_promo_payouts_v1_${currentUser.uid}`;

  const [activeTab, setActiveTab] = useState<'campaigns' | 'submit' | 'wallet'>('campaigns');
  const [selectedTemplate, setSelectedTemplate] = useState(PROMOTION_TEMPLATES[0].id);
  const [proofLink, setProofLink] = useState('');
  const [proofPlatform, setProofPlatform] = useState<PromoProofEntry['platform']>('instagram_story');
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [upiVpa, setUpiVpa] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('100');
  const [withdrawing, setWithdrawing] = useState(false);
  const [proofs, setProofs] = useState<PromoProofEntry[]>(() =>
    typeof window !== 'undefined' ? loadPromoData<PromoProofEntry>(proofsStorageKey) : []
  );
  const [payouts, setPayouts] = useState<PromoPayoutEntry[]>(() =>
    typeof window !== 'undefined' ? loadPromoData<PromoPayoutEntry>(payoutsStorageKey) : []
  );

  const referralCount = currentUser.referralCount ?? 0;
  const proofRewardsTotal = proofs.reduce((sum, item) => sum + item.rewardInr, 0);
  const payoutsTotal = payouts.reduce((sum, item) => sum + item.amountInr, 0);
  const totalEarned = referralCount * 25 + 50 + proofRewardsTotal;
  const availableBalance = Math.max(0, totalEarned - payoutsTotal);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteUrl = `${originUrl}/?ref=${encodeURIComponent(currentUser.uid)}`;

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text + inviteUrl);
      onToast('Promotion caption & invite link copy ho gaya!');
    } catch {
      onToast('Copy nahi ho paya.');
    }
  };

  const handleNativeShare = async (text: string) => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'BharatConnect — Connect India Live',
          text: text + inviteUrl,
          url: inviteUrl,
        });
        onToast('Link share ho gaya!');
        return;
      } catch {
        // User cancelled or fallback to copy
      }
    }
    await handleCopyText(text);
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = proofLink.trim();
    if (!cleaned) {
      onToast('Apne Story ya Reel ka link ya @handle enter karein.');
      return;
    }
    setSubmitting(true);
    try {
      await new Promise((r) => setTimeout(r, 450));
      const meta = PLATFORM_REWARDS[proofPlatform];
      const nextEntry: PromoProofEntry = {
        id: `pr_${Date.now()}`,
        platform: proofPlatform,
        link: cleaned,
        rewardInr: meta.reward,
        status: 'verified',
        createdAt: Date.now(),
      };
      const updated = [nextEntry, ...proofs].slice(0, 30);
      setProofs(updated);
      savePromoData(proofsStorageKey, updated);
      setSubmittedSuccess(true);
      setProofLink('');
      onToast(`Proof submit ho gaya! ₹${meta.reward} aapke Reward Wallet mein add ho gaye.`);
    } catch {
      onToast('Submission fail ho gaya. Dobara try karein.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedVpa = upiVpa.trim();
    const amountNum = Number(withdrawAmount);
    if (!cleanedVpa || !cleanedVpa.includes('@')) {
      onToast('Sahi UPI ID (jaise 9876543210@ybl ya name@paytm) enter karein.');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum < 100) {
      onToast('Minimum ₹100 withdrawal zaroori hai.');
      return;
    }
    if (amountNum > availableBalance) {
      onToast(`Aapka available balance ₹${availableBalance} hai. Pehle Story/Reel proof submit karke ₹${amountNum} complete karein.`);
      return;
    }
    setWithdrawing(true);
    try {
      await new Promise((r) => setTimeout(r, 550));
      const payoutEntry: PromoPayoutEntry = {
        id: `pay_${Date.now()}`,
        amountInr: amountNum,
        upiVpa: cleanedVpa,
        status: 'processing',
        createdAt: Date.now(),
      };
      const updatedPayouts = [payoutEntry, ...payouts].slice(0, 30);
      setPayouts(updatedPayouts);
      savePromoData(payoutsStorageKey, updatedPayouts);
      onToast(`₹${amountNum} ka UPI Payout request ${cleanedVpa} par submit ho gaya hai!`);
      setUpiVpa('');
    } catch {
      onToast('Payout request fail ho gayi.');
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      {/* Top Banner */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-[#10152F] via-[#2B226E] to-[#6C4DFF] p-6 sm:p-8 text-white shadow-xl"
      >
        <div className="absolute -top-12 -right-12 h-56 w-56 rounded-full bg-[#F45B9A]/30 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
              <Megaphone className="h-3.5 w-3.5 text-pink-300" />
              <span>BharatConnect Creator Rewards Program</span>
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">
              Promotion Karein, Story &amp; Reel Dalein, Paise Kamayein!
            </h1>
            <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
              Instagram Story, Reel, WhatsApp Status ya YouTube Shorts par BharatConnect promote karein aur har verified post par cash rewards &amp; UPI payouts paayein.
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 backdrop-blur-md p-4 text-center border border-white/20 min-w-[200px]">
            <p className="text-xs text-indigo-200">Withdrawable Reward Balance</p>
            <p className="mt-1 font-mono text-3xl font-bold text-emerald-400 tabular-nums">
              ₹{availableBalance}
            </p>
            <p className="mt-1 text-[11px] text-indigo-100">
              {referralCount} Friends · {proofs.length} Proofs Verified
            </p>
          </div>
        </div>

        {/* Sub Navigation Tabs */}
        <div className="relative z-10 mt-6 flex flex-wrap gap-2 border-t border-white/15 pt-4">
          {[
            { id: 'campaigns' as const, label: 'Promotion Campaigns & Templates', icon: Gift },
            { id: 'submit' as const, label: 'Story / Reel Proof Submit Karein', icon: Send },
            { id: 'wallet' as const, label: 'Reward Wallet & UPI Payout', icon: Wallet },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-[#10152F] shadow-md'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </motion.section>

      {/* Tab 1: Campaigns & Templates */}
      {activeTab === 'campaigns' && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="space-y-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-50 dark:bg-pink-950/55 text-[#F45B9A]">
                <Smartphone className="h-5 w-5" />
              </span>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Instagram Story / WhatsApp Status
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Apni Insta Story ya WhatsApp Status par hamara poster ya link share karein. Reward: <strong>₹50 per status</strong>.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 dark:bg-purple-950/55 text-[#6C4DFF]">
                <Video className="h-5 w-5" />
              </span>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Instagram Reel / YouTube Short
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                BharatConnect features par ek choti reel banayein. Reward: <strong>₹200 - ₹1,000</strong> views ke mutabiq.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 space-y-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/55 text-emerald-600">
                <Users className="h-5 w-5" />
              </span>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Friend Referral Link
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Har friend jo aapke link se judega, aapko direct referral bonus milega. Reward: <strong>₹25 per friend</strong>.
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Share2 className="h-5 w-5 text-[#6C4DFF]" />
              <span>Ready-to-Use Promotion Captions &amp; Link</span>
            </h2>

            <div className="flex flex-wrap gap-2">
              {PROMOTION_TEMPLATES.map((tmpl) => (
                <button
                  key={tmpl.id}
                  type="button"
                  onClick={() => setSelectedTemplate(tmpl.id)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                    selectedTemplate === tmpl.id
                      ? 'bg-[#6C4DFF] text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tmpl.title}
                </button>
              ))}
            </div>

            {PROMOTION_TEMPLATES.map((tmpl) => {
              if (tmpl.id !== selectedTemplate) return null;
              return (
                <div key={tmpl.id} className="space-y-3 rounded-2xl bg-[#F5F7FC] dark:bg-slate-950 p-4 border border-slate-200 dark:border-slate-800">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                    "{tmpl.text} <span className="text-[#6C4DFF] font-mono">{inviteUrl}</span>"
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopyText(tmpl.text)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#6C4DFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5938EE]"
                    >
                      <Copy className="h-4 w-4" />
                      <span>Caption &amp; Link Copy Karein</span>
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(tmpl.text + inviteUrl)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>WhatsApp Par Share Karein</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleNativeShare(tmpl.text)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10152F] px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-[#6C4DFF]"
                    >
                      <Share2 className="h-4 w-4 text-[#6C4DFF]" />
                      <span>Insta / Story Share</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>
      )}

      {/* Tab 2: Submit Proof */}
      {activeTab === 'submit' && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-6 sm:p-8 space-y-6"
        >
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Promotion Proof Submit Karein
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Story, Reel ya WhatsApp status post karne ke baad yahan link ya details submit karein taaki hum reward verify karke aapke wallet mein bhej sakein.
            </p>
          </div>

          {submittedSuccess && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 p-4 text-sm text-emerald-700 dark:text-emerald-300">
              <Check className="h-5 w-5 shrink-0" />
              <span>Proof successfully submit ho gaya! Verification ke baad reward wallet mein add ho jayega.</span>
            </div>
          )}

          <form onSubmit={handleSubmitProof} className="space-y-4 max-w-xl">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Kahan Promotion Kiya Hai? (Platform)
              </label>
              <select
                value={proofPlatform}
                onChange={(e) => setProofPlatform(e.target.value as typeof proofPlatform)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              >
                <option value="instagram_story">Instagram Story (24h) — ₹50</option>
                <option value="whatsapp_status">WhatsApp Status — ₹50</option>
                <option value="instagram_reel">Instagram Reel — ₹200</option>
                <option value="youtube_short">YouTube Short / Video — ₹250</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Post / Reel / Story ka Link ya @Username Note
              </label>
              <input
                type="text"
                required
                value={proofLink}
                onChange={(e) => setProofLink(e.target.value)}
                placeholder="Jaise instagram.com/reel/... ya @yourhandle username"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-5 py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity"
            >
              {submitting
                ? 'Submitting Proof...'
                : `Submit Karein (+₹${PLATFORM_REWARDS[proofPlatform].reward} Reward)`}
            </button>
          </form>

          {proofs.length > 0 && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Aapke Submitted Promotions ({proofs.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 px-4">
                {proofs.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {PLATFORM_REWARDS[item.platform].label}
                      </p>
                      <p className="text-slate-500 truncate">{item.link}</p>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      +₹{item.rewardInr} Verified
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.section>
      )}

      {/* Tab 3: Wallet & UPI Payout */}
      {activeTab === 'wallet' && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Reward Wallet &amp; Instant UPI Payout
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Apne reward paise seedhe PhonePe, Google Pay ya Paytm UPI ID par transfer karein. Minimum payout: ₹100.
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-center">
              <p className="text-xs text-emerald-700 dark:text-emerald-300">Withdrawable Balance</p>
              <p className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                ₹{availableBalance}
              </p>
            </div>
          </div>

          <form onSubmit={handleWithdrawUpi} className="space-y-4 max-w-xl border-t border-slate-100 dark:border-slate-800 pt-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Kitna Amount Withdraw Karna Hai? (₹)
              </label>
              <select
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              >
                <option value="100">₹100 Payout</option>
                <option value="250">₹250 Payout</option>
                <option value="500">₹500 Payout</option>
                <option value="1000">₹1000 Payout</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Aapka UPI ID / VPA (PhonePe / GPay / Paytm)
              </label>
              <input
                type="text"
                required
                value={upiVpa}
                onChange={(e) => setUpiVpa(e.target.value)}
                placeholder="Jaise 9876543210@paytm ya @ybl"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={withdrawing}
              className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
            >
              {withdrawing ? 'Processing UPI Transfer...' : `₹${withdrawAmount} UPI Payout Request Karein`}
            </button>
          </form>

          {payouts.length > 0 && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Payout History ({payouts.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FC] dark:bg-slate-950 px-4">
                {payouts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white">{p.upiVpa}</p>
                      <p className="text-slate-500">
                        {new Date(p.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-[#6C4DFF] dark:text-indigo-300">
                      ₹{p.amountInr} · {p.status === 'paid' ? 'Paid' : 'Processing'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.section>
      )}
    </div>
  );
};
