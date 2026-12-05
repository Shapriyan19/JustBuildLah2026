import type {
  AvatarOption,
  KartOption,
  SGDestination,
  SGNeighborhood,
  TransportOption,
} from '../types.js';

export const SINGAPORE_CENTER = {
  lat: 1.3521,
  lng: 103.8198,
};

export const SG_AVATARS: AvatarOption[] = [
  {
    id: 'cap',
    name: 'Red Cap Ace',
    tagline: 'Classic arcade speedster',
    primaryColor: '#EF4444',
    skinTone: '#FDBA74',
  },
  {
    id: 'visor',
    name: 'Cyber Visor',
    tagline: 'Neon Marina Bay drifter',
    primaryColor: '#06B6D4',
    skinTone: '#FCD34D',
  },
  {
    id: 'shades',
    name: 'Orchard Shades',
    tagline: 'Too cool to be late',
    primaryColor: '#A855F7',
    skinTone: '#D97706',
  },
  {
    id: 'merlion_hat',
    name: 'Merlion Mascot',
    tagline: 'Pure Singapore pride',
    primaryColor: '#F59E0B',
    skinTone: '#FED7AA',
  },
  {
    id: 'helmet',
    name: 'F1 Night Racer',
    tagline: 'Marina Bay circuit pro',
    primaryColor: '#10B981',
    skinTone: '#FDBA74',
  },
];

export const SG_TRANSPORT_MODES: TransportOption[] = [
  {
    id: 'mrt',
    label: 'MRT',
    emoji: '🚆',
    avgSpeedKmh: 36,
    color: '#00E5A0',
    description: 'Rail stations & interchanges',
  },
  {
    id: 'bus',
    label: 'Bus',
    emoji: '🚌',
    avgSpeedKmh: 22,
    color: '#FF3D5A',
    description: 'SBS / SMRT trunk & feeder routes',
  },
  {
    id: 'cab',
    label: 'Cab / Grab',
    emoji: '🚕',
    avgSpeedKmh: 44,
    color: '#00B2FF',
    description: 'Direct door-to-door expressway',
  },
  {
    id: 'walk',
    label: 'Walk',
    emoji: '🚶',
    avgSpeedKmh: 5.2,
    color: '#FFD23F',
    description: 'Footpaths & sheltered walkways',
  },
];

export const SG_KARTS: KartOption[] = [
  {
    id: 'mrt',
    name: 'Turbo GP Kart',
    tagline: 'Sleek F1 arcade kart with turbo boost',
    color: '#00E5A0',
    accent: '#006B4F',
    avgSpeedKmh: 38,
  },
  {
    id: 'bus',
    name: 'Super Moto Bike',
    tagline: 'Lean-in street racing superbike',
    color: '#FF3D5A',
    accent: '#8E1328',
    avgSpeedKmh: 26,
  },
  {
    id: 'taxi',
    name: 'Marina Hydro Kart',
    tagline: 'Blue twin-jet racer built for SG',
    color: '#00B2FF',
    accent: '#004E8A',
    avgSpeedKmh: 44,
  },
  {
    id: 'merlion',
    name: 'Golden Rally Buggy',
    tagline: 'Chunky-tire offroad chiong machine',
    color: '#FFD23F',
    accent: '#9A6B00',
    avgSpeedKmh: 36,
  },
  {
    id: 'kopi',
    name: 'Kopi Nitro Kart',
    tagline: 'Caffeinated gao siew dai racer',
    color: '#FF7A00',
    accent: '#7A3200',
    avgSpeedKmh: 32,
  },
];

