import React, { useState } from 'react';
import { X, Flag, ShieldAlert } from 'lucide-react';
import type { ReportReason, UserProfile } from '../types';

interface ReportModalProps {
  reporterId: string;
  targetUser: UserProfile;
  conversationId?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  reporterId,
  targetUser,
  conversationId,
  onClose,
  onSuccess,
}) => {
  const [reason, setReason] = useState<ReportReason>('spam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (details.trim().length < 5) {
      setError('Please enter at least 5 characters explaining the issue.');
      return;
    }
    setSubmitting(true);
    try {
      const storageKey = `bc_reports_${reporterId}`;
      const existing = JSON.parse(window.localStorage.getItem(storageKey) || '[]') as unknown[];
      existing.unshift({
        targetUid: targetUser.uid,
        targetName: targetUser.fullName,
        reason,
        details: details.trim(),
        conversationId: conversationId || null,
        createdAtMs: Date.now(),
      });
      window.localStorage.setItem(storageKey, JSON.stringify(existing.slice(0, 50)));
      onSuccess();
    } catch {
      setError('Unable to save report locally.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Report {targetUser.fullName}
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Reason
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as ReportReason)}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
            >
              <option value="spam">Spam or Scam</option>
              <option value="harassment">Harassment or Abuse</option>
              <option value="impersonation">Impersonation</option>
              <option value="inappropriate_content">Inappropriate Content</option>
              <option value="underage">Suspected Underage Account</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Details
            </label>
            <textarea
              required
              minLength={5}
              maxLength={1000}
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Explain what happened so moderators can review..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              <Flag className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
