import { useState } from 'react';
import { EVENT_PHOTO_MAP } from '../data/sampleEvents';
import type { EventCategory } from '../types/jamboree';

interface EventMediaProps {
  imageKey: string;
  category: EventCategory;
  title: string;
  className?: string;
}

function GeometricPosterArt({
  imageKey,
  category,
  title,
}: {
  imageKey: string;
  category: EventCategory;
  title: string;
}) {
  if (imageKey === 'art_step_invitational' || category === 'Arts') {
    return (
      <div
        role="img"
        aria-label={`${title} performing arts visual`}
        className="w-full h-full bg-[#1C1917] relative overflow-hidden flex items-center justify-center"
      >
        <svg viewBox="0 0 400 300" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="stepWarm" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="#1C1917" />
          <circle cx="315" cy="65" r="95" fill="#F59E0B" opacity="0.18" />
          <circle cx="80" cy="245" r="78" fill="#FDE68A" opacity="0.12" />
          <path d="M40 220 C110 120, 175 240, 245 140 C295 70, 345 130, 375 95" stroke="url(#stepWarm)" strokeWidth="8" fill="none" strokeLinecap="round" />
          <path d="M40 245 C115 155, 185 265, 255 170 C305 100, 350 150, 375 125" stroke="#FDE68A" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.7" />
          <rect x="64" y="62" width="64" height="64" rx="16" fill="#F59E0B" />
          <circle cx="96" cy="94" r="14" fill="#1C1917" />
          <rect x="148" y="62" width="120" height="14" rx="7" fill="#FAF7F0" opacity="0.9" />
          <rect x="148" y="88" width="84" height="10" rx="5" fill="#A8A29E" opacity="0.75" />
          <rect x="148" y="108" width="52" height="10" rx="5" fill="#F59E0B" opacity="0.85" />
          <g transform="translate(278, 172)">
            <circle cx="42" cy="42" r="38" fill="#292524" stroke="#F59E0B" strokeWidth="2.5" />
            <polygon points="34,26 60,42 34,58" fill="#FDE68A" />
          </g>
        </svg>
      </div>
    );
  }

  if (imageKey === 'art_drone_makerspace' || category === 'Clubs') {
    return (
      <div
        role="img"
        aria-label={`${title} engineering club visual`}
        className="w-full h-full bg-[#F5F0E1] relative overflow-hidden flex items-center justify-center"
      >
        <svg viewBox="0 0 400 300" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <rect width="400" height="300" fill="#F5F0E1" />
          <g stroke="#E5DEC9" strokeWidth="1">
            <line x1="0" y1="60" x2="400" y2="60" />
            <line x1="0" y1="120" x2="400" y2="120" />
            <line x1="0" y1="180" x2="400" y2="180" />
            <line x1="0" y1="240" x2="400" y2="240" />
            <line x1="80" y1="0" x2="80" y2="300" />
            <line x1="160" y1="0" x2="160" y2="300" />
            <line x1="240" y1="0" x2="240" y2="300" />
            <line x1="320" y1="0" x2="320" y2="300" />
          </g>
          <circle cx="200" cy="150" r="88" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2" strokeDasharray="6 6" />
          <line x1="128" y1="92" x2="272" y2="208" stroke="#18181B" strokeWidth="8" strokeLinecap="round" />
          <line x1="272" y1="92" x2="128" y2="208" stroke="#18181B" strokeWidth="8" strokeLinecap="round" />
          <rect x="174" y="124" width="52" height="52" rx="14" fill="#18181B" />
          <circle cx="200" cy="150" r="11" fill="#F59E0B" />
          <circle cx="128" cy="92" r="24" fill="none" stroke="#D97706" strokeWidth="4" />
          <circle cx="272" cy="92" r="24" fill="none" stroke="#D97706" strokeWidth="4" />
          <circle cx="128" cy="208" r="24" fill="none" stroke="#D97706" strokeWidth="4" />
          <circle cx="272" cy="208" r="24" fill="none" stroke="#D97706" strokeWidth="4" />
          <circle cx="128" cy="92" r="7" fill="#F59E0B" />
          <circle cx="272" cy="92" r="7" fill="#F59E0B" />
          <circle cx="128" cy="208" r="7" fill="#F59E0B" />
          <circle cx="272" cy="208" r="7" fill="#F59E0B" />
        </svg>
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={`${title} academic STEM competition visual`}
      className="w-full h-full bg-[#18181B] relative overflow-hidden flex items-center justify-center"
    >
      <svg viewBox="0 0 400 300" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
        <rect width="400" height="300" fill="#18181B" />
        <ellipse cx="200" cy="150" rx="125" ry="44" transform="rotate(-24 200 150)" fill="none" stroke="#F59E0B" strokeWidth="2.5" opacity="0.85" />
        <ellipse cx="200" cy="150" rx="125" ry="44" transform="rotate(24 200 150)" fill="none" stroke="#FDE68A" strokeWidth="2" opacity="0.65" />
        <ellipse cx="200" cy="150" rx="125" ry="44" transform="rotate(90 200 150)" fill="none" stroke="#71717A" strokeWidth="1.5" opacity="0.5" />
        <circle cx="200" cy="150" r="28" fill="#F59E0B" />
        <circle cx="200" cy="150" r="12" fill="#18181B" />
        <circle cx="305" cy="105" r="8" fill="#FEF3C7" />
        <circle cx="96" cy="195" r="8" fill="#F59E0B" />
        <circle cx="200" cy="28" r="6" fill="#FDE68A" />
        <rect x="34" y="34" width="66" height="8" rx="4" fill="#3F3F46" />
        <rect x="34" y="50" width="42" height="8" rx="4" fill="#F59E0B" opacity="0.8" />
      </svg>
    </div>
  );
}

export function EventMedia({ imageKey, category, title, className = '' }: EventMediaProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const photoSrc = EVENT_PHOTO_MAP[imageKey];

  if (!photoSrc || imgFailed) {
    return (
      <div className={`w-full h-full ${className}`}>
        <GeometricPosterArt imageKey={imageKey} category={category} title={title} />
      </div>
    );
  }

  return (
    <img
      src={photoSrc}
      alt={title}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setImgFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
