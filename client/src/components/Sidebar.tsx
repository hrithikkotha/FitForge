import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
    LayoutDashboard, Dumbbell, Utensils, Activity,
    BarChart3, User, LogOut, Settings, Bot, Scale,
    Download, RefreshCw
} from 'lucide-react';
import { isNative } from '../platform/native';
import { useVersionCheck } from '../hooks/useVersionCheck';
import { APP_VERSION } from '../config/version';

interface SidebarProps {
    isOpen?: boolean;
    onClose?: () => void;
}

const Sidebar = ({ isOpen, onClose }: SidebarProps) => {
    const { user, logout, isGuest } = useAuth();
    const navigate = useNavigate();
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const {
        updateAvailable,
        latestVersion,
        currentVersion,
        loading: versionLoading,
        checkForUpdates
    } = useVersionCheck();
    const [checking, setChecking] = useState(false);

    const confirmLogout = () => {
        setShowLogoutModal(false);
        if (onClose) onClose();
        logout();
        navigate('/');
    };

    const handleCheckForUpdates = async () => {
        setChecking(true);
        await checkForUpdates();
        setTimeout(() => setChecking(false), 1000);
    };

    const handleDownloadUpdate = () => {
        if (!latestVersion) return;
        const downloadUrl = `${window.location.origin}${latestVersion.apkUrl}`;
        window.open(downloadUrl, '_blank');
    };

    // Items also present in BottomNav are hidden from the sidebar on mobile
    // (CSS: .nav-link--bottom-dup { display:none } @ <=768px) so each
    // destination has exactly one entry point per viewport.
    const bottomNavPaths = new Set(['/dashboard', '/workouts', '/body-map', '/nutrition', '/ai-assistant']);
    const navItems = [
        { path: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={20} /> },
        { path: '/workouts', label: 'Workouts', icon: <Dumbbell size={20} /> },
        { path: '/nutrition', label: 'Nutrition', icon: <Utensils size={20} /> },
        { path: '/weight-tracker', label: 'Weight Tracker', icon: <Scale size={20} /> },
        { path: '/body-map', label: 'Body Map', icon: <Activity size={20} /> },
        { path: '/stats', label: 'Statistics', icon: <BarChart3 size={20} /> },
        { path: '/ai-assistant', label: 'AI Assistant', icon: <Bot size={20} /> },
        { path: '/profile', label: 'Profile', icon: <User size={20} /> },
        { path: '/settings', label: 'Settings', icon: <Settings size={20} /> },
    ];

    return (
        <>
            {/* Logout confirmation modal */}
            {showLogoutModal && (
                <div className="logout-modal-overlay" onClick={() => setShowLogoutModal(false)}>
                    <div className="logout-modal" onClick={e => e.stopPropagation()}>
                        <div className="logout-modal-icon">
                            <LogOut size={24} />
                        </div>
                        <h3>{isGuest ? 'Leave the demo?' : 'Log Out?'}</h3>
                        <p>{isGuest
                            ? "Everything you tried in the demo will be cleared. You can create a free account on the next screen."
                            : "You'll be returned to the sign-in page. Any unsaved progress may be lost."}</p>
                        <div className="logout-modal-actions">
                            <button className="btn btn-secondary" onClick={() => setShowLogoutModal(false)}>
                                Cancel
                            </button>
                            <button className="btn btn-danger" onClick={confirmLogout}>
                                <LogOut size={15} /> {isGuest ? 'Exit demo' : 'Log Out'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
                <div
                    className="sidebar-logo"
                    onClick={() => {
                        navigate('/dashboard');
                        if (onClose) onClose();
                    }}
                    style={{ cursor: 'pointer' }}
                    title="Go to Dashboard"
                >
                    <img src="/logo.jpg" alt="FitForge Logo" className="logo-icon" />
                    <h1>FitForge</h1>
                </div>

                <nav className="sidebar-nav" data-tour="nav-sidebar">
                    {navItems.map(item => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            onClick={onClose}
                            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''} ${bottomNavPaths.has(item.path) ? 'nav-link--bottom-dup' : ''}`.trim()}
                        >
                            {item.icon}
                            {item.label}
                        </NavLink>
                    ))}

                    <div style={{ flex: 1 }}></div>

                    {/* Download/Update Section */}
                    <div className="sidebar-section">
                        {!isNative ? (
                            // Web users: Download APK link
                            <a
                                href={latestVersion?.apkUrl || '/downloads/fitforge-v1.0.0.apk'}
                                className="download-menu-item"
                                download
                                title="Download Android App"
                                onClick={onClose}
                            >
                                <div className="icon-android">
                                    <Download size={20} />
                                </div>
                                <div className="download-info">
                                    <div className="download-title">Get Android App</div>
                                    <div className="download-version">
                                        Version {latestVersion?.versionName || APP_VERSION.versionName}
                                    </div>
                                </div>
                            </a>
                        ) : (
                            // Native users: Check for updates
                            <div className="update-menu-item">
                                <button
                                    className="update-check-button"
                                    onClick={handleCheckForUpdates}
                                    disabled={checking || versionLoading}
                                    title="Check for updates"
                                >
                                    <div className={`icon-update ${checking ? 'spinning' : ''}`}>
                                        <RefreshCw size={20} />
                                    </div>
                                    <div className="update-info">
                                        <div className="update-title">Check for Updates</div>
                                        <div className="update-version">
                                            Current: v{currentVersion.versionName}
                                        </div>
                                    </div>
                                </button>

                                {updateAvailable && latestVersion && (
                                    <div className="update-available-notice">
                                        <div className="update-notice-text">
                                            <strong>v{latestVersion.versionName} available!</strong>
                                            <span>{latestVersion.apkSize}</span>
                                        </div>
                                        <button
                                            className="btn-download-update"
                                            onClick={handleDownloadUpdate}
                                        >
                                            <Download size={16} />
                                            Download
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </nav>

                <div className="sidebar-footer">
                    <div className="sidebar-user" onClick={() => setShowLogoutModal(true)} title={isGuest ? 'Exit the demo' : 'Click to logout'}>
                        <div className="user-avatar">
                            {user?.displayName?.charAt(0).toUpperCase() || 'U'}
                        </div>
                        <div className="user-info">
                            <div className="name">{user?.displayName || user?.username}</div>
                            <div className="email">{isGuest ? 'Demo account · click to exit' : user?.email}</div>
                        </div>
                        <LogOut size={16} style={{ color: 'var(--text-secondary)' }} />
                    </div>
                </div>
            </aside>
        </>
    );
};

export default Sidebar;
