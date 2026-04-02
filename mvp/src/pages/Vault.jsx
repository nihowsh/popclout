import { useStore } from '../store/useStore';
import { Link } from 'react-router-dom';
import CoinIcon, { Coin } from '../components/CoinIcon';

const ICONS = ['diamond', 'bolt', 'swords', 'token', 'shield', 'star', 'rocket', 'favorite', 'flash_on', 'auto_awesome'];
const ICON_COLORS = [
  { bg: 'bg-secondary/20', text: 'text-secondary', accent: 'text-primary/5 group-hover:text-primary/10' },
  { bg: 'bg-tertiary-fixed/20', text: 'text-tertiary-fixed', accent: 'text-tertiary-fixed/5 group-hover:text-tertiary-fixed/10' },
  { bg: 'bg-error/20', text: 'text-error', accent: 'text-error/5 group-hover:text-error/10' },
  { bg: 'bg-primary/20', text: 'text-primary', accent: 'text-primary/5 group-hover:text-primary/10' },
];

export default function Vault() {
  const { creators, portfolio, balance, transactions } = useStore();

  const holdings = portfolio.map((p, idx) => {
    const creator = creators.find((c) => c.id === p.creatorId);
    const value = creator ? p.shares * creator.price : 0;
    const cost = p.shares * p.avgBuyPrice;
    const pnl = value - cost;
    const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
    return { ...p, creator, value, cost, pnl, pnlPct, idx };
  });

  const totalInvested = holdings.reduce((s, h) => s + h.cost, 0);
  const totalValue = holdings.reduce((s, h) => s + h.value, 0);
  const totalPnL = totalValue - totalInvested;
  const totalPnLPct = totalInvested > 0 ? (totalPnL / totalInvested) * 100 : 0;
  const netWorth = balance + totalValue;

  return (
    <div className="pt-32 pb-32 relative min-h-screen">
      {/* Background blobs */}
      <div className="fixed top-1/4 -right-20 w-96 h-96 bg-secondary/10 rounded-full blur-[120px] -z-10 pointer-events-none"></div>
      <div className="fixed bottom-1/4 -left-20 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[150px] -z-10 pointer-events-none"></div>

      <div className="px-6 md:px-12 max-w-[1400px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Main Column */}
          <section className="lg:col-span-8 space-y-8">
            {/* Net Worth Display */}
            <div className="relative overflow-hidden p-10 rounded-lg bg-surface-container-low shadow-[0_20px_50px_rgba(0,0,0,0.4)] flex flex-col md:flex-row justify-between items-end border-l-8 border-primary">
              <div className="z-10">
                <h4 className="text-on-surface-variant font-headline font-bold uppercase tracking-widest text-xs mb-2">Net Value Locked</h4>
                <div className="flex items-baseline gap-4 flex-wrap">
                  <h1 className="text-7xl font-headline font-black tracking-tighter text-on-surface flex items-center gap-2">
                    <CoinIcon size={52} />
                    {Math.floor(netWorth).toLocaleString()}<span className="text-primary">.{(netWorth % 1).toFixed(2).slice(2)}</span>
                  </h1>
                  {totalPnL !== 0 && (
                    <div className={`${totalPnL >= 0 ? 'bg-tertiary-fixed' : 'bg-error'} text-black px-4 py-1 rounded-full font-black text-lg ${totalPnL >= 0 ? 'neon-glow-lime' : ''} flex items-center gap-1`}>
                      <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>
                        {totalPnL >= 0 ? 'trending_up' : 'trending_down'}
                      </span>
                      {totalPnL >= 0 ? '+' : ''}{totalPnLPct.toFixed(1)}%
                    </div>
                  )}
                </div>
              </div>
              <div className="hidden md:block absolute -right-10 -top-10 opacity-10">
                <span className="material-symbols-outlined text-[15rem]">rocket_launch</span>
              </div>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 bg-surface-container-low rounded-md border-b-2 border-primary/40">
                <p className="text-[10px] font-bold uppercase text-on-surface-variant">Cash Balance</p>
                <p className="text-xl font-headline font-black"><Coin value={balance} size={18} decimals={0} /></p>
              </div>
              <div className="p-4 bg-surface-container-low rounded-md border-b-2 border-secondary/40">
                <p className="text-[10px] font-bold uppercase text-on-surface-variant">Invested</p>
                <p className="text-xl font-headline font-black"><Coin value={totalInvested} size={18} decimals={0} /></p>
              </div>
              <div className="p-4 bg-surface-container-low rounded-md border-b-2 border-tertiary-fixed/40">
                <p className="text-[10px] font-bold uppercase text-on-surface-variant">Current Worth</p>
                <p className="text-xl font-headline font-black"><Coin value={totalValue} size={18} decimals={0} /></p>
              </div>
              <div className="p-4 bg-surface-container-low rounded-md border-b-2 border-error/40">
                <p className="text-[10px] font-bold uppercase text-on-surface-variant">Total P&L</p>
                <p className={`text-xl font-headline font-black ${totalPnL >= 0 ? 'text-tertiary-fixed' : 'text-error'}`}>
                  {totalPnL >= 0 ? '+' : '-'}<Coin value={Math.abs(totalPnL)} size={18} decimals={0} />
                </p>
              </div>
            </div>

            {/* Holdings Cards */}
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h3 className="text-3xl font-headline font-black uppercase tracking-tighter">My Clout Holdings</h3>
                <Link to="/explore" className="text-primary font-bold text-sm flex items-center gap-2 hover:underline">
                  View All Assets <span className="material-symbols-outlined">arrow_forward</span>
                </Link>
              </div>

              {holdings.length === 0 ? (
                <div className="text-center py-16 bg-surface-container rounded-lg border border-outline-variant/20">
                  <span className="material-symbols-outlined text-5xl text-outline-variant mb-3 block">inventory_2</span>
                  <p className="text-on-surface-variant font-headline font-bold text-lg mb-4">No holdings yet</p>
                  <Link
                    to="/explore"
                    className="inline-block px-8 py-3 bg-gradient-to-r from-primary to-secondary text-black rounded-md font-headline font-black squish"
                  >
                    Start Investing →
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {holdings.map((h) => {
                    if (!h.creator) return null;
                    const isUp = h.pnl >= 0;
                    const iconStyle = ICON_COLORS[h.idx % ICON_COLORS.length];
                    const icon = ICONS[h.idx % ICONS.length];
                    return (
                      <Link
                        key={h.creatorId}
                        to={`/creator/${h.creatorId}`}
                        className="bg-surface-container p-6 rounded-lg hover:scale-[1.02] transition-all group relative overflow-hidden"
                      >
                        {/* Background icon */}
                        <div className={`absolute -right-4 -bottom-4 ${iconStyle.accent} transition-colors`}>
                          <span className="material-symbols-outlined text-8xl">{icon}</span>
                        </div>
                        <div className="flex justify-between items-start mb-6">
                          <div className={`w-12 h-12 ${iconStyle.bg} rounded-xl flex items-center justify-center ${iconStyle.text}`}>
                            <img src={h.creator.avatar} alt={h.creator.name} className="w-12 h-12 rounded-xl object-cover" />
                          </div>
                          <span className={`${isUp ? 'text-tertiary-fixed' : 'text-error'} font-black text-sm`}>
                            {isUp ? '+' : ''}{h.pnlPct.toFixed(1)}%
                          </span>
                        </div>
                        <h4 className="font-headline font-black text-xl mb-1 uppercase tracking-tight">{h.creator.name}</h4>
                        <p className="text-on-surface-variant text-xs mb-4">{h.shares.toFixed(2)} shares</p>
                        <p className="text-2xl font-headline font-black"><Coin value={h.value} size={22} decimals={0} /></p>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Sidebar */}
          <aside className="lg:col-span-4 space-y-8">
            {/* Hot Updates Feed */}
            <div className="bg-surface-container rounded-lg p-8">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-headline font-black uppercase tracking-tighter">Hot Updates</h3>
                {transactions.length > 0 && (
                  <span className="flex h-2 w-2 rounded-full bg-error animate-pulse"></span>
                )}
              </div>
              {transactions.length === 0 ? (
                <p className="text-on-surface-variant text-sm text-center py-6">No activity yet. Start trading!</p>
              ) : (
                <div className="space-y-6">
                  {transactions.slice(0, 4).map((tx) => {
                    const creator = creators.find((c) => c.id === tx.creatorId);
                    const isBuy = tx.type === 'BUY';
                    const iconColors = isBuy
                      ? { bg: 'bg-tertiary-fixed/20', text: 'text-tertiary-fixed' }
                      : { bg: 'bg-error/20', text: 'text-error' };

                    return (
                      <div key={tx.id} className="flex gap-4 items-start">
                        <div className={`${iconColors.bg} p-2 rounded-lg ${iconColors.text}`}>
                          <span className="material-symbols-outlined">
                            {isBuy ? 'arrow_upward' : 'arrow_downward'}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-bold leading-tight">
                            {isBuy ? 'Bought' : 'Sold'} <Coin value={tx.total} size={14} decimals={0} /> of {creator?.name || 'Unknown'}
                          </p>
                          <p className="text-[10px] text-on-surface-variant font-bold uppercase mt-1">
                            {formatTimeAgo(tx.timestamp)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {transactions.length > 4 && (
                <button className="w-full mt-8 py-3 bg-neutral-800 hover:bg-neutral-700 text-xs font-black uppercase tracking-widest transition-all rounded-md">
                  View Activity Log
                </button>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function formatTimeAgo(ts) {
  const diff = Date.now() - ts;
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} mins ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} hours ago`;
  return `${Math.floor(diff / 86400000)} days ago`;
}
