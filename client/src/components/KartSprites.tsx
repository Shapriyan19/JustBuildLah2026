import React from 'react';
import type { AvatarId, KartId } from '../types';

export const KART_COLORS: Record<KartId, { primary: string; secondary: string; label: string }> = {
  mrt: { primary: '#00E5A0', secondary: '#065F46', label: 'TURBO GP' },
  bus: { primary: '#FF3D5A', secondary: '#881337', label: 'MOTO BIKE' },
  taxi: { primary: '#00B2FF', secondary: '#075985', label: 'HYDRO KART' },
  merlion: { primary: '#FFD23F', secondary: '#92400E', label: 'RALLY BUGGY' },
  kopi: { primary: '#FF7A00', secondary: '#7C2D12', label: 'NITRO KART' },
};

function renderDriverAvatar(avatar: AvatarId): string {
  switch (avatar) {
    case 'cap':
      return `
        <!-- Torso & Gloved Hands -->
        <path d="M29 36C29 30 35 28 40 28C45 28 49 31 50 36L48 43H30L29 36Z" fill="#EF4444" stroke="#0F172A" stroke-width="2.2"/>
        <circle cx="48" cy="36" r="4" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/>
        <!-- Head -->
        <circle cx="38" cy="21" r="9.5" fill="#FDBA74" stroke="#0F172A" stroke-width="2.2"/>
        <!-- Expressive Eyes & Smile -->
        <circle cx="41.5" cy="20.5" r="1.7" fill="#0F172A"/>
        <circle cx="45" cy="20.5" r="1.5" fill="#0F172A"/>
        <circle cx="42" cy="20" r="0.6" fill="#FFFFFF"/>
        <path d="M40 24.5C41.8 26 44 25.8 45.3 24.4" stroke="#0F172A" stroke-width="1.6" stroke-linecap="round"/>
        <!-- Red Arcade Racing Cap -->
        <path d="M28 19C28 11.5 34 8.5 40.5 9C45.5 9.4 48.5 13 48.5 17.5H28Z" fill="#EF4444" stroke="#0F172A" stroke-width="2.2"/>
        <path d="M42 15.5L53 16.5C53.5 18 51.5 19.5 47 19L41 18Z" fill="#DC2626" stroke="#0F172A" stroke-width="1.8"/>
        <circle cx="39" cy="13.5" r="2.7" fill="#FFFFFF"/>
        <path d="M39 11.6L39.6 13H41L39.9 13.8L40.3 15.2L39 14.3L37.7 15.2L38.1 13.8L37 13H38.4L39 11.6Z" fill="#EF4444"/>
      `;
    case 'visor':
      return `
        <path d="M29 36C29 30 35 28 40 28C45 28 49 31 50 36L48 43H30L29 36Z" fill="#0EA5E9" stroke="#0F172A" stroke-width="2.2"/>
        <circle cx="48" cy="36" r="4" fill="#E0F2FE" stroke="#0F172A" stroke-width="1.8"/>
        <!-- Spiky Hair & Head -->
        <path d="M26 16L31 8L36 12L42 7L46 13L49 17H28Z" fill="#312E81" stroke="#0F172A" stroke-width="2"/>
        <circle cx="38" cy="21" r="9.2" fill="#FDE68A" stroke="#0F172A" stroke-width="2.2"/>
        <!-- Glowing Cyber Visor -->
        <rect x="35" y="16.5" width="13.5" height="6.5" rx="3.2" fill="#06B6D4" stroke="#0F172A" stroke-width="2"/>
        <path d="M37.5 19H46" stroke="#CFFAFE" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M40 25.2C42 26.4 44.2 26 45.2 25" stroke="#0F172A" stroke-width="1.6" stroke-linecap="round"/>
      `;
    case 'shades':
      return `
        <path d="M29 36C29 30 35 28 40 28C45 28 49 31 50 36L48 43H30L29 36Z" fill="#9333EA" stroke="#0F172A" stroke-width="2.2"/>
        <circle cx="48" cy="36" r="4" fill="#FDE047" stroke="#0F172A" stroke-width="1.8"/>
        <circle cx="38" cy="21" r="9.5" fill="#F59E0B" stroke="#0F172A" stroke-width="2.2"/>
        <!-- Bandana / Hair -->
        <path d="M28.5 18C29 11 35 9 41 10C45.5 10.7 48 13.5 48 17H28.5Z" fill="#7E22CE" stroke="#0F172A" stroke-width="2.2"/>
        <path d="M28 16L22 13L24 19L28 18Z" fill="#A855F7" stroke="#0F172A" stroke-width="1.8"/>
        <!-- Cool Racing Shades -->
        <rect x="36" y="17.5" width="12.5" height="5" rx="2" fill="#0F172A"/>
        <path d="M38 19.2L41 19.2M44 19.2L46.5 19.2" stroke="#FACC15" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M40 25C42 26.5 44.5 26 45.5 24.5" stroke="#0F172A" stroke-width="1.6" stroke-linecap="round"/>
      `;
    case 'merlion_hat':
      return `
        <path d="M29 36C29 30 35 28 40 28C45 28 49 31 50 36L48 43H30L29 36Z" fill="#F59E0B" stroke="#0F172A" stroke-width="2.2"/>
        <circle cx="48" cy="36" r="4" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/>
        <!-- Golden Merlion Mane -->
        <path d="M25 22C24 13 31 6 40 7C47 8 51 13 50 20L46 25H29L25 22Z" fill="#FACC15" stroke="#0F172A" stroke-width="2.2"/>
        <!-- Face -->
        <circle cx="39" cy="21.5" r="8.2" fill="#FED7AA" stroke="#0F172A" stroke-width="2"/>
        <circle cx="42" cy="20.5" r="1.6" fill="#0F172A"/>
        <circle cx="45.2" cy="20.5" r="1.5" fill="#0F172A"/>
        <path d="M40.5 24.5C42.2 26 44.2 25.8 45.5 24.4" stroke="#0F172A" stroke-width="1.6" stroke-linecap="round"/>
        <!-- Tiny SG Crown -->
        <path d="M34 9L36 4L39.5 7.5L43 4L44.5 9.5Z" fill="#EF4444" stroke="#0F172A" stroke-width="1.5"/>
      `;
    case 'helmet':
      return `
        <path d="M29 36C29 30 35 28 40 28C45 28 49 31 50 36L48 43H30L29 36Z" fill="#10B981" stroke="#0F172A" stroke-width="2.2"/>
        <circle cx="48" cy="36" r="4" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/>
        <!-- Full F1 Racing Helmet -->
        <circle cx="38.5" cy="20.5" r="10.2" fill="#10B981" stroke="#0F172A" stroke-width="2.4"/>
        <path d="M30 14C34 10 43 10 47 15" stroke="#FACC15" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M37 16.5H48.5C49 20.5 47.5 24 44 24.5H37C35.5 24.5 35 16.5 37 16.5Z" fill="#0F172A"/>
        <path d="M39 18.8L46.5 18.8" stroke="#38BDF8" stroke-width="1.8" stroke-linecap="round"/>
      `;
  }
}