export const SG_DESTINATIONS: SGDestination[] = [
  {
    id: 'mbs',
    name: 'Marina Bay Sands',
    area: 'Marina Bay',
    lat: 1.2834,
    lng: 103.8607,
    vibe: 'waterfront dining & cocktails',
    sampleForfeits: [
      'Buys everyone Milo Dinosaur or iced kopi at Rasapura Masters',
      'Must take a dramatic Merlion-pose group photo as the official photographer',
    ],
  },
  {
    id: 'bugis',
    name: 'Bugis Junction',
    area: 'Bugis',
    lat: 1.2994,
    lng: 103.8554,
    vibe: 'cafes, bubble tea & shopping',
    sampleForfeits: [
      'Buys bubble tea (with pearls!) for the entire squad at Bugis',
      'Must treat everyone to Haji Lane waffles after dinner',
    ],
  },
  {
    id: 'orchard',
    name: 'Orchard Ion',
    area: 'Orchard Road',
    lat: 1.304,
    lng: 103.8318,
    vibe: 'town hangout & desserts',
    sampleForfeits: [
      'Buys everyone Uncle Chieng traditional ice cream sandwiches on Orchard Road',
      'Pays for the first round of snacks at ION Basement',
    ],
  },
  {
    id: 'jewel',
    name: 'Jewel Changi Airport',
    area: 'Changi',
    lat: 1.3602,
    lng: 103.9898,
    vibe: 'Rain Vortex hangout & late-night supper',
    sampleForfeits: [
      'Buys everyone Shake Shack fries or bubble tea at Jewel',
      'Has to carry everyone’s shopping bags around the Rain Vortex',
    ],
  },
  {
    id: 'vivocity',
    name: 'VivoCity Waterfront',
    area: 'HarbourFront',
    lat: 1.2644,
    lng: 103.822,
    vibe: 'Sentosa meetup & harbourfront chill',
    sampleForfeits: [
      'Pays for everyone’s Sentosa Express monorail tickets',
      'Treats the table to Kaya Toast & Kopi at Ya Kun VivoCity',
    ],
  },
  {
    id: 'nus',
    name: 'NUS UTown',
    area: 'Kent Ridge',
    lat: 1.3049,
    lng: 103.7726,
    vibe: 'study session & supper',
    sampleForfeits: [
      'Buys Hwang’s or Flavours iced Milo for the whole study group',
      'Has to reserve the study table 30 minutes early next session',
    ],
  },
];

export const SG_NEIGHBORHOODS: SGNeighborhood[] = [
  { id: 'tampines', name: 'Tampines', lat: 1.3526, lng: 103.9447, corridor: 'PIE / East-West Line' },
  { id: 'jurong', name: 'Jurong East', lat: 1.3329, lng: 103.7436, corridor: 'AYE / East-West Line' },
  { id: 'woodlands', name: 'Woodlands', lat: 1.4382, lng: 103.789, corridor: 'CTE / North-South Line' },
  { id: 'tiongbahru', name: 'Tiong Bahru', lat: 1.2862, lng: 103.8271, corridor: 'Central / Tiong Bahru Rd' },
  { id: 'punggol', name: 'Punggol', lat: 1.4041, lng: 103.9025, corridor: 'KPE / North-East Line' },
  { id: 'bedok', name: 'Bedok', lat: 1.3236, lng: 103.9273, corridor: 'ECP / East-West Line' },
  { id: 'bishan', name: 'Bishan', lat: 1.3511, lng: 103.8484, corridor: 'CTE / Circle Line' },
  { id: 'clementi', name: 'Clementi', lat: 1.3152, lng: 103.7649, corridor: 'AYE / Clementi Rd' },
];

export const DEMO_BOT_PROFILES = [
  {
    name: 'Afiq',
    kart: 'bus' as const,
    avatar: 'helmet' as const,
    transportMode: 'bus' as const,
    houseAddress: 'Blk 731 Woodlands Circle',
    location: { lat: 1.4435, lng: 103.7981 },
    corridor: 'Bus 969 / CTE',
    speedFactor: 0.94,
    demoStartDelaySec: 0,
  },
  {
    name: 'Priya',
    kart: 'mrt' as const,
    avatar: 'visor' as const,
    transportMode: 'mrt' as const,
    houseAddress: 'Blk 215 Jurong East St 21',
    location: { lat: 1.3396, lng: 103.7392 },
    corridor: 'East-West Line MRT',
    speedFactor: 1.08,
    demoStartDelaySec: 3,
  },
  {
    name: 'Wei Ming',
    kart: 'taxi' as const,
    avatar: 'shades' as const,
    transportMode: 'cab' as const,
    houseAddress: 'Blk 412 Tampines St 41',
    location: { lat: 1.3586, lng: 103.9462 },
    corridor: 'PIE Expressway',
    speedFactor: 1.22,
    demoStartDelaySec: 6,
  },
  {
    name: 'Chloe',
    kart: 'kopi' as const,
    avatar: 'merlion_hat' as const,
    transportMode: 'walk' as const,
    houseAddress: 'Blk 55 Tiong Bahru Rd',
    location: { lat: 1.2852, lng: 103.8295 },
    corridor: 'Sheltered Walkway',
    speedFactor: 0.78,
    demoStartDelaySec: 9,
  },
];
