import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  AlarmClock,
  Bell,
  Bot,
  Bus,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  Flag,
  Footprints,
  Home,
  Navigation,
  Play,
  Train,
  Users,
  X,
} from 'lucide-react';
import { CommentaryFeed } from './components/CommentaryFeed';
import { CountdownOverlay } from './components/CountdownOverlay';
import { ExcuseRecorder } from './components/ExcuseRecorder';
import { AvatarPortrait, KartSprite } from './components/KartSprites';
import { LocationSearchInput, type SelectedPlace } from './components/LocationSearchInput';
import { PodiumModal } from './components/PodiumModal';
import { RaceHUD } from './components/RaceHUD';
import { SingaporeArcadeMap } from './components/SingaporeArcadeMap';
import type {
  AvatarId,
  CommentaryStyle,
  DepartureNotification,
  KartId,
  LeaderboardEntry,
  Player,
  PresetsResponse,
  RaceRoom,
  TransportMode,
} from './types';
import { playCommentaryAudio, stopCommentaryAudio } from './utils/audioPlayer';
import { initTelegramWebApp, triggerHaptic } from './utils/telegram';

function toTimeInputValue(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function parseTimeInputToFutureMs(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return Date.now() + 30 * 60_000;
  const now = new Date();
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  if (target.getTime() <= now.getTime() + 60_000) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

function playDepartureAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.1;
      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.22);
    });
  } catch {
    // Ignore autoplay restriction
  }
}

const TRANSPORT_UI: Array<{
  id: TransportMode;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'mrt', label: 'MRT', Icon: Train },
  { id: 'bus', label: 'Bus', Icon: Bus },
  { id: 'cab', label: 'Cab', Icon: Car },
  { id: 'walk', label: 'Walk', Icon: Footprints },
];

