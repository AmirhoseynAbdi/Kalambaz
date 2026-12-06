import React, { useId } from 'react';
import type { VeggieAvatarConfig, VeggieKind } from '../types';
import { BACKDROP_MAP, sanitizeVeggieAvatar } from '../utils/veggieAvatar';

interface VeggieAvatarProps {
  config?: VeggieAvatarConfig | null;
  username?: string | null;
  size?: number;
  className?: string;
  roundedClass?: string;
}

const OUTLINE = '#1e1633';

/**
 * Per-veggie vertical anchor for placing eyes/mouth and top headwear harmoniously
 * on each vegetable's silhouette.
 */
const VEGGIE_ANCHORS: Record<
  VeggieKind,
  { faceY: number; faceScale: number; hatY: number; hatScale: number }
> = {
  broccoli: { faceY: 50, faceScale: 0.96, hatY: 14, hatScale: 1.0 },
  carrot: { faceY: 51, faceScale: 0.9, hatY: 22, hatScale: 0.92 },
  eggplant: { faceY: 59, faceScale: 0.98, hatY: 18, hatScale: 0.92 },
  tomato: { faceY: 57, faceScale: 1.0, hatY: 20, hatScale: 0.98 },
  corn: { faceY: 50, faceScale: 0.88, hatY: 16, hatScale: 0.9 },
  chili: { faceY: 55, faceScale: 0.88, hatY: 18, hatScale: 0.88 },
  avocado: { faceY: 46, faceScale: 0.86, hatY: 14, hatScale: 0.88 },
  radish: { faceY: 59, faceScale: 0.96, hatY: 24, hatScale: 0.92 },
};

