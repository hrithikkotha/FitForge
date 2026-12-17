import { Lock, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface GuestLockedNoticeProps {
    title: string;
    message: string;
}

/** Shown in place of features that need a real account (demo mode only). */
const GuestLockedNotice = ({ title, message }: GuestLockedNoticeProps) => {
    const { endGuest } = useAuth();
    const navigate = useNavigate();

    const createAccount = () => {
        endGuest();
        navigate('/?mode=signup', { replace: true });
    };

    return (
        <section className="settings-card guest-locked">
            <div className="guest-locked-icon"><Lock size={22} /></div>
            <h2>{title}</h2>
            <p>{message}</p>
            <button type="button" className="btn btn-primary" onClick={createAccount}>
                <UserPlus size={16} /> Create a free account
            </button>
        </section>
    );
};

export default GuestLockedNotice;
