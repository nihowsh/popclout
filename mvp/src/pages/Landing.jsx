import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { computeBasePrice } from '../data/creators';
import CoinIcon, { Coin } from '../components/CoinIcon';

export default function Landing() {
  const [creators, setCreators] = useState([]);

  useEffect(() => {
    Promise.all([fetch('/api/creators'), fetch('/api/prices')])
      .then(async ([creatorsRes, pricesRes]) => {
        const dbCreators = creatorsRes.ok ? await creatorsRes.json() : [];
        const prices = pricesRes.ok ? await pricesRes.json() : {};
        const mapped = dbCreators.map(db => {
          const totalFollowers = parseInt(db.total_followers, 10) || 0;
          const bp = db.base_price ? parseFloat(db.base_price) : computeBasePrice(totalFollowers);
          return {
            id: db.id,
            name: db.name,
            handle: db.handle ? `@${db.handle.replace(/^@/, '')}` : `@${db.name}`,
            avatar: db.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(db.name)}&background=6c63ff&color=fff&size=128`,
            basePrice: prices[db.id] || bp,
            growthRate: db.growth_rate != null ? parseFloat(db.growth_rate) : 0.01,
            totalFollowers,
            category: db.category || 'Creator',
          };
        });
        setCreators(mapped);
      })
      .catch(() => {});
  }, []);

  const topCreators = creators.slice(0, 5);
  const trending = creators.slice(0, 3);
  const rising = [...creators].filter(c => c.growthRate > 0).sort((a, b) => b.growthRate - a.growthRate).slice(0, 2);
  const cooling = [...creators].filter(c => c.growthRate < 0).sort((a, b) => a.growthRate - b.growthRate).slice(0, 3);

  const formatFollowers = (n) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : `${(n / 1000).toFixed(0)}K`;
  const avgPrice = creators.length > 0 ? creators.reduce((s, c) => s + c.basePrice, 0) / creators.length : 0;

  return (
    <div className="relative min-h-screen bg-surface text-on-surface">
      {/* ═══ HEADER ═══ */}
      <header className="fixed top-0 w-full z-50 flex justify-between items-center px-6 md:px-10 h-16 bg-neutral-950/80 backdrop-blur-xl">
        <div className="flex items-center gap-8">
          <span className="text-xl md:text-2xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-pink-500 via-purple-500 to-lime-400 font-headline uppercase">POPCLOUT</span>
          <nav className="hidden md:flex gap-6 font-headline font-bold tracking-tight uppercase text-xs">
            <a href="#trending" className="text-primary hover:text-white transition-colors">Market</a>
            <a href="#rising" className="text-neutral-400 hover:text-white transition-colors">Explore</a>
            <a href="#cta" className="text-neutral-400 hover:text-white transition-colors">Vault</a>
            <a href="#footer" className="text-neutral-400 hover:text-white transition-colors">About</a>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/login" className="text-on-surface-variant text-sm font-bold hover:text-white transition-colors hidden sm:block">Sign In</Link>
          <Link to="/login?signup=1" className="px-5 py-2 bg-gradient-to-r from-primary to-secondary rounded-full text-black font-headline font-bold text-xs squish">Join Free</Link>
        </div>
      </header>

      {/* ═══ HERO ═══ */}
      <section className="min-h-screen flex items-center px-6 md:px-16 pt-20 pb-20 relative overflow-hidden">
        <div className="max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <h1 className="font-headline font-black text-6xl md:text-[6.5rem] leading-[0.85] tracking-tighter uppercase mb-8">
              TRADE<br />
              <span className="text-gradient italic">ATTENTION</span>
            </h1>
            <p className="text-on-surface-variant text-lg md:text-xl max-w-lg mb-10 leading-relaxed">
              The world's first decentralized marketplace for clout. Turn every viral moment into a liquid asset. Join 2.4M traders flipping the script on the attention economy.
            </p>
            <div className="flex flex-wrap gap-4 items-center">
              <Link to="/login?signup=1" className="px-8 py-4 bg-gradient-to-r from-primary to-secondary rounded-full text-black font-headline font-black text-base squish shadow-[0_0_20px_rgba(255,137,173,0.3)] hover:shadow-[0_0_30px_rgba(255,137,173,0.5)] transition-all flex items-center gap-2">
                JOIN THE FEED <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </Link>
              <div className="flex items-center gap-3 px-4">
                <div className="flex -space-x-2">
                  {topCreators.slice(0, 3).map((c) => (
                    <img key={c.id} src={c.avatar} alt={c.name} className="w-8 h-8 rounded-full border-2 border-surface object-cover bg-surface-container-high" />
                  ))}
                </div>
                <span className="text-tertiary-fixed font-headline font-bold text-sm">
                  <span className="material-symbols-outlined text-xs align-middle" style={{ fontVariationSettings: "'FILL' 1" }}>circle</span>
                  {' '}4.2k live now
                </span>
              </div>
            </div>
          </div>

          {/* Right: LIVE FEED + $CLOUT card */}
          <div className="relative hidden lg:block">
            <div className="bg-surface-container/80 backdrop-blur-xl rounded-2xl p-6 border border-outline-variant/15 shadow-2xl max-w-sm ml-auto">
              <div className="flex items-center gap-2 mb-5">
                <div className="w-8 h-8 rounded-full bg-tertiary-fixed flex items-center justify-center">
                  <span className="material-symbols-outlined text-black text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>bolt</span>
                </div>
                <span className="font-headline font-bold uppercase tracking-wide text-sm">LIVE FEED</span>
                <span className="ml-auto bg-error px-2 py-0.5 rounded text-[10px] font-black text-black uppercase">HOT</span>
              </div>
              <div className="space-y-3">
                {topCreators.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-1">
                    <div className="flex items-center gap-2">
                      <img src={c.avatar} alt={c.name} className="w-6 h-6 rounded-full object-cover" />
                      <span className="text-on-surface-variant text-sm font-medium">{c.handle}</span>
                    </div>
                    <span className={`font-headline font-bold text-sm ${c.growthRate >= 0 ? 'text-tertiary-fixed' : 'text-error'}`}>
                      {c.growthRate >= 0 ? '+' : ''}{(c.growthRate * 1000).toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="absolute -bottom-8 left-8 bg-surface-container-high/90 backdrop-blur-md rounded-2xl p-5 border border-primary/20 shadow-xl rotate-[-4deg]">
              <p className="text-tertiary-fixed font-headline font-black text-lg">$CLOUT</p>
              <p className="font-headline font-bold text-2xl text-primary"><Coin value={avgPrice} size={20} decimals={2} /></p>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ TRENDING NOW ═══ */}
      <section id="trending" className="py-20 px-6 md:px-16">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-headline font-black text-4xl md:text-5xl tracking-tighter uppercase">TRENDING NOW</h2>
            <div className="flex gap-2">
              <button className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant">
                <span className="material-symbols-outlined text-sm">chevron_left</span>
              </button>
              <button className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant">
                <span className="material-symbols-outlined text-sm">chevron_right</span>
              </button>
            </div>
          </div>
          <p className="text-on-surface-variant mb-10">The hottest creators moving the needle today.</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {trending.map((c, i) => {
              const ringColors = ['from-pink-500 to-purple-500', 'from-purple-500 to-blue-500', 'from-yellow-500 to-red-500'];
              return (
                <div key={c.id} className="bg-surface-container rounded-2xl p-8 group">
                  <div className="flex items-start justify-between mb-6">
                    <div className={`w-16 h-16 rounded-full bg-gradient-to-br ${ringColors[i]} p-[3px]`}>
                      <img src={c.avatar} alt={c.name} className="w-full h-full rounded-full object-cover bg-surface-container" />
                    </div>
                    <div className="text-right">
                      <p className="font-headline font-black text-2xl"><Coin value={c.basePrice} size={20} decimals={2} /></p>
                      <p className={`text-sm font-bold ${c.growthRate >= 0 ? 'text-tertiary-fixed' : 'text-error'}`}>
                        {c.growthRate >= 0 ? '+' : ''}{(c.growthRate * 100).toFixed(1)}%
                      </p>
                    </div>
                  </div>
                  <h4 className="font-headline font-bold text-lg mb-1">{c.handle}</h4>
                  <p className="text-on-surface-variant text-sm mb-6">{c.category} • {formatFollowers(c.totalFollowers)} Reach</p>
                  {/* Bar chart from sparkline */}
                  <div className="flex items-end gap-1 h-12">
                    {(c.sparkline || [c.basePrice, c.basePrice * 0.98, c.basePrice * 1.02, c.basePrice * 0.99, c.basePrice * 1.01, c.basePrice * 1.03, c.basePrice]).slice(-7).map((v, j, arr) => {
                      const max = Math.max(...arr);
                      return (
                        <div
                          key={j}
                          className="flex-1 rounded-sm"
                          style={{
                            height: `${Math.max(15, (v / max) * 100)}%`,
                            backgroundColor: j === arr.length - 1 ? (c.growthRate >= 0 ? '#c5fe00' : '#ff6e84') : 'rgba(153,144,255,0.3)',
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ═══ RISING HEAT + COOLING OFF ═══ */}
      <section id="rising" className="py-20 px-6 md:px-16 bg-surface-container-low">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16">
          {/* Rising Heat */}
          <div>
            <div className="flex items-center gap-3 mb-8">
              <span className="material-symbols-outlined text-tertiary-fixed text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>local_fire_department</span>
              <h3 className="font-headline font-black text-3xl italic uppercase">Rising Heat</h3>
            </div>
            <div className="space-y-4">
              {rising.map((c, i) => (
                <div key={c.id} className="flex items-center gap-4 p-4 bg-surface-container rounded-xl">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-tertiary-fixed to-lime-500 p-[2px]">
                    <img src={c.avatar} alt={c.name} className="w-full h-full rounded-full object-cover bg-surface" />
                  </div>
                  <div className="flex-1">
                    <p className="font-headline font-bold text-sm">{c.handle}</p>
                    <p className="text-tertiary-fixed text-[10px] font-bold uppercase">{i === 0 ? 'FASTEST GROWING' : 'BREAKING OUT'}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-headline font-black"><Coin value={c.basePrice} size={16} decimals={2} /></p>
                    <p className="text-tertiary-fixed text-xs font-bold">+{(c.growthRate * 100).toFixed(1)}% <span className="text-on-surface-variant text-[10px]">GROWTH</span></p>
                  </div>
                </div>
              ))}
            </div>

            {/* Flash Alert */}
            <div className="mt-8 rounded-2xl overflow-hidden relative bg-surface-container border border-outline-variant/10 h-56">
              <img src="https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=600&q=80" alt="" className="w-full h-full object-cover opacity-40 absolute inset-0" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent"></div>
              <div className="absolute inset-0 p-6 flex flex-col justify-end">
                <span className="bg-error text-black text-[10px] font-black px-2 py-0.5 rounded w-fit mb-3 uppercase">Flash Alert</span>
                <h4 className="font-headline font-black text-lg uppercase leading-tight mb-2">
                  Clout dominance increases as liquidity flows into creator index
                </h4>
                <span className="text-tertiary-fixed text-sm font-bold flex items-center gap-1">
                  READ INTELLIGENCE <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </span>
              </div>
            </div>
          </div>

          {/* Cooling Off */}
          <div>
            <div className="flex items-center gap-3 mb-8">
              <span className="material-symbols-outlined text-error text-2xl">ac_unit</span>
              <h3 className="font-headline font-black text-3xl italic uppercase text-error">Cooling Off</h3>
            </div>
            <div className="space-y-4">
              {cooling.length > 0 ? cooling.map((c) => (
                <div key={c.id} className="flex items-center gap-4 p-4 bg-surface-container rounded-xl">
                  <img src={c.avatar} alt={c.name} className="w-10 h-10 rounded-full grayscale object-cover" />
                  <div className="flex-1">
                    <p className="font-headline font-bold text-sm">{c.handle}</p>
                    <p className="text-on-surface-variant text-xs"><Coin value={c.basePrice} size={12} decimals={2} /></p>
                  </div>
                  <div className="text-right">
                    <p className="text-error font-headline font-black text-lg">{(c.growthRate * 100).toFixed(1)}%</p>
                    <p className="text-on-surface-variant text-[10px] font-bold uppercase">{c.growthRate < -0.006 ? 'OVERSOLD' : 'COOLING'}</p>
                  </div>
                </div>
              )) : (
                <div className="p-6 bg-surface-container rounded-xl text-center text-on-surface-variant">
                  All creators are rising right now
                </div>
              )}
            </div>

            {/* List Your Clout */}
            <div className="mt-8 bg-surface-container rounded-2xl p-8 text-center border border-outline-variant/10">
              <div className="w-14 h-14 rounded-full bg-surface-container-high border border-outline-variant/20 flex items-center justify-center mx-auto mb-4">
                <span className="material-symbols-outlined text-3xl text-on-surface-variant">add</span>
              </div>
              <h4 className="font-headline font-bold text-lg mb-2">LIST YOUR CLOUT</h4>
              <p className="text-on-surface-variant text-sm">Connect your socials and start trading your attention economy.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ THE FEED IS WAITING ═══ */}
      <section id="cta" className="py-32 px-6 md:px-16">
        <div className="max-w-4xl mx-auto text-center relative">
          <div className="absolute inset-0 bg-gradient-to-b from-secondary/10 via-primary/5 to-transparent rounded-[3rem] blur-3xl -z-10"></div>
          <h2 className="font-headline font-black text-5xl md:text-7xl tracking-tighter uppercase italic leading-none mb-12">
            THE FEED IS<br />
            <span className="text-gradient">WAITING</span>
          </h2>
          <div className="flex flex-wrap justify-center gap-6">
            <Link to="/login?signup=1" className="px-10 py-5 bg-gradient-to-r from-primary to-secondary rounded-full text-black font-headline font-black text-lg squish">
              ENTER THE VAULT
            </Link>
            <Link to="/login" className="px-10 py-5 bg-surface-container-high border border-outline-variant/20 rounded-full font-headline font-black text-lg hover:bg-surface-bright transition-colors squish">
              EXPLORE LIVE
            </Link>
          </div>
        </div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer id="footer" className="py-16 px-6 md:px-16 bg-black border-t border-white/5">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-12 mb-16">
            <div>
              <h2 className="font-headline font-black text-2xl italic text-pink-500 mb-4">POPCLOUT</h2>
              <p className="text-on-surface-variant text-sm leading-relaxed">The protocol for attention assets. Built on high-performance liquidity and social sentiment analysis. Tradeable 24/7/365.</p>
              <div className="flex gap-3 mt-4">
                <span className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant">
                  <span className="material-symbols-outlined text-sm">share</span>
                </span>
                <span className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant">
                  <span className="material-symbols-outlined text-sm">language</span>
                </span>
              </div>
            </div>
            <div>
              <h5 className="text-xs font-black uppercase tracking-widest text-primary mb-4">Market</h5>
              <div className="flex flex-col gap-2 text-sm">
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Trending</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">New Drops</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Indices</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Whale Watch</a>
              </div>
            </div>
            <div>
              <h5 className="text-xs font-black uppercase tracking-widest text-secondary mb-4">Ecosystem</h5>
              <div className="flex flex-col gap-2 text-sm">
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Protocol</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Governance</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Careers</a>
                <a className="text-on-surface-variant hover:text-white transition-colors" href="#">Press</a>
              </div>
            </div>
            <div>
              <h5 className="text-xs font-black uppercase tracking-widest text-tertiary-fixed mb-4">Protocol Status</h5>
              <div className="flex items-center gap-2 mb-3">
                <span className="w-2 h-2 rounded-full bg-tertiary-fixed animate-pulse"></span>
                <span className="text-tertiary-fixed font-headline font-bold text-sm">ALL SYSTEMS GO</span>
              </div>
              <p className="text-on-surface-variant text-xs">Block 12,498,891 • Latency: 4ms</p>
            </div>
          </div>
          <div className="pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-4 text-xs font-bold text-on-surface-variant uppercase tracking-widest">
            <p>© 2025 POPCLOUT PROTOCOL. NOT FINANCIAL ADVICE.</p>
            <div className="flex gap-6">
              <a href="#" className="hover:text-white transition-colors">Privacy</a>
              <a href="#" className="hover:text-white transition-colors">Terms</a>
              <a href="#" className="hover:text-white transition-colors">Cookies</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