function renderVeggieBody(veggie: VeggieKind): React.ReactNode {
  switch (veggie) {
    case 'broccoli':
      return (
        <g stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          {/* Friendly stalk */}
          <path
            d="M40 58 C41 72 39 81 42 87 C45 91 55 91 58 87 C61 81 59 72 60 58 Z"
            fill="#86efac"
          />
          {/* Stalk shading */}
          <path d="M53 60 C54 72 53 81 54 87" stroke="#4ade80" strokeWidth="3" fill="none" />
          {/* Little side leaf nub */}
          <path d="M60 72 C68 68 71 74 63 78 Z" fill="#4ade80" strokeWidth="2.4" />
          {/* Fluffy broccoli floret crown */}
          <path
            d="M27 56 C18 52 17 37 28 33 C28 21 43 16 50 23 C57 16 72 21 72 33 C83 37 82 52 73 56 C70 65 59 66 50 63 C41 66 30 65 27 56 Z"
            fill="#22c55e"
          />
          {/* Bright floret highlight puffs */}
          <path
            d="M32 34 C35 27 44 25 48 29"
            stroke="#86efac"
            strokeWidth="3.2"
            fill="none"
          />
          <path
            d="M57 27 C62 26 67 29 68 34"
            stroke="#86efac"
            strokeWidth="2.8"
            fill="none"
          />
          <circle cx="29" cy="45" r="2.2" fill="#15803d" stroke="none" />
          <circle cx="71" cy="44" r="2.2" fill="#15803d" stroke="none" />
        </g>
      );

    case 'carrot':
      return (
        <g stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          {/* Cheerful leafy green top */}
          <path d="M50 31 C45 18 35 13 31 20 C29 24 38 29 46 33 Z" fill="#22c55e" />
          <path d="M50 31 C55 18 65 13 69 20 C71 24 62 29 54 33 Z" fill="#22c55e" />
          <path d="M50 30 C46 14 54 11 55 19 C56 23 53 28 50 31 Z" fill="#4ade80" />
          {/* Plump carrot body */}
          <path
            d="M28 38 C28 29 72 29 72 38 C72 56 60 85 50 90 C40 85 28 56 28 38 Z"
            fill="#fb923c"
          />
          {/* Glossy left highlight */}
          <path
            d="M35 41 C35 52 39 66 44 77"
            stroke="#fed7aa"
            strokeWidth="3.2"
            fill="none"
          />
          {/* Subtle carrot ridges */}
          <path d="M58 67 L64 66" stroke="#c2410c" strokeWidth="2.2" />
          <path d="M35 62 L41 63" stroke="#c2410c" strokeWidth="2.2" />
          <path d="M54 77 L59 76" stroke="#c2410c" strokeWidth="2.2" />
        </g>
      );

    case 'eggplant':
      return (
        <g stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          {/* Plump glossy aubergine body */}
          <path
            d="M39 30 C35 44 24 55 26 70 C28 84 39 90 50 90 C61 90 72 84 74 70 C76 55 65 44 61 30 Z"
            fill="#7e22ce"
          />
          {/* Lavender glossy specular highlight */}
          <path
            d="M34 55 C32 63 34 73 39 78"
            stroke="#c084fc"
            strokeWidth="3.5"
            fill="none"
          />
          {/* Scalloped green calyx cap & stem */}
          <path
            d="M36 33 C37 25 44 23 50 23 C56 23 63 25 64 33 L58 39 L50 33 L42 39 Z"
            fill="#22c55e"
          />
          <path d="M50 23 C50 17 54 14 57 15" stroke="#15803d" strokeWidth="3.4" fill="none" />
          <path d="M50 23 C50 17 54 14 57 15" stroke={OUTLINE} strokeWidth="1.6" fill="none" />
        </g>
      );

    case 'tomato':
      return (
        <g stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          {/* Chubby ruby tomato body */}
          <path
            d="M50 31 C30 29 18 42 20 60 C22 79 34 89 50 89 C66 89 78 79 80 60 C82 42 70 29 50 31 Z"
            fill="#ef4444"
          />
          {/* Soft rosy highlight */}
          <path
            d="M31 46 C27 52 27 60 30 66"
            stroke="#fca5a5"
            strokeWidth="3.6"
            fill="none"
          />
          <circle cx="33" cy="40" r="2.2" fill="#fecaca" stroke="none" />
          {/* Star leafy calyx */}
          <path
            d="M50 30 L38 26 L44 35 L33 38 L46 39 L50 44 L54 39 L67 38 L56 35 L62 26 Z"
            fill="#22c55e"
            strokeWidth="2.3"
          />
          <path d="M50 30 L50 21" stroke="#15803d" strokeWidth="3.4" />
        </g>
      );

    case 'corn':
      return (
        <g stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          {/* Golden corn cob */}
          <rect x="33" y="21" width="34" height="62" rx="17" fill="#facc15" />
          {/* Kernel rows hint */}
          <path d="M44 26 L44 36 M56 26 L56 36" stroke="#eab308" strokeWidth="2.2" />
          <path d="M38 33 L62 33" stroke="#eab308" strokeWidth="2" />
          {/* Glossy shine */}
          <path d="M40 29 C39 36 39 44 40 50" stroke="#fef08a" strokeWidth="3" fill="none" />
          {/* Cupped left & right green husks */}
          <path
            d="M33 56 C23 58 21 76 36 86 C42 90 48 90 50 89 C46 80 39 71 33 56 Z"
            fill="#22c55e"
          />
          <path
            d="M67 56 C77 58 79 76 64 86 C58 90 52 90 50 89 C54 80 61 71 67 56 Z"
            fill="#4ade80"
          />
          <path d="M36 74 C43 82 57 82 64 74 C60 88 40 88 36 74 Z" fill="#16a34a" />
        </g>
      );

    case 'chili':
      return (
        <g stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          {/* Jaunty curved green stem */}
          <path d="M50 26 C51 17 58 14 63 17" stroke="#16a34a" strokeWidth="4" fill="none" />
          {/* Plump red chili body */}
          <path
            d="M32 37 C32 27 68 27 68 38 C69 57 65 78 46 89 C40 92 37 87 40 82 C44 76 32 62 32 37 Z"
            fill="#dc2626"
          />
          {/* Fiery gloss */}
          <path
            d="M39 41 C39 51 41 61 44 68"
            stroke="#fca5a5"
            strokeWidth="3.2"
            fill="none"
          />
          {/* Green cap */}
          <path
            d="M36 33 C40 24 60 24 64 33 L57 37 L50 32 L43 37 Z"
            fill="#22c55e"
            strokeWidth="2.4"
          />
        </g>
      );

    case 'avocado':
      return (
        <g stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          {/* Forest green outer avocado pear */}
          <path
            d="M50 18 C38 18 33 34 27 49 C22 62 24 89 50 89 C76 89 78 62 73 49 C67 34 62 18 50 18 Z"
            fill="#15803d"
          />
          {/* Creamy chartreuse inner flesh */}
          <path
            d="M50 24 C41 24 37 37 32 50 C28 61 30 83 50 83 C70 83 72 61 68 50 C63 37 59 24 50 24 Z"
            fill="#d9f99d"
            strokeWidth="2"
          />
          {/* Cozy warm brown avocado pit belly */}
          <ellipse cx="50" cy="68" rx="12.5" ry="11.5" fill="#92400e" strokeWidth="2.4" />
          <path
            d="M44 64 C45 61 48 60 51 61"
            stroke="#d97706"
            strokeWidth="2.4"
            fill="none"
          />
        </g>
      );

    case 'radish':
      return (
        <g stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          {/* Perky twin leaves */}
          <path d="M50 35 C42 20 27 17 26 26 C25 32 39 36 48 37 Z" fill="#22c55e" />
          <path d="M50 35 C58 20 73 17 74 26 C75 32 61 36 52 37 Z" fill="#4ade80" />
          {/* Round radish bulb */}
          <path
            d="M50 35 C30 35 22 48 24 63 C26 76 38 83 47 86 L50 93 L53 86 C62 83 74 76 76 63 C78 48 70 35 50 35 Z"
            fill="#ec4899"
          />
          {/* Crisp cream lower tip */}
          <path
            d="M32 76 C39 83 45 85 47 86 L50 93 L53 86 C55 85 61 83 68 76 C60 80 40 80 32 76 Z"
            fill="#fdf2f8"
            stroke="none"
          />
          {/* Re-stroke bottom outline cleanly over cream tip */}
          <path
            d="M32 76 C38 82 44 85 47 86 L50 93 L53 86 C56 85 62 82 68 76"
            fill="none"
          />
          {/* Pink shine */}
          <path
            d="M32 48 C30 54 31 61 34 66"
            stroke="#fbcfe8"
            strokeWidth="3.4"
            fill="none"
          />
        </g>
      );
  }
}

