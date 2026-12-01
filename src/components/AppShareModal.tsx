import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, Link2, QrCode, Share2, Smartphone, X } from 'lucide-react';

interface AppShareModalProps {
  username?: string;
  onClose: () => void;
}

export const AppShareModal: React.FC<AppShareModalProps> = ({ username, onClose }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const targetUrl = `${originUrl}/`;

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(targetUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#1e1b4b', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [targetUrl]);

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
          text: 'Open BharatConnect standalone app to match & call live across all Indian States & Districts without sign-in:',
          url: targetUrl,
        });
        return;
      } catch {
        // Fallback to copy if share dismissed
      }
    }
    await handleCopy();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share BharatConnect App Link & QR"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Share Standalone App Link
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Share your BharatConnect link or scannable QR code — no sign-in or phone number needed.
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

        {/* Scannable QR Card */}
        <div className="flex flex-col items-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5">
          {qrDataUrl ? (
            <div className="rounded-2xl bg-white p-2.5 border border-slate-200 shadow-sm">
              <img
                src={qrDataUrl}
                alt="BharatConnect App QR Code"
                className="h-44 w-44 object-contain"
              />
            </div>
          ) : (
            <div className="flex h-44 w-44 items-center justify-center rounded-2xl bg-white border border-slate-200 text-slate-400">
              <QrCode className="h-10 w-10" />
            </div>
          )}

          {username && (
            <p className="mt-3 text-xs font-semibold text-indigo-800 dark:text-indigo-300">
              Your Live Handle: @{username}
            </p>
          )}
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 text-center break-all">
            {targetUrl}
          </p>
        </div>

        {/* Action Buttons */}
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
            <span>Share Now</span>
          </button>
        </div>

        {/* Standalone Window Launch Link */}
        <a
          href={targetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/50 px-4 py-2.5 text-xs font-semibold text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
        >
          <Smartphone className="h-4 w-4" />
          <span>Open Own Standalone Chrome Tab</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <Link2 className="h-3.5 w-3.5" />
          <span>Opens directly into BharatConnect without phone numbers or sign-in.</span>
        </p>
      </motion.div>
    </div>
  );
};
