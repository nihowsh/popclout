import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/useStore';

export default function Notifications() {
  const navigate = useNavigate();
  const { notifications, markNotificationsRead, clearNotifications } = useStore();

  useEffect(() => {
    markNotificationsRead();
  }, [markNotificationsRead]);

  const formatTime = (ts) => {
    const diff = Date.now() - ts;
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / 86400000)}d ago`;
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <div className="pt-20 pb-32 relative min-h-screen">
      {/* Decorative Blobs — from prototype */}
      <div className="fixed -bottom-20 -left-20 w-96 h-96 bg-primary/10 rounded-full blur-[100px] -z-10 pointer-events-none"></div>
      <div className="fixed top-40 -right-20 w-80 h-80 bg-secondary/10 rounded-full blur-[80px] -z-10 pointer-events-none"></div>

      {/* Main Canvas (Blurred background) — from prototype */}
      <section className="max-w-4xl mx-auto space-y-12 opacity-30 pointer-events-none grayscale px-6">
        <div className="space-y-4 pt-12">
          <h2 className="font-headline font-black text-6xl tracking-tighter leading-none">THE FEED IS <br/>HEATING UP.</h2>
          <p className="text-on-surface-variant text-xl max-w-md">Your portfolio is performing 24% better than the global average today.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="h-64 bg-surface-container rounded-lg"></div>
          <div className="h-64 bg-surface-container-high rounded-lg"></div>
        </div>
      </section>

      {/* Floating Notification Panel Overlay — exact from popclout_notifications */}
      <div className="fixed inset-0 z-50 pointer-events-none" style={{ top: '5rem' }}>
        <div className="absolute right-0 top-0 h-full w-full max-w-md pointer-events-auto flex flex-col p-6">
          {/* Overlay Shadow */}
          <div className="absolute inset-0 bg-gradient-to-l from-black/80 to-transparent -z-10"></div>

          {/* The Panel — from prototype */}
          <div className="bg-surface-container-low/90 backdrop-blur-3xl rounded-lg h-full border border-outline-variant/15 flex flex-col shadow-[0_0_60px_rgba(153,144,255,0.15)] overflow-hidden">
            {/* Panel Header */}
            <div className="p-8 pb-4 flex items-center justify-between">
              <h3 className="font-headline font-black text-3xl tracking-tighter text-primary">ALERTS</h3>
              <div className="flex items-center gap-3">
                {unreadCount > 0 && (
                  <span className="bg-tertiary-fixed text-black text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                    {unreadCount} NEW
                  </span>
                )}
                <button
                  onClick={() => navigate(-1)}
                  className="w-9 h-9 rounded-full bg-surface-container-highest flex items-center justify-center hover:bg-primary/20 transition-colors"
                  title="Close notifications"
                >
                  <span className="material-symbols-outlined text-on-surface text-xl">close</span>
                </button>
              </div>
            </div>

            {/* Notification Items */}
            <div className="flex-1 overflow-y-auto px-4 space-y-4 py-4">
              {notifications.length === 0 ? (
                <div className="text-center py-16">
                  <span className="material-symbols-outlined text-5xl text-outline-variant mb-3 block">notifications_off</span>
                  <p className="text-on-surface-variant font-headline font-bold">No notifications yet</p>
                  <p className="text-on-surface-variant/50 text-xs mt-1">Start trading to see activity here</p>
                </div>
              ) : (
                notifications.map((n, i) => {
                  const isTradeAlert = n.type === 'trade';
                  const borderColor = isTradeAlert ? 'border-tertiary-fixed' : 'border-primary';
                  const iconBg = isTradeAlert ? 'bg-secondary-container' : 'bg-primary/20';
                  const iconColor = isTradeAlert ? 'text-tertiary-fixed' : 'text-primary';
                  const icon = isTradeAlert ? 'swap_vert' : 'trending_up';

                  return (
                    <div
                      key={n.id || i}
                      className={`group relative bg-surface-container rounded-md p-5 border-l-4 ${borderColor} shadow-xl hover:scale-[1.02] transition-all cursor-pointer ${
                        !n.read ? 'ring-1 ring-primary/20' : ''
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <div className={`w-12 h-12 rounded-md flex-shrink-0 ${iconBg} flex items-center justify-center`}>
                          <span className={`material-symbols-outlined ${iconColor} text-2xl`}>{icon}</span>
                        </div>
                        <div className="flex-1">
                          <div className="flex justify-between items-start">
                            <p className="font-headline font-bold text-lg leading-tight uppercase tracking-tight">
                              {isTradeAlert ? 'TRADE EXECUTED' : 'MARKET ALERT'}
                            </p>
                            <span className="text-[10px] font-bold text-on-surface-variant uppercase">
                              {formatTime(n.timestamp)}
                            </span>
                          </div>
                          <p className="text-sm text-on-surface-variant mt-1">{n.message}</p>
                          {!isTradeAlert && n.creatorId && (
                            <div className="mt-3 flex gap-2">
                              <button onClick={() => navigate(`/creator/${n.creatorId}`)} className="bg-primary hover:bg-primary-dim text-black font-black text-[10px] px-3 py-1.5 rounded-full uppercase transition-colors">BUY DIP</button>
                              <button onClick={() => navigate(`/creator/${n.creatorId}`)} className="bg-surface-container-highest text-on-surface font-black text-[10px] px-3 py-1.5 rounded-full uppercase border border-outline-variant/15 transition-colors">VIEW CHART</button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {/* End marker — from prototype */}
              {notifications.length > 0 && (
                <div className="p-8 text-center opacity-20">
                  <span className="material-symbols-outlined text-4xl">bubble_chart</span>
                  <p className="font-headline font-black text-xs uppercase tracking-widest mt-2">End of transmission</p>
                </div>
              )}
            </div>

            {/* Footer Action — from prototype */}
            {notifications.length > 0 && (
              <div className="p-6 bg-surface-container-highest/50 backdrop-blur-lg border-t border-outline-variant/10">
                <button
                  onClick={clearNotifications}
                  className="w-full py-4 bg-gradient-to-tr from-pink-500 to-purple-500 rounded-md font-headline font-black text-black uppercase tracking-widest hover:scale-[0.98] transition-transform"
                >
                  CLEAR ALL NOTIFICATIONS
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