function renderExpression(expression: VeggieAvatarConfig['expression']): React.ReactNode {
  switch (expression) {
    case 'happy':
      return (
        <g>
          {/* Rosy cheeks */}
          <ellipse cx="-14" cy="4" rx="4.2" ry="2.6" fill="#fda4af" opacity="0.85" />
          <ellipse cx="14" cy="4" rx="4.2" ry="2.6" fill="#fda4af" opacity="0.85" />
          {/* Sparkling eyes */}
          <circle cx="-9" cy="-2" r="4.2" fill={OUTLINE} />
          <circle cx="-10.3" cy="-3.4" r="1.4" fill="#ffffff" />
          <circle cx="9" cy="-2" r="4.2" fill={OUTLINE} />
          <circle cx="7.7" cy="-3.4" r="1.4" fill="#ffffff" />
          {/* Cheerful smile */}
          <path
            d="M-6.5 4.5 Q0 11 6.5 4.5"
            fill="none"
            stroke={OUTLINE}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>
      );

    case 'cool':
      return (
        <g>
          {/* Sleek sunglasses */}
          <rect
            x="-17"
            y="-7"
            width="14.5"
            height="9.5"
            rx="3.2"
            fill="#111827"
            stroke={OUTLINE}
            strokeWidth="2"
          />
          <rect
            x="2.5"
            y="-7"
            width="14.5"
            height="9.5"
            rx="3.2"
            fill="#111827"
            stroke={OUTLINE}
            strokeWidth="2"
          />
          <line x1="-2.5" y1="-3" x2="2.5" y2="-3" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Diagonal lens shine */}
          <line x1="-13.5" y1="-4.8" x2="-9.5" y2="0.2" stroke="#93c5fd" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="6" y1="-4.8" x2="10" y2="0.2" stroke="#93c5fd" strokeWidth="1.8" strokeLinecap="round" />
          {/* Confident smirk */}
          <path
            d="M-5 6.5 Q1 10 7 5"
            fill="none"
            stroke={OUTLINE}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>
      );

    case 'wink':
      return (
        <g>
          <ellipse cx="-14" cy="4.5" rx="4.2" ry="2.6" fill="#fda4af" opacity="0.85" />
          <ellipse cx="14" cy="4.5" rx="4.2" ry="2.6" fill="#fda4af" opacity="0.85" />
          {/* Open left eye */}
          <circle cx="-9" cy="-2" r="4.2" fill={OUTLINE} />
          <circle cx="-10.3" cy="-3.4" r="1.4" fill="#ffffff" />
          {/* Winking right eye */}
          <path
            d="M5 -2 Q9.5 -6 14 -1.5"
            fill="none"
            stroke={OUTLINE}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Wide grin */}
          <path
            d="M-7 4.5 Q0 12 7 4.5 Z"
            fill="#fb7185"
            stroke={OUTLINE}
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'cheeky':
      return (
        <g>
          <ellipse cx="-14" cy="4" rx="4" ry="2.5" fill="#fda4af" opacity="0.85" />
          <ellipse cx="14" cy="4" rx="4" ry="2.5" fill="#fda4af" opacity="0.85" />
          {/* Lively eyes */}
          <circle cx="-9" cy="-2" r="3.9" fill={OUTLINE} />
          <circle cx="-10" cy="-3.3" r="1.3" fill="#ffffff" />
          <circle cx="9" cy="-2" r="3.9" fill={OUTLINE} />
          <circle cx="8" cy="-3.3" r="1.3" fill="#ffffff" />
          {/* Mischievous brow */}
          <path d="M-13 -8 L-5.5 -6.5" stroke={OUTLINE} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M13 -8 L5.5 -6.5" stroke={OUTLINE} strokeWidth="2.2" strokeLinecap="round" />
          {/* Grin + cute pink tongue */}
          <path
            d="M-7 4.2 Q0 9.2 7 4.2"
            fill="none"
            stroke={OUTLINE}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M1 6.5 C1 12.2 6.8 12.2 6.8 6.5 Z"
            fill="#fb7185"
            stroke={OUTLINE}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'surprised':
      return (
        <g>
          <ellipse cx="-14.5" cy="4" rx="4" ry="2.4" fill="#fda4af" opacity="0.8" />
          <ellipse cx="14.5" cy="4" rx="4" ry="2.4" fill="#fda4af" opacity="0.8" />
          {/* Wide bright eyes */}
          <circle cx="-9" cy="-2.5" r="4.8" fill="#ffffff" stroke={OUTLINE} strokeWidth="2.2" />
          <circle cx="-9" cy="-2.5" r="2.4" fill={OUTLINE} />
          <circle cx="-10" cy="-3.6" r="0.9" fill="#ffffff" />
          <circle cx="9" cy="-2.5" r="4.8" fill="#ffffff" stroke={OUTLINE} strokeWidth="2.2" />
          <circle cx="9" cy="-2.5" r="2.4" fill={OUTLINE} />
          <circle cx="8" cy="-3.6" r="0.9" fill="#ffffff" />
          {/* Tiny 'o' mouth */}
          <ellipse
            cx="0"
            cy="6.5"
            rx="3.4"
            ry="4.2"
            fill="#fb7185"
            stroke={OUTLINE}
            strokeWidth="2.2"
          />
        </g>
      );

    case 'sleepy':
      return (
        <g>
          <ellipse cx="-14" cy="4" rx="3.8" ry="2.2" fill="#fda4af" opacity="0.7" />
          <ellipse cx="14" cy="4" rx="3.8" ry="2.2" fill="#fda4af" opacity="0.7" />
          {/* Cozy sleepy half-closed eyelids */}
          <path
            d="M-13.5 -2 Q-9 2.5 -4.5 -2"
            fill="none"
            stroke={OUTLINE}
            strokeWidth="2.7"
            strokeLinecap="round"
          />
          <path
            d="M4.5 -2 Q9 2.5 13.5 -2"
            fill="none"
            stroke={OUTLINE}
            strokeWidth="2.7"
            strokeLinecap="round"
          />
          {/* Gentle soft smile */}
          <path
            d="M-4 6.5 Q0 9 4 6.5"
            fill="none"
            stroke={OUTLINE}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      );
  }
}

