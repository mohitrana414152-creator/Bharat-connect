import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Languages,
  Loader2,
  MessageSquare,
  RotateCcw,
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

const QUICK_PROMPTS_BY_MODE: Record<AssistantMode, string[]> = {
  smart_search: [
    'Find people who speak Hindi and Punjabi and enjoy cricket',
    'Find girls from Maharashtra who like music and startups',
    'Connect with travelers from Himachal Pradesh or Uttarakhand',
  ],
  translate: [
    'Namaste! Aap kaise hain aur kis shehar se baat kar rahe hain?',
    'Hello friend, let us connect on BharatConnect for a voice call!',
    'Mausam bahut suhana hai aaj, kya haal chaal hain?',
  ],
  bio_ideas: [
    'Write a friendly BharatConnect intro bio mentioning cricket, music & travel',
    'Suggest 5 warm icebreaker questions for a first video chat',
    'Give me 3 fun group topics for Himachal & Delhi community friends',
  ],
};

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
  const [lastPrompt, setLastPrompt] = useState<string>('');

  const handleRun = async (customPrompt?: string) => {
    const promptText = (customPrompt ?? input).trim();
    if (!promptText || loading) return;
    if (customPrompt) setInput(customPrompt);
    setLastPrompt(promptText);

    setError(null);
    setLoading(true);
    try {
      if (mode === 'smart_search') {
        const res = await callAiAssistant({ mode: 'smart_search', text: promptText });
        setSearchFilters(res.filters || {});
        setTextOutput(
          res.filters?.summary || 'Filters extracted safely without exposing private info.'
        );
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
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#10152F] via-[#2B226E] to-[#6C4DFF] p-6 sm:p-8 text-white shadow-sm"
      >
        <motion.div
          aria-hidden="true"
          animate={{ x: ['-10%', '10%', '-10%'], y: ['-8%', '8%', '-8%'] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-16 -right-12 h-52 w-52 rounded-full bg-[#3287FF]/30 blur-3xl"
        />

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-blue-200">
              BharatConnect Smart Helper · Fast Multilingual & Matching Engine
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold [text-wrap:balance]">
              AI Smart Assistant
            </h1>
            <p className="text-sm text-indigo-100 leading-relaxed">
              Find matching people using plain Hindi or English, translate messages across Indian languages in seconds, or craft warm conversation starters safely.
            </p>
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={onOpenArenaDebates}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25 transition-colors whitespace-nowrap"
          >
            <span>Open Debate Arena</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </motion.button>
        </div>
      </motion.section>

      {/* Animated Mode Switcher */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-1.5"
      >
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
              className={`relative min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="aiModeActivePill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] shadow-sm"
                />
              )}
              <Icon className="relative z-10 h-4 w-4" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </motion.div>

      {/* Input Card */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label
            htmlFor="ai-assist-input"
            className="text-sm font-semibold text-[#10152F] dark:text-white"
          >
            {mode === 'smart_search'
              ? 'Describe whom you want to connect with (Press Enter to run)'
              : mode === 'translate'
                ? 'Paste any text to translate (Press Enter to run)'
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
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleRun();
            }
          }}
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
            {QUICK_PROMPTS_BY_MODE[mode].map((q) => (
              <motion.button
                key={q}
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => void handleRun(q)}
                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
              >
                {q}
              </motion.button>
            ))}
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            disabled={loading || !input.trim()}
            onClick={() => void handleRun()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6C4DFF] to-[#3287FF] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 transition-opacity whitespace-nowrap shadow-sm"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{loading ? 'Thinking...' : 'Run Assistant'}</span>
          </motion.button>
        </div>
      </motion.section>

      <AnimatePresence mode="wait">
        {loading && (
          <motion.div
            key="ai-skeleton"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-6 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#6C4DFF] dark:text-indigo-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Connecting to BharatConnect AI...</span>
            </div>
            <div className="space-y-2 animate-pulse">
              <div className="h-3.5 w-3/4 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-1/2 rounded-full bg-slate-200 dark:bg-slate-800" />
            </div>
          </motion.div>
        )}

        {!loading && error && (
          <motion.div
            key="ai-error"
            role="alert"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm text-red-700 dark:text-red-300"
          >
            <span>{error}</span>
            {lastPrompt && (
              <button
                type="button"
                onClick={() => void handleRun(lastPrompt)}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            )}
          </motion.div>
        )}

        {!loading && (textOutput || searchFilters) && (
          <motion.section
            key="ai-output"
            initial={{ opacity: 0, y: 12, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152F] p-5 sm:p-6 space-y-4 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#6C4DFF] dark:text-indigo-300">
                <MessageSquare className="h-3.5 w-3.5" />
                Generated with BharatConnect AI
              </span>
              <span>Privacy-safe discovery</span>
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

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onApplyDiscoveryFilters(searchFilters)}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#3287FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D74F5] transition-colors"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Apply Filters in Discover</span>
                </motion.button>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
};