function renderKartChassis(kart: KartId, isRacing: boolean): string {
  const flame = isRacing
    ? `<path d="M4 47L15 43L12 48L16 52L5 51L10 48L4 47Z" fill="#FF7A00"/>
       <path d="M8 48L14 45.5L13 49.5L8 48Z" fill="#FEF08A"/>`
    : '';

  switch (kart) {
    case 'mrt': // Turbo GP Kart
      return `
        ${flame}
        <!-- Rear Exhaust & Spoiler -->
        <rect x="13" y="42" width="10" height="7" rx="2" fill="#475569" stroke="#0F172A" stroke-width="2"/>
        <path d="M16 32L24 31L26 40H19L16 32Z" fill="#059669" stroke="#0F172A" stroke-width="2"/>
        <!-- Main Sleek GP Body -->
        <path d="M18 41C24 38 42 37 56 39L70 44C73 45.5 73 51 68 53H20C16 53 15 44 18 41Z" fill="#00E5A0" stroke="#0F172A" stroke-width="2.8"/>
        <path d="M36 42H64L68 47H34L36 42Z" fill="#FFFFFF" opacity="0.85"/>
        <path d="M52 38L57 42" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <!-- Chunky Racing Tires with Gold Rims -->
        <circle cx="24" cy="54" r="9.5" fill="#1E293B" stroke="#0F172A" stroke-width="2.6"/>
        <circle cx="24" cy="54" r="4.5" fill="#FACC15" stroke="#0F172A" stroke-width="1.6"/>
        <circle cx="59" cy="55" r="8.2" fill="#1E293B" stroke="#0F172A" stroke-width="2.6"/>
        <circle cx="59" cy="55" r="3.8" fill="#FACC15" stroke="#0F172A" stroke-width="1.6"/>
      `;
    case 'bus': // Super Moto Racing Bike
      return `
        ${flame}
        <!-- Rear Exhaust -->
        <path d="M14 48L24 44L25 49L15 52Z" fill="#64748B" stroke="#0F172A" stroke-width="2"/>
        <!-- Sportbike Frame & Fairing -->
        <path d="M21 44L34 39L55 34L66 43L59 50H30L21 44Z" fill="#FF3D5A" stroke="#0F172A" stroke-width="2.8"/>
        <path d="M48 35L62 39L57 44L45 40Z" fill="#FEF08A" stroke="#0F172A" stroke-width="1.8"/>
        <!-- Windshield & Handlebars -->
        <path d="M49 34L54 27L59 33Z" fill="#38BDF8" stroke="#0F172A" stroke-width="2"/>
        <!-- Sportbike Slick Wheels -->
        <circle cx="24" cy="54" r="9.5" fill="#1E293B" stroke="#0F172A" stroke-width="2.6"/>
        <circle cx="24" cy="54" r="4.5" fill="#E2E8F0" stroke="#0F172A" stroke-width="1.6"/>
        <circle cx="60" cy="54" r="9" fill="#1E293B" stroke="#0F172A" stroke-width="2.6"/>
        <circle cx="60" cy="54" r="4.2" fill="#E2E8F0" stroke="#0F172A" stroke-width="1.6"/>
      `;
    case 'taxi': // Marina Hydro Kart (Blue/Yellow sleek racer)
      return `
        ${flame}
        <!-- Rear Jet Turbine -->
        <ellipse cx="18" cy="45" rx="5.5" ry="7" fill="#1D4ED8" stroke="#0F172A" stroke-width="2.2"/>
        <ellipse cx="18" cy="45" rx="2.5" ry="3.5" fill="#38BDF8"/>
        <!-- Hydro Hull Body -->
        <path d="M20 40C28 37 48 36 69 40C74 41 75 47 68 51L22 52C17 52 16 42 20 40Z" fill="#0284C7" stroke="#0F172A" stroke-width="2.8"/>
        <path d="M35 45H68C70 48 66 51 61 51H33L35 45Z" fill="#FACC15" stroke="#0F172A" stroke-width="2"/>
        <!-- Racing Wheels -->
        <circle cx="26" cy="54.5" r="9" fill="#1E293B" stroke="#0F172A" stroke-width="2.5"/>
        <circle cx="26" cy="54.5" r="4.2" fill="#FACC15" stroke="#0F172A" stroke-width="1.5"/>
        <circle cx="58" cy="55" r="8" fill="#1E293B" stroke="#0F172A" stroke-width="2.5"/>
        <circle cx="58" cy="55" r="3.6" fill="#FACC15" stroke="#0F172A" stroke-width="1.5"/>
      `;
    case 'merlion': // Golden Rally Buggy
      return `
        ${flame}
        <!-- Roll Bar & Twin Spotlights -->
        <path d="M22 41L27 29H44" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/>
        <circle cx="65" cy="41" r="3.5" fill="#FEF08A" stroke="#0F172A" stroke-width="1.8"/>
        <!-- Buggy Body -->
        <path d="M18 41H57L68 46V52H18V41Z" fill="#FFD23F" stroke="#0F172A" stroke-width="2.8"/>
        <rect x="24" y="45" width="32" height="4" rx="2" fill="#EF4444"/>
        <!-- Oversized Chunky Tires -->
        <circle cx="24" cy="54" r="10" fill="#1E293B" stroke="#0F172A" stroke-width="2.8"/>
        <circle cx="24" cy="54" r="4.5" fill="#F8FAFC" stroke="#0F172A" stroke-width="1.6"/>
        <circle cx="59" cy="54" r="9.2" fill="#1E293B" stroke="#0F172A" stroke-width="2.8"/>
        <circle cx="59" cy="54" r="4" fill="#F8FAFC" stroke="#0F172A" stroke-width="1.6"/>
      `;
    case 'kopi': // Kopi Nitro Kart
      return `
        ${flame}
        <!-- Twin Chrome Exhausts -->
        <rect x="13" y="40" width="9" height="4" rx="2" fill="#CBD5E1" stroke="#0F172A" stroke-width="1.8"/>
        <rect x="13" y="46" width="9" height="4" rx="2" fill="#CBD5E1" stroke="#0F172A" stroke-width="1.8"/>
        <!-- Retro Nitro Body -->
        <path d="M19 40C27 37 46 37 64 41C71 42.5 72 51 65 53H20C16 53 16 42 19 40Z" fill="#FF7A00" stroke="#0F172A" stroke-width="2.8"/>
        <path d="M26 44H62" stroke="#7C2D12" stroke-width="4" stroke-linecap="round"/>
        <circle cx="48" cy="44" r="3.5" fill="#FEF08A"/>
        <!-- Chunky Wheels -->
        <circle cx="25" cy="54.5" r="9.2" fill="#1E293B" stroke="#0F172A" stroke-width="2.6"/>
        <circle cx="25" cy="54.5" r="4.2" fill="#FACC15" stroke="#0F172A" stroke-width="1.6"/>
        <circle cx="59" cy="55" r="8.2" fill="#1E293B" stroke="#0F172A" stroke-width="2.6"/>
        <circle cx="59" cy="55" r="3.8" fill="#FACC15" stroke="#0F172A" stroke-width="1.6"/>
      `;
  }
}

