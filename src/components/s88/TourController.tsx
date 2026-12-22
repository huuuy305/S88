import { useContext, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTour } from '@reactour/tour';
import AuthContext from '../../contexts/authContext';
import { TOUR_SEEN_KEY } from '../../steps';

/**
 * Auto-launches the S88 interactive walkthrough Tour once on a customer's
 * very first visit to /dashboard (never interferes with Landing, Login, or Admin).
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
				localStorage.setItem(TOUR_SEEN_KEY, '1');
				setCurrentStep(0);
				setIsOpen(true);
			} else if (attempts >= 15) {
				window.clearInterval(timer);
			}
		}, 250);

		return () => {
			window.clearInterval(timer);
		};
	}, [isAuthenticated, isAdmin, location.pathname, setIsOpen, setCurrentStep]);

	return null;
};

export default TourController;
