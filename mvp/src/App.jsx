import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth.jsx';
import { StoreProvider } from './store/useStore';
import { Component } from 'react';
import Header from './components/Header';
import NavBar from './components/NavBar';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Home from './pages/Home';
import Explore from './pages/Explore';
import CreatorProfile from './pages/CreatorProfile';
import Vault from './pages/Vault';
import Notifications from './pages/Notifications';
import AdminPanel from './pages/AdminPanel';
import LogsPage from './pages/Logs';
import SubmitCreator from './pages/SubmitCreator';
import AuthCallback from './pages/AuthCallback';

// Error boundary to prevent white/blank screens
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#0e0e0e] flex flex-col items-center justify-center text-white p-8">
          <h1 className="text-4xl font-black italic mb-4" style={{ fontFamily: 'Epilogue, sans-serif' }}>POPCLOUT</h1>
          <p className="text-red-400 mb-4 text-center max-w-md">Something went wrong. Try refreshing the page.</p>
          <p className="text-neutral-500 text-sm mb-6 text-center max-w-md font-mono">{this.state.error?.message}</p>
          <button
            onClick={() => { this.setState({ hasError: false, error: null }); window.location.reload(); }}
            className="px-6 py-3 bg-pink-500 text-black font-bold rounded-full"
          >
            Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Layout for protected app pages (shared Header + NavBar + StoreProvider)
function AppLayout() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="fixed inset-0 bg-surface flex items-center justify-center">
        <h1 className="font-headline font-black text-4xl italic text-primary">POPCLOUT</h1>
      </div>
    );
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return (
    <StoreProvider>
      <Header />
      <Outlet />
      <NavBar />
    </StoreProvider>
  );
}

// Redirect logged-in users away from public pages
function PublicOnly({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="fixed inset-0 bg-surface flex items-center justify-center">
        <h1 className="font-headline font-black text-4xl italic text-primary">POPCLOUT</h1>
      </div>
    );
  }
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/" element={<PublicOnly><Landing /></PublicOnly>} />
      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/auth/callback" element={<AuthCallback />} />

      {/* Protected — all share the AppLayout */}
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<Home />} />
        <Route path="/explore" element={<Explore />} />
        <Route path="/creator/:id" element={<CreatorProfile />} />
        <Route path="/vault" element={<Vault />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/admin" element={<AdminPanel />} />
        <Route path="/logs" element={<LogsPage />} />
        <Route path="/submit-creator" element={<SubmitCreator />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen bg-surface">
            <AppRoutes />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