function renderAccessory(
  accessory: VeggieAvatarConfig['accessory'],
  anchor: { faceY: number; faceScale: number; hatY: number; hatScale: number }
): React.ReactNode {
  if (accessory === 'none') return null;

  if (accessory === 'glasses') {
    return (
      <g
        transform={`translate(50 ${anchor.faceY}) scale(${anchor.faceScale})`}
        stroke="#f59e0b"
        strokeWidth="2.4"
        fill="none"
      >
        <circle cx="-9" cy="-2" r="6.8" fill="#ffffff" fillOpacity="0.22" />
        <circle cx="9" cy="-2" r="6.8" fill="#ffffff" fillOpacity="0.22" />
        <line x1="-2.2" y1="-2" x2="2.2" y2="-2" />
        <line x1="-15.8" y1="-2.5" x2="-19" y2="-3.8" />
        <line x1="15.8" y1="-2.5" x2="19" y2="-3.8" />
      </g>
    );
  }

  return (
    <g
      transform={`translate(50 ${anchor.hatY}) scale(${anchor.hatScale})`}
      stroke={OUTLINE}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {accessory === 'crown' && (
        <g>
          <path
            d="M-14 8 L-16 -7 L-6 1 L0 -10 L6 1 L16 -7 L14 8 Z"
            fill="#facc15"
          />
          <rect x="-14" y="6" width="28" height="4.5" rx="2" fill="#eab308" />
          <circle cx="0" cy="2" r="2.2" fill="#ef4444" stroke="none" />
          <circle cx="-8" cy="3" r="1.6" fill="#22c55e" stroke="none" />
          <circle cx="8" cy="3" r="1.6" fill="#3b82f6" stroke="none" />
        </g>
      )}

      {accessory === 'beanie' && (
        <g>
          <circle cx="0" cy="-12" r="4.8" fill="#fde047" />
          <path d="M-17 7 C-17 -8 17 -8 17 7 Z" fill="#9333ea" />
          <path d="M-12 0 C-4 -3 4 -3 12 0" stroke="#e9d5ff" strokeWidth="2.2" fill="none" />
          <rect x="-19" y="5" width="38" height="6.5" rx="3.2" fill="#7e22ce" />
        </g>
      )}

      {accessory === 'bow' && (
        <g transform="translate(15 7) rotate(22)">
          <path d="M0 0 L-11 -6 C-13 -2 -13 4 -10 7 Z" fill="#f43f5e" />
          <path d="M0 0 L11 -6 C13 -2 13 4 10 7 Z" fill="#f43f5e" />
          <circle cx="0" cy="0.5" r="3.4" fill="#fb7185" />
        </g>
      )}

      {accessory === 'chef' && (
        <g>
          <path
            d="M-14 4 C-21 1 -20 -10 -10 -10 C-7 -17 7 -17 10 -10 C20 -10 21 1 14 4 Z"
            fill="#ffffff"
          />
          <rect x="-14" y="3" width="28" height="7" rx="2.5" fill="#f1f5f9" />
          <line x1="-6" y1="5.5" x2="-6" y2="8.5" stroke="#94a3b8" strokeWidth="1.6" />
          <line x1="0" y1="5.5" x2="0" y2="8.5" stroke="#94a3b8" strokeWidth="1.6" />
          <line x1="6" y1="5.5" x2="6" y2="8.5" stroke="#94a3b8" strokeWidth="1.6" />
        </g>
      )}

      {accessory === 'sprout' && (
        <g>
          <path d="M0 10 C0 3 0 -1 0 -5" fill="none" stroke="#15803d" strokeWidth="3.2" />
          <path d="M0 -3 C-6 -12 -16 -9 -14 -2 C-12 3 -4 2 0 -3 Z" fill="#4ade80" />
          <path d="M0 -4 C6 -13 16 -10 14 -3 C12 2 4 1 0 -4 Z" fill="#22c55e" />
        </g>
      )}
    </g>
  );
}

