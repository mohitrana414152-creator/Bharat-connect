import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isInsideFrame = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    if (!showGuide || !appOrigin) return;
    let mounted = true;
    void QRCode.toDataURL(`${appOrigin}/`, {
      width: 196,
      margin: 2,
      color: { dark: '#1e1b4b', light: '#ffffff' },
    })
      .then((url) => {
        if (mounted) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [showGuide, appOrigin]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  const handleCopyAppUrl = async () => {
    try {
      await navigator.clipboard.writeText(`${appOrigin}/`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <>
      <motion.button
        type="button"
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => void handleClick()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 font-semibold shadow-sm ${
          compact ? 'min-h-[40px] px-3 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{isIOS ? 'Add to Phone' : 'Install App'}</span>
      </motion.button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install BharatConnect Standalone App"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="BharatConnect App Icon"
                  className="h-11 w-11 rounded-2xl border border-slate-200 dark:border-slate-700 object-cover shrink-0"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Install BharatConnect App
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Standalone icon on your Home Screen · No browser bar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isInsideFrame && (
              <div className="rounded-2xl border border-[#6C4DFF]/30 bg-[#6C4DFF]/10 dark:bg-[#6C4DFF]/20 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-[#10152F] dark:text-white">
                  Open Standalone App Link First
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  You are viewing inside the studio frame. Open BharatConnect in its own full-screen
                  tab below so Chrome shows the native Install icon directly:
                </p>
                <a
                  href={`${appOrigin}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
                >
                  <Smartphone className="h-4 w-4" />
                  <span>Open Own App Tab</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}

            {qrUrl && (
              <div className="flex items-center gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
                <img
                  src={qrUrl}
                  alt="Scan to open BharatConnect on phone"
                  className="h-24 w-24 rounded-xl bg-white p-1.5 border border-slate-200 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Scan on Mobile Camera
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 break-all">
                    {appOrigin}/
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyAppUrl()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Copied Link</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy App Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li>Open BharatConnect in Safari using the link above.</li>
                <li>
                  Tap the <strong>Share</strong> icon in the bottom bar.
                </li>
                <li>
                  Tap <strong>Add to Home Screen</strong> to install the standalone app.
                </li>
              </ol>
            ) : (
              <ol className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li>
                  Open the standalone link above in <strong>Chrome / Edge</strong>.
                </li>
                <li>
                  Tap the browser menu <strong>(⋮)</strong> or install icon in the address bar.
                </li>
                <li>
                  Choose <strong>Install app / Add to Home screen</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Close
            </button>
          </motion.div>
        </div>
      )}
    </>
  );
};
