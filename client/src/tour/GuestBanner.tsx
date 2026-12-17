import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { LogOut, Play, RotateCcw, Sparkles, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTour } from './tourContext';

type Confirm = 'reset' | 'exit' | null;

/** Slim "you're in the demo" bar shown above every page during a guest session. */
const GuestBanner = () => {
    const { endGuest, resetGuest } = useAuth();
    const { status, start, resume, restart, createAccount } = useTour();
    const navigate = useNavigate();
    const [confirm, setConfirm] = useState<Confirm>(null);
    const [busy, setBusy] = useState(false);

    const tourButton =
        status === 'idle' ? { label: 'Start tour', short: 'Tour', onClick: start }
            : status === 'paused' ? { label: 'Resume tour', short: 'Resume', onClick: resume }
                : status === 'completed' ? { label: 'Restart tour', short: 'Tour', onClick: () => { void restart(); } }
                    : null;

    const confirmReset = async () => {
        setBusy(true);
        await resetGuest();
        setBusy(false);
        setConfirm(null);
    };

    const confirmExit = () => {
        endGuest();
        navigate('/', { replace: true });
    };

    return (
        <>
            <div className="guest-banner" role="region" aria-label="Demo mode">
                <span className="guest-banner-pill"><Sparkles size={13} /> Demo</span>
                <span className="guest-banner-text">
                    Exploring FitForge with sample data<span className="guest-banner-extra">. Nothing you do is saved.</span>
                </span>
                <div className="guest-banner-actions">
                    {tourButton && (
                        <button type="button" className="guest-banner-btn" onClick={tourButton.onClick}>
                            <Play size={14} />
                            <span className="guest-banner-long">{tourButton.label}</span>
                            <span className="guest-banner-short">{tourButton.short}</span>
                        </button>
                    )}
                    <button type="button" className="guest-banner-btn" onClick={() => setConfirm('reset')} title="Reset demo data">
                        <RotateCcw size={14} /> <span className="guest-banner-label">Reset</span>
                    </button>
                    <button type="button" className="guest-banner-btn guest-banner-btn--primary" onClick={createAccount}>
                        <UserPlus size={14} />
                        <span className="guest-banner-long">Create free account</span>
                        <span className="guest-banner-short">Sign up</span>
                    </button>
                    <button type="button" className="guest-banner-btn" onClick={() => setConfirm('exit')} title="Exit demo">
                        <LogOut size={14} /> <span className="guest-banner-label">Exit</span>
                    </button>
                </div>
            </div>

            {confirm && createPortal(
                <div className="logout-modal-overlay guest-confirm-overlay" onClick={() => setConfirm(null)}>
                    <div className="logout-modal" role="alertdialog" aria-labelledby="guest-confirm-title" onClick={e => e.stopPropagation()}>
                        <div className="logout-modal-icon">
                            {confirm === 'reset' ? <RotateCcw size={24} /> : <LogOut size={24} />}
                        </div>
                        <h3 id="guest-confirm-title">{confirm === 'reset' ? 'Reset the demo?' : 'Leave the demo?'}</h3>
                        <p>
                            {confirm === 'reset'
                                ? "This restores Alex's original month of data and clears everything you changed."
                                : 'Everything you tried in the demo will be cleared.'}
                        </p>
                        <div className="logout-modal-actions">
                            <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)} autoFocus>Cancel</button>
                            {confirm === 'reset' ? (
                                <button type="button" className="btn btn-primary" onClick={() => { void confirmReset(); }} disabled={busy}>
                                    <RotateCcw size={15} /> {busy ? 'Resetting...' : 'Reset demo'}
                                </button>
                            ) : (
                                <button type="button" className="btn btn-danger" onClick={confirmExit}>
                                    <LogOut size={15} /> Exit demo
                                </button>
                            )}
                        </div>
                    </div>
                </div>,
                document.body,
            )}
        </>
    );
};

export default GuestBanner;
