import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  MessageCircle,
  Share2,
  Users,
  X,
} from 'lucide-react';

interface AppShareModalProps {
  uid?: string;
  connectNumber?: string;
  username?: string;
  referralCount?: number;
  onClose: () => void;
}

export const AppShareModal: React.FC<AppShareModalProps> = ({
  uid,
  connectNumber,
  username,
  referralCount = 0,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [downloadedCard, setDownloadedCard] = useState(false);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const queryParams = new URLSearchParams();
  if (uid) queryParams.set('ref', uid);
  if (connectNumber) queryParams.set('dial', connectNumber);
  const queryString = queryParams.toString();
  const targetUrl = queryString ? `${originUrl}/?${queryString}` : `${originUrl}/`;

  const whatsappInviteText = encodeURIComponent(
    `Namaste! Main abhi BharatConnect par live hoon — seedhe voice call, video call aur live chat ke liye is link par click karein: ${targetUrl}`
  );
  const whatsappUrl = `https://wa.me/?text=${whatsappInviteText}`;
  const isAmbassador = referralCount >= 3;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'BharatConnect — Instant Voice & Video Across India',
          text: 'Open BharatConnect to match & call live across all Indian States & Districts without sign-in:',
          url: targetUrl,
        });
        return;
      } catch {
        // Fallback to copy if share dismissed
      }
    }
    await handleCopy();
  };

  const handleDownloadStatusCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, '#10152F');
    grad.addColorStop(0.55, '#3E2E9C');
    grad.addColorStop(1, '#6C4DFF');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Subtle decorative glow circles
    ctx.fillStyle = 'rgba(244, 91, 154, 0.22)';
    ctx.beginPath();
    ctx.arc(880, 220, 260, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(50, 135, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(180, 1140, 290, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText('BHARATCONNECT', 90, 175);

    ctx.fillStyle = '#93C5FD';
    ctx.font = '600 32px sans-serif';
    ctx.fillText('Connect India. Connect the World.', 90, 232);

    // Center invite panel
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(90, 340, 900, 630, 42);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 62px sans-serif';
    ctx.fillText('Aao Live Baat Karein!', 145, 470);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '34px sans-serif';
    ctx.fillText('Voice Call · HD Video · All-India Live Chat', 145, 540);
    ctx.fillText('28 States · 8 Union Territories · No Sign-In Needed', 145, 595);

    if (username) {
      ctx.fillStyle = '#F9A8D4';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText(`Join directly with @${username}`, 145, 725);
    }

    ctx.fillStyle = '#93C5FD';
    ctx.font = '600 28px monospace';
    const shortUrl = targetUrl.length > 52 ? `${targetUrl.slice(0, 49)}...` : targetUrl;
    ctx.fillText(shortUrl, 145, 835);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '28px sans-serif';
    ctx.fillText('Tap link to open straight in your mobile browser', 145, 910);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '28px sans-serif';
    ctx.fillText('BharatConnect · Founded by Rohit Rana', 90, 1245);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `bharatconnect-invite-${username || 'status'}.png`;
    a.click();
    setDownloadedCard(true);
    window.setTimeout(() => setDownloadedCard(false), 2500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share BharatConnect Invite Link"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Doston ko Invite Karein &amp; Connect Ho Jao
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Apna link ya WhatsApp Status Invite Card share karein — dost bina login seedhe aapke saath judenge.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Referral Counter + Ambassador Recognition */}
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
            {isAmbassador ? <Award className="h-4 w-4 text-amber-500" /> : <Users className="h-4 w-4" />}
            <span>
              {isAmbassador ? 'Circle Ambassador · Friends Joined' : 'Friends Joined via Your Invite'}
            </span>
          </span>
          <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
            {referralCount}
          </span>
        </div>

        {/* Invite Link Box */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5 text-center">
          {username && (
            <p className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
              Your Live Handle: @{username}
            </p>
          )}
          <p className="text-xs text-slate-600 dark:text-slate-400 break-all">{targetUrl}</p>
        </div>

        {/* Primary Viral Share CTAs */}
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-700 transition-colors"
        >
          <MessageCircle className="h-4 w-4" />
          <span>Invite Friends on WhatsApp</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
          >
            <Share2 className="h-4 w-4" />
            <span>Share Anywhere</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleDownloadStatusCard}
          className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors"
        >
          {downloadedCard ? (
            <>
              <Check className="h-4 w-4 text-emerald-600" />
              <span>Status Poster Downloaded</span>
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              <span>Download WhatsApp Status Invite Card</span>
            </>
          )}
        </button>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <Link2 className="h-3.5 w-3.5" />
          <span>Opens directly into BharatConnect without phone numbers or sign-in.</span>
        </p>
      </motion.div>
    </div>
  );
};
