const { all, getSetting, setSetting } = require('../db');
const { syncOrders, processAwaitingFundingQueue } = require('./orderService');
const { syncAllActiveResourceProviders } = require('./resourceFulfillmentService');

/**
 * Lightweight, zero-dependency Background Automation Worker.
 * Runs inside the Node process with single-flight locking so overlapping ticks never happen.
 * Automatically syncs active LIVE orders across all external SMM providers and triggers
 * automatic refunds on upstream Canceled/Partial transitions.
 */
const state = {
	timer: null,
	isRunning: false,
	lastRunAt: null,
	lastSyncedCount: 0,
	lastError: '',
	runCount: 0,
};

function getConfig() {
	const enabledRaw = getSetting('auto_sync_enabled', '1');
	const intervalRaw = Number(getSetting('auto_sync_interval_sec', '120'));
	return {
		enabled: enabledRaw === '1' || enabledRaw === 'true',
		intervalSec: Number.isFinite(intervalRaw) ? Math.max(30, Math.min(3600, Math.round(intervalRaw))) : 120,
	};
}

async function runSyncCycle({ includeDemo = false } = {}) {
	if (state.isRunning) {
		return { skipped: true, reason: 'Already running' };
	}
	state.isRunning = true;
	state.lastError = '';
	try {
		// 1. Auto-resume any orders awaiting upstream funding as soon as provider balance is topped up
		const fundingRes = await processAwaitingFundingQueue({ forceDispatch: false });

		// 2. Sync status of active orders across external providers
		const modeClause = includeDemo ? '' : "AND mode = 'live'";
		const activeOrders = all(
			`SELECT * FROM orders
			 WHERE status NOT IN ('Completed', 'Canceled', 'Partial')
			   AND COALESCE(awaiting_funding, 0) = 0 ${modeClause}
			 ORDER BY id DESC LIMIT 200`,
		);

		let updatedCount = 0;
		if (activeOrders.length > 0) {
			const updated = await syncOrders(activeOrders);
			updatedCount = updated.length;
		}
		// 3. Background sync live external Digital Resource API providers (stock & balance)
		await syncAllActiveResourceProviders().catch(() => {});

		state.lastRunAt = new Date().toISOString();
		state.lastSyncedCount = updatedCount + Number(fundingRes.dispatched || 0);
		state.runCount += 1;
		return {
			skipped: false,
			checked: activeOrders.length,
			updatedCount,
			fundingDispatched: Number(fundingRes.dispatched || 0),
		};
	} catch (err) {
		state.lastError = err.message || 'Auto-sync error';
		return { skipped: false, error: state.lastError };
	} finally {
		state.isRunning = false;
	}
}

function stopWorker() {
	if (state.timer) {
		clearInterval(state.timer);
		state.timer = null;
	}
}

function startWorker() {
	stopWorker();
	const cfg = getConfig();
	if (!cfg.enabled) return;

	state.timer = setInterval(() => {
		runSyncCycle({ includeDemo: false }).catch(() => {});
	}, cfg.intervalSec * 1000);

	// Do not block Node process shutdown
	if (typeof state.timer.unref === 'function') {
		state.timer.unref();
	}
}

function updateWorkerConfig({ enabled, intervalSec }) {
	if (enabled !== undefined) {
		setSetting('auto_sync_enabled', enabled ? '1' : '0');
	}
	if (intervalSec !== undefined) {
		const clamped = Math.max(30, Math.min(3600, Math.round(Number(intervalSec) || 120)));
		setSetting('auto_sync_interval_sec', String(clamped));
	}
	startWorker();
	return getWorkerStatus();
}

function getWorkerStatus() {
	const cfg = getConfig();
	const liveActiveOrders = all(
		`SELECT COUNT(*) AS count FROM orders WHERE status NOT IN ('Completed', 'Canceled', 'Partial') AND mode = 'live'`,
	)[0]?.count || 0;
	const allActiveOrders = all(
		`SELECT COUNT(*) AS count FROM orders WHERE status NOT IN ('Completed', 'Canceled', 'Partial')`,
	)[0]?.count || 0;
	const awaitingFundingOrders = all(
		`SELECT COUNT(*) AS count FROM orders WHERE awaiting_funding = 1 AND status = 'Pending'`,
	)[0]?.count || 0;

	return {
		enabled: cfg.enabled,
		interval_sec: cfg.intervalSec,
		is_running: state.isRunning,
		last_run_at: state.lastRunAt,
		last_synced_count: state.lastSyncedCount,
		last_error: state.lastError,
		run_count: state.runCount,
		live_active_orders: Number(liveActiveOrders),
		all_active_orders: Number(allActiveOrders),
		awaiting_funding_orders: Number(awaitingFundingOrders),
	};
}

module.exports = {
	startWorker,
	stopWorker,
	runSyncCycle,
	updateWorkerConfig,
	getWorkerStatus,
};
