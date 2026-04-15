import { useState, useMemo } from 'react';
import { useStore } from '../store/useStore';
import CreatorCard from '../components/CreatorCard';
import { CATEGORIES } from '../data/creators';
import { Link } from 'react-router-dom';
import CoinIcon, { Coin } from '../components/CoinIcon';

export default function Explore() {
  const { creators, ASSET_TYPES } = useStore();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All Stars');
  const [assetFilter, setAssetFilter] = useState('all');
  const [sort, setSort] = useState('trending');

  const filtered = useMemo(() => {
    let list = [...creators];

    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) => (c.name || '').toLowerCase().includes(q) || (c.handle || '').toLowerCase().includes(q) || (c.category || '').toLowerCase().includes(q)
      );
    }

    if (assetFilter !== 'all') {
      list = list.filter((c) => c.assetType === assetFilter);
    }

    if (category === 'Trending') {
      list = list.filter((c) => c.change24h > 5);
    } else if (category !== 'All Stars') {
      list = list.filter((c) => c.category === category);
    }

    switch (sort) {
      case 'trending': list.sort((a, b) => b.change24h - a.change24h); break;
      case 'price-high': list.sort((a, b) => b.price - a.price); break;
      case 'price-low': list.sort((a, b) => a.price - b.price); break;
    }

    return list;
  }, [creators, search, category, assetFilter, sort]);

  const hotGainers = [...creators].sort((a, b) => b.change24h - a.change24h).slice(0, 3);
  const featured = filtered[0];

  const filterChips = ['All Stars', 'Trending', 'Entertainment', 'Comedy', 'Gaming', 'Music', 'Comedy/Roast', 'Bollywood', 'Hollywood', 'Cricket', 'Football'];
  const assetTypes = [
    { key: 'all', label: 'All', icon: 'grid_view' },
    { key: 'creator', label: 'Creators', icon: 'videocam' },
    { key: 'actor', label: 'Actors', icon: 'movie' },
    { key: 'athlete', label: 'Athletes', icon: 'sports_cricket' },
  ];

  return (
    <div className="pt-32 pb-40 px-6 max-w-7xl mx-auto relative">
      {/* Decorative Blobs — from prototype */}
      <div className="absolute -top-20 -left-20 w-64 h-64 bg-secondary/10 blur-[100px] rounded-full -z-10"></div>
      <div className="absolute top-0 -right-20 w-80 h-80 bg-primary/10 blur-[120px] rounded-full -z-10"></div>

      {/* Hero Search — exact from popclout_explore_page */}
      <section className="mb-20 text-center relative">
        <h2 className="font-headline font-black text-6xl md:text-8xl mb-8 tracking-tighter leading-none">
          FIND YOUR <span className="text-primary italic">ALPHA</span>
        </h2>
        <div className="max-w-3xl mx-auto relative group">
          <div className="absolute -inset-1 bg-gradient-to-r from-primary via-secondary to-tertiary-fixed rounded-full blur opacity-30 group-focus-within:opacity-60 transition duration-1000 group-focus-within:duration-200"></div>
          <div className="relative bg-surface-container rounded-full h-20 flex items-center px-8 border border-outline-variant/20 shadow-2xl">
            <span className="material-symbols-outlined text-on-surface-variant mr-4 text-3xl">search</span>
            <input
              className="bg-transparent border-none focus:ring-0 focus:outline-none w-full text-xl font-medium placeholder:text-on-surface-variant/50"
              placeholder="Search creators, labels, or vibes..."
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button className="bg-gradient-to-r from-primary to-secondary text-black font-headline font-black px-6 py-3 rounded-full hover:scale-105 transition-transform squish">GO</button>
          </div>
        </div>

        {/* Asset Type Tabs */}
        <div className="flex justify-center gap-2 mt-10 mb-4">
          {assetTypes.map((t) => (
            <button
              key={t.key}
              onClick={() => setAssetFilter(t.key)}
              className={`px-5 py-2.5 rounded-full font-headline font-black text-sm uppercase tracking-wider flex items-center gap-2 squish ${
                assetFilter === t.key
                  ? 'bg-gradient-to-r from-primary to-secondary text-black'
                  : 'bg-surface-container-high border border-outline-variant/30 text-on-surface hover:border-secondary transition-colors'
              }`}
            >
              <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>

        {/* Filter Chips — exact from prototype */}
        <div className="flex flex-wrap justify-center gap-3">
          {filterChips.map((chip) => (
            <button
              key={chip}
              onClick={() => setCategory(chip)}
              className={`px-6 py-2 rounded-full font-headline font-extrabold text-sm uppercase tracking-wider squish ${
                category === chip
                  ? 'bg-primary text-black'
                  : 'bg-surface-container-high border border-outline-variant/30 text-on-surface hover:border-secondary transition-colors'
              }`}
            >
              {chip}
            </button>
          ))}
        </div>
      </section>

      {/* Creator Grid (Bento/Asymmetric) — from prototype */}
      {!search && category === 'All Stars' && featured && (
        <section className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-16">
          {/* Large Card — exact from prototype */}
          <Link
            to={`/creator/${featured.id}`}
            className="md:col-span-2 md:row-span-2 bg-surface-container-low rounded-lg overflow-hidden relative group border border-outline-variant/10 shadow-2xl min-h-[350px] md:min-h-[500px]"
          >
            <div className="absolute top-4 right-4 z-10 bg-tertiary-fixed text-black px-4 py-1 rounded-full font-headline font-black text-xs uppercase tracking-tighter">HOT NOW</div>
            <img
              className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-700 scale-105 group-hover:scale-100 absolute inset-0"
              src={featured.banner || featured.avatar}
              alt={featured.name}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent"></div>
            <div className="absolute bottom-0 left-0 p-8 w-full">
              <h3 className="font-headline font-black text-5xl text-white mb-2 leading-none uppercase">{featured.name.split(' ').join('<br/>')}</h3>
              <div className="flex items-center justify-between">
                <div className="flex flex-col">
                  <span className="text-on-surface-variant text-xs font-bold uppercase tracking-widest">Floor Price</span>
                  <span className="text-3xl font-headline font-black text-primary"><Coin value={featured.price} size={28} decimals={0} /></span>
                </div>
                <div className="text-right">
                  <span className="text-tertiary-fixed font-headline font-black text-2xl">+{featured.change24h.toFixed(1)}%</span>
                </div>
              </div>
            </div>
          </Link>

          {/* Standard Cards — from prototype */}
          {filtered.slice(1, 3).map((c, i) => (
            <Link
              key={c.id}
              to={`/creator/${c.id}`}
              className="bg-surface-container rounded-lg p-6 border border-outline-variant/10 hover:shadow-[0_0_30px_rgba(255,137,173,0.15)] transition-all group squish"
            >
              <div className={`w-16 h-16 rounded-full overflow-hidden mb-6 border-2 ${i === 0 ? 'border-secondary' : 'border-primary'} p-1`}>
                <img className="w-full h-full rounded-full object-cover" src={c.avatar} alt={c.name} />
              </div>
              <h4 className="font-headline font-black text-2xl text-white mb-1 uppercase">{c.name}</h4>
              <p className="text-on-surface-variant font-bold text-xs uppercase mb-6 tracking-widest">{c.category}</p>
              <div className="flex justify-between items-end">
                <div>
                  <span className="block text-[10px] text-on-surface-variant font-black uppercase">Price</span>
                  <span className="text-xl font-headline font-black"><Coin value={c.price} size={18} decimals={0} /> <span className={i === 0 ? 'text-secondary' : 'text-primary'}>CLT</span></span>
                </div>
                <span className={`${c.change24h >= 0 ? 'text-tertiary-fixed' : 'text-error'} font-headline font-black`}>
                  {c.change24h >= 0 ? '+' : ''}{c.change24h.toFixed(1)}%
                </span>
              </div>
            </Link>
          ))}

          {/* Wide Community Pick Card — from prototype */}
          {filtered[3] && (
            <Link
              to={`/creator/${filtered[3].id}`}
              className="md:col-span-2 bg-gradient-to-br from-secondary/20 to-surface-container-high rounded-lg p-8 border border-secondary/20 relative overflow-hidden group hover:shadow-2xl transition-all"
            >
              <div className="flex justify-between relative z-10">
                <div>
                  <h4 className="font-headline font-black text-3xl mb-2 text-white uppercase italic">Community Pick</h4>
                  <p className="text-on-surface-variant max-w-xs mb-8">Voted as the most promising launch of the week by the Clout DAO.</p>
                  <div className="flex items-center gap-4">
                    <img className="w-12 h-12 rounded-full border-2 border-white object-cover" src={filtered[3].avatar} alt={filtered[3].name} />
                    <div>
                      <span className="block font-headline font-black text-xl">{filtered[3].name}</span>
                      <span className="text-tertiary-fixed text-xs font-bold uppercase">{(filtered[3].totalFollowers || 0) >= 1_000_000 ? `${((filtered[3].totalFollowers || 0) / 1_000_000).toFixed(1)}M` : `${((filtered[3].totalFollowers || 0) / 1000).toFixed(0)}K`} Members</span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="bg-black/50 backdrop-blur-md p-4 rounded-xl border border-white/10">
                    <span className="block text-[10px] text-on-surface-variant font-black uppercase mb-1">Current Volume</span>
                    <span className="text-3xl font-headline font-black text-primary"><Coin value={filtered[3].price * 100} size={28} decimals={0} /></span>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-secondary blur-3xl rounded-full opacity-20 group-hover:opacity-40 transition-opacity"></div>
            </Link>
          )}
        </section>
      )}

      {/* Results List */}
      <section className="space-y-3 mb-16">
        {filtered.length === 0 ? (
          <div className="text-center py-16 text-on-surface-variant">
            <span className="material-symbols-outlined text-4xl mb-2 block">search_off</span>
            <p className="font-headline font-bold">No creators found</p>
          </div>
        ) : (
          (search || category !== 'All Stars' ? filtered : filtered.slice(4)).map((c) => (
            <CreatorCard key={c.id} creator={c} />
          ))
        )}
      </section>

      {/* HOT GAINERS — from desktop explore prototype */}
      {!search && (
        <section className="mt-8">
          <div className="flex items-end justify-between mb-12">
            <div>
              <h2 className="font-headline font-black text-4xl md:text-6xl tracking-tighter uppercase italic mb-2">HOT GAINERS</h2>
              <p className="text-on-surface-variant text-lg md:text-xl">The fastest growing creators in the last 24 hours.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
            {hotGainers.map((c, i) => (
              <CreatorCard key={c.id} creator={c} size="gainer" rank={i} />
            ))}
          </div>
        </section>
      )}

      {/* Submit Creator CTA */}
      <section className="mt-16 text-center">
        <div className="bg-surface-container rounded-2xl p-8 border border-outline-variant/10 max-w-xl mx-auto">
          <span className="material-symbols-outlined text-4xl text-tertiary-fixed mb-3 block" style={{ fontVariationSettings: "'FILL' 1" }}>person_add</span>
          <h3 className="font-headline font-black text-xl mb-2">Missing someone?</h3>
          <p className="text-on-surface-variant text-sm mb-4">Submit a creator, artist, or athlete to be listed on Popclout.</p>
          <Link to="/submit-creator" className="inline-block px-6 py-3 bg-gradient-to-r from-primary to-secondary text-black rounded-full font-headline font-bold text-sm squish">
            Submit a Creator
          </Link>
        </div>
      </section>
    </div>
  );
}
