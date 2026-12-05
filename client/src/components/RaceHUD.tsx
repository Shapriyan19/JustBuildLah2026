import React, { useEffect, useState } from 'react';
import { Play, ShieldCheck, Timer } from 'lucide-react';
import type { Player, TransportMode } from '../types';
import { KartSprite } from './KartSprites';

interface Props {
  players: Player[];
  currentPlayerId?: string;
  targetArrivalMs?: number;
  onStartIndividualEarly?: (playerId: string) => void;
}

const MODE_LABEL: Record<TransportMode, string> = {
  mrt: 'MRT',
  bus: 'Bus',
  cab: 'Cab',
  walk: 'Walk',
};

function formatTimeHHMM(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-SG', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return 'NOW';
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
  targetArrivalMs,
  onStartIndividualEarly,
}) => {
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="rounded-2xl bg-[#181A1E] border border-[#2C3038] p-3.5 space-y-3">
      {/* Stitch Editorial Standings Header */}
      <div className="flex items-center justify-between">
        <h3 className="font-arcade font-bold text-base text-zinc-100">
          Fairness Standings
        </h3>
        {targetArrivalMs && (
          <span className="font-mono-num text-[11px] font-semibold text-[#4BCE97]">
            GOAL {formatTimeHHMM(targetArrivalMs)}
          </span>
        )}
      </div>

      {/* Borderless Editorial Standings Rows */}
      <div className="space-y-1.5 max-h-[320px] overflow-y-auto pr-0.5">
        {players.map((player) => {
          const isMe = player.id === currentPlayerId;
          const isWaiting = player.playerState === 'waiting_to_leave';
          const isLate = !isWaiting && !player.finishedAtMs && player.minutesDelta < 0;
          const msToStart = player.leaveByMs - nowMs;
          const projectedEtaMs = nowMs + player.etaMinutes * 60_000;

          const rankColor =
            isWaiting
              ? 'text-zinc-500'
              : player.rank === 1
                ? 'text-[#D4A039]'
                : player.rank === 2
                  ? 'text-[#A1A7B3]'
                  : player.rank === 3
                    ? 'text-[#B87344]'
                    : 'text-[#E06C65]';

          return (
            <div
              key={player.id}
              className={`rounded-xl px-3 py-2.5 transition-colors border ${
                isLate
                  ? 'bg-[#261818] border-[#4A2525]'
                  : isMe
                    ? 'bg-[#20232A] border-[#3B404B]'
                    : 'bg-[#14161A] border-transparent hover:border-[#282B33]'
              }`}
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`font-arcade font-bold text-sm w-4 text-center font-mono-num shrink-0 ${rankColor}`}>
                    {isWaiting ? '·' : player.rank}
                  </span>

                  <div className="shrink-0">
                    <KartSprite
                      kart={player.kart}
                      avatar={player.avatar ?? 'cap'}
                      isRacing={player.playerState === 'racing'}
                      size={40}
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-sm text-zinc-100 truncate">
                        {player.name}
                        {isMe && <span className="ml-1 text-xs text-zinc-400">(You)</span>}
                      </span>
                      {player.mercyShield && (
                        <span
                          title="Mercy Shield (+6)"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#162B22] text-[#4BCE97] text-[10px] font-medium"
                        >
                          <ShieldCheck className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 truncate">
                      {MODE_LABEL[player.transportMode ?? 'mrt']} ·{' '}
                      {isWaiting ? `Leaves ${formatTimeHHMM(player.leaveByMs)}` : player.statusBadge}
                    </p>
                  </div>
                </div>

                {/* Right Telemetry Column (Tabular Numerals) */}
                <div className="text-right shrink-0">
                  {isWaiting ? (
                    <div className="flex flex-col items-end">
                      <span className="font-mono-num text-xs font-semibold text-zinc-300 flex items-center gap-1">
                        <Timer className="w-3 h-3 text-zinc-400" />
                        {formatCountdown(msToStart)}
                      </span>
                      {isMe && onStartIndividualEarly && (
                        <button
                          type="button"
                          onClick={() => onStartIndividualEarly(player.id)}
                          className="mt-1 px-2 py-0.5 rounded-md bg-zinc-100 hover:bg-white text-[#111214] font-medium text-[10px] flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Play className="w-2.5 h-2.5 fill-current" /> Leave Now
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="font-mono-num text-sm font-semibold text-zinc-100">
                        {player.finishedAtMs ? 'DONE' : formatTimeHHMM(projectedEtaMs)}
                      </div>
                      <div
                        className={`font-arcade text-[10px] font-semibold uppercase tracking-wide ${
                          player.minutesDelta >= 0 ? 'text-[#4BCE97]' : 'text-[#E06C65]'
                        }`}
                      >
                        {player.finishedAtMs
                          ? `${player.progressPct}%`
                          : player.minutesDelta >= 0
                            ? `-${player.minutesDelta}m early`
                            : `+${Math.abs(player.minutesDelta)}m late`}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Clean slim progress track */}
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-[#24272F] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${isWaiting ? 2 : Math.max(4, player.progressPct)}%`,
                      backgroundColor: isWaiting
                        ? '#52525B'
                        : isLate
                          ? '#D93829'
                          : '#4BCE97',
                    }}
                  />
                </div>
                <span className="font-mono-num text-[10px] text-zinc-500 w-8 text-right">
                  {player.progressPct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
