import React from 'react';
import { Award, Flame, RotateCcw, Trophy } from 'lucide-react';
import type { LeaderboardEntry, RaceRoom } from '../types';
import { KartSprite } from './KartSprites';

interface Props {
  room: RaceRoom;
  leaderboard: LeaderboardEntry[];
  onNewRace: () => void;
}

export const PodiumModal: React.FC<Props> = ({ room, leaderboard, onNewRace }) => {
  const top3 = room.players.slice(0, 3);
  const forfeit = room.forfeit;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl bg-slate-900 border-2 border-amber-400/70 shadow-2xl overflow-hidden my-auto">
        <div className="h-3 bg-checkered" />

        <div className="p-5 space-y-5">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 text-amber-300 font-arcade text-xs font-bold mb-2">
              <Trophy className="w-3.5 h-3.5" /> CHECKERED FLAG • {room.destination.name}
            </div>
            <h2 className="font-arcade font-bold text-2xl sm:text-3xl text-white">
              GRAND PRIX RESULTS
            </h2>
          </div>

          {/* Podium */}
          <div className="grid grid-cols-3 gap-2 items-end pt-2">
            {[top3[1], top3[0], top3[2]].map((p, idx) => {
              if (!p) return <div key={idx} />;
              const isFirst = p.rank === 1;
              return (
                <div
                  key={p.id}
                  className={`rounded-2xl p-3 text-center border flex flex-col items-center ${
                    isFirst
                      ? 'bg-amber-400/15 border-amber-400 pb-5 -mt-3'
                      : 'bg-slate-800/80 border-slate-700'
                  }`}
                >
                  <span className="font-arcade font-bold text-xs text-amber-300 mb-1">
                    #{p.rank}
                  </span>
                  <KartSprite
                    kart={p.kart}
                    avatar={p.avatar ?? 'cap'}
                    isRacing={false}
                    size={isFirst ? 56 : 44}
                  />
                  <p className="font-semibold text-xs sm:text-sm truncate w-full mt-1">{p.name}</p>
                  <p className="text-[11px] font-arcade text-emerald-400 font-bold">
                    +{p.pointsAwarded ?? 0} pts
                  </p>
                </div>
              );
            })}
          </div>

          {/* Gemini Forfeit Card */}
          {forfeit && (
            <div className="rounded-2xl bg-gradient-to-br from-rose-950/90 to-orange-950/70 border border-rose-500/60 p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-arcade font-bold text-xs uppercase text-rose-300 flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-orange-400" />
                  Last-Place Forfeit • {forfeit.loserName}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200">
                  {forfeit.generatedByAI ? 'Gemini AI' : 'SG Edition'}
                </span>
              </div>
              <p className="font-arcade font-bold text-base text-amber-300">{forfeit.forfeitTitle}</p>
              <p className="text-sm text-slate-100">{forfeit.forfeitDetail}</p>
            </div>
          )}

          {/* Group Season Leaderboard */}
          {leaderboard.length > 0 && (
            <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-3 space-y-2">
              <div className="font-arcade font-bold text-xs uppercase text-cyan-300 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" /> Squad Punctuality Leaderboard
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {leaderboard.slice(0, 5).map((entry, idx) => (
                  <div
                    key={entry.playerKey}
                    className="flex items-center justify-between text-xs px-2 py-1 rounded-lg bg-slate-900/90"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-arcade text-amber-300 w-5">#{idx + 1}</span>
                      <span className="font-medium text-white">{entry.name}</span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                      <span>{entry.onTimeFinishes}/{entry.racesCompleted} on time</span>
                      <span className="font-arcade font-bold text-emerald-400">
                        {entry.totalPoints} pts
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={onNewRace}
            className="w-full py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-arcade font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg"
          >
            <RotateCcw className="w-4 h-4" />
            START ANOTHER SG RACE
          </button>
        </div>
      </div>
    </div>
  );
};