export function App() {
  const [presets, setPresets] = useState<PresetsResponse | null>(null);
  const [room, setRoom] = useState<RaceRoom | null>(null);
  const [me, setMe] = useState<Player | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  // Lobby setup state
  const [playerName, setPlayerName] = useState('Priyan');
  const [selectedKart, setSelectedKart] = useState<KartId>('taxi');
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarId>('cap');
  const [selectedTransport, setSelectedTransport] = useState<TransportMode>('mrt');
  const [startLocMode, setStartLocMode] = useState<'gps' | 'other'>('other');
  const [homePlace, setHomePlace] = useState<SelectedPlace>({
    name: 'Blk 18 Tiong Bahru Rd',
    address: '18 TIONG BAHRU ROAD, SINGAPORE 168700',
    location: { lat: 1.2862, lng: 103.8271 },
  });
  const [destPlace, setDestPlace] = useState<SelectedPlace>({
    name: 'Marina Bay Sands',
    address: '10 BAYFRONT AVENUE, MARINA BAY, SINGAPORE 018956',
    location: { lat: 1.2834, lng: 103.8607 },
  });
  const [reachTimeStr, setReachTimeStr] = useState<string>(() =>
    toTimeInputValue(Date.now() + 30 * 60_000)
  );
  const [leaveEstimate, setLeaveEstimate] = useState<{
    distanceKm: number;
    estimatedMinutes: number;
    leaveByMs: number;
    shouldLeaveNow: boolean;
  } | null>(null);

  const [joinCode, setJoinCode] = useState('');
  const [telegramId, setTelegramId] = useState<number | undefined>();
  const [isTelegram, setIsTelegram] = useState(false);

  // Race UI state
  const [showCountdown, setShowCountdown] = useState(false);
  const [countdownTriggersServerStart, setCountdownTriggersServerStart] = useState(false);
  const [hudExpanded, setHudExpanded] = useState(false);
  const [departureBanner, setDepartureBanner] = useState<DepartureNotification | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [muted, setMuted] = useState(false);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const gpsWatchRef = useRef<number | null>(null);
  const lastSpokenCommentIdRef = useRef<string | null>(null);
  const meIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    meIdRef.current = me?.id;
  }, [me?.id]);

  // Initialize Telegram Mini App context & fetch SG presets
  useEffect(() => {
    const tg = initTelegramWebApp();
    setIsTelegram(tg.isTelegram);
    if (tg.telegramId) setTelegramId(tg.telegramId);
    if (tg.displayName) setPlayerName(tg.displayName);
    if (tg.startRoomCode) setJoinCode(tg.startRoomCode);

    void fetch('/api/presets')
      .then((r) => r.json())
      .then((data: PresetsResponse) => setPresets(data))
      .catch(() => setError('Could not connect to Meetup GP server.'));

    void fetch('/api/leaderboard')
      .then((r) => r.json())
      .then((data: { leaderboard: LeaderboardEntry[] }) => setLeaderboard(data.leaderboard))
      .catch(() => {});
  }, []);

  // Recalculate personalized Leave-By Time whenever destination, reach time, start location, or transport changes
  useEffect(() => {
    const targetArrivalMs = parseTimeInputToFutureMs(reachTimeStr);
    const controller = new AbortController();

    void fetch('/api/sg/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        start: homePlace.location,
        destination: destPlace.location,
        targetArrivalMs,
        transportMode: selectedTransport,
      }),
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((data) => setLeaveEstimate(data))
      .catch(() => {});

    return () => controller.abort();
  }, [homePlace.location, destPlace.location, reachTimeStr, selectedTransport]);

  // Connect Socket.IO when inside a room
  useEffect(() => {
    if (!room?.code) return;

    const socket = io('/', { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('room:subscribe', room.code);
    });

    socket.on('room:updated', (updated: RaceRoom) => {
      setRoom(updated);
      setMe((prev) => (prev ? updated.players.find((p) => p.id === prev.id) ?? prev : prev));

      if (updated.status === 'finished') {
        triggerHaptic('success');
        void fetch('/api/leaderboard')
          .then((r) => r.json())
          .then((data: { leaderboard: LeaderboardEntry[] }) => setLeaderboard(data.leaderboard))
          .catch(() => {});
      }
    });

    // Individual Staggered Departure Notification
    socket.on('player:time_to_leave', (notif: DepartureNotification) => {
      setDepartureBanner(notif);
      playDepartureAlertChime();
      triggerHaptic('warning');

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        new Notification(`Time to leave, ${notif.playerName}!`, {
          body: notif.message,
        });
      }

      if (notif.playerId === meIdRef.current) {
        setCountdownTriggersServerStart(false);
        setShowCountdown(true);
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [room?.code]);

  // Auto-play latest Gemini AI commentary audio
  useEffect(() => {
    const latest = room?.commentary?.[0];
    if (!latest || latest.id === lastSpokenCommentIdRef.current) return;
    lastSpokenCommentIdRef.current = latest.id;
    playCommentaryAudio({
      text: latest.text,
      audioBase64: latest.audioBase64,
      audioMimeType: latest.audioMimeType,
      muted,
    });
  }, [room?.commentary, muted]);

  useEffect(() => {
    return () => {
      if (gpsWatchRef.current !== null) {
        navigator.geolocation.clearWatch(gpsWatchRef.current);
      }
      stopCommentaryAudio();
    };
  }, []);

  async function requestNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
  }

  function handleSelectCurrentLocation() {
    setStartLocMode('gps');
    if (!('geolocation' in navigator)) {
      setError('GPS unavailable in this browser — enter another starting location below.');
      return;
    }
    setGpsLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setHomePlace({
          name: `Current Location (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
          address: `Live GPS (${lat}, ${lng})`,
          location: { lat, lng },
        });
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setError('Could not read live GPS — switch to Address to search your house location.');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }

  async function handleCreateAndJoin(autoDemo = false) {
    setBusy(true);
    setError(null);
    try {
      const targetArrivalMs = parseTimeInputToFutureMs(reachTimeStr);
      const matchedPreset = presets?.destinations.find(
        (d) => d.name.toLowerCase() === destPlace.name.toLowerCase()
      );

      const createRes = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destinationId: matchedPreset?.id,
          customDestination: matchedPreset
            ? undefined
            : {
                id: 'custom',
                name: destPlace.name,
                area: destPlace.address.split(',')[0] || 'Singapore',
                lat: destPlace.location.lat,
                lng: destPlace.location.lng,
                vibe: 'Singapore squad hangout',
                sampleForfeits: [
                  `Buys iced kopi or bubble tea for everyone at ${destPlace.name}`,
                  `Treats the group to dessert near ${destPlace.name}`,
                ],
              },
          targetArrivalMs,
          commentaryStyle: 'singlish',
        }),
      });
      const { room: created } = (await createRes.json()) as { room: RaceRoom };

      const joinRes = await fetch(`/api/rooms/${created.code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: playerName.trim() || 'SG Racer',
          kart: selectedKart,
          avatar: selectedAvatar,
          transportMode: selectedTransport,
          startAddress: homePlace.name,
          location: homePlace.location,
          telegramId,
        }),
      });
      const joined = (await joinRes.json()) as { room: RaceRoom; player: Player };
      setRoom(joined.room);
      setMe(joined.player);
      triggerHaptic('impact');

      if (autoDemo) {
        const botRes = await fetch(`/api/rooms/${created.code}/demo-bots`, { method: 'POST' });
        const { room: withBots } = (await botRes.json()) as { room: RaceRoom };
        setRoom(withBots);
        setCountdownTriggersServerStart(true);
        setShowCountdown(true);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinExisting() {
    if (!joinCode.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const joinRes = await fetch(`/api/rooms/${joinCode.trim().toUpperCase()}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: playerName.trim() || 'SG Racer',
          kart: selectedKart,
          avatar: selectedAvatar,
          transportMode: selectedTransport,
          startAddress: homePlace.name,
          location: homePlace.location,
          telegramId,
        }),
      });
      if (!joinRes.ok) {
        const data = (await joinRes.json()) as { error?: string };
        throw new Error(data.error || 'Room not found');
      }
      const joined = (await joinRes.json()) as { room: RaceRoom; player: Player };
      setRoom(joined.room);
      setMe(joined.player);
      triggerHaptic('impact');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const startRaceOnServer = useCallback(
    async (simulate: boolean) => {
      if (!room) return;
      const res = await fetch(`/api/rooms/${room.code}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ simulate }),
      });
      const data = (await res.json()) as { room: RaceRoom };
      setRoom(data.room);
    },
    [room]
  );

  const handleCountdownComplete = useCallback(() => {
    setShowCountdown(false);
    if (countdownTriggersServerStart) {
      setCountdownTriggersServerStart(false);
      void startRaceOnServer(Boolean(room?.isDemoMode));
    }
  }, [countdownTriggersServerStart, room?.isDemoMode, startRaceOnServer]);

  async function handleStartIndividualEarly(playerId: string) {
    if (!room) return;
    const res = await fetch(`/api/rooms/${room.code}/players/${playerId}/start-now`, {
      method: 'POST',
    });
    if (res.ok) {
      const data = (await res.json()) as { room: RaceRoom; player: Player };
      setRoom(data.room);
      setMe(data.player);
    }
  }

  async function handleAddBots() {
    if (!room) return;
    const res = await fetch(`/api/rooms/${room.code}/demo-bots`, { method: 'POST' });
    const data = (await res.json()) as { room: RaceRoom };
    setRoom(data.room);
  }

  async function handleChangeStyle(style: CommentaryStyle) {
    if (!room) return;
    const res = await fetch(`/api/rooms/${room.code}/style`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ style }),
    });
    const data = (await res.json()) as { room: RaceRoom };
    setRoom(data.room);
  }

  function toggleLiveGps() {
    if (!room || !me) return;

    if (gpsActive && gpsWatchRef.current !== null) {
      navigator.geolocation.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = null;
      setGpsActive(false);
      return;
    }

    if (!('geolocation' in navigator)) {
      setError('Geolocation is not supported in this browser.');
      return;
    }

    setGpsActive(true);
    gpsWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        socketRef.current?.emit('player:location', {
          code: room.code,
          playerId: me.id,
          location: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        });
      },
      () => {
        setGpsActive(false);
        setError('Could not read GPS — use Demo Simulation or Telegram Live Location.');
      },
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
  }

  function copyInviteLink() {
    if (!room) return;
    const url = `${window.location.origin}/?room=${room.code}`;
    void navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function resetToLobby() {
    stopCommentaryAudio();
    lastSpokenCommentIdRef.current = null;
    setDepartureBanner(null);
    setRoom(null);
    setMe(null);
  }

  const activeKartMeta = presets?.karts.find((k) => k.id === selectedKart);

  // =========================================================================
  // SCREEN 1: STITCH-INSPIRED LOBBY & SETUP (NATURAL MATTE MOTORSPORT UI)
  // =========================================================================
  if (!room) {
    return (
      <div className="min-h-screen bg-[#111214] text-zinc-100 flex flex-col">
        <div className="max-w-2xl w-full mx-auto flex-1 flex flex-col px-4 pb-8">
          {/* Minimal Motorsport Top Bar */}
          <header className="pt-5 pb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#181A1E] border border-[#2C3038] flex items-center justify-center">
                <Flag className="w-4 h-4 text-zinc-200" />
              </div>
              <div>
                <p className="font-arcade text-[11px] font-bold tracking-wider uppercase text-zinc-400">
                  Singapore Meetup GP
                </p>
                <p className="text-xs text-zinc-200">
                  {isTelegram ? 'Telegram Mini App' : 'Live Qualifying'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {notifPermission !== 'granted' && (
                <button
                  type="button"
                  onClick={() => void requestNotifications()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#181A1E] hover:bg-[#22252B] border border-[#2C3038] text-xs font-medium text-zinc-300 cursor-pointer transition-colors"
                >
                  <Bell className="w-3.5 h-3.5 text-[#D4A039]" />
                  Alerts
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#162B22] border border-[#264D3B] text-[#4BCE97] text-[11px] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4BCE97]" />
                {presets?.geminiEnabled ? 'Gemini Live' : 'Ready'}
              </span>
            </div>
          </header>

          <main className="flex-1 flex flex-col gap-5 mt-1">
            {/* Editorial Hero Title + Kart Stage + Overlapping Leave-By Telemetry Card */}
            <section className="flex flex-col items-center text-center">
              <div className="inline-flex items-center gap-1.5 mb-1">
                <span className="w-2 h-2 rounded-full bg-[#D93829]" />
                <span className="font-arcade text-[11px] uppercase tracking-widest text-zinc-400">
                  Staggered Fairness Start
                </span>
              </div>
              <h1 className="font-arcade font-bold text-3xl sm:text-4xl tracking-tight text-zinc-100">
                MEETUP GP
              </h1>
              <p className="text-xs text-zinc-400 mt-1">
                {destPlace.name} · Target {reachTimeStr} SGT
              </p>

              {/* Kart Showcase Stage */}
              <div className="w-full mt-4">
                <div className="relative rounded-2xl bg-[#181A1E] border border-[#2C3038] pt-6 pb-14 px-4 flex flex-col items-center overflow-hidden">
                  <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#22252B] border border-[#323640] text-[11px] font-arcade font-semibold text-zinc-200">
                    {activeKartMeta?.name ?? 'Marina Hydro Kart'}
                  </div>
                  <div className="animate-kart">
                    <KartSprite
                      kart={selectedKart}
                      avatar={selectedAvatar}
                      size={112}
                      isRacing
                    />
                  </div>
                </div>

                {/* Overlapping Frosted Leave-By Telemetry Card (Stitch Hero Pattern) */}
                <article className="-mt-9 mx-3 sm:mx-5 relative z-10 rounded-2xl bg-[#20232A]/95 backdrop-blur-md border border-[#323640] p-4 shadow-xl flex items-center justify-between gap-4 text-left">
                  <div>
                    <span className="font-arcade text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Fairness Leave-By Time
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="font-mono-num font-bold text-3xl text-zinc-100">
                        {leaveEstimate
                          ? leaveEstimate.shouldLeaveNow
                            ? 'NOW'
                            : new Date(leaveEstimate.leaveByMs).toLocaleTimeString('en-SG', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                              })
                          : '--:--'}
                      </span>
                      <span className="font-arcade text-xs text-zinc-400">SGT</span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {leaveEstimate
                        ? `${leaveEstimate.estimatedMinutes} min via ${selectedTransport.toUpperCase()} (${leaveEstimate.distanceKm} km) · Auto-starts at leave time`
                        : 'Calculating fair departure time...'}
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#2A2E37] border border-[#3B404B] flex items-center justify-center shrink-0">
                    <AlarmClock className="w-5 h-5 text-[#4BCE97]" />
                  </div>
                </article>
              </div>
            </section>

            {/* Pit Stop & Start Grid Card */}
            <section className="rounded-2xl bg-[#181A1E] border border-[#2C3038] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-arcade font-bold text-base text-zinc-100">
                  Pit Stop &amp; Start Grid
                </h2>
                <span className="font-arcade text-[11px] uppercase tracking-wider text-[#D4A039]">
                  Pole Setup
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <LocationSearchInput
                    label="Destination"
                    placeholder="Search any SG mall, café, MRT, or postal code..."
                    value={destPlace}
                    onChange={setDestPlace}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block font-arcade text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
                    Time to Reach
                  </label>
                  <input
                    type="time"
                    value={reachTimeStr}
                    onChange={(e) => setReachTimeStr(e.target.value)}
                    className="w-full rounded-xl bg-[#22252B] border border-[#323640] px-3 py-2.5 text-sm font-mono-num font-semibold text-zinc-100 focus:outline-none focus:border-zinc-400"
                  />
                  <div className="flex gap-1 mt-1.5">
                    {[15, 30, 60].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setReachTimeStr(toTimeInputValue(Date.now() + m * 60_000))}
                        className="flex-1 py-1 rounded-lg bg-[#22252B] hover:bg-[#2B2F37] border border-[#2F333C] text-[10px] font-mono-num text-zinc-300 cursor-pointer transition-colors"
                      >
                        +{m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick SG Destination Pills */}
              <div className="flex flex-wrap gap-1.5">
                {(presets?.destinations ?? []).map((d) => {
                  const selected = destPlace.name === d.name;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        setDestPlace({
                          name: d.name,
                          address: `${d.name}, ${d.area}, Singapore`,
                          location: { lat: d.lat, lng: d.lng },
                        })
                      }
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-zinc-100 border-zinc-100 text-[#111214]'
                          : 'bg-[#22252B] border-[#323640] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {d.name}
                    </button>
                  );
                })}
              </div>

              {/* Start Location + Racer Name */}
              <div className="pt-3 border-t border-[#262932] space-y-3">
                <div className="grid sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="block font-arcade text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
                      Driver Name
                    </label>
                    <input
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      className="w-full rounded-xl bg-[#22252B] border border-[#323640] px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-zinc-400"
                      placeholder="Your name"
                    />
                  </div>

                  <div className="sm:col-span-7 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-arcade text-[11px] uppercase tracking-wider text-zinc-400">
                        Start Location
                      </span>
                      <div className="inline-flex rounded-full bg-[#111214] border border-[#2C3038] p-0.5">
                        <button
                          type="button"
                          onClick={handleSelectCurrentLocation}
                          className={`px-3 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                            startLocMode === 'gps'
                              ? 'bg-zinc-100 text-[#111214]'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <Crosshair className="w-3 h-3" />
                          {gpsLoading ? 'Locating...' : 'Live GPS'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStartLocMode('other')}
                          className={`px-3 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                            startLocMode === 'other'
                              ? 'bg-zinc-100 text-[#111214]'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <Home className="w-3 h-3" />
                          Address
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {startLocMode === 'other' ? (
                  <LocationSearchInput
                    placeholder="Search your house postal code, HDB block, or street..."
                    value={homePlace}
                    onChange={setHomePlace}
                    allowGps
                  />
                ) : (
                  <div className="rounded-xl bg-[#22252B] border border-[#323640] px-3.5 py-2.5 text-xs text-zinc-300 flex items-center justify-between">
                    <span className="truncate">{homePlace.name}</span>
                    <button
                      type="button"
                      onClick={handleSelectCurrentLocation}
                      className="text-zinc-400 hover:text-zinc-100 underline text-[11px] shrink-0 ml-2 cursor-pointer"
                    >
                      Refresh
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Transport Mode Selector (Clean 4-Column Tactile Tiles) */}
            <section className="space-y-2">
              <h2 className="font-arcade text-[11px] uppercase tracking-wider text-zinc-400 px-1">
                Transport Mode
              </h2>
              <div className="grid grid-cols-4 gap-2">
                {TRANSPORT_UI.map(({ id, label, Icon }) => {
                  const active = selectedTransport === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedTransport(id)}
                      className={`py-3 px-2 rounded-2xl border flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-zinc-100 border-zinc-100 text-[#111214]'
                          : 'bg-[#181A1E] border-[#2C3038] text-zinc-300 hover:bg-[#22252B]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="font-arcade text-xs font-bold">{label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Driver Avatar & Kart Garage */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-arcade text-[11px] uppercase tracking-wider text-zinc-400">
                  Driver &amp; Kart Garage
                </h2>
                <span className="text-xs text-zinc-400">Driver: {playerName || 'SG Racer'}</span>
              </div>

              {/* Driver Avatar Row */}
              <div className="grid grid-cols-5 gap-2">
                {(presets?.avatars ?? [
                  { id: 'cap', name: 'Red Cap', tagline: '', primaryColor: '#EF4444', skinTone: '#FDBA74' },
                  { id: 'visor', name: 'Visor', tagline: '', primaryColor: '#06B6D4', skinTone: '#FCD34D' },
                  { id: 'shades', name: 'Shades', tagline: '', primaryColor: '#A855F7', skinTone: '#D97706' },
                  { id: 'merlion_hat', name: 'Merlion', tagline: '', primaryColor: '#F59E0B', skinTone: '#FED7AA' },
                  { id: 'helmet', name: 'F1 Pro', tagline: '', primaryColor: '#10B981', skinTone: '#FDBA74' },
                ]).map((av) => {
                  const active = selectedAvatar === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setSelectedAvatar(av.id as AvatarId)}
                      className={`p-2 rounded-2xl border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#22252B] border-zinc-200 text-zinc-100'
                          : 'bg-[#181A1E] border-[#2C3038] text-zinc-400 hover:bg-[#20232A]'
                      }`}
                    >
                      <AvatarPortrait avatar={av.id as AvatarId} size={34} />
                      <span className="text-[11px] font-medium truncate w-full text-center">
                        {av.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Kart Chassis Row */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(presets?.karts ?? []).map((k) => {
                  const active = selectedKart === k.id;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setSelectedKart(k.id)}
                      className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#22252B] border-zinc-200 text-zinc-100'
                          : 'bg-[#181A1E] border-[#2C3038] text-zinc-400 hover:bg-[#20232A]'
                      }`}
                    >
                      <KartSprite kart={k.id} avatar={selectedAvatar} size={48} isRacing={active} />
                      <span className="text-[11px] font-medium leading-tight text-center">
                        {k.name.replace(' Kart', '')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {error && <p className="text-xs text-[#E06C65] px-1">{error}</p>}

            {/* Grounded Motorsport Action Dock */}
            <footer className="space-y-3 pt-1">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateAndJoin(false)}
                  className="px-4 py-3.5 rounded-xl bg-[#22252B] hover:bg-[#2B2F37] border border-[#323640] text-zinc-100 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Users className="w-4 h-4 text-zinc-300" />
                  Create Lobby
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateAndJoin(true)}
                  className="flex-1 px-5 py-3.5 rounded-xl bg-[#D93829] hover:bg-[#C22F21] active:scale-[0.99] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap shadow-md"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Lock In &amp; Start Demo GP
                </button>
              </div>

              {/* Clean Room Code Join Row */}
              <div className="flex items-center gap-2">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Join with 5-letter room code..."
                  className="flex-1 rounded-xl bg-[#181A1E] border border-[#2C3038] px-3.5 py-2.5 text-xs font-mono-num uppercase tracking-wider text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400"
                />
                <button
                  type="button"
                  disabled={busy || !joinCode.trim()}
                  onClick={() => void handleJoinExisting()}
                  className="px-4 py-2.5 rounded-xl bg-[#22252B] hover:bg-[#2B2F37] disabled:opacity-40 border border-[#323640] text-zinc-200 text-xs font-medium cursor-pointer transition-colors"
                >
                  Join
                </button>
              </div>
            </footer>
          </main>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 2: FULL-SCREEN 3D SINGAPORE RACE MAP + FLOATING HUD & BOTTOM SHEET
  // =========================================================================
  const myRank = me?.rank ?? 1;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#111214] text-zinc-100">
      <CountdownOverlay active={showCountdown} onComplete={handleCountdownComplete} />

      {room.status === 'finished' && (
        <PodiumModal room={room} leaderboard={leaderboard} onNewRace={resetToLobby} />
      )}

      {/* Full-Screen 3D Singapore Map Canvas */}
      <div className="absolute inset-0">
        <SingaporeArcadeMap
          destination={room.destination}
          players={room.players}
          currentPlayerId={me?.id}
        />
      </div>

      {/* Floating Top Header Overlay */}
      <header className="absolute top-0 left-0 right-0 z-20 px-3 pt-3 pb-2 pointer-events-none">
        <div className="max-w-5xl mx-auto rounded-2xl bg-[#14161A]/85 backdrop-blur-md border border-[#2C3038] px-3 py-2 flex items-center justify-between gap-2 shadow-xl pointer-events-auto">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={resetToLobby}
              className="px-2.5 py-1 rounded-full bg-[#2B2416] border border-[#59471E] text-[#EBC260] font-arcade text-xs font-bold shrink-0 cursor-pointer"
            >
              #{myRank} {myRank === 1 ? 'POLE' : 'POS'}
            </button>
            <div className="min-w-0">
              <h1 className="font-arcade font-bold text-sm text-zinc-100 leading-tight truncate">
                {room.destination.name} GP
              </h1>
              <p className="text-[11px] text-zinc-400 truncate">
                Goal{' '}
                {new Date(room.targetArrivalMs).toLocaleTimeString('en-SG', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                })}{' '}
                · <span className="font-mono-num text-zinc-200">{room.code}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={copyInviteLink}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#22252B] hover:bg-[#2B2F37] border border-[#323640] text-[11px] font-medium text-zinc-200 cursor-pointer transition-colors"
            >
              {copied ? <Check className="w-3 h-3 text-[#4BCE97]" /> : <Copy className="w-3 h-3 text-zinc-400" />}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Invite'}</span>
            </button>

            <button
              type="button"
              onClick={toggleLiveGps}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-medium cursor-pointer border transition-colors ${
                gpsActive
                  ? 'bg-[#162B22] border-[#2B5944] text-[#4BCE97]'
                  : 'bg-[#22252B] hover:bg-[#2B2F37] border-[#323640] text-zinc-200'
              }`}
            >
              <Navigation className="w-3 h-3" />
              <span>{gpsActive ? 'Live' : 'GPS'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Floating Departure Alert Banner */}
      {departureBanner && (
        <div className="absolute top-32 left-3 right-3 z-20 max-w-md mx-auto pointer-events-auto">
          <div className="rounded-2xl bg-[#291818]/95 backdrop-blur-md border border-[#5C2B2B] px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-2xl">
            <div className="flex items-center gap-2.5 min-w-0">
              <Bell className="w-4 h-4 text-[#E06C65] shrink-0" />
              <div className="min-w-0">
                <p className="font-arcade text-[11px] font-bold uppercase tracking-wide text-zinc-100">
                  Time to Leave
                </p>
                <p className="text-xs text-zinc-300 truncate">{departureBanner.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDepartureBanner(null)}
              className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-zinc-100 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Bottom HUD Sheet (Compact Peek by default so 3D Map fills screen; Expandable for full Standings + Excuse Mic) */}
      <div className="absolute bottom-0 left-0 right-0 z-20 px-3 pb-3 pointer-events-none">
        <div className="max-w-xl mx-auto space-y-2 pointer-events-auto">
          {/* Lobby Quick-Start Bar */}
          {room.status === 'lobby' && (
            <div className="rounded-2xl bg-[#14161A]/92 backdrop-blur-md border border-[#2C3038] p-3 flex flex-wrap items-center justify-between gap-2 shadow-xl">
              <div className="text-xs text-zinc-300">
                Room <strong className="text-zinc-100 font-mono-num">{room.code}</strong> · Auto-starts at Leave-By time
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleAddBots()}
                  className="px-3 py-1.5 rounded-xl bg-[#22252B] hover:bg-[#2B2F37] border border-[#323640] text-xs font-medium text-zinc-200 flex items-center gap-1 cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5 text-zinc-400" />
                  Bots
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCountdownTriggersServerStart(true);
                    setShowCountdown(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#D93829] hover:bg-[#C22F21] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Start Race
                </button>
              </div>
            </div>
          )}

          {/* Expandable Sheet Container */}
          <div className="rounded-2xl bg-[#14161A]/92 backdrop-blur-md border border-[#2C3038] shadow-2xl overflow-hidden">
            {/* Sheet Drag/Toggle Handle + Top Racer Peek */}
            <button
              type="button"
              onClick={() => setHudExpanded(!hudExpanded)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#1A1D23] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-arcade text-xs font-bold text-[#D4A039] shrink-0">
                  P1 {room.players[0]?.name ?? '—'}
                </span>
                <span className="text-xs text-zinc-400 truncate">
                  {room.commentary[0]?.text
                    ? `"${room.commentary[0].text}"`
                    : `${room.players.length} racers · Tap for Standings & Radio`}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300 shrink-0">
                {hudExpanded ? 'Map' : 'HUD'}
                {hudExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </span>
            </button>

            {hudExpanded && (
              <div className="px-3 pb-3 space-y-2.5 max-h-[58dvh] overflow-y-auto border-t border-[#24272F] pt-2.5">
                <CommentaryFeed
                  items={room.commentary}
                  style={room.commentaryStyle}
                  muted={muted}
                  onToggleMute={() => {
                    if (!muted) stopCommentaryAudio();
                    setMuted(!muted);
                  }}
                  onChangeStyle={(s) => void handleChangeStyle(s)}
                />

                <RaceHUD
                  players={room.players}
                  currentPlayerId={me?.id}
                  targetArrivalMs={room.targetArrivalMs}
                  onStartIndividualEarly={(pid) => void handleStartIndividualEarly(pid)}
                />

                {me && (
                  <ExcuseRecorder
                    roomCode={room.code}
                    playerId={me.id}
                    playerName={me.name}
                    latestExcuse={room.excuses[0]}
                    onSubmitted={() => triggerHaptic('warning')}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
