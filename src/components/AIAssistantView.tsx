import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Languages,
  MessageSquare,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { LANGUAGES } from '../data/indiaLocations';
import { callAiAssistant, type AiSmartSearchFilters } from '../services/connectService';
import type { UserProfile } from '../types';

interface AIAssistantViewProps {
  currentUser: UserProfile;
  onApplyDiscoveryFilters: (filters: AiSmartSearchFilters) => void;
  onOpenArenaDebates: () => void;
}

type AssistantMode = 'smart_search' | 'translate' | 'bio_ideas';

const QUICK_PROMPTS = [
  'Find people who speak Hindi and Punjabi and enjoy cricket',
  'Suggest friendly conversation starters for Himachal Travel community',
  'Find girls from Maharashtra who like music and startups',
];

export const AIAssistantView: React.FC<AIAssistantViewProps> = ({
  currentUser,
  onApplyDiscoveryFilters,
  onOpenArenaDebates,
}) => {
  const [mode, setMode] = useState<AssistantMode>('smart_search');
  const [input, setInput] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('Hindi');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchFilters, setSearchFilters] = useState<AiSmartSearchFilters | null>(null);
  const [textOutput, setTextOutput] = useState<string | null>(null);

  const handleRun = async (customPrompt?: string) => {
    const promptText = (customPrompt ?? input).trim();
    if (!promptText) return;
    if (customPrompt) setInput(customPrompt);

    setError(null);
    setLoading(true);
    try {
      if (mode === 'smart_search') {
        const res = await callAiAssistant({ mode: 'smart_search', text: promptText });
        setSearchFilters(res.filters || {});
        setTextOutput(res.filters?.summary || 'Filters extracted safely without exposing private info.');
      } else if (mode === 'translate') {
        const res = await callAiAssistant({
          mode: 'translate',
          text: promptText,
          targetLanguage,
        });
        setTextOutput(res.translatedText || '');
        setSearchFilters(null);
      } else {
        const res = await callAiAssistant({
          mode: 'chat',
          text: `${promptText} (Member is from ${currentUser.city}, ${currentUser.state}, speaks ${currentUser.language}.)`,
        });
        setTextOutput(res.result || '');
        setSearchFilters(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Smart Assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-[#10152F] via-[#2B226E] to-[#6C4DFF] p-6 sm:p-8 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-blue-200">
              BharatConnect Smart Helper · Privacy-Safe Matching & Translation
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold [text-wrap:balance]">
              AI Smart Assistant
            </h1>
            <p className="text-sm text-indigo-100 leading-relaxed">
              Find matching people using plain Hindi or English, translate messages across Indian languages, or draft your BharatConnect intro without ever exposing private info.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenArenaDebates}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25 transition-colors whitespace-nowrap"
          >
            <span>Open Debate Arena</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Mode Switcher */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-1.5">
        {[
          { id: 'smart_search' as const, label: 'Find People', icon: Search },
          { id: 'translate' as const, label: 'AI Translator', icon: Languages },
          { id: 'bio_ideas' as const, label: 'Bio & Icebreakers', icon: Sparkles },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                setError(null);
              }}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#6C4DFF] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Input Card */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="ai-assist-input" className="text-sm font-semibold text-[#10152F] dark:text-white">
            {mode === 'smart_search'
              ? 'Describe whom you want to connect with'
              : mode === 'translate'
                ? 'Paste any text to translate'
                : 'Ask for profile bio or conversation topic ideas'}
          </label>

          {mode === 'translate' && (
            <select
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value)}
              aria-label="Target language for translation"
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-medium text-[#10152F] dark:text-white"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  Translate to {lang}
                </option>
              ))}
            </select>
          )}
        </div>

        <textarea
          id="ai-assist-input"
          rows={3}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            mode === 'smart_search'
              ? 'e.g., Find people from Punjab who speak Hindi and enjoy music or startups'
              : mode === 'translate'
                ? 'Namaste! Aap kaise hain aur kis shehar se baat kar rahe hain?'
                : 'Help me write a polite intro bio mentioning cricket, travel, and coding'
          }
          className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-[#F5F7FC] dark:bg-slate-950 p-3.5 text-sm text-[#10152F] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C4DFF]"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void handleRun(q)}
                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
              >
                {q}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading || !input.trim()}
            onClick={() => void handleRun()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#6C4DFF] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#5938EE] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" />
            <span>{loading ? 'Processing...' : 'Run Assistant'}</span>
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {(textOutput || searchFilters) && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#6C4DFF] dark:text-indigo-300">
              <MessageSquare className="h-3.5 w-3.5" />
              Generated with BharatConnect AI
            </span>
            <span>Consent-based discovery only</span>
          </div>

          {textOutput && (
            <p className="text-sm text-[#10152F] dark:text-slate-100 whitespace-pre-line leading-relaxed">
              {textOutput}
            </p>
          )}

          {searchFilters && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-300 space-x-2">
                <span>State: {searchFilters.state || 'All'}</span>
                <span>·</span>
                <span>Language: {searchFilters.language || 'All'}</span>
                <span>·</span>
                <span>Preference: {searchFilters.preferredGender || 'any'}</span>
                {searchFilters.interestKeyword ? (
                  <>
                    <span>·</span>
                    <span>Topic: {searchFilters.interestKeyword}</span>
                  </>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => onApplyDiscoveryFilters(searchFilters)}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#3287FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D74F5] transition-colors"
              >
                <UserCheck className="h-4 w-4" />
                <span>Apply Filters in Discover</span>
              </button>
            </div>
          )}
        </motion.section>
      )}
    </div>
  );
};