export const VeggieAvatar: React.FC<VeggieAvatarProps> = ({
  config,
  username,
  size = 44,
  className = '',
  roundedClass = 'rounded-2xl',
}) => {
  const uid = useId().replace(/:/g, '');
  const resolved = sanitizeVeggieAvatar(config, username);
  const backdrop = BACKDROP_MAP[resolved.backdrop];
  const anchor = VEGGIE_ANCHORS[resolved.veggie];
  const gradId = `veggie-bg-${uid}`;

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative overflow-hidden shrink-0 select-none ${roundedClass} ${className}`}
      data-veggie={resolved.veggie}
      data-expression={resolved.expression}
      data-accessory={resolved.accessory}
      data-backdrop={resolved.backdrop}
    >
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        role="img"
        aria-hidden="true"
        className="block w-full h-full"
      >
        <defs>
          <radialGradient id={gradId} cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor={backdrop.bgInner} />
            <stop offset="100%" stopColor={backdrop.bgOuter} />
          </radialGradient>
        </defs>

        {/* Harmonious radial backdrop */}
        <rect x="0" y="0" width="100" height="100" fill={`url(#${gradId})`} />

        {/* Subtle decorative sparkle dots */}
        <circle cx="16" cy="20" r="2.2" fill="#ffffff" opacity="0.45" />
        <circle cx="85" cy="24" r="1.8" fill="#ffffff" opacity="0.38" />

        {/* Soft ground shadow */}
        <ellipse cx="50" cy="91" rx="23" ry="4.8" fill="#0f172a" opacity="0.16" />

        {/* Cartoon Vegetable Character Body */}
        {renderVeggieBody(resolved.veggie)}

        {/* Cartoon Face Expression */}
        <g transform={`translate(50 ${anchor.faceY}) scale(${anchor.faceScale})`}>
          {renderExpression(resolved.expression)}
        </g>

        {/* Hat / Accessory */}
        {renderAccessory(resolved.accessory, anchor)}
      </svg>
    </div>
  );
};
