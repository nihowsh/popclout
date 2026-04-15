import { useState } from 'react';
import { useStore } from '../store/useStore';
import { useAuth } from '../hooks/useAuth.jsx';
import { Link } from 'react-router-dom';
import CoinIcon from './CoinIcon';

export default function Header() {
  const { balance, notifications } = useStore();
  const { user, logout, isAdmin, isOwner, role } = useAuth();
  const [showMenu, setShowMenu] = useState(false);
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <header className="fixed top-0 w-full z-50 flex justify-between items-center px-6 md:px-10 h-20 bg-neutral-950/80 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
      <div className="flex items-center gap-8">
        <Link to="/dashboard" className="text-2xl md:text-3xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-pink-500 via-purple-500 to-lime-400 drop-shadow-[0_0_15px_rgba(255,46,136,0.5)] font-headline uppercase">
          POPCLOUT
        </Link>
        <nav className="hidden md:flex gap-6 font-headline font-bold tracking-tight uppercase text-sm">
          <Link to="/dashboard" className="text-primary hover:text-white transition-colors">Market</Link>
          <Link to="/explore" className="text-neutral-400 hover:text-white transition-colors">Explore</Link>
          <Link to="/vault" className="text-neutral-400 hover:text-white transition-colors">Vault</Link>
          {isAdmin && (
            <>
              <Link to="/admin" className="text-amber-400 hover:text-amber-300 transition-colors">Admin</Link>
              <Link to="/logs" className="text-amber-400 hover:text-amber-300 transition-colors">Logs</Link>
            </>
          )}
        </nav>
      </div>
      <div className="flex items-center gap-4">
        {/* Submit Creator CTA */}
        {user && (
          <Link
            to="/submit-creator"
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/30 text-primary font-headline font-bold text-xs uppercase tracking-tight hover:bg-primary/20 transition-colors"
          >
            <span className="material-symbols-outlined text-sm" style={{ fontSize: '14px' }}>add_circle</span>
            Submit Creator
          </Link>
        )}
        {/* Notifications bell */}
        <Link to="/notifications" className="relative text-pink-400 hover:scale-105 transition-transform">
          <span className="material-symbols-outlined">notifications</span>
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-tertiary-fixed text-black text-[9px] font-black rounded-full flex items-center justify-center">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Link>
        {/* Balance with coin */}
        <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-highest border border-outline-variant/20 font-headline font-bold text-sm">
          <CoinIcon size={18} />
          <span>{balance.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</span>
        </div>
        {/* User avatar with dropdown */}
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="w-10 h-10 rounded-full border-2 border-primary bg-surface-container-high flex items-center justify-center font-headline font-bold text-sm hover:scale-105 transition-transform overflow-hidden"
          >
            {user?.username?.[0]?.toUpperCase() || 'U'}
          </button>
          {showMenu && (
            <div className="absolute right-0 top-14 bg-surface-container-high border border-outline-variant/20 rounded-lg shadow-2xl py-2 w-48 z-50">
              <div className="px-4 py-2 border-b border-outline-variant/10">
                <p className="font-headline font-bold text-sm">{user?.username}</p>
                <p className="text-on-surface-variant text-xs">{user?.email}</p>
                {role !== 'user' && (
                  <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    isOwner ? 'bg-amber-500/20 text-amber-400' : 'bg-primary/20 text-primary'
                  }`}>{role}</span>
                )}
              </div>
              {isAdmin && (
                <>
                  <Link to="/admin" onClick={() => setShowMenu(false)} className="w-full text-left px-4 py-2 text-sm text-amber-400 hover:bg-surface-variant transition-colors flex items-center gap-2 md:hidden">
                    <span className="material-symbols-outlined text-sm">admin_panel_settings</span>
                    Admin Panel
                  </Link>
                  <Link to="/logs" onClick={() => setShowMenu(false)} className="w-full text-left px-4 py-2 text-sm text-amber-400 hover:bg-surface-variant transition-colors flex items-center gap-2 md:hidden">
                    <span className="material-symbols-outlined text-sm">receipt_long</span>
                    Logs
                  </Link>
                </>
              )}
              <button
                onClick={() => { logout(); setShowMenu(false); }}
                className="w-full text-left px-4 py-2 text-sm text-error hover:bg-surface-variant transition-colors flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-sm">logout</span>
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
