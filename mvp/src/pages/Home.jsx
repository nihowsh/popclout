import { useStore } from '../store/useStore';
import { useAuth } from '../hooks/useAuth.jsx';
import { Link } from 'react-router-dom';
import CoinIcon, { Coin } from '../components/CoinIcon';

export default function Home() {
  const { creators, portfolio, balance } = useStore();
  const { user } = useAuth();

  const trending = [...creators].sort((a, b) => b.change24h - a.change24h).slice(0, 3);
  const rising = [...creators].filter(c => c.change24h > 0).sort((a, b) => b.change24h - a.change24h).slice(0, 2);
  const falling = [...creators].filter(c => c.change24h < 0).sort((a, b) => a.change24h - b.change24h).slice(0, 3);

  const holdings = portfolio.map((p) => {
    const c = creators.find((cr) => cr.id === p.creatorId);
    return { ...p, creator: c, value: c ? p.shares * c.price : 0, cost: p.shares * p.avgBuyPrice };
  });
  const totalValue = holdings.reduce((s, h) => s + h.value, 0);
  const totalInvested = holdings.reduce((s, h) => s + h.cost, 0);
  const netWorth = balance + totalValue;

  const formatFollowers = (n) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : `${(n / 1000).toFixed(0)}K`;

  return (
    <div className="pt-24 pb-32 relative">
      <div className="max-w-6xl mx-auto px-6 md:px-16">

        {/* ═══ WELCOME + PORTFOLIO SUMMARY ═══ */}
        <section className="mb-12">
          <h1 className="font-headline font-black text-3xl md:text-4xl tracking-tight mb-1">
            Hey, {user?.username || 'Trader'} 👋
          </h1>
          <p className="text-on-surface-variant text-base">Your attention portfolio at a glance.</p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
            <div className="bg-surface-container rounded-xl p-5 border-l-4 border-primary">
              <p className="text-[10px] font-bold uppercase text-on-surface-variant tracking-widest">Net Worth</p>
              <p className="font-headline font-black text-2xl mt-1"><Coin value={netWorth} size={20} decimals={0} /></p>
            </div>
            <div className="bg-surface-container rounded-xl p-5 border-l-4 border-tertiary-fixed">
              <p className="text-[10px] font-bold uppercase text-on-surface-variant tracking-widest">Cash</p>
              <p className="font-headline font-black text-2xl mt-1"><Coin value={balance} size={20} decimals={0} /></p>
            </div>
            <div className="bg-surface-container rounded-xl p-5 border-l-4 border-secondary">
              <p className="text-[10px] font-bold uppercase text-on-surface-variant tracking-widest">Invested</p>
              <p className="font-headline font-black text-2xl mt-1"><Coin value={totalInvested} size={20} decimals={0} /></p>
            </div>
            <div className="bg-surface-container rounded-xl p-5 border-l-4 border-error">
              <p className="text-[10px] font-bold uppercase text-on-surface-variant tracking-widest">Holdings</p>
              <p className="font-headline font-black text-2xl mt-1">{holdings.length}</p>
            </div>
          </div>
        </section>

        {/* ═══ LIVE FEED + TRENDING NOW ═══ */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-16">
          {/* LIVE FEED Card */}
          <div className="bg-surface-container/80 backdrop-blur-xl rounded-2xl p-6 border border-outline-variant/15 shadow-2xl">
            <div className="flex items-center gap-2 mb-5">
              <div className="w-8 h-8 rounded-full bg-tertiary-fixed flex items-center justify-center">
                <span className="material-symbols-outlined text-black text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>bolt</span>
              </div>
              <span className="font-headline font-bold uppercase tracking-wide text-sm">LIVE FEED</span>
              <span className="ml-auto bg-error px-2 py-0.5 rounded text-[10px] font-black text-black uppercase">HOT</span>
            </div>
            <div className="space-y-3">
              {creators.slice(0, 5).map((c) => (
                <Link key={c.id} to={`/creator/${c.id}`} className="flex items-center justify-between py-1.5 hover:bg-surface-variant/30 -mx-2 px-2 rounded transition-colors">
                  <span className="text-on-surface-variant text-sm font-medium">{c.handle}</span>
                  <span className={`font-headline font-bold text-sm ${c.change24h >= 0 ? 'text-tertiary-fixed' : 'text-error'}`}>
                    {c.change24h >= 0 ? '+' : ''}{c.change24h.toFixed(1)}%
                  </span>
                </Link>
              ))}
            </div>
            {/* $CLOUT indicator */}
            <div className="mt-5 pt-4 border-t border-outline-variant/10 flex justify-between items-center">
              <span className="text-tertiary-fixed font-headline font-black text-sm">$CLOUT INDEX</span>
              <span className="font-headline font-bold text-primary">
                <Coin value={(creators.reduce((s, c) => s + c.price, 0) / creators.length)} size={16} decimals={2} />
              </span>
            </div>
          </div>

          {/* TRENDING NOW - 2 col */}
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-headline font-black text-3xl tracking-tighter uppercase">TRENDING NOW</h2>
              <Link to="/explore" className="text-primary text-sm font-bold hover:underline flex items-center gap-1">
                See All <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </Link>
            </div>
            <p className="text-on-surface-variant mb-6 text-sm">The hottest creators moving the needle today.</p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {trending.map((c, i) => {
                const ringColors = ['from-pink-500 to-purple-500', 'from-purple-500 to-blue-500', 'from-yellow-500 to-red-500'];
                return (
                  <Link key={c.id} to={`/creator/${c.id}`} className="bg-surface-container rounded-2xl p-6 group hover:shadow-[0_0_30px_rgba(255,137,173,0.12)] transition-all">
                    <div className="flex items-start justify-between mb-4">
                      <div className={`w-14 h-14 rounded-full bg-gradient-to-br ${ringColors[i]} p-[3px]`}>
                        <img src={c.avatar} alt={c.name} className="w-full h-full rounded-full object-cover bg-surface" />
                      </div>
                      <div className="text-right">
                        <p className="font-headline font-black text-xl"><Coin value={c.price} size={18} decimals={2} /></p>
                        <p className={`text-xs font-bold ${c.change24h >= 0 ? 'text-tertiary-fixed' : 'text-error'}`}>
                          {c.change24h >= 0 ? '+' : ''}{c.change24h.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                    <h4 className="font-headline font-bold text-sm mb-0.5">@{c.name.replace(/\s+/g, '')}</h4>
                    <p className="text-on-surface-variant text-xs mb-4">{c.category} • {formatFollowers(c.totalFollowers)} Reach</p>
                    {/* Bar chart */}
                    <div className="flex items-end gap-1 h-10">
                      {(c.priceHistory || c.sparkline).slice(-7).map((v, j, arr) => {
                        const max = Math.max(...arr);
                        const isLast = j === arr.length - 1;
                        return (
                          <div
                            key={j}
                            className="flex-1 rounded-sm"
                            style={{
                              height: `${Math.max(10, (v / max) * 100)}%`,
                              backgroundColor: isLast ? (c.change24h >= 0 ? '#c5fe00' : '#ff6e84') : 'rgba(153,144,255,0.3)',
                            }}
                          />
                        );
                      })}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* ═══ RISING HEAT + COOLING OFF ═══ */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-16">
          {/* RISING HEAT */}
          <div>
            <div className="flex items-center gap-3 mb-6">
              <span className="material-symbols-outlined text-tertiary-fixed text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>local_fire_department</span>
              <h3 className="font-headline font-black text-2xl italic uppercase">Rising Heat</h3>
            </div>
            <div className="space-y-3">
              {rising.map((c) => (
                <Link key={c.id} to={`/creator/${c.id}`} className="flex items-center gap-4 p-4 bg-surface-container rounded-xl hover:bg-surface-variant transition-colors">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-tertiary-fixed to-lime-500 p-[2px]">
                    <img src={c.avatar} alt={c.name} className="w-full h-full rounded-full object-cover bg-surface" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-headline font-bold text-sm truncate">@{c.name.replace(/\s+/g, '')}</p>
                    <p className="text-tertiary-fixed text-[10px] font-bold uppercase">{c.change24h > 20 ? 'FASTEST GROWING' : 'BREAKING OUT'}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-headline font-black"><Coin value={c.price} size={16} decimals={2} /></p>
                    <p className="text-tertiary-fixed text-xs font-bold">+{c.change24h.toFixed(0)}%</p>
                  </div>
                </Link>
              ))}
            </div>

            {/* Flash Alert */}
            <div className="mt-6 rounded-2xl overflow-hidden relative bg-surface-container border border-outline-variant/10">
              <img src="https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=600&q=80" alt="" className="w-full h-40 object-cover opacity-40" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent"></div>
              <div className="absolute inset-0 p-5 flex flex-col justify-end">
                <span className="bg-error text-black text-[10px] font-black px-2 py-0.5 rounded w-fit mb-2 uppercase">Flash Alert</span>
                <h4 className="font-headline font-black text-base uppercase leading-tight mb-1">
                  Clout dominance increases as liquidity flows into creator index
                </h4>
                <span className="text-tertiary-fixed text-xs font-bold flex items-center gap-1">
                  READ INTELLIGENCE <span className="material-symbols-outlined text-xs">arrow_forward</span>
                </span>
              </div>
            </div>
          </div>

          {/* COOLING OFF */}
          <div>
            <div className="flex items-center gap-3 mb-6">
              <span className="material-symbols-outlined text-error text-2xl">ac_unit</span>
              <h3 className="font-headline font-black text-2xl italic uppercase text-error">Cooling Off</h3>
            </div>
            {falling.length > 0 ? (
              <div className="space-y-3">
                {falling.map((c) => {
                  const labels = ['OVERSOLD', 'CORRECTION', 'COOLING'];
                  return (
                    <Link key={c.id} to={`/creator/${c.id}`} className="flex items-center gap-4 p-4 bg-surface-container rounded-xl hover:bg-surface-variant transition-colors">
                      <img src={c.avatar} alt={c.name} className="w-10 h-10 rounded-full grayscale object-cover" />
                      <div className="flex-1 min-w-0">
                        <p className="font-headline font-bold text-sm truncate">@{c.name.replace(/\s+/g, '')}</p>
                        <p className="text-on-surface-variant text-xs"><Coin value={c.price} size={12} decimals={2} /></p>
                      </div>
                      <div className="text-right">
                        <p className="text-error font-headline font-black text-lg">{c.change24h.toFixed(1)}%</p>
                        <p className="text-on-surface-variant text-[10px] font-bold uppercase">{labels[Math.floor(Math.abs(c.change24h) % 3)]}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="bg-surface-container rounded-xl p-8 text-center">
                <p className="text-on-surface-variant">All creators rising right now 🚀</p>
              </div>
            )}

            {/* List Your Clout CTA */}
            <div className="mt-6 bg-surface-container rounded-2xl p-6 text-center border border-outline-variant/10">
              <div className="w-12 h-12 rounded-full bg-surface-container-high border border-outline-variant/20 flex items-center justify-center mx-auto mb-3">
                <span className="material-symbols-outlined text-2xl text-on-surface-variant">add</span>
              </div>
              <h4 className="font-headline font-bold text-sm mb-1">LIST YOUR CLOUT</h4>
              <p className="text-on-surface-variant text-xs">Connect your socials and start trading your attention economy.</p>
            </div>
          </div>
        </section>

        {/* ═══ CTA ═══ */}
        <section className="text-center py-20 relative">
          <div className="absolute inset-0 bg-gradient-to-b from-secondary/5 via-primary/5 to-transparent rounded-3xl blur-2xl -z-10"></div>
          <h2 className="font-headline font-black text-4xl md:text-6xl tracking-tighter uppercase italic leading-none mb-8">
            THE FEED IS<br /><span className="text-gradient">WAITING</span>
          </h2>
          <div className="flex flex-wrap justify-center gap-4">
            <Link to="/vault" className="px-8 py-4 bg-gradient-to-r from-primary to-secondary rounded-full text-black font-headline font-black squish">
              ENTER THE VAULT
            </Link>
            <Link to="/explore" className="px-8 py-4 bg-surface-container-high border border-outline-variant/20 rounded-full font-headline font-black hover:bg-surface-bright transition-colors squish">
              EXPLORE LIVE
            </Link>
          </div>
        </section>
      </div>

      {/* ═══ FOOTER ═══ */}
      <footer className="mt-12 py-12 px-6 md:px-16 bg-black border-t border-white/5">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-10 mb-12">
            <div>
              <h2 className="font-headline font-black text-xl italic text-pink-500 mb-3">POPCLOUT</h2>
              <p className="text-on-surface-variant text-xs leading-relaxed">The protocol for attention assets. Built on high-performance liquidity and social sentiment analysis. Tradeable 24/7/365.</p>
            </div>
            <div>
              <h5 className="text-[10px] font-black uppercase tracking-widest text-primary mb-3">Market</h5>
              <div className="flex flex-col gap-1.5 text-xs">
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Trending</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">New Drops</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Indices</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Whale Watch</a>
              </div>
            </div>
            <div>
              <h5 className="text-[10px] font-black uppercase tracking-widest text-secondary mb-3">Ecosystem</h5>
              <div className="flex flex-col gap-1.5 text-xs">
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Protocol</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Governance</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Careers</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Press</a>
              </div>
            </div>
            <div>
              <h5 className="text-[10px] font-black uppercase tracking-widest text-tertiary-fixed mb-3">Protocol Status</h5>
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full bg-tertiary-fixed animate-pulse"></span>
                <span className="text-tertiary-fixed font-headline font-bold text-xs">ALL SYSTEMS GO</span>
              </div>
              <p className="text-on-surface-variant text-[10px]">Block 12,498,891 • Latency: 4ms</p>
            </div>
          </div>
          <div className="pt-6 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-3 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
            <p>© 2024 POPCLOUT PROTOCOL. NOT FINANCIAL ADVICE.</p>
            <div className="flex gap-4">
              <a href="#">Privacy</a>
              <a href="#">Terms</a>
              <a href="#">Cookies</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
