import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Bell,
  Bot,
  Check,
  Clock,
  Copy,
  Crosshair,
  Flag,
  Home,
  Navigation,
  Play,
  Sparkles,
  Users,
  X,
  Zap,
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
    // AudioContext may require user interaction
  }
}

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
      .catch(() => setError('Could not connect to Chiong Kart SG server.'));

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

    // Individual Staggered Departure Notification!
    socket.on('player:time_to_leave', (notif: DepartureNotification) => {
      setDepartureBanner(notif);
      playDepartureAlertChime();
      triggerHaptic('warning');

      // Native browser notification if permitted
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        new Notification(`🏁 Time to Leave, ${notif.playerName}!`, {
          body: notif.message,
        });
      }

      // If it's MY personal start time, show the personal 3-2-1-CHIONG countdown!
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

  // Cleanup GPS watch & audio on unmount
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
          name: `My Current Location (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
          address: `Live GPS (${lat}, ${lng})`,
          location: { lat, lng },
        });
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setError('Could not read live GPS — switch to "Another Location" to search your house address.');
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
        setError('Could not read GPS — use Demo Simulation or Telegram Live Location!');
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

  // --- LOBBY SCREEN ---
  if (!room) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col">
        <div className="h-2.5 bg-checkered" />

        <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-6 space-y-5">
          {/* Hero Header */}
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-xs font-arcade font-bold">
              <Zap className="w-3.5 h-3.5" />
              SINGAPORE ARCADE MEETUP RACE • BUILT WITH GEMINI
            </div>
            <h1 className="font-arcade font-bold text-4xl sm:text-5xl tracking-tight bg-gradient-to-r from-amber-300 via-cyan-300 to-emerald-300 bg-clip-text text-transparent">
              CHIONG KART SG
            </h1>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Everyone gets their own fair start time based on their home & transport. When your start time hits, your alert fires and your kart launches!
            </p>
            <div className="flex items-center justify-center flex-wrap gap-2 text-[11px]">
              <span
                className={`px-2 py-0.5 rounded-full border ${
                  presets?.geminiEnabled
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <Sparkles className="w-3 h-3 inline mr-1" />
                {presets?.geminiEnabled ? 'Gemini AI Live' : 'Gemini Fallback Mode'}
              </span>
              {isTelegram && (
                <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/40 text-sky-300">
                  Telegram Mini App
                </span>
              )}
              {notifPermission !== 'granted' && (
                <button
                  type="button"
                  onClick={() => void requestNotifications()}
                  className="px-2.5 py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 cursor-pointer flex items-center gap-1"
                >
                  <Bell className="w-3 h-3" /> Enable Leave-Time Alerts
                </button>
              )}
            </div>
          </div>

          {/* Racer Setup Card */}
          <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-5 space-y-5 shadow-2xl">
            {/* Step 1: Destination & Exact Time to Reach */}
            <div className="space-y-2.5 pb-4 border-b border-slate-800">
              <div className="grid sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <LocationSearchInput
                    label="🏁 1. Destination (Search any SG Mall, Café, MRT, Bus Stop, Postal Code)"
                    placeholder="Search Marina Bay Sands, Bugis, Jewel, 238801..."
                    value={destPlace}
                    onChange={setDestPlace}
                    accent="amber"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block font-arcade text-xs uppercase text-amber-300 mb-1.5">
                    <Clock className="w-3.5 h-3.5 inline mr-1" />
                    Time to Reach
                  </label>
                  <input
                    type="time"
                    value={reachTimeStr}
                    onChange={(e) => setReachTimeStr(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-amber-400/60 px-3 py-2.5 text-sm font-arcade font-bold text-white focus:outline-none focus:border-amber-400"
                  />
                  <div className="flex gap-1 mt-1.5">
                    {[15, 30, 60].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setReachTimeStr(toTimeInputValue(Date.now() + m * 60_000))}
                        className="flex-1 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-arcade text-slate-300 cursor-pointer"
                      >
                        +{m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick SG Destination Chips */}
              <div className="flex flex-wrap gap-1.5">
                {(presets?.destinations ?? []).map((d) => (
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
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                      destPlace.name === d.name
                        ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    🏁 {d.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: Racer Name & Start Location (Current Location OR Another Location) */}
            <div className="space-y-3 pb-4 border-b border-slate-800">
              <div className="grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="block font-arcade text-xs uppercase text-slate-400 mb-1.5">
                    Racer Name
                  </label>
                  <input
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm focus:outline-none focus:border-cyan-400"
                    placeholder="Your name"
                  />
                </div>

                <div className="sm:col-span-8">
                  <label className="block font-arcade text-xs uppercase text-slate-400 mb-1.5">
                    2. Where Are You Starting From?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleSelectCurrentLocation}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-arcade font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        startLocMode === 'gps'
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      {gpsLoading ? 'LOCATING...' : 'CURRENT LOCATION'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStartLocMode('other')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-arcade font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        startLocMode === 'other'
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Home className="w-3.5 h-3.5" />
                      ANOTHER LOCATION
                    </button>
                  </div>
                </div>
              </div>

              {startLocMode === 'other' ? (
                <LocationSearchInput
                  label="🏠 Enter Your House / Starting Address (Postal Code, HDB Blk, Street)"
                  placeholder="e.g. 520412, Blk 18 Tiong Bahru Rd, NUS..."
                  value={homePlace}
                  onChange={setHomePlace}
                  allowGps
                  accent="cyan"
                />
              ) : (
                <div className="rounded-xl bg-cyan-950/30 border border-cyan-500/40 px-3.5 py-2.5 text-xs text-cyan-200 flex items-center justify-between">
                  <span>📍 Starting from: <strong>{homePlace.name}</strong></span>
                  <button
                    type="button"
                    onClick={handleSelectCurrentLocation}
                    className="underline text-[11px] cursor-pointer"
                  >
                    Refresh GPS
                  </button>
                </div>
              )}

              {/* Transport Mode Picker */}
              <div>
                <label className="block font-arcade text-xs uppercase text-slate-400 mb-2">
                  3. Way of Transport (Sets Your Personal Leave-By Time)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(presets?.transportModes ?? [
                    { id: 'mrt', label: 'MRT', emoji: '🚆', avgSpeedKmh: 36, color: '#00E5A0', description: 'Rail lines' },
                    { id: 'bus', label: 'Bus', emoji: '🚌', avgSpeedKmh: 22, color: '#FF3D5A', description: 'Bus routes' },
                    { id: 'cab', label: 'Cab / Grab', emoji: '🚕', avgSpeedKmh: 44, color: '#00B2FF', description: 'Expressway' },
                    { id: 'walk', label: 'Walk', emoji: '🚶', avgSpeedKmh: 5, color: '#FFD23F', description: 'Footpaths' },
                  ]).map((mode) => {
                    const active = selectedTransport === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setSelectedTransport(mode.id as TransportMode)}
                        className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.2)]'
                            : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-lg">{mode.emoji}</span>
                          <span className="text-[10px] font-arcade text-slate-400">
                            ~{mode.avgSpeedKmh} km/h
                          </span>
                        </div>
                        <div className="font-arcade font-bold text-xs text-white mt-1">
                          {mode.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Calculated Personal Leave-By Preview */}
              {leaveEstimate && (
                <div className="rounded-2xl bg-gradient-to-r from-indigo-950/90 via-slate-900 to-emerald-950/70 border border-indigo-400/50 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-arcade uppercase text-indigo-300">
                      Your Calculated Personal Start Time
                    </div>
                    <div className="font-arcade font-bold text-lg text-white">
                      {leaveEstimate.shouldLeaveNow
                        ? '🚦 LEAVE RIGHT NOW!'
                        : `⏰ Leave by ${new Date(leaveEstimate.leaveByMs).toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit' })}`}
                    </div>
                  </div>
                  <div className="text-right text-xs text-slate-300">
                    <div>
                      <strong>{leaveEstimate.distanceKm} km</strong> • Est.{' '}
                      <strong>{leaveEstimate.estimatedMinutes} min</strong> travel
                    </div>
                    <div className="text-[10px] text-emerald-300">
                      Auto-notifies & starts your race at start time
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Driver Avatar + Arcade Kart/Bike Customizer */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="font-arcade text-xs uppercase text-slate-400">
                  4. Customize Your Driver Avatar & Racing Kart
                </label>
                <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800">
                  <KartSprite kart={selectedKart} avatar={selectedAvatar} size={46} isRacing />
                  <span className="text-[11px] font-arcade text-amber-300">PREVIEW</span>
                </div>
              </div>

              {/* Driver Avatar Row */}
              <div className="grid grid-cols-5 gap-2">
                {(presets?.avatars ?? [
                  { id: 'cap', name: 'Red Cap', tagline: '', primaryColor: '#EF4444', skinTone: '#FDBA74' },
                  { id: 'visor', name: 'Cyber Visor', tagline: '', primaryColor: '#06B6D4', skinTone: '#FCD34D' },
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
                      className={`p-2 rounded-2xl border flex flex-col items-center gap-1 cursor-pointer transition ${
                        active
                          ? 'bg-amber-400/15 border-amber-400'
                          : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <AvatarPortrait avatar={av.id as AvatarId} size={36} />
                      <span className="font-arcade text-[10px] font-bold truncate w-full text-center">
                        {av.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Kart / Bike Chassis Row */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(presets?.karts ?? []).map((k) => {
                  const active = selectedKart === k.id;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setSelectedKart(k.id)}
                      className={`p-2 rounded-2xl border text-center flex flex-col items-center gap-1 transition cursor-pointer ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.2)]'
                          : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <KartSprite kart={k.id} avatar={selectedAvatar} size={50} isRacing={active} />
                      <span className="font-arcade font-bold text-[10px] leading-tight">
                        {k.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            {/* Action Buttons */}
            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <button
                disabled={busy}
                onClick={() => void handleCreateAndJoin(true)}
                className="py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-arcade font-bold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                INSTANT STAGGERED DEMO
              </button>

              <button
                disabled={busy}
                onClick={() => void handleCreateAndJoin(false)}
                className="py-3.5 px-4 rounded-2xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 font-arcade font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4" />
                CREATE FRIEND LOBBY
              </button>
            </div>

            {/* Join Existing Room */}
            <div className="pt-3 border-t border-slate-800 flex items-center gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Have a Room Code? (e.g. X7K9P)"
                className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs font-arcade uppercase tracking-widest focus:outline-none focus:border-cyan-400"
              />
              <button
                disabled={busy || !joinCode.trim()}
                onClick={() => void handleJoinExisting()}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 font-arcade font-bold text-xs cursor-pointer"
              >
                JOIN
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // --- ACTIVE RACE / LOBBY MAP SCREEN ---
  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <CountdownOverlay active={showCountdown} onComplete={handleCountdownComplete} />

      {room.status === 'finished' && (
        <PodiumModal room={room} leaderboard={leaderboard} onNewRace={resetToLobby} />
      )}

      {/* Staggered Individual Departure Notification Banner */}
      {departureBanner && (
        <div className="bg-gradient-to-r from-emerald-500 via-amber-400 to-orange-500 text-slate-950 px-4 py-2.5 flex items-center justify-between gap-3 shadow-xl z-30">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-arcade font-bold">
            <Bell className="w-4 h-4 animate-bounce shrink-0" />
            <span>🚦 {departureBanner.message}</span>
          </div>
          <button
            onClick={() => setDepartureBanner(null)}
            className="p-1 rounded-lg bg-slate-950/15 hover:bg-slate-950/25 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Arcade Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={resetToLobby}
            className="font-arcade font-bold text-base text-amber-300 hover:text-amber-200 cursor-pointer"
          >
            CHIONG KART SG
          </button>
          <span className="text-slate-600">|</span>
          <span className="text-xs text-slate-300 flex items-center gap-1">
            <Flag className="w-3.5 h-3.5 text-amber-400" />
            {room.destination.name}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[11px] font-arcade font-bold">
            REACH BY {new Date(room.targetArrivalMs).toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={copyInviteLink}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-arcade text-cyan-300 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            ROOM: {room.code}
          </button>

          <button
            onClick={toggleLiveGps}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-arcade font-bold cursor-pointer ${
              gpsActive
                ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-300'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            {gpsActive ? 'GPS LIVE' : 'SHARE GPS'}
          </button>
        </div>
      </header>

      {/* Main Split Layout: 3D Singapore Map + Arcade HUD Sidebar */}
      <div className="flex-1 grid lg:grid-cols-12 gap-3 p-3 max-w-[1440px] w-full mx-auto">
        {/* Map Column */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3">
          <div className="flex-1 min-h-[380px] lg:min-h-[560px]">
            <SingaporeArcadeMap
              destination={room.destination}
              players={room.players}
              currentPlayerId={me?.id}
            />
          </div>

          {/* Lobby Controls Bar */}
          {room.status === 'lobby' && (
            <div className="rounded-2xl bg-slate-900 border border-amber-400/40 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-300">
                Share room <strong className="text-amber-300 font-arcade">{room.code}</strong>! Each friend starts automatically when their personal Leave-By time hits, or test with SG bots now.
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void handleAddBots()}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-arcade font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5 text-cyan-300" />
                  ADD SG BOTS
                </button>
                <button
                  onClick={() => {
                    setCountdownTriggersServerStart(true);
                    setShowCountdown(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-arcade font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  START STAGGERED RACE!
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right HUD Column */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-3">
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
      </div>
    </div>
  );
}

export default App;
