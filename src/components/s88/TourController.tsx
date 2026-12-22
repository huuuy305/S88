import { useContext, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTour } from '@reactour/tour';
import AuthContext from '../../contexts/authContext';
import { notifyTourClosed, TOUR_SEEN_KEY } from '../../steps';

/**
 * Auto-launches the S88 interactive walkthrough Tour once on a customer's
 * very first visit to /dashboard (never interferes with Landing, Login, or Admin).
 * Note: TOUR_SEEN_KEY is only marked '1' once the user completes or skips the tour,
 * so HomePromoModal never overlaps while the tour is pending or active.
 */
const TourController = () => {
	const { isAuthenticated, isAdmin } = useContext(AuthContext);
	const location = useLocation();
	const { setIsOpen, setCurrentStep } = useTour();

	useEffect(() => {
		if (!isAuthenticated || isAdmin) return undefined;
		if (location.pathname !== '/dashboard') return undefined;
		if (localStorage.getItem(TOUR_SEEN_KEY) === '1') return undefined;

		let attempts = 0;
		const timer = window.setInterval(() => {
			attempts += 1;
			const targetReady = document.querySelector("[data-tour='s88-btn-new-order']");
			if (targetReady) {
				window.clearInterval(timer);
				setCurrentStep(0);
				setIsOpen(true);
			} else if (attempts >= 20) {
				window.clearInterval(timer);
				localStorage.setItem(TOUR_SEEN_KEY, '1');
				notifyTourClosed();
			}
		}, 250);

		return () => {
			window.clearInterval(timer);
		};
	}, [isAuthenticated, isAdmin, location.pathname, setIsOpen, setCurrentStep]);

	return null;
};

export default TourController;
