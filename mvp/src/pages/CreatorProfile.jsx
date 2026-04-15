import { useParams, Link } from 'react-router-dom';
import { useState } from 'react';
import { useStore } from '../store/useStore';
import CoinIcon, { Coin } from '../components/CoinIcon';

function CreatorImg({ src, alt, className, fallbackName }) {
  const [err, setErr] = useState(false);
  if (err) {
    return (
      <div className={className + ' flex items-center justify-center bg-surface-container-high text-on-surface-variant font-headline font-bold text-lg'}>
        {(fallbackName || alt || '?').charAt(0)}
      </div>
    );
  }
  return <img src={src} alt={alt} className={className} onError={() => setErr(true)} />;
}

function formatIST(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }) + ' IST';
}

function PriceChart({ data, timestamps, width = 600, height = 240 }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const [svgRef, setSvgRef] = useState(null);

  if (!data || data.length < 2) {
    return (
      <div className="w-full h-48 md:h-72 flex items-center justify-center text-on-surface-variant text-sm">
        Collecting price data...
      </div>
    );
  }

  const padTop = 28;
  const padBottom = 24;
  const padLeft = 58;
  const padRight = 12;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const min = Math.min(...data) * 0.995;
  const max = Math.max(...data) * 1.005;
  const range = max - min || 1;

  const coords = data.map((v, i) => ({
    x: padLeft + (i / (data.length - 1)) * chartW,
    y: padTop + chartH - ((v - min) / range) * chartH,
    value: v,
    ts: timestamps?.[i] || null,
  }));

  const isUp = data[data.length - 1] >= data[0];
  const color = isUp ? '#c5fe00' : '#ff6e84';
  const linePoints = coords.map(c => `${c.x},${c.y}`).join(' ');
  const areaPoints = `${padLeft},${padTop + chartH} ${linePoints} ${padLeft + chartW},${padTop + chartH}`;

  const priceLevels = 5;
  const gridLines = Array.from({ length: priceLevels }, (_, i) => {
    const pct = i / (priceLevels - 1);
    const val = max - pct * range;
    const y = padTop + pct * chartH;
    return { y, val };
  });

  const changeFromStart = data.length > 1 ? ((data[data.length - 1] - data[0]) / data[0] * 100) : 0;
  const hi = Math.max(...data);
  const lo = Math.min(...data);

  const handleMouseMove = (e) => {
    if (!svgRef) return;
    const rect = svgRef.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * width;
    const relX = mouseX - padLeft;
    if (relX < 0 || relX > chartW) { setHoverIdx(null); return; }
    const idx = Math.round((relX / chartW) * (data.length - 1));
    setHoverIdx(Math.max(0, Math.min(data.length - 1, idx)));
  };

  const hoverPoint = hoverIdx !== null ? coords[hoverIdx] : null;
  const hoverChange = hoverIdx !== null && hoverIdx > 0
    ? ((data[hoverIdx] - data[hoverIdx - 1]) / data[hoverIdx - 1] * 100)
    : 0;

  const tooltipW = hoverPoint?.ts ? 140 : 90;
  const tooltipH = hoverPoint?.ts ? 48 : 32;

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">High</span>
            <span className="ml-1 text-xs font-headline font-bold text-tertiary-fixed">⚡{hi.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Low</span>
            <span className="ml-1 text-xs font-headline font-bold text-error">⚡{lo.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Change</span>
            <span className={`ml-1 text-xs font-headline font-bold ${changeFromStart >= 0 ? 'text-tertiary-fixed' : 'text-error'}`}>
              {changeFromStart >= 0 ? '+' : ''}{changeFromStart.toFixed(2)}%
            </span>
          </div>
        </div>
        <span className="text-[10px] font-bold text-on-surface-variant opacity-50">{data.length} ticks</span>
      </div>

      <svg
        ref={setSvgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-56 md:h-72 cursor-crosshair"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        onTouchMove={(e) => {
          const touch = e.touches[0];
          handleMouseMove({ clientX: touch.clientX, clientY: touch.clientY });
        }}
        onTouchEnd={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="chartGradInteractive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.25" />
            <stop offset="80%" stopColor={color} stopOpacity="0.02" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {gridLines.map((g, i) => (
          <g key={i}>
            <line x1={padLeft} y1={g.y} x2={padLeft + chartW} y2={g.y} stroke="white" strokeOpacity="0.06" strokeDasharray={i === 0 || i === priceLevels - 1 ? 'none' : '4 4'} />
            <text x={padLeft - 6} y={g.y + 4} textAnchor="end" fill="white" fillOpacity="0.35" fontSize="10" fontFamily="monospace">
              ⚡{g.val.toFixed(1)}
            </text>
          </g>
        ))}

        <polygon points={areaPoints} fill="url(#chartGradInteractive)" />

        <polyline
          points={linePoints}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <circle
          cx={coords[coords.length - 1].x}
          cy={coords[coords.length - 1].y}
          r="4"
          fill={color}
          className="animate-pulse"
        />

        {hoverPoint && (() => {
          const tx = Math.min(Math.max(hoverPoint.x - tooltipW / 2, padLeft), padLeft + chartW - tooltipW);
          const ty = Math.max(hoverPoint.y - tooltipH - 10, padTop);
          return (
            <g>
              <line x1={hoverPoint.x} y1={padTop} x2={hoverPoint.x} y2={padTop + chartH} stroke="white" strokeOpacity="0.2" strokeDasharray="3 3" />
              <line x1={padLeft} y1={hoverPoint.y} x2={padLeft + chartW} y2={hoverPoint.y} stroke={color} strokeOpacity="0.3" strokeDasharray="3 3" />
              <circle cx={hoverPoint.x} cy={hoverPoint.y} r="6" fill="black" stroke={color} strokeWidth="2" />
              <rect x={tx} y={ty} width={tooltipW} height={tooltipH} rx="6"
                fill="#1a1a2e" stroke={color} strokeOpacity="0.5" strokeWidth="1" />
              <text x={tx + tooltipW / 2} y={ty + 15} textAnchor="middle" fill="white" fontSize="12" fontWeight="bold" fontFamily="monospace">
                ⚡{hoverPoint.value.toFixed(2)}
              </text>
              <text x={tx + tooltipW / 2} y={ty + 26} textAnchor="middle" fill={hoverChange >= 0 ? '#c5fe00' : '#ff6e84'} fontSize="9" fontWeight="bold">
                {hoverChange >= 0 ? '+' : ''}{hoverChange.toFixed(2)}%
              </text>
              {hoverPoint.ts && (
                <text x={tx + tooltipW / 2} y={ty + 42} textAnchor="middle" fill="white" fillOpacity="0.5" fontSize="8" fontFamily="monospace">
                  {formatIST(hoverPoint.ts)}
                </text>
              )}
            </g>
          );
        })()}
      </svg>
    </div>
  );
}

export default function CreatorProfile() {
  const { id } = useParams();
  const { creators, portfolio, buy, sell, balance, getBuyPrice, getSellPrice, SPREAD, getDemandPressure, ASSET_TYPES, EVENT_TYPES } = useStore();
  const [tab, setTab] = useState('buy');
  const [amount, setAmount] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [chartRange, setChartRange] = useState('15M');

  const creator = creators.find((c) => c.id === id);
  const holding = portfolio.find((p) => p.creatorId === id);

  const creatorRank = [...creators]
    .sort((a, b) => b.price * 10000 - a.price * 10000)
    .findIndex((c) => c.id === id) + 1;

  if (!creator) {
    return (
      <div className="pt-20 pb-32 px-6 text-center">
        <p className="text-on-surface-variant text-lg font-headline font-bold">Creator not found</p>
        <Link to="/explore" className="text-primary mt-4 inline-block font-headline font-bold">← Back to Explore</Link>
      </div>
    );
  }

  const isUp = creator.change24h >= 0;
  const buyPrice = getBuyPrice(creator.price);
  const sellPrice = getSellPrice(creator.price);
  const pressure = getDemandPressure?.(creator.id) || { label: 'Low Activity', intensity: 0, direction: 'neutral' };
  const accel = creator.acceleration || 0;
  const holdingValue = holding ? holding.shares * creator.price : 0;
  const holdingInvested = holding ? holding.shares * holding.avgBuyPrice : 0;
  const holdingPnL = holding ? (creator.price - holding.avgBuyPrice) * holding.shares : 0;
  const formatFollowers = (n) => {
    if (!n || isNaN(n) || n <= 0) return '—';
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1000).toFixed(0)}K`;
    return String(n);
  };

  const handleBuy = () => {
    const val = parseFloat(amount);
    if (!val || val <= 0 || val > balance) return;
    buy(creator.id, val);
    setAmount('');
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 2000);
  };

  const handleSell = () => {
    if (!holding) return;
    const val = parseFloat(amount);
    const sharesToSell = val ? val / creator.price : holding.shares;
    if (sharesToSell <= 0 || sharesToSell > holding.shares) return;
    sell(creator.id, sharesToSell);
    setAmount('');
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 2000);
  };

  const quickAmounts = [100, 500, 1000, 5000];

  return (
    <div className="pb-32 pt-20">
      {/* Floating Background Blobs — from prototype */}
      <div className="fixed top-1/4 -right-20 w-96 h-96 bg-secondary/10 rounded-full blur-[120px] -z-10 pointer-events-none"></div>
      <div className="fixed bottom-1/4 -left-20 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[150px] -z-10 pointer-events-none"></div>

      {/* Hero Banner — real banner image with gradient fallback */}
      <section className="relative h-[350px] md:h-[450px] w-full overflow-hidden">
        {(creator.bannerUrl || creator.banner) ? (
          <img
            src={creator.bannerUrl || creator.banner}
            alt=""
            className="w-full h-full object-cover"
            onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }}
          />
        ) : null}
        <div
          className={`w-full h-full bg-gradient-to-br ${creator.bannerGradient || 'from-pink-600 via-purple-600 to-blue-600'}`}
          style={{ display: (creator.bannerUrl || creator.banner) ? 'none' : 'block' }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/50 to-surface/10"></div>

        {/* Overlapping Profile Identity — exact from prototype */}
        <div className="absolute -bottom-16 left-6 md:left-12 flex items-end gap-6">
          <div className="relative">
            <div className="w-32 h-32 md:w-48 md:h-48 rounded-lg overflow-hidden border-4 border-surface shadow-[0_0_40px_rgba(255,46,136,0.3)] bg-surface-container">
              <CreatorImg alt="Creator Profile" className="w-full h-full object-cover" src={creator.avatar} fallbackName={creator.name} />
            </div>
          </div>
          <div className="mb-4">
            <h1 className="font-headline font-black text-5xl md:text-8xl tracking-tighter uppercase text-white leading-[0.85] mb-2 drop-shadow-2xl">
              {creator.name.split(/[\s_]+/).map((word, i) => (
                <span key={i}>
                  {i === 0 ? word : <span className="text-primary-fixed">{word}</span>}
                  {i === 0 && creator.name.includes(' ') && <br />}
                </span>
              ))}
            </h1>
            <div className="flex items-center gap-4 text-sm font-bold tracking-widest uppercase">
              <span className="flex items-center gap-1 text-tertiary-fixed">
                <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
                Verified
              </span>
              <span className="text-on-surface-variant">{creator.handle}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Grid & Main Content — exact from prototype */}
      <section className="px-6 md:px-12 mt-24 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Price Chart & Stats */}
        <div className="lg:col-span-8 space-y-10">
          {/* Price Display — from prototype */}
          <div className="flex flex-col md:flex-row md:items-end gap-2 md:gap-8">
            <div>
              <p className="text-on-surface-variant font-bold uppercase tracking-widest text-xs mb-1">Current Coin Value</p>
              <h2 className="font-headline font-black text-7xl md:text-9xl tracking-tighter text-white flex items-center gap-3">
                <CoinIcon size={64} />
                {Math.floor(creator.price).toLocaleString()}<span className="text-4xl md:text-6xl text-on-surface-variant">.{(creator.price % 1).toFixed(2).slice(2)}</span>
              </h2>
            </div>
            <div className={`${isUp ? 'bg-tertiary-container/10 border-tertiary-fixed/20' : 'bg-error-container/10 border-error/20'} border px-4 py-2 rounded-md mb-4 flex items-center gap-2`}>
              <span className={`material-symbols-outlined ${isUp ? 'text-tertiary-fixed' : 'text-error'}`}>
                {isUp ? 'trending_up' : 'trending_down'}
              </span>
              <span className={`${isUp ? 'text-tertiary-fixed' : 'text-error'} font-black font-headline text-2xl`}>
                {isUp ? '+' : ''}{creator.change24h.toFixed(1)}%
              </span>
            </div>
          </div>

          {/* ── Demand Pressure + Acceleration Indicators ── */}
          <div className="flex flex-wrap gap-3">
            {/* Demand Pressure Pill */}
            <div className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-2 ${
              pressure.direction === 'buy'
                ? 'bg-tertiary-container/20 border border-tertiary-fixed/30 text-tertiary-fixed'
                : pressure.direction === 'sell'
                ? 'bg-error-container/20 border border-error/30 text-error'
                : 'bg-surface-container border border-outline-variant/20 text-on-surface-variant'
            }`}>
              <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>
                {pressure.direction === 'buy' ? 'local_fire_department' : pressure.direction === 'sell' ? 'trending_down' : 'remove'}
              </span>
              {pressure.label}
              {pressure.intensity > 0.5 && (
                <span className="w-2 h-2 rounded-full animate-pulse" style={{
                  backgroundColor: pressure.direction === 'buy' ? '#c5fe00' : '#ff6e84'
                }}></span>
              )}
            </div>

            {/* Acceleration Pill */}
            {Math.abs(accel) > 0.001 && (
              <div className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-2 ${
                accel > 0
                  ? 'bg-tertiary-container/20 border border-tertiary-fixed/30 text-tertiary-fixed'
                  : 'bg-error-container/20 border border-error/30 text-error'
              }`}>
                <span className="material-symbols-outlined text-sm">
                  {accel > 0 ? 'rocket_launch' : 'speed'}
                </span>
                {accel > 0 ? 'Accelerating' : 'Decelerating'}
              </div>
            )}

            {/* Category Badge */}
            <div className="px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider bg-secondary/10 border border-secondary/20 text-secondary">
              {creator.category}
            </div>

            {/* Asset Type Badge */}
            {ASSET_TYPES && ASSET_TYPES[creator.assetType] && (
              <div className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-2 bg-surface-container border border-outline-variant/20 ${ASSET_TYPES[creator.assetType].color}`}>
                <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>
                  {ASSET_TYPES[creator.assetType].icon}
                </span>
                {ASSET_TYPES[creator.assetType].label}
              </div>
            )}
          </div>

          {/* ── Attention Story ── */}
          {creator.attentionScore !== undefined && (
            <div className="bg-surface-container-low rounded-lg p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-headline font-black text-sm uppercase tracking-widest">Attention Pulse</h3>
                <div className="flex items-center gap-2">
                  <div className="h-2 w-24 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${(creator.attentionScore || 0) * 100}%`,
                        background: `linear-gradient(90deg, #ff89ad, ${creator.attentionScore > 0.6 ? '#c5fe00' : '#9990ff'})`
                      }}
                    ></div>
                  </div>
                  <span className="font-headline font-black text-sm">
                    {((creator.attentionScore || 0) * 100).toFixed(0)}
                  </span>
                </div>
              </div>

              {/* Story indicators row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {/* Growth / Momentum */}
                <div className={`rounded-md p-4 ${
                  (creator.attentionMomentum || 0) > 0
                    ? 'bg-tertiary-container/10 border border-tertiary-fixed/20'
                    : (creator.attentionMomentum || 0) < -0.005
                    ? 'bg-error-container/10 border border-error/20'
                    : 'bg-surface-container border border-outline-variant/10'
                }`}>
                  <p className="text-[10px] font-bold uppercase text-on-surface-variant mb-1">Growth</p>
                  <p className={`font-headline font-black text-lg ${
                    (creator.attentionMomentum || 0) > 0 ? 'text-tertiary-fixed' : (creator.attentionMomentum || 0) < -0.005 ? 'text-error' : 'text-on-surface-variant'
                  }`}>
                    {(creator.attentionMomentum || 0) > 0 ? '+' : ''}{((creator.attentionMomentum || 0) * 100).toFixed(1)}%
                  </p>
                </div>

                {/* Engagement Level */}
                {(() => {
                  const score = creator.attentionScore || 0;
                  const level = score >= 0.8 ? 'On Fire' : score >= 0.6 ? 'High' : score >= 0.4 ? 'Warm' : score >= 0.2 ? 'Low' : 'Cold';
                  const levelColor = score >= 0.8 ? 'text-orange-400' : score >= 0.6 ? 'text-amber-400' : score >= 0.4 ? 'text-yellow-400' : 'text-on-surface-variant';
                  return (
                    <div className="bg-surface-container border border-outline-variant/10 rounded-md p-4">
                      <p className="text-[10px] font-bold uppercase text-on-surface-variant mb-1">Engagement</p>
                      <p className={`font-headline font-black text-lg ${levelColor}`}>{level}</p>
                    </div>
                  );
                })()}

                {/* Spotify Status */}
                {creator.platformScores?.spotify !== undefined && (
                  <div className="bg-surface-container border border-outline-variant/10 rounded-md p-4">
                    <p className="text-[10px] font-bold uppercase text-on-surface-variant mb-1 flex items-center gap-1">
                      <span className="text-green-400">&#9835;</span> Spotify
                    </p>
                    <p className={`font-headline font-black text-lg ${
                      creator.platformScores.spotify > 0.7 ? 'text-green-400' : creator.platformScores.spotify > 0.4 ? 'text-on-surface' : 'text-on-surface-variant'
                    }`}>
                      {creator.platformScores.spotify > 0.7 ? 'Trending' : creator.platformScores.spotify > 0.4 ? 'Active' : 'Steady'}
                    </p>
                  </div>
                )}

                {/* Live Status */}
                {creator.platforms?.twitch && (
                  <div className={`rounded-md p-4 ${
                    creator.platforms.twitch.isLive
                      ? 'bg-red-500/10 border border-red-500/20'
                      : 'bg-surface-container border border-outline-variant/10'
                  }`}>
                    <p className="text-[10px] font-bold uppercase text-on-surface-variant mb-1">Live</p>
                    {creator.platforms.twitch.isLive ? (
                      <p className="font-headline font-black text-lg text-red-400 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                        {(creator.platforms.twitch.viewerCount || 0) >= 1000
                          ? `${((creator.platforms.twitch.viewerCount || 0) / 1000).toFixed(1)}K`
                          : creator.platforms.twitch.viewerCount || 0
                        } viewers
                      </p>
                    ) : (
                      <p className="font-headline font-black text-lg text-on-surface-variant">Offline</p>
                    )}
                  </div>
                )}
              </div>

              {/* Platform breakdown bar */}
              {creator.platformScores && Object.keys(creator.platformScores).length > 0 && (
                <div>
                  <p className="text-[10px] font-bold uppercase text-on-surface-variant mb-2 tracking-widest">Platform Signal Strength</p>
                  <div className="flex gap-1.5">
                    {Object.entries(creator.platformScores).map(([platform, score]) => {
                      const platformColors = {
                        youtube: 'bg-red-500', instagram: 'bg-pink-400', tiktok: 'bg-cyan-400',
                        spotify: 'bg-green-500', twitch: 'bg-purple-500', sports: 'bg-amber-400'
                      };
                      return (
                        <div key={platform} className="flex-1" title={`${platform}: ${(score * 100).toFixed(0)}%`}>
                          <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                            <div
                              className={`h-full rounded-full ${platformColors[platform] || 'bg-primary'} transition-all duration-500`}
                              style={{ width: `${score * 100}%` }}
                            ></div>
                          </div>
                          <p className="text-[8px] font-bold text-on-surface-variant mt-1 text-center capitalize">{platform}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Stability indicator */}
              {creator.stability !== undefined && (
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="font-bold uppercase tracking-wider">Stability</span>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-16 rounded-full bg-surface-container overflow-hidden">
                      <div className="h-full rounded-full bg-secondary transition-all" style={{ width: `${(creator.stability || 0) * 100}%` }}></div>
                    </div>
                    <span className="font-headline font-bold">
                      {creator.stability > 0.85 ? 'Blue Chip' : creator.stability > 0.65 ? 'Stable' : creator.stability > 0.45 ? 'Volatile' : 'Explosive'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Active Events */}
          {creator.activeEvents && creator.activeEvents.length > 0 && (
            <div className="flex flex-col gap-3">
              {creator.activeEvents.map((event, idx) => {
                const eventType = EVENT_TYPES?.[event.eventType] || {};
                const duration = eventType.duration || 30;
                const remaining = event.ticksRemaining ?? 0;
                const progress = Math.min(1, Math.max(0, remaining / duration));
                const impact = (eventType.impact || 0) * (event.impactMultiplier || 1) * Math.sqrt(progress);
                return (
                  <div key={idx} className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-4 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-amber-400" style={{ fontVariationSettings: "'FILL' 1" }}>
                        {eventType.icon || 'event'}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-amber-300 font-black text-sm uppercase tracking-wider">
                          {eventType.label || event.eventType}
                        </span>
                        {event.name && (
                          <span className="text-on-surface-variant text-xs truncate">— {event.name}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-surface-container rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-400 to-amber-600 rounded-full transition-all"
                            style={{ width: `${progress * 100}%` }}
                          ></div>
                        </div>
                        <span className="text-[10px] font-bold text-amber-400/70 shrink-0">
                          +{(impact * 100).toFixed(1)}% impact
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Chart Module — from prototype */}
          <div className="bg-surface-container-low rounded-lg p-8 relative overflow-hidden group">
            <div className="flex justify-between items-center mb-8 relative z-10">
              <div className="flex gap-4">
                {['15M', '1H', 'All'].map((range) => (
                  <button
                    key={range}
                    onClick={() => setChartRange(range)}
                    className={`px-4 py-1 rounded-full font-bold text-xs ${
                      chartRange === range
                        ? 'bg-primary-fixed text-black'
                        : 'bg-surface-container text-on-surface-variant hover:text-white transition-colors'
                    }`}
                  >
                    {range}
                  </button>
                ))}
              </div>
              <span className="text-on-surface-variant text-xs font-bold uppercase tracking-tighter">Live Market Data</span>
            </div>
            <PriceChart
              data={(() => {
                const fullData = creator.priceHistory || creator.sparkline || [];
                // Each tick = 3s. 15M=300 ticks, 1H=1200 ticks, All=everything
                if (chartRange === '15M') return fullData.slice(-300);
                if (chartRange === '1H') return fullData.slice(-1200);
                return fullData;
              })()}
              timestamps={(() => {
                const fullTs = creator.priceHistoryTs || [];
                if (chartRange === '15M') return fullTs.slice(-300);
                if (chartRange === '1H') return fullTs.slice(-1200);
                return fullTs;
              })()}
            />
          </div>

          {/* Creator Stats Bento — exact from prototype */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-surface-container p-6 rounded-md hover:bg-surface-variant transition-colors group">
              <p className="text-[10px] font-bold uppercase text-on-surface-variant mb-2">Market Cap</p>
              <p className="font-headline font-extrabold text-2xl group-hover:text-primary-fixed transition-colors">
                <Coin value={creator.price * 10000} size={20} decimals={0} />
              </p>
            </div>
            <div className="bg-surface-container p-6 rounded-md hover:bg-surface-variant transition-colors group">
              <p className="text-[10px] font-bold uppercase text-on-surface-variant mb-2">Holders</p>
              <p className="font-headline font-extrabold text-2xl group-hover:text-secondary transition-colors">{formatFollowers(creator.totalFollowers)}</p>
            </div>
            <div className="bg-surface-container p-6 rounded-md hover:bg-surface-variant transition-colors group">
              <p className="text-[10px] font-bold uppercase text-on-surface-variant mb-2">Total Supply</p>
              <p className="font-headline font-extrabold text-2xl group-hover:text-tertiary-fixed transition-colors">10,000</p>
            </div>
            <div className="bg-surface-container p-6 rounded-md hover:bg-surface-variant transition-colors group">
              <p className="text-[10px] font-bold uppercase text-on-surface-variant mb-2">Rank</p>
              <p className="font-headline font-extrabold text-2xl group-hover:text-white transition-colors">#{creatorRank}</p>
            </div>
          </div>

          {/* Platform Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.entries(creator.platforms || {}).filter(([, v]) => v).map(([platform, data]) => {
              const icons = { youtube: '▶', instagram: '◎', spotify: '♫', twitch: '◈' };
              const colors = { youtube: 'text-red-500', instagram: 'text-pink-400', spotify: 'text-green-400', twitch: 'text-purple-400' };
              return (
                <div key={platform} className="bg-surface-container p-5 rounded-md">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`${colors[platform]} text-lg`}>{icons[platform]}</span>
                    <p className="text-[10px] font-bold uppercase text-on-surface-variant capitalize">{platform}</p>
                  </div>
                  <p className="font-headline font-extrabold text-xl">{formatFollowers(data.followers)}</p>
                  <p className="text-on-surface-variant text-[10px]">{data.engagement}% engagement</p>
                </div>
              );
            })}
          </div>

          {/* Social Links */}
          {(() => {
            const socialLinks = [
              { key: 'social_youtube', label: 'YouTube', icon: 'smart_display', color: 'bg-red-600 hover:bg-red-500', fallbackKey: 'youtube', urlPrefix: 'https://youtube.com/channel/' },
              { key: 'social_instagram', label: 'Instagram', icon: 'photo_camera', color: 'bg-gradient-to-r from-purple-600 via-pink-500 to-orange-400 hover:brightness-110', fallbackKey: 'instagram', urlPrefix: 'https://instagram.com/' },
              { key: 'social_tiktok', label: 'TikTok', icon: 'music_note', color: 'bg-black border border-white/20 hover:bg-white/10', fallbackKey: 'tiktok', urlPrefix: 'https://tiktok.com/@' },
              { key: 'social_twitch', label: 'Twitch', icon: 'videogame_asset', color: 'bg-purple-600 hover:bg-purple-500', fallbackKey: 'twitch', urlPrefix: 'https://twitch.tv/' },
              { key: 'social_spotify', label: 'Spotify', icon: 'headphones', color: 'bg-green-600 hover:bg-green-500', fallbackKey: null, urlPrefix: '' },
            ];
            const links = socialLinks.filter(s => {
              if (creator[s.key]) return true;
              if (s.fallbackKey && creator.apiIds?.[s.fallbackKey]) return true;
              if (s.fallbackKey && creator.platforms?.[s.fallbackKey]) return true;
              return false;
            });
            if (links.length === 0) return null;
            return (
              <div className="flex flex-wrap gap-3">
                {links.map(s => {
                  const url = creator[s.key] || (s.fallbackKey && creator.apiIds?.[s.fallbackKey] ? s.urlPrefix + creator.apiIds[s.fallbackKey] : '#');
                  return (
                    <a
                      key={s.key}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-white text-xs font-bold transition-all ${s.color}`}
                    >
                      <span className="material-symbols-outlined text-sm">{s.icon}</span>
                      {s.label}
                    </a>
                  );
                })}
              </div>
            );
          })()}

          {/* Your Position */}
          {holding && (
            <div className="bg-secondary-container/10 border border-secondary/20 rounded-lg p-6">
              <p className="text-secondary text-xs font-black uppercase tracking-[0.2em] mb-4">Your Position</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                <div>
                  <p className="text-on-surface-variant text-[10px] uppercase font-bold">Shares</p>
                  <p className="font-headline font-black text-xl">{holding.shares.toFixed(4)}</p>
                </div>
                <div>
                  <p className="text-on-surface-variant text-[10px] uppercase font-bold">Invested</p>
                  <p className="font-headline font-black text-xl"><Coin value={holdingInvested} size={18} decimals={0} /></p>
                </div>
                <div>
                  <p className="text-on-surface-variant text-[10px] uppercase font-bold">Value</p>
                  <p className="font-headline font-black text-xl"><Coin value={holdingValue} size={18} decimals={0} /></p>
                </div>
                <div>
                  <p className="text-on-surface-variant text-[10px] uppercase font-bold">P&L</p>
                  <p className={`font-headline font-black text-xl ${holdingPnL >= 0 ? 'text-tertiary-fixed' : 'text-error'}`}>
                    {holdingPnL >= 0 ? '+' : '-'}<Coin value={Math.abs(holdingPnL)} size={18} decimals={0} />
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Trading Panel — exact from prototype */}
        <div className="lg:col-span-4 space-y-6">
          <div className="sticky top-28 bg-surface-container-high rounded-lg p-8 shadow-[0_0_60px_rgba(0,0,0,0.5)] border border-white/5">
            {/* Buy/Sell Toggle */}
            <div className="flex gap-1 bg-surface-container-lowest p-1 rounded-full mb-8">
              <button
                onClick={() => setTab('buy')}
                className={`flex-1 py-3 rounded-full font-bold tracking-widest uppercase text-xs ${
                  tab === 'buy' ? 'bg-surface-container-highest text-white' : 'text-on-surface-variant hover:text-white transition-colors'
                }`}
              >
                BUY
              </button>
              <button
                onClick={() => setTab('sell')}
                className={`flex-1 py-3 rounded-full font-bold tracking-widest uppercase text-xs ${
                  tab === 'sell' ? 'bg-surface-container-highest text-white' : 'text-on-surface-variant hover:text-white transition-colors'
                }`}
              >
                SELL
              </button>
            </div>

            {tab === 'buy' ? (
              <div className="space-y-6">
                <div>
                  <label className="block text-[10px] font-black uppercase text-on-surface-variant tracking-[0.2em] mb-3">You Pay</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-surface-container-highest border-none rounded-md p-6 font-headline font-black text-3xl focus:ring-2 focus:ring-tertiary-fixed/30 transition-all placeholder:text-surface-variant"
                    />
                    <div className="absolute right-6 top-1/2 -translate-y-1/2 flex items-center gap-2">
                      <CoinIcon size={20} />
                    </div>
                  </div>
                </div>

                {/* Quick amounts */}
                <div className="flex gap-2">
                  {quickAmounts.map((qa) => (
                    <button
                      key={qa}
                      onClick={() => setAmount(String(qa))}
                      className="flex-1 py-2 rounded-md bg-surface-container text-xs font-bold text-on-surface-variant hover:text-white hover:bg-surface-variant border border-outline-variant/15 transition-all squish"
                    >
                      <Coin value={qa} size={12} decimals={0} />
                    </button>
                  ))}
                </div>

                {/* Swap icon — from prototype */}
                <div className="flex justify-center -my-2 relative z-10">
                  <div className="bg-surface-container-high p-2 rounded-full border border-white/10 text-primary-fixed">
                    <span className="material-symbols-outlined text-xl">swap_vert</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase text-on-surface-variant tracking-[0.2em] mb-3">You Receive</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={amount ? (parseFloat(amount) / buyPrice).toFixed(4) : ''}
                      readOnly
                      placeholder="0.00"
                      className="w-full bg-surface-container-lowest border-none rounded-md p-6 font-headline font-black text-3xl text-on-surface-variant/50 cursor-not-allowed"
                    />
                    <div className="absolute right-6 top-1/2 -translate-y-1/2 flex items-center gap-2">
                      <span className="font-black text-secondary">Shares</span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between text-xs text-on-surface-variant">
                  <span className="flex items-center gap-1">Balance: <Coin value={balance} size={12} decimals={0} /></span>
                </div>

                {/* Buy/Sell price display */}
                <div className="bg-surface-container rounded-md p-3 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[9px] font-bold uppercase text-on-surface-variant">Buy Price</p>
                    <p className="text-tertiary-fixed font-headline font-bold"><Coin value={buyPrice} size={14} decimals={2} /></p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-bold uppercase text-on-surface-variant">Sell Price</p>
                    <p className="text-error font-headline font-bold"><Coin value={sellPrice} size={14} decimals={2} /></p>
                  </div>
                </div>

                <div className="pt-4">
                  <button
                    onClick={handleBuy}
                    disabled={!amount || parseFloat(amount) <= 0 || parseFloat(amount) > balance}
                    className="w-full py-6 rounded-md bg-gradient-to-r from-primary to-secondary text-on-primary-fixed font-headline font-black text-xl tracking-tighter uppercase squish shadow-[0_0_20px_rgba(255,137,173,0.4)] hover:shadow-[0_0_40px_rgba(153,144,255,0.6)] transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    BUY NOW
                  </button>
                </div>

                <p className="text-center text-[10px] text-on-surface-variant font-bold uppercase tracking-widest opacity-60">
                  Spread: <span className="text-white">{(SPREAD * 100).toFixed(0)}%</span> • Buy premium: <span className="text-white">+2%</span>
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {holding ? (
                  <>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-on-surface-variant tracking-[0.2em] mb-3 flex items-center gap-1">Amount to sell <CoinIcon size={12} /></label>
                      <div className="relative">
                        <input
                          type="number"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          placeholder={`Max: ${holdingValue.toFixed(0)}`}
                          className="w-full bg-surface-container-highest border-none rounded-md p-6 font-headline font-black text-3xl focus:ring-2 focus:ring-error/30 transition-all placeholder:text-surface-variant"
                        />
                        <div className="absolute right-6 top-1/2 -translate-y-1/2">
                          <CoinIcon size={20} />
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => setAmount(String((holding.shares * creator.price).toFixed(0)))}
                      className="w-full py-3 rounded-md bg-surface-container text-sm font-bold text-on-surface-variant hover:text-white border border-outline-variant/15 transition-all squish"
                    >
                      Sell All (<Coin value={holdingValue} size={14} decimals={0} />)
                    </button>
                    <button
                      onClick={handleSell}
                      className="w-full py-6 rounded-md bg-error text-on-error font-headline font-black text-xl tracking-tighter uppercase squish shadow-[0_0_20px_rgba(255,110,132,0.4)] transition-all"
                    >
                      SELL NOW
                    </button>
                  </>
                ) : (
                  <div className="text-center py-8 text-on-surface-variant">
                    <span className="material-symbols-outlined text-4xl mb-2 block">block</span>
                    <p className="font-headline font-bold">No shares to sell</p>
                    <button onClick={() => setTab('buy')} className="text-tertiary-fixed text-sm mt-3 font-headline font-bold">
                      Buy some first →
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Success Toast */}
            {showSuccess && (
              <div className="mt-4 py-3 px-4 rounded-md bg-tertiary-fixed/20 border border-tertiary-fixed/30 text-tertiary-fixed text-sm font-headline font-bold text-center animate-pulse">
                Trade executed!
              </div>
            )}
          </div>

          {/* Holder List — from prototype */}
          <div className="bg-surface-container rounded-lg p-6">
            <h3 className="font-headline font-black uppercase tracking-widest text-sm mb-6 flex justify-between">
              Top Holders
              <span className="text-primary-fixed text-[10px]">View All</span>
            </h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between group cursor-pointer">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-secondary-container flex items-center justify-center">
                    <span className="text-xs font-bold text-secondary">WM</span>
                  </div>
                  <span className="font-bold text-sm group-hover:text-primary-fixed transition-colors">whale_master</span>
                </div>
                <span className="font-headline font-bold text-sm">12.4%</span>
              </div>
              <div className="flex items-center justify-between group cursor-pointer">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                    <span className="text-xs font-bold text-primary">ND</span>
                  </div>
                  <span className="font-bold text-sm group-hover:text-primary-fixed transition-colors">neon_dreamer</span>
                </div>
                <span className="font-headline font-bold text-sm">8.1%</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
