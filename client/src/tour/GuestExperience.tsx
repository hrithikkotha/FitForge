import GuestBanner from './GuestBanner';
import TourOverlay from './TourOverlay';
import { TourProvider } from './TourProvider';

/**
 * Everything guest-only that sits around the real pages: the demo banner and
 * the guided tour. Lazy-loaded by ProtectedLayout while a guest session is active.
 */
const GuestExperience = () => (
    <TourProvider>
        <GuestBanner />
        <TourOverlay />
    </TourProvider>
);

export default GuestExperience;
