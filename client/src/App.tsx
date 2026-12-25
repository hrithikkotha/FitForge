import { BrowserRouter, Routes, Route, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth, getRoleHome } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import BottomNav from './components/BottomNav';
import ForceLogoutOverlay from './components/ForceLogoutOverlay';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import WorkoutsPage from './pages/WorkoutsPage';
import NutritionPage from './pages/NutritionPage';
import BodyMapPage from './pages/BodyMapPage';
import StatisticsPage from './pages/StatisticsPage';
import ProfilePage from './pages/ProfilePage';
import AIAssistantPage from './pages/AIAssistantPage';
import WeightTrackerPage from './pages/WeightTrackerPage';
import AdminRegisterPage from './pages/admin/AdminRegisterPage';
import SuperAdminLayout from './layouts/SuperAdminLayout';
import AdminLayout from './layouts/AdminLayout';
import SuperAdminOverviewPage from './pages/superadmin/OverviewPage';
import SuperAdminAdminsPage from './pages/superadmin/AdminsPage';
import SuperAdminDetailPage from './pages/superadmin/AdminDetailPage';
import FoodsPage from './pages/superadmin/FoodsPage';
import ExercisesPage from './pages/superadmin/ExercisesPage';
import AllUsersPage from './pages/superadmin/AllUsersPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import MembersPage from './pages/admin/MembersPage';
import SettingsPage from './pages/SettingsPage';
import ThemeToggle from './components/ThemeToggle';
import { LayoutDashboard, Dumbbell, Utensils, Bot, Activity } from 'lucide-react';
import './index.css';

import { lazy, Suspense, useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { NATIVE_BACK_EVENT, registerBackButton } from './platform/native';
import UpdateBanner from './components/UpdateBanner';

// Demo banner + guided tour; only downloaded when a guest session is active.
const GuestExperience = lazy(() => import('./tour/GuestExperience'));

// Android hardware back → router history (no-op in browsers).
const NativeBackButton = () => {
    const navigate = useNavigate();
    useEffect(() => registerBackButton(() => navigate(-1)), [navigate]);
    return null;
};

// ── Regular user layout ────────────────────────────────────────────────────
const ProtectedLayout = () => {
    const { user, loading, isGuest, guestResetNonce } = useAuth();
    // ✅ P2-6: Set initial state directly instead of useEffect (prevents unnecessary re-render)
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const navigate = useNavigate();

    // Android back closes the drawer before navigating.
    useEffect(() => {
        if (!sidebarOpen) return;
        const onBack = (e: Event) => { e.preventDefault(); setSidebarOpen(false); };
        window.addEventListener(NATIVE_BACK_EVENT, onBack);
        return () => window.removeEventListener(NATIVE_BACK_EVENT, onBack);
    }, [sidebarOpen]);

    if (loading) {
        return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
            <div style={{ fontSize: '1.2rem', color: 'var(--text-secondary)' }}>Loading...</div>
        </div>;
    }

    if (!user) return <Navigate to="/" replace />;
    if (user.role !== 'user') return <Navigate to={getRoleHome(user.role)} replace />;

    return (
        <div className="app-layout">
            <div className="mobile-header">
                <button className="mobile-menu-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
                    {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
                </button>
                <div
                    style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}
                    onClick={() => { navigate('/dashboard'); setSidebarOpen(false); }}
                    title="Go to Dashboard"
                >
                    <img src="/logo.jpg" alt="FitForge" style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover' }} />
                    <h1>FitForge</h1>
                </div>
                <div className="mobile-header-actions">
                    <ThemeToggle />
                </div>
            </div>
            <div className="desktop-theme-toggle">
                <ThemeToggle />
            </div>
            <div className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`} onClick={() => setSidebarOpen(false)} />
            <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
            <main className="app-main">
                <UpdateBanner />
                {isGuest && (
                    <Suspense fallback={null}>
                        <GuestExperience />
                    </Suspense>
                )}
                {/* Re-keyed on demo reset so every page refetches the fresh demo data */}
                <Outlet key={guestResetNonce} />
            </main>
            <BottomNav items={[
                { to: '/dashboard', label: 'Home', Icon: LayoutDashboard },
                { to: '/workouts', label: 'Workouts', Icon: Dumbbell },
                { to: '/body-map', label: 'Body Map', Icon: Activity },
                { to: '/nutrition', label: 'Nutrition', Icon: Utensils },
                { to: '/ai-assistant', label: 'AI', Icon: Bot },
            ]} />
        </div>
    );
};

// ── Auth guard (login page) ────────────────────────────────────────────────
const AuthGuard = () => {
    const { user, loading } = useAuth();
    if (loading) return null;
    if (user) return <Navigate to={getRoleHome(user.role)} replace />;
    return <AuthPage />;
};

// ── Super Admin route guard ────────────────────────────────────────────────
const SuperAdminGuard = () => {
    const { user, loading } = useAuth();
    if (loading) return null;
    if (!user) return <Navigate to="/" replace />;
    if (user.role !== 'super_admin') return <Navigate to={getRoleHome(user.role)} replace />;
    return <SuperAdminLayout />;
};

// ── Admin route guard ──────────────────────────────────────────────────────
const AdminGuard = () => {
    const { user, loading } = useAuth();
    if (loading) return null;
    if (!user) return <Navigate to="/" replace />;
    if (user.role !== 'admin') return <Navigate to={getRoleHome(user.role)} replace />;
    return <AdminLayout />;
};

// ── App ────────────────────────────────────────────────────────────────────
function App() {
    return (
        <BrowserRouter>
            <NativeBackButton />
            <AuthProvider>
                {/* Global force-logout overlay — renders on top of everything */}
                <ForceLogoutOverlay />

                <Routes>
                    {/* Public */}
                    <Route path="/" element={<AuthGuard />} />
                    <Route path="/admin/register" element={<AdminRegisterPage />} />

                    {/* Regular users */}
                    <Route element={<ProtectedLayout />}>
                        <Route path="/dashboard" element={<DashboardPage />} />
                        <Route path="/workouts" element={<WorkoutsPage />} />
                        <Route path="/nutrition" element={<NutritionPage />} />
                        <Route path="/weight-tracker" element={<WeightTrackerPage />} />
                        <Route path="/body-map" element={<BodyMapPage />} />
                        <Route path="/stats" element={<StatisticsPage />} />
                        <Route path="/ai-assistant" element={<AIAssistantPage />} />
                        <Route path="/profile" element={<ProfilePage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                    </Route>

                    {/* Super Admin */}
                    <Route element={<SuperAdminGuard />}>
                        <Route path="/super-admin/dashboard" element={<SuperAdminOverviewPage />} />
                        <Route path="/super-admin/admins" element={<SuperAdminAdminsPage />} />
                        <Route path="/super-admin/admins/:id" element={<SuperAdminDetailPage />} />
                        <Route path="/super-admin/foods" element={<FoodsPage />} />
                        <Route path="/super-admin/exercises" element={<ExercisesPage />} />
                        <Route path="/super-admin/users" element={<AllUsersPage />} />
                        <Route path="/super-admin/settings" element={<SettingsPage />} />
                    </Route>

                    {/* Admin */}
                    <Route element={<AdminGuard />}>
                        <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                        <Route path="/admin/members" element={<MembersPage />} />
                        <Route path="/admin/settings" element={<SettingsPage />} />
                    </Route>

                    {/* Catch-all */}
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </AuthProvider>
        </BrowserRouter>
    );
}

export default App;
