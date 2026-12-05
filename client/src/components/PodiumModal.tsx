import React, { useState } from 'react';
import { Crown, Flame, RotateCcw, Trophy } from 'lucide-react';
import type { LeaderboardEntry, RaceRoom } from '../types';
import { KartSprite } from './KartSprites';

interface Props {
  room: RaceRoom;
  leaderboard: LeaderboardEntry[];
  onNewRace: () => void;
}

export const PodiumModal: React.FC<Props> = ({ room, leaderboard, onNewRace }) => {
  const winner = room.players[0];
  const top3 = room.players.slice(0, 3);
  const forfeit = room.forfeit;
  const [forfeitAccepted, setForfeitAccepted] = useState(false);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl bg-[#14161A] border border-[#2C3038] shadow-2xl overflow-hidden my-auto">
        {/* Stitch Finish Top Bar */}
        <header className="px-5 pt-5 pb-3 flex items-center justify-between border-b border-[#22252C]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#22252B] border border-[#323640] flex items-center justify-center">
              <Trophy className="w-4 h-4 text-[#D4A039]" />
            </div>
            <div>
              <p className="font-arcade text-[11px] uppercase tracking-wider text-zinc-400">
                {room.destination.name} · Results
              </p>
              <p className="text-xs font-medium text-zinc-200">Checkered Flag</p>
            </div>
          </div>

          {winner && (
            <span className="px-3 py-1 rounded-full bg-[#2B2416] border border-[#59471E] text-[#EBC260] font-arcade text-xs font-bold">
              P1 · {winner.name}
            </span>
          )}
        </header>

        <div className="p-5 space-y-5">
          {/* Editorial Score Hero */}
          <div className="text-center">
            <span className="font-arcade text-[11px] uppercase tracking-widest text-zinc-400">
              Winning Points
            </span>
            <h2 className="font-arcade font-bold text-4xl text-zinc-100 mt-0.5 font-mono-num">
              +{winner?.pointsAwarded ?? 125} PTS
            </h2>
            {winner && (
              <p className="text-xs text-[#4BCE97] mt-1">
                {winner.name} ·{' '}
                {winner.minutesDelta >= 0
                  ? `${winner.minutesDelta}m early pole finish`
                  : 'First across the line'}
              </p>
            )}
          </div>

          {/* 3-Step Marina Bay Podium */}
          <div className="grid grid-cols-3 items-end gap-2.5 pt-2">
            {/* #2 Silver */}
            {top3[1] ? (
              <div className="flex flex-col items-center gap-1.5">
                <KartSprite kart={top3[1].kart} avatar={top3[1].avatar ?? 'cap'} isRacing={false} size={46} />
                <span className="text-xs font-semibold text-zinc-200 truncate max-w-full">
                  {top3[1].name}
                </span>
                <div className="w-full py-3 rounded-t-xl bg-[#1D2026] border-t-2 border-[#A1A7B3] flex flex-col items-center gap-0.5">
                  <span className="font-arcade text-xs font-bold text-[#C4C9D4]">#2</span>
                  <span className="font-mono-num text-[11px] text-zinc-400">
                    +{top3[1].pointsAwarded ?? 75}
                  </span>
                </div>
              </div>
            ) : (
              <div />
            )}

            {/* #1 Gold */}
            {top3[0] ? (
              <div className="flex flex-col items-center gap-1.5">
                <Crown className="w-4 h-4 text-[#D4A039]" />
                <KartSprite kart={top3[0].kart} avatar={top3[0].avatar ?? 'cap'} isRacing={false} size={56} />
                <span className="text-sm font-semibold text-[#EBC260] truncate max-w-full">
                  {top3[0].name}
                </span>
                <div className="w-full py-5 rounded-t-xl bg-[#241F15] border-t-2 border-[#D4A039] flex flex-col items-center gap-0.5">
                  <span className="font-arcade text-xs font-bold text-[#EBC260]">#1 GOLD</span>
                  <span className="font-mono-num text-xs font-semibold text-[#D4A039]">
                    +{top3[0].pointsAwarded ?? 125}
                  </span>
                </div>
              </div>
            ) : (
              <div />
            )}

            {/* #3 Bronze */}
            {top3[2] ? (
              <div className="flex flex-col items-center gap-1.5">
                <KartSprite kart={top3[2].kart} avatar={top3[2].avatar ?? 'cap'} isRacing={false} size={44} />
                <span className="text-xs font-semibold text-zinc-200 truncate max-w-full">
                  {top3[2].name}
                </span>
                <div className="w-full py-2.5 rounded-t-xl bg-[#1D2026] border-t-2 border-[#B87344] flex flex-col items-center gap-0.5">
                  <span className="font-arcade text-xs font-bold text-[#CE895B]">#3</span>
                  <span className="font-mono-num text-[11px] text-zinc-400">
                    +{top3[2].pointsAwarded ?? 55}
                  </span>
                </div>
              </div>
            ) : (
              <div />
            )}
          </div>

          {/* Last-Place Forfeit Card */}
          {forfeit && (
            <div className="rounded-2xl bg-[#1C1819] border border-[#452627] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-arcade font-bold text-sm text-zinc-100">
                    Last Place: {forfeit.loserName}
                  </h3>
                  <p className="text-xs text-[#E06C65]">{forfeit.forfeitTitle}</p>
                </div>
                <Flame className="w-5 h-5 text-[#D93829] shrink-0" />
              </div>

              <div className="rounded-xl bg-[#291A1B] border border-[#452627] p-3">
                <span className="font-arcade text-[10px] uppercase tracking-wider text-[#E06C65]">
                  {forfeit.generatedByAI ? 'Gemini AI Forfeit' : 'Last-Place Forfeit'}
                </span>
                <p className="text-sm text-zinc-100 mt-1 leading-relaxed">
                  {forfeit.forfeitDetail}
                </p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setForfeitAccepted(true)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    forfeitAccepted
                      ? 'bg-[#162B22] border border-[#2B5944] text-[#4BCE97]'
                      : 'bg-[#D93829] hover:bg-[#C22F21] text-white'
                  }`}
                >
                  {forfeitAccepted ? 'Forfeit Locked In' : 'Accept Forfeit'}
                </button>
              </div>
            </div>
          )}

          {/* Squad Driver Standings */}
          {leaderboard.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-arcade font-bold text-sm text-zinc-200">Driver Standings</h4>
                <span className="font-arcade text-[11px] uppercase text-zinc-500">Season</span>
              </div>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {leaderboard.slice(0, 5).map((entry, idx) => (
                  <div
                    key={entry.playerKey}
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-[#181A1E] border border-[#24272F]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num font-bold text-zinc-400 w-4">{idx + 1}</span>
                      <span className="font-medium text-zinc-100">{entry.name}</span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px]">
                      <span className="text-[#4BCE97]">
                        {Math.round((entry.onTimeFinishes / Math.max(1, entry.racesCompleted)) * 100)}% On-Time
                      </span>
                      <span className="font-mono-num font-semibold text-zinc-200">
                        {entry.totalPoints} pts
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onNewRace}
            className="w-full py-3 rounded-xl bg-zinc-100 hover:bg-white active:scale-[0.99] text-[#111214] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again · New Meetup
          </button>
        </div>
      </div>
    </div>
  );
};