export function getKartSvgMarkup(
  kart: KartId,
  size = 56,
  avatar: AvatarId = 'cap',
  isRacing = true
): string {
  return `<svg width="${size}" height="${Math.round(size * 0.88)}" viewBox="0 0 78 68" fill="none" xmlns="http://www.w3.org/2000/svg">
    ${renderDriverAvatar(avatar)}
    ${renderKartChassis(kart, isRacing)}
  </svg>`;
}

export function getAvatarPortraitMarkup(avatar: AvatarId, size = 40): string {
  return `<svg width="${size}" height="${size}" viewBox="20 3 38 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    ${renderDriverAvatar(avatar)}
  </svg>`;
}

export const KartSprite: React.FC<{
  kart: KartId;
  avatar?: AvatarId;
  size?: number;
  isRacing?: boolean;
  className?: string;
}> = ({ kart, avatar = 'cap', size = 54, isRacing = true, className = '' }) => {
  return (
    <span
      className={`inline-flex items-center justify-center ${className}`}
      dangerouslySetInnerHTML={{ __html: getKartSvgMarkup(kart, size, avatar, isRacing) }}
    />
  );
};

export const AvatarPortrait: React.FC<{
  avatar: AvatarId;
  size?: number;
  className?: string;
}> = ({ avatar, size = 38, className = '' }) => {
  return (
    <span
      className={`inline-flex items-center justify-center ${className}`}
      dangerouslySetInnerHTML={{ __html: getAvatarPortraitMarkup(avatar, size) }}
    />
  );
};
