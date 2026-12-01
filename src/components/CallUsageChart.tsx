import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import { FREE_CALL_LIMIT } from '../services/connectService';
import type { CallSession, UserProfile } from '../types';

interface CallUsageChartProps {
  currentUser: UserProfile;
  calls: CallSession[];
}

interface QuotaPoint {
  step: string;
  used: number;
  remaining: number;
  label: string;
  callType?: string;
}

interface ActivityBucket {
  slot: string;
  voice: number;
  video: number;
  minutes: number;
}

export const CallUsageChart: React.FC<CallUsageChartProps> = ({ currentUser, calls }) => {
  const [chartTab, setChartTab] = useState<'quota' | 'activity'>('quota');

  const callsUsed = currentUser.callsUsed ?? 0;
  const isPro = currentUser.planTier === 'pro';
  const callsLeft = Math.max(0, FREE_CALL_LIMIT - callsUsed);

  const myOutgoingOrAllCalls = useMemo(() => {
    return [...calls].sort((a, b) => {
      const ta = a.createdAt?.toMillis() ?? 0;
      const tb = b.createdAt?.toMillis() ?? 0;
      return ta - tb;
    });
  }, [calls]);

  const voiceCount = useMemo(
    () => myOutgoingOrAllCalls.filter((c) => c.callType === 'audio').length,
    [myOutgoingOrAllCalls]
  );

  const videoCount = useMemo(
    () => myOutgoingOrAllCalls.filter((c) => c.callType === 'video').length,
    [myOutgoingOrAllCalls]
  );

  const quotaSeries = useMemo<QuotaPoint[]>(() => {
    const outgoing = myOutgoingOrAllCalls.filter((c) => c.callerId === currentUser.uid);
    const points: QuotaPoint[] = [
      {
        step: 'Start',
        used: 0,
        remaining: FREE_CALL_LIMIT,
        label: 'Session Start (10 Free)',
      },
    ];

    if (outgoing.length > 0) {
      outgoing.slice(-10).forEach((call, idx) => {
        const usedAtPoint = Math.min(idx + 1, Math.max(callsUsed, outgoing.length));
        const d = call.createdAt?.toDate();
        const timeStr = d
          ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : `#${idx + 1}`;
        points.push({
          step: `#${idx + 1}`,
          used: usedAtPoint,
          remaining: isPro ? 0 : Math.max(0, FREE_CALL_LIMIT - usedAtPoint),
          label: `${call.callType === 'video' ? 'Video' : 'Voice'} with ${call.calleeName} (${timeStr})`,
          callType: call.callType,
        });
      });
    } else if (callsUsed > 0) {
      points.push({
        step: 'Now',
        used: callsUsed,
        remaining: callsLeft,
        label: `${callsUsed} calls used in current session`,
      });
    } else {
      points.push({
        step: 'Now',
        used: 0,
        remaining: FREE_CALL_LIMIT,
        label: '0 calls used · 10 free calls ready',
      });
    }

    return points;
  }, [myOutgoingOrAllCalls, currentUser.uid, callsUsed, callsLeft, isPro]);

  const activitySeries = useMemo<ActivityBucket[]>(() => {
    if (myOutgoingOrAllCalls.length === 0) {
      return [
        { slot: 'Voice', voice: 0, video: 0, minutes: 0 },
        { slot: 'Video', voice: 0, video: 0, minutes: 0 },
      ];
    }

    const bucketMap = new Map<string, ActivityBucket>();
    myOutgoingOrAllCalls.slice(-14).forEach((call) => {
      const d = call.createdAt?.toDate();
      const slot = d
        ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : 'Recent';
      const existing = bucketMap.get(slot) ?? { slot, voice: 0, video: 0, minutes: 0 };
      if (call.callType === 'video') existing.video += 1;
      else existing.voice += 1;
      existing.minutes += Math.round(((call.durationSeconds || 0) / 60) * 10) / 10;
      bucketMap.set(slot, existing);
    });

    return Array.from(bucketMap.values());
  }, [myOutgoingOrAllCalls]);

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            Call Usage & Free Limit Tracker
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Interactive trend of your calls and remaining free allowance before Pro paywall.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
          <button
            type="button"
            onClick={() => setChartTab('quota')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              chartTab === 'quota'
                ? 'bg-indigo-800 text-white dark:bg-indigo-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Quota Curve</span>
          </button>
          <button
            type="button"
            onClick={() => setChartTab('activity')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              chartTab === 'activity'
                ? 'bg-indigo-800 text-white dark:bg-indigo-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Voice vs Video</span>
          </button>
        </div>
      </div>

      {/* Summary Numbers */}
      <div className="grid grid-cols-3 gap-3 border-y border-slate-200 dark:border-slate-800 py-3">
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Calls Used</p>
          <p className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {callsUsed}
            {!isPro && (
              <span className="text-xs font-normal text-slate-400"> / {FREE_CALL_LIMIT}</span>
            )}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Free Remaining
          </p>
          <p
            className={`mt-0.5 font-display text-lg font-bold tabular-nums ${
              isPro
                ? 'text-emerald-600 dark:text-emerald-400'
                : callsLeft === 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-orange-600 dark:text-orange-400'
            }`}
          >
            {isPro ? 'Unlimited' : `${callsLeft} left`}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Voice / Video
          </p>
          <p className="mt-0.5 font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
            {voiceCount} / {videoCount}
          </p>
        </div>
      </div>

      {/* Recharts Canvas */}
      <div className="h-52 w-full min-w-0">
        <ResponsiveContainer width="100%" height={208} minWidth={0}>
          {chartTab === 'quota' ? (
            <AreaChart data={quotaSeries} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="bcUsedFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ea580c" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#ea580c" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="bcRemainFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.3} />
              <XAxis
                dataKey="step"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, Math.max(FREE_CALL_LIMIT, callsUsed + 1)]}
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0].payload as QuotaPoint;
                  return (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs shadow-lg">
                      <p className="font-semibold text-slate-900 dark:text-white">{item.label}</p>
                      <p className="mt-1 text-orange-600 dark:text-orange-400 tabular-nums">
                        Calls Used: <strong>{item.used}</strong>
                      </p>
                      {!isPro && (
                        <p className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                          Free Left: <strong>{item.remaining}</strong>
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              {!isPro && (
                <ReferenceLine
                  y={FREE_CALL_LIMIT}
                  stroke="#dc2626"
                  strokeDasharray="4 4"
                  label={{
                    value: '10 Free Limit',
                    position: 'insideTopRight',
                    fill: '#dc2626',
                    fontSize: 10,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="used"
                name="Calls Used"
                stroke="#ea580c"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#bcUsedFill)"
              />
              {!isPro && (
                <Area
                  type="monotone"
                  dataKey="remaining"
                  name="Free Left"
                  stroke="#10b981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#bcRemainFill)"
                />
              )}
            </AreaChart>
          ) : (
            <BarChart data={activitySeries} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.3} />
              <XAxis
                dataKey="slot"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0].payload as ActivityBucket;
                  return (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs shadow-lg tabular-nums">
                      <p className="font-semibold text-slate-900 dark:text-white">{item.slot}</p>
                      <p className="mt-1 text-emerald-600 dark:text-emerald-400">
                        Voice: <strong>{item.voice}</strong>
                      </p>
                      <p className="text-orange-600 dark:text-orange-400">
                        Video: <strong>{item.video}</strong>
                      </p>
                      {item.minutes > 0 && (
                        <p className="text-slate-500">Duration: {item.minutes} min</p>
                      )}
                    </div>
                  );
                }}
              />
              <Bar dataKey="voice" name="Voice Calls" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="video" name="Video Calls" fill="#ea580c" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
};
