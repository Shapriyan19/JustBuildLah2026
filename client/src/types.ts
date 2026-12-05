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

export interface SGSearchResult {
  id: string;
  name: string;
  address: string;
  postalCode?: string;
  lat: number;
  lng: number;
  category: 'address' | 'mrt' | 'bus_stop' | 'landmark';
}

export interface SGMrtStation {
  code: string;
  name: string;
  line: 'NSL' | 'EWL' | 'NEL' | 'CCL' | 'DTL' | 'TEL';
  color: string;
  lat: number;
  lng: number;
}

export interface SGBusStop {
  code: string;
  name: string;
  road?: string;
  lat: number;
  lng: number;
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
  routePath: LatLng[];
  routeProgress: number;
  initialDistanceKm: number;
  remainingDistanceKm: number;
  leaveByMs: number;
  playerState: PlayerRaceState;
  individualStartedAtMs?: number;
  departureNotified?: boolean;
  progressPct: number;
  fairnessScore: number;
  minutesDelta: number;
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

export interface PresetsResponse {
  destinations: SGDestination[];
  neighborhoods: SGNeighborhood[];
  karts: KartOption[];
  avatars: AvatarOption[];
  transportModes: TransportOption[];
  geminiEnabled: boolean;
  telegramEnabled: boolean;
}
