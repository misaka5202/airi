import * as React from 'react'

/**
 * The pet face. A hand-drawn idle blob with CSS-driven blink and talk motion;
 * artwork colors are local because the mascot keeps its own identity.
 */
export function PetFace({ size = 62, speaking = false }) {
  return (
    <svg
      className="airi-pet-face"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={speaking ? 'AIRI 正在说话' : 'AIRI'}
    >
      <defs>
        <radialGradient id="airi-pet-skin" cx="38%" cy="28%" r="80%">
          <stop offset="0%" stopColor="#ffe6ef" />
          <stop offset="58%" stopColor="#f7c6d8" />
          <stop offset="100%" stopColor="#e8a3bf" />
        </radialGradient>
        <linearGradient id="airi-pet-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8fd0e8" />
          <stop offset="100%" stopColor="#5fa8cd" />
        </linearGradient>
      </defs>

      <ellipse cx="60" cy="110" rx="30" ry="5" fill="rgba(16,32,64,.16)" />

      <g className="airi-pet-body-group">
        <path d="M28 44c-6-12-4-22 4-24 7-2 14 4 18 12z" fill="url(#airi-pet-hair)" />
        <path d="M92 44c6-12 4-22-4-24-7-2-14 4-18 12z" fill="url(#airi-pet-hair)" />

        <ellipse cx="60" cy="62" rx="34" ry="32" fill="url(#airi-pet-skin)" />
        <path
          d="M26 52c4-18 18-27 34-27s30 9 34 27c-8-8-20-12-34-12s-26 4-34 12z"
          fill="url(#airi-pet-hair)"
        />

        <g className="airi-pet-eye">
          <ellipse cx="47" cy="64" rx="4.6" ry="6.2" fill="#2b3a55" />
          <circle cx="48.6" cy="61.6" r="1.6" fill="#fff" />
        </g>
        <g className="airi-pet-eye">
          <ellipse cx="73" cy="64" rx="4.6" ry="6.2" fill="#2b3a55" />
          <circle cx="74.6" cy="61.6" r="1.6" fill="#fff" />
        </g>

        <ellipse cx="38" cy="76" rx="5" ry="3" fill="#f19ab8" opacity=".7" />
        <ellipse cx="82" cy="76" rx="5" ry="3" fill="#f19ab8" opacity=".7" />

        <path
          className="airi-pet-mouth"
          d={speaking
            ? 'M54 80q6 6 12 0q-6 4-12 0z'
            : 'M56 79q4 3 8 0'}
          fill="none"
          stroke="#8a4f66"
          strokeWidth="2"
          strokeLinecap="round"
        />

        <path d="M60 96c-9 0-16-4-18-9 5-3 12-4 18-4s13 1 18 4c-2 5-9 9-18 9z" fill="#d9e9f5" />
      </g>
    </svg>
  )
}
