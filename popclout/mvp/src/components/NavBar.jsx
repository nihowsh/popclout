import { NavLink } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { useAuth } from '../hooks/useAuth';

export default function NavBar() {
  const { notifications } = useStore();
  const { isAdmin } = useAuth();
  const unread = notifications.filter((n) => !n.read).length;

  const links = [
    { to: '/', icon: 'home', label: 'Home' },
    { to: '/explore', icon: 'explore', label: 'Explore' },
    { to: '/vault', icon: 'account_balance_wallet', label: 'Vault' },
    { to: '/notifications', icon: 'notifications', label: 'Alerts' },
    ...(isAdmin ? [{ to: '/admin', icon: 'admin_panel_settings', label: 'Admin' }] : []),
  ];

  return (
    <nav className="fixed bottom-0 left-0 w-full z-50 flex justify-around items-center pb-4 md:hidden bg-neutral-900/80 backdrop-blur-lg rounded-full mx-6 mb-8 h-20 shadow-[0_0_40px_rgba(153,144,255,0.2)]" style={{ width: 'calc(100% - 3rem)', left: '1.5rem' }}>
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          className="flex items-center justify-center w-14 h-14 transition-colors active:scale-90 duration-150 relative"
        >
          {({ isActive }) => (
            <>
              <div
                className={`flex items-center justify-center w-14 h-14 rounded-full transition-all duration-200 ${
                  isActive
                    ? 'bg-gradient-to-tr from-pink-500 to-purple-500 shadow-[0_0_15px_#ff5192] text-black'
                    : 'text-gray-400 hover:text-lime-400'
                }`}
              >
                <span
                  className="material-symbols-outlined text-2xl"
                  style={{ fontVariationSettings: `'FILL' ${isActive ? 1 : 0}` }}
                >
                  {link.icon}
                </span>
              </div>
              {link.icon === 'notifications' && unread > 0 && (
                <span className="absolute -top-0.5 right-0 w-5 h-5 bg-tertiary-fixed text-black text-[10px] font-black rounded-full flex items-center justify-center">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
