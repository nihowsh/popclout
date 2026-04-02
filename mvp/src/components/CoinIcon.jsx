/**
 * CoinIcon — The Popclout "P" coin currency symbol.
 * Replaces ₹ everywhere. Gold coin with embossed "P".
 *
 * Usage:
 *   <CoinIcon />              → 16px inline coin
 *   <CoinIcon size={24} />    → 24px coin
 *   <Coin value={1240} />     → "🪙 1,240" formatted
 */

export default function CoinIcon({ size = 16, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`inline-block align-middle shrink-0 ${className}`}
      style={{ verticalAlign: 'middle' }}
      aria-label="Popclout Coin"
    >
      {/* Outer ring */}
      <circle cx="50" cy="50" r="48" fill="#C8960C" />
      {/* Main coin face */}
      <circle cx="50" cy="50" r="42" fill="url(#coinGrad)" />
      {/* Inner tick ring */}
      <circle cx="50" cy="50" r="42" fill="none" stroke="#B8860B" strokeWidth="1.5" strokeDasharray="2.5 2.5" />
      {/* Inner highlight ring */}
      <circle cx="50" cy="50" r="36" fill="none" stroke="#E8C840" strokeWidth="1" opacity="0.5" />
      {/* P letter */}
      <text
        x="50"
        y="54"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontWeight="bold"
        fontSize="46"
        fill="#8B6914"
        stroke="#A07818"
        strokeWidth="1"
      >
        P
      </text>
      {/* Highlight on P */}
      <text
        x="49"
        y="53"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontWeight="bold"
        fontSize="46"
        fill="#E8C840"
        opacity="0.4"
      >
        P
      </text>
      <defs>
        <radialGradient id="coinGrad" cx="40%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#F0D060" />
          <stop offset="50%" stopColor="#D4A017" />
          <stop offset="100%" stopColor="#B8860B" />
        </radialGradient>
      </defs>
    </svg>
  );
}

/**
 * Coin — displays a formatted coin value with the coin icon.
 * Usage: <Coin value={1240} /> → 🪙 1,240
 */
export function Coin({ value, size = 16, className = '', decimals }) {
  const d = decimals !== undefined ? decimals : (Number.isInteger(value) ? 0 : 2);
  const formatted = typeof value === 'number'
    ? value.toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    : value;

  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <CoinIcon size={size} />
      <span>{formatted}</span>
    </span>
  );
}
