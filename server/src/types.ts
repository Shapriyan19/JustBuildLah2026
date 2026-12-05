export interface LatLng {
  lat: number;
  lng: number;
}

export type KartId = 'mrt' | 'bus' | 'taxi' | 'merlion' | 'kopi';

export type AvatarId = 'cap' | 'visor' | 'shades' | 'merlion_hat' | 'helmet';

export interface AvatarOption {
  id: AvatarId;
  name: string;
  tagline: string;
  primaryColor: string;
  skinTone: string;
}

export type PlayerRaceState = 'waiting_to_leave' | 'racing' | 'finished';

export type TransportMode = 'mrt' | 'bus' | 'walk' | 'cab';

export interface TransportOption {
  id: TransportMode;
  label: string;
  emoji: string;
  avgSpeedKmh: number;
  color: string;
  description: string;
}

export interface KartOption {
  id: KartId;
  name: string;
  tagline: string;
  color: string;
  accent: string;
  avgSpeedKmh: number;
}

export interface SGDestination {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  vibe: string;
  sampleForfeits: string[];
}

export interface SGNeighborhood {
  id: string;
  name: string;
  lat: number;
  lng: number;
  corridor: string;
}

export type RaceStatus = 'lobby' | 'countdown' | 'racing' | 'finished';

export type CommentaryStyle = 'singlish' | 'arcade';

export interface Player {
  id: string;
  name: string;
  kart: KartId;
  avatar: AvatarId;
  transportMode: TransportMode;
  telegramId?: number;
  isBot?: boolean;
  startLocation: LatLng;
  currentLocation: LatLng;
  startAreaName: string;
  corridor: string;
  /** Full road/MRT/foot polyline from house to destination for smooth continuous animation */
  routePath: LatLng[];
  /** 0..1 continuous progress along routePath */
  routeProgress: number;
  initialDistanceKm: number;
  remainingDistanceKm: number;
  /** Personalized timestamp (ms) when this player should leave to arrive on time */
  leaveByMs: number;
  /** Individual staggered race state for this player */
  playerState: PlayerRaceState;
  /** Timestamp when this individual's race actually started */
  individualStartedAtMs?: number;
  /** Whether the departure notification has already been triggered for this player */
  departureNotified?: boolean;
  /** Demo-only: extra seconds past leaveByMs before this bot actually starts moving */
  demoLateDepartSec?: number;
  /** Demo-only: simulated minutes behind schedule (e.g. 7 = left 7 mins late) */
  simulatedDelayMinutes?: number;
  /** 0 to 100 journey progress */
  progressPct: number;
  /** Fair punctuality score used for ranking (higher = better on-time adherence) */
  fairnessScore: number;
  /** Estimated minutes ahead (+) or behind (-) target arrival time */
  minutesDelta: number;
  /** Estimated minutes remaining to reach destination */
  etaMinutes: number;
  statusBadge: string;
  hasDeparted: boolean;
  finishedAtMs?: number;
  finishOrder?: number;
  pointsAwarded?: number;
  rank: number;
  mercyShield?: boolean;
}

export interface CommentaryItem {
  id: string;
  timestampMs: number;
  eventType: 'start' | 'departure' | 'overtake' | 'late_alert' | 'final_lap' | 'finish' | 'excuse';
  text: string;
  speaker: string;
  /** Optional base64-encoded audio returned by Gemini audio/TTS */
  audioBase64?: string;
  audioMimeType?: string;
}

export interface DepartureNotification {
  roomCode: string;
  playerId: string;
  playerName: string;
  destinationName: string;
  transportMode: TransportMode;
  leaveByMs: number;
  message: string;
}

export interface ExcuseResult {
  id: string;
  playerId: string;
  playerName: string;
  transcript: string;
  verdict: string;
  mercyGranted: boolean;
  rating: number;
  timestampMs: number;
  audioBase64?: string;
  audioMimeType?: string;
}

export interface ForfeitAssignment {
  loserPlayerId: string;
  loserName: string;
  forfeitTitle: string;
  forfeitDetail: string;
  generatedByAI: boolean;
}

export interface RaceRoom {
  code: string;
  title: string;
  destination: SGDestination;
  targetArrivalMs: number;
  createdAtMs: number;
  startedAtMs?: number;
  finishedAtMs?: number;
  status: RaceStatus;
  commentaryStyle: CommentaryStyle;
  isDemoMode: boolean;
  telegramChatId?: number;
  players: Player[];
  commentary: CommentaryItem[];
  excuses: ExcuseResult[];
  forfeit?: ForfeitAssignment;
}

export interface LeaderboardEntry {
  playerKey: string;
  name: string;
  kart: KartId;
  totalPoints: number;
  racesCompleted: number;
  onTimeFinishes: number;
  lastPlaceCount: number;
}
