import { Link } from 'react-router-dom';
import Sparkline, { BarSparkline } from './Sparkline';
import CoinIcon from './CoinIcon';

// ── Attention indicator helpers ──────────────────────────────────────────────

function getEngagementLabel(score) {
  if (score >= 0.8) return { text: 'On Fire', color: 'text-orange-400', bg: 'bg-orange-500/15' };
  if (score >= 0.6) return { text: 'High', color: 'text-amber-400', bg: 'bg-amber-500/15' };
  if (score >= 0.4) return { text: 'Warm', color: 'text-yellow-400', bg: 'bg-yellow-500/10' };
  return null; // don't show for low engagement
}

function getMomentumLabel(momentum) {
  if (momentum > 0.02) return { text: 'Surging', icon: 'trending_up', color: 'text-tertiary-fixed' };
  if (momentum > 0.005) return { text: 'Rising', icon: 'north_east', color: 'text-tertiary-fixed' };
  if (momentum < -0.02) return { text: 'Dropping', icon: 'trending_down', color: 'text-error' };
  if (momentum < -0.005) return { text: 'Cooling', icon: 'south_east', color: 'text-error' };
  return null;
}

function AttentionPills({ creator }) {
  const pills = [];

  // Live on Twitch
  if (creator.platforms?.twitch?.isLive) {
    const viewers = creator.platforms.twitch.viewerCount || 0;
    const vLabel = viewers >= 1000 ? `${(viewers / 1000).toFixed(1)}K` : viewers;
    pills.push(
      <span key="live" className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 text-[9px] font-black uppercase">
        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
        LIVE {vLabel}
      </span>
    );
  }

  // Momentum
  const mom = getMomentumLabel(creator.attentionMomentum);
  if (mom) {
    pills.push(
      <span key="mom" className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-surface-container-high text-[9px] font-black uppercase ${mom.color}`}>
        <span className="material-symbols-outlined" style={{ fontSize: '11px' }}>{mom.icon}</span>
        {mom.text}
      </span>
    );
  }

  // Engagement heat (based on attention score)
  const eng = getEngagementLabel(creator.attentionScore);
  if (eng) {
    pills.push(
      <span key="eng" className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded ${eng.bg} ${eng.color} text-[9px] font-black uppercase`}>
        {eng.text}
      </span>
    );
  }

  if (pills.length === 0) return null;
  return <div className="flex items-center gap-1 flex-wrap">{pills}</div>;
}

