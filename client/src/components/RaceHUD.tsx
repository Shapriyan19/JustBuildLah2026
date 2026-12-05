import React, { useEffect, useState } from 'react';
import { Clock, Play, ShieldCheck, Timer, Trophy } from 'lucide-react';
import type { Player, TransportMode } from '../types';
import { KartSprite, KART_COLORS } from './KartSprites';

interface Props {
  players: Player[];
  currentPlayerId?: string;
  onStartIndividualEarly?: (playerId: string) => void;
}

const MODE_BADGE: Record<TransportMode, { emoji: string; label: string; cls: string }> = {
  mrt: { emoji: '🚆', label: 'MRT', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  bus: { emoji: '🚌', label: 'Bus', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  cab: { emoji: '🚕', label: 'Cab', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  walk: { emoji: '🚶', label: 'Walk', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
};

function formatTimeShort(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-SG', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return 'NOW!';
  const totalSec = Math.ceil(msRemaining / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export const RaceHUD: React.FC<Props> = ({
  players,
  currentPlayerId,
  onStartIndividualEarly,
}) => {
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <h3 className="font-arcade font-bold text-xs uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5" />
          Fairness Standings & Individual Start Times
        </h3>
        <span className="text-[11px] text-slate-400">{players.length} racers</span>
      </div>

      <div className="space-y-2 max-h-[310px] overflow-y-auto pr-1">
        {players.map((player) => {
          const isMe = player.id === currentPlayerId;
          const palette = KART_COLORS[player.kart];
          const isLast = players.length > 1 && player.rank === players.length;
          const isWaiting = player.playerState === 'waiting_to_leave';
          const msToStart = player.leaveByMs - nowMs;

          return (
            <div
              key={player.id}
              className={`rounded-xl p-2.5 border transition-all ${
                isMe
                  ? 'bg-slate-800/95 border-cyan-400/70 shadow-[0_0_16px_rgba(34,211,238,0.18)]'
                  : isWaiting
                    ? 'bg-indigo-950/30 border-indigo-500/40'
                    : isLast
                      ? 'bg-rose-950/35 border-rose-500/40'
                      : 'bg-slate-900/90 border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-7 h-7 rounded-lg font-arcade font-bold text-xs flex items-center justify-center shrink-0 ${
                    isWaiting
                      ? 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/50'
                      : player.rank === 1
                        ? 'bg-amber-400 text-slate-950'
                        : player.rank === 2
                          ? 'bg-slate-200 text-slate-950'
                          : player.rank === 3
                            ? 'bg-orange-400 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {isWaiting ? '⏱' : `#${player.rank}`}
                </div>

                <KartSprite
                  kart={player.kart}
                  avatar={player.avatar ?? 'cap'}
                  isRacing={player.playerState === 'racing'}
                  size={40}
                  className="shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-sm truncate">
                      {player.name}
                      {isMe && <span className="ml-1 text-[10px] text-cyan-300">(You)</span>}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-arcade font-bold ${MODE_BADGE[player.transportMode ?? 'mrt'].cls}`}
                    >
                      {MODE_BADGE[player.transportMode ?? 'mrt'].emoji}{' '}
                      {MODE_BADGE[player.transportMode ?? 'mrt'].label}
                    </span>
                    {player.mercyShield && (
                      <span
                        title="Gemini Excuse Mercy Shield (+6)"
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]"
                      >
                        <ShieldCheck className="w-3 h-3" /> Shield
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
                    <span className="truncate">🏠 {player.startAreaName}</span>
                    <span>•</span>
                    <span className="text-amber-300/90 truncate">
                      {isWaiting ? `Leaves in ${formatCountdown(msToStart)}` : player.statusBadge}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {isWaiting ? (
                    <div className="flex flex-col items-end">
                      <span className="font-arcade font-bold text-xs text-indigo-300 flex items-center gap-1">
                        <Timer className="w-3 h-3" /> {formatCountdown(msToStart)}
                      </span>
                      {isMe && onStartIndividualEarly && (
                        <button
                          onClick={() => onStartIndividualEarly(player.id)}
                          className="mt-1 px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-arcade font-bold text-[10px] flex items-center gap-0.5 cursor-pointer"
                        >
                          <Play className="w-2.5 h-2.5 fill-current" /> LEAVE NOW
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="font-arcade font-bold text-sm text-white">
                        {player.progressPct}%
                      </div>
                      <div
                        className={`text-[10px] font-medium flex items-center justify-end gap-0.5 ${
                          player.minutesDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        {player.finishedAtMs
                          ? 'DONE'
                          : player.minutesDelta >= 0
                            ? `+${player.minutesDelta}m early`
                            : `${Math.abs(player.minutesDelta)}m late`}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-2 h-2 rounded-full bg-slate-950 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${isWaiting ? 3 : Math.max(4, player.progressPct)}%`,
                    backgroundColor: isWaiting ? '#6366f1' : palette.primary,
                  }}
                />
              </div>

              <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                <span>
                  Start time: <strong className="text-slate-200">{formatTimeShort(player.leaveByMs)}</strong>
                </span>
                <span>
                  {player.remainingDistanceKm} km left • ETA {player.etaMinutes}m
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