export default function CreatorCard({ creator, size = 'normal', rank }) {
  const isUp = creator.change24h >= 0;
  const color = isUp ? '#c5fe00' : '#ff6e84';

  // Large trending card — exact from popclout_landing_page prototype
  if (size === 'large') {
    const rotations = ['-rotate-2', 'rotate-1', '-rotate-1'];
    const rotation = rotations[rank % 3] || '';
    const borderColors = ['border-primary', 'border-secondary', 'border-primary-dim'];
    const borderColor = borderColors[rank % 3] || 'border-primary';

    return (
      <Link
        to={`/creator/${creator.id}`}
        className={`min-w-[300px] bg-surface-container rounded-lg p-8 transform ${rotation} hover:rotate-0 transition-transform duration-300 shadow-xl group`}
      >
        <div className="flex justify-between items-start mb-6">
          <img
            src={creator.avatar}
            alt={creator.name}
            className={`w-20 h-20 rounded-full border-4 ${borderColor} group-hover:scale-110 transition-transform object-cover`}
          />
          <span className={`font-headline font-black ${isUp ? 'text-tertiary-fixed' : 'text-error'}`}>
            {isUp ? '+' : ''}{creator.change24h.toFixed(0)}%
          </span>
        </div>
        <h4 className="font-headline font-black text-2xl mb-1">{creator.name}</h4>
        <p className="text-on-surface-variant font-medium mb-3">{creator.category}</p>
        <AttentionPills creator={creator} />
        <div className="flex justify-between items-end">
          <div>
            <p className="text-xs font-bold uppercase text-on-surface-variant tracking-widest">Price</p>
            <p className="font-headline font-black text-3xl flex items-center gap-1"><CoinIcon size={24} />{creator.price.toFixed(0)}</p>
          </div>
          {/* Vertical bar sparkline — exact from prototype */}
          <div className="w-24 h-12 flex items-center justify-end gap-1">
            {(creator.priceHistory || creator.sparkline).slice(-5).map((v, i, arr) => {
              const max = Math.max(...arr);
              return (
                <div
                  key={i}
                  className="w-1 bg-tertiary-fixed rounded-full"
                  style={{ height: `${Math.max(15, (v / max) * 100)}%` }}
                />
              );
            })}
          </div>
        </div>
      </Link>
    );
  }

  // Rising item — exact from prototype with numbered ranking + left border
  if (size === 'rising') {
    return (
      <Link
        to={`/creator/${creator.id}`}
        className="flex items-center justify-between p-6 bg-surface-container rounded-lg hover:bg-surface-variant transition-colors border-l-4 border-tertiary-fixed"
      >
        <div className="flex items-center gap-6">
          {rank !== undefined && (
            <span className="font-headline font-black text-2xl text-on-surface-variant/30">
              {String(rank + 1).padStart(2, '0')}
            </span>
          )}
          <img src={creator.avatar} alt={creator.name} className="w-12 h-12 rounded-full object-cover" />
          <div>
            <p className="font-headline font-bold">{creator.name}</p>
            <div className="flex items-center gap-2">
              <p className="text-xs font-bold text-on-surface-variant uppercase">{creator.category}</p>
              <AttentionPills creator={creator} />
            </div>
          </div>
        </div>
        <div className="text-right">
          <p className="font-headline font-black text-xl flex items-center gap-1"><CoinIcon size={16} />{creator.price.toFixed(0)}</p>
          <p className="text-tertiary-fixed text-sm font-bold">+{creator.change24h.toFixed(1)}%</p>
        </div>
      </Link>
    );
  }

  // Falling card — exact from prototype with grayscale + centered layout
  if (size === 'falling') {
    return (
      <Link
        to={`/creator/${creator.id}`}
        className="bg-surface-container rounded-lg p-6 group"
      >
        <div className="flex flex-col items-center text-center">
          <img
            src={creator.avatar}
            alt={creator.name}
            className="w-16 h-16 rounded-full mb-4 grayscale group-hover:grayscale-0 transition-all object-cover"
          />
          <p className="font-headline font-bold">{creator.name}</p>
          <p className="text-error font-black text-2xl mt-2">{creator.change24h.toFixed(0)}%</p>
          <p className="text-on-surface-variant text-sm mt-1">Hype cooling off</p>
        </div>
      </Link>
    );
  }

  // Hot gainer mini card — from explore prototype
  if (size === 'gainer') {
    const borderColors = ['border-tertiary-fixed', 'border-primary', 'border-secondary'];
    const textColors = ['text-tertiary-fixed', 'text-primary', 'text-secondary'];
    const borderColor = borderColors[(rank || 0) % 3];
    const textColor = textColors[(rank || 0) % 3];

    return (
      <Link
        to={`/creator/${creator.id}`}
        className={`bg-surface-container-low p-6 rounded-lg border-l-4 ${borderColor} flex items-center gap-6 hover:bg-surface-container transition-colors cursor-pointer group`}
      >
        <div className="text-4xl font-headline font-black text-outline-variant italic">
          {String((rank || 0) + 1).padStart(2, '0')}
        </div>
        <img src={creator.avatar} alt={creator.name} className="w-16 h-16 rounded-full flex-shrink-0 object-cover" />
        <div>
          <h5 className="font-headline font-bold text-xl uppercase">{creator.name}</h5>
          <p className={`${textColor} font-bold text-sm`}>+{creator.change24h.toFixed(0)}% Volume</p>
        </div>
      </Link>
    );
  }

  // Default list card — explore page list items
  return (
    <Link
      to={`/creator/${creator.id}`}
      className="group flex items-center gap-4 p-4 rounded-lg bg-surface-container border border-outline-variant/10 hover:shadow-[0_0_30px_rgba(255,137,173,0.15)] transition-all duration-200 squish"
    >
      <img src={creator.avatar} alt={creator.name} className="w-12 h-12 rounded-full object-cover border-2 border-outline-variant/30" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="font-headline font-bold text-sm tracking-tight truncate uppercase">{creator.name}</p>
          {creator.assetType && creator.assetType !== 'creator' && (
            <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
              creator.assetType === 'actor' ? 'bg-amber-500/15 text-amber-400' : 'bg-emerald-500/15 text-emerald-400'
            }`}>
              {creator.assetType}
            </span>
          )}
        </div>
        <p className="text-on-surface-variant text-xs">{creator.category}</p>
        <AttentionPills creator={creator} />
      </div>
      {creator.activeEvents && creator.activeEvents.length > 0 && (
        <span className="text-amber-400 text-xs flex items-center gap-1" title={creator.activeEvents.map(e => e.eventType || e.type).join(', ')}>
          <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>bolt</span>
          {creator.activeEvents.length}
        </span>
      )}
      <Sparkline data={creator.priceHistory || creator.sparkline} color={color} width={60} height={24} />
      <div className="text-right min-w-[80px]">
        <p className="font-headline font-bold text-sm flex items-center gap-0.5"><CoinIcon size={13} />{creator.price.toFixed(2)}</p>
        <p className={`text-xs font-bold ${isUp ? 'text-tertiary-fixed' : 'text-error'}`}>
          {isUp ? '+' : ''}{creator.change24h.toFixed(1)}%
        </p>
      </div>
    </Link>
  );
}
