const { all, get, run, execTransaction, getSetting, setSetting } = require('../db');
const baostarClient = require('./baostarClient');
const { toVndCost } = require('./pricingEngine');
const { recordServiceChange } = require('./healthMetricsService');
const telegramService = require('./telegramService');

/**
 * Provider Auto-Guard Watchdog & Real-Time Circuit Breaker:
 * 1. Periodically checks all active LIVE SMM API providers (getServices + getBalance).
 * 2. Detects 3 real-world outage patterns automatically:
 *    - Provider unreachable / API key dead / timeout (after N consecutive failures to prevent flapping)
 *    - Individual service ID disappeared/disabled on upstream `action=services`
 *    - Upstream latency degraded (>= slowMs) -> marks services `slow`
 * 3. Respects Backup Provider Failover (keeps services open if a healthy backup exists)
 *    and respects Admin manual locks (`auto_status_locked = 0` is never auto-reopened).
 * 4. Auto-Recovers `auto_status_locked = 1` services back to `active` when upstream recovers!
 * 5. Real-time Order Circuit Breaker: immediately auto-maintains a failing service during checkout.
 */
const state = {
	timer: null,
	isRunning: false,
	lastRunAt: null,
	lastCheckedProviders: 0,
	lastAutoMaintained: 0,
	lastAutoRecovered: 0,
	lastError: '',
	runCount: 0,
};

const HARD_DEAD_SERVICE_REGEX =
	/disabled|not found|invalid service|service.*not.*exist|maintenance|inactive|unavailable|stopped|blocked/i;
const LOW_BALANCE_REGEX = /not enough funds|insufficient.*balance|insufficient.*funds|no balance|không đủ tiền|hết tiền/i;

function getWatchdogConfig() {
	const enabledRaw = getSetting('watchdog_enabled', '1');
	const intervalRaw = Number(getSetting('watchdog_interval_sec', '300'));
	const failRaw = Number(getSetting('watchdog_fail_threshold', '2'));
	const slowRaw = Number(getSetting('watchdog_slow_ms', '6000'));
	const recoverRaw = getSetting('watchdog_auto_recover', '1');
	const breakerRaw = Number(getSetting('watchdog_order_breaker_threshold', '2'));
	const minBalRaw = Number(getSetting('watchdog_min_balance_vnd', '50000'));
	const fundingQueueRaw = getSetting('funding_queue_enabled', '1');

	return {
		enabled: enabledRaw === '1' || enabledRaw === 'true',
		intervalSec: Number.isFinite(intervalRaw) ? Math.max(60, Math.min(3600, Math.round(intervalRaw))) : 300,
		failThreshold: Number.isFinite(failRaw) ? Math.max(1, Math.min(5, Math.round(failRaw))) : 2,
		slowMs: Number.isFinite(slowRaw) ? Math.max(2000, Math.min(20000, Math.round(slowRaw))) : 6000,
		autoRecover: recoverRaw === '1' || recoverRaw === 'true',
		orderBreakerThreshold: Number.isFinite(breakerRaw) ? Math.max(1, Math.min(5, Math.round(breakerRaw))) : 2,
		minBalanceVnd: Number.isFinite(minBalRaw) ? Math.max(0, Math.round(minBalRaw)) : 50000,
		fundingQueueEnabled: fundingQueueRaw === '1' || fundingQueueRaw === 'true',
	};
}

function hasHealthyBackup(svc) {
	if (!svc || !svc.backup_provider_id || !String(svc.backup_remote_service_id || '').trim()) {
		return false;
	}
	const bp = get('SELECT * FROM api_providers WHERE id = ?', [Number(svc.backup_provider_id)]);
	return Boolean(
		bp &&
			bp.id !== svc.provider_id &&
			bp.is_active &&
			bp.mode === 'live' &&
			bp.api_key &&
			bp.health_status !== 'down',
	);
}

/**
 * Mark all eligible services of a provider as maintenance (or slow if backed up) when provider goes down.
 */
function applyProviderDownTransition(provider, reasonText) {
	const services = all('SELECT * FROM services WHERE provider_id = ? AND is_active = 1', [provider.id]);
	let maintained = 0;
	let slowed = 0;

	execTransaction(() => {
		services.forEach((svc) => {
			const curStatus = svc.service_status || 'active';
			if (hasHealthyBackup(svc)) {
				if (curStatus === 'active') {
					const note = `[Auto-Guard] Nguồn chính "${provider.name}" lỗi — đang chạy tự động qua nguồn dự phòng.`;
					run(
						`UPDATE services
						 SET service_status = 'slow', status_note = ?, auto_status_locked = 1, updated_at = datetime('now')
						 WHERE id = ?`,
						[note, svc.id],
						{ skipSave: true },
					);
					slowed += 1;
				}
				return;
			}

			if (curStatus !== 'maintenance') {
				const note = `[Auto-Guard] Nguồn "${provider.name}" tạm ngắt kết nối (${String(reasonText).slice(
					0,
					100,
				)}) — hệ thống sẽ tự mở lại khi ổn định.`;
				run(
					`UPDATE services
					 SET service_status = 'maintenance', status_note = ?, auto_status_locked = 1, updated_at = datetime('now')
					 WHERE id = ?`,
					[note, svc.id],
					{ skipSave: true },
				);
				recordServiceChange({
					serviceId: svc.id,
					providerServiceId: svc.provider_service_id,
					serviceName: svc.name,
					platform: svc.platform,
					changeType: 'disabled',
					oldValue: curStatus === 'slow' ? 'Đang chậm' : 'Hoạt động tốt',
					newValue: 'Tự động bảo trì',
					note,
					skipSave: true,
				});
				maintained += 1;
			}
		});
	});

	return { maintained, slowed };
}

/**
 * Apply healthy/slow transition for a provider's services using an optional set of live remote service IDs.
 */
function applyProviderUpTransition(provider, { isSlow = false, latencyMs = 0, remoteIdSet = null, autoRecover = true }) {
	const services = all('SELECT * FROM services WHERE provider_id = ? AND is_active = 1', [provider.id]);
	let maintainedMissing = 0;
	let slowed = 0;
	let recovered = 0;

	execTransaction(() => {
		services.forEach((svc) => {
			const curStatus = svc.service_status || 'active';
			const remoteId = String(svc.remote_service_id || svc.provider_service_id || '').trim();

			// 1. Check if this specific service ID vanished from upstream `action=services`
			if (remoteIdSet && remoteId && !remoteIdSet.has(remoteId)) {
				if (!hasHealthyBackup(svc) && curStatus !== 'maintenance') {
					const note = `[Auto-Guard] Gói #${remoteId} tạm ngưng trên nguồn "${provider.name}" — sẽ tự mở lại khi nguồn mở lại.`;
					run(
						`UPDATE services
						 SET service_status = 'maintenance', status_note = ?, auto_status_locked = 1, updated_at = datetime('now')
						 WHERE id = ?`,
						[note, svc.id],
						{ skipSave: true },
					);
					recordServiceChange({
						serviceId: svc.id,
						providerServiceId: svc.provider_service_id,
						serviceName: svc.name,
						platform: svc.platform,
						changeType: 'disabled',
						oldValue: curStatus === 'slow' ? 'Đang chậm' : 'Hoạt động tốt',
						newValue: 'Tự động bảo trì',
						note,
						skipSave: true,
					});
					maintainedMissing += 1;
				}
				return;
			}

			// 2. Provider is responding slowly -> mark active services as slow
			if (isSlow) {
				if (curStatus === 'active') {
					const note = `[Auto-Guard] Nguồn "${provider.name}" phản hồi chậm (${latencyMs}ms).`;
					run(
						`UPDATE services
						 SET service_status = 'slow', status_note = ?, auto_status_locked = 1, updated_at = datetime('now')
						 WHERE id = ?`,
						[note, svc.id],
						{ skipSave: true },
					);
					slowed += 1;
				}
				return;
			}

			// 3. Provider & service are healthy -> auto-recover ONLY services locked by Auto-Guard
			if (autoRecover && Number(svc.auto_status_locked) === 1 && curStatus !== 'active') {
				run(
					`UPDATE services
					 SET service_status = 'active', status_note = '', auto_status_locked = 0,
					     consecutive_order_errors = 0, updated_at = datetime('now')
					 WHERE id = ?`,
					[svc.id],
					{ skipSave: true },
				);
				recordServiceChange({
					serviceId: svc.id,
					providerServiceId: svc.provider_service_id,
					serviceName: svc.name,
					platform: svc.platform,
					changeType: 'enabled',
					oldValue: curStatus === 'maintenance' ? 'Tự động bảo trì' : 'Đang chậm',
					newValue: 'Hoạt động tốt',
					note: `[Auto-Guard] Nguồn "${provider.name}" đã ổn định trở lại (${latencyMs}ms) — tự động mở bán.`,
					skipSave: true,
				});
				recovered += 1;
			}
		});
	});

	return { maintainedMissing, slowed, recovered };
}

/**
 * Probe a single LIVE provider and update provider health + service statuses automatically.
 */
async function checkSingleProvider(provider, cfgOverride) {
	const cfg = cfgOverride || getWatchdogConfig();
	const nowIso = new Date().toISOString();

	if (!provider || !provider.is_active || provider.mode !== 'live' || !provider.api_key) {
		return {
			provider_id: provider?.id,
			provider_name: provider?.name || '',
			skipped: true,
			reason: 'Nguồn đang ở chế độ Demo hoặc tạm tắt',
		};
	}

	const prevHealth = provider.health_status || 'unknown';
	const started = Date.now();
	try {
		const remoteServices = await baostarClient.getServices(provider.api_url, provider.api_key);
		const latencyMs = Date.now() - started;
		const isSlow = latencyMs >= cfg.slowMs;
		const nextHealth = isSlow ? 'slow' : 'healthy';

		// Opportunistically refresh balance (non-fatal if balance call fails)
		let updatedBalance = provider.last_balance;
		let updatedBalCur = provider.last_balance_currency || provider.currency || 'VND';
		try {
			const balRes = await baostarClient.getBalance(provider.api_url, provider.api_key);
			if (balRes && balRes.balance !== undefined) {
				updatedBalance = Number(balRes.balance || 0);
				updatedBalCur = balRes.currency || updatedBalCur;
			}
		} catch (_balErr) {
			// ignore secondary balance error if services list succeeded
		}

		run(
			`UPDATE api_providers
			 SET health_status = ?, last_latency_ms = ?, consecutive_failures = 0,
			     last_health_check_at = ?, last_health_error = '',
			     last_balance = ?, last_balance_currency = ?, updated_at = datetime('now')
			 WHERE id = ?`,
			[nextHealth, latencyMs, nowIso, updatedBalance, updatedBalCur, provider.id],
		);

		const remoteIdSet = new Set(remoteServices.map((item) => String(item.service || '').trim()).filter(Boolean));
		const diff = applyProviderUpTransition(provider, {
			isSlow,
			latencyMs,
			remoteIdSet,
			autoRecover: cfg.autoRecover,
		});

		// Low balance alert
		const balVnd = toVndCost(updatedBalance, updatedBalCur, provider.exchange_rate);
		if (cfg.minBalanceVnd > 0 && balVnd >= 0 && balVnd < cfg.minBalanceVnd) {
			telegramService.notifySystemAlert(
				`Số dư nguồn API "${provider.name}" sắp cạn!`,
				`Số dư hiện tại: ${Number(updatedBalance).toLocaleString('vi-VN')} ${updatedBalCur} (~${balVnd.toLocaleString(
					'vi-VN',
				)} đ). Hãy nạp thêm để đơn không bị từ chối!`,
			);
		}

		if (diff.maintainedMissing > 0) {
			telegramService.notifySystemAlert(
				`Auto-Guard: ${diff.maintainedMissing} gói tạm ngưng trên "${provider.name}"`,
				`Hệ thống phát hiện ${diff.maintainedMissing} dịch vụ không còn trong danh sách API nguồn và đã tự động chuyển sang 🔴 Bảo trì để khách không đặt nhầm.`,
			);
		}
		if (diff.recovered > 0 || (prevHealth === 'down' && nextHealth === 'healthy')) {
			telegramService.notifySystemAlert(
				`Auto-Guard: Nguồn "${provider.name}" đã hoạt động trở lại!`,
				`Độ trễ: ${latencyMs}ms • Đã tự động mở bán lại ${diff.recovered} dịch vụ.`,
			);
		}

		return {
			provider_id: provider.id,
			provider_name: provider.name,
			ok: true,
			health_status: nextHealth,
			latency_ms: latencyMs,
			remote_count: remoteServices.length,
			maintained: diff.maintainedMissing,
			slowed: diff.slowed,
			recovered: diff.recovered,
		};
	} catch (err) {
		const latencyMs = Date.now() - started;
		const nextFails = Number(provider.consecutive_failures || 0) + 1;
		const reachedDown = nextFails >= cfg.failThreshold;
		const nextHealth = reachedDown ? 'down' : 'slow';
		const errMsg = String(err.message || 'Lỗi kết nối API nguồn').slice(0, 240);

		run(
			`UPDATE api_providers
			 SET health_status = ?, last_latency_ms = ?, consecutive_failures = ?,
			     last_health_check_at = ?, last_health_error = ?, updated_at = datetime('now')
			 WHERE id = ?`,
			[nextHealth, latencyMs, nextFails, nowIso, errMsg, provider.id],
		);

		let maintained = 0;
		let slowed = 0;
		if (reachedDown) {
			const diff = applyProviderDownTransition(provider, errMsg);
			maintained = diff.maintained;
			slowed = diff.slowed;
			if (prevHealth !== 'down' || maintained > 0) {
				telegramService.notifySystemAlert(
					`Auto-Guard: Nguồn API "${provider.name}" NGẮT KẾT NỐI!`,
					`Lỗi (${nextFails} lần liên tiếp): ${errMsg}\nĐã tự động đóng bảo trì ${maintained} dịch vụ${
						slowed > 0 ? ` (${slowed} gói chạy dự phòng)` : ''
					}. Hệ thống sẽ tự mở lại khi nguồn sống lại.`,
				);
			}
		}

		return {
			provider_id: provider.id,
			provider_name: provider.name,
			ok: false,
			health_status: nextHealth,
			latency_ms: latencyMs,
			consecutive_failures: nextFails,
			error: errMsg,
			maintained,
			slowed,
			recovered: 0,
		};
	}
}

/**
 * Run a full Watchdog cycle across all active LIVE providers (or a single specified provider).
 */
async function runWatchdogCycle({ providerId = null } = {}) {
	if (state.isRunning) {
		return { skipped: true, reason: 'Đang có một phiên kiểm tra sức khỏe khác đang chạy.' };
	}
	state.isRunning = true;
	state.lastError = '';
	try {
		const cfg = getWatchdogConfig();
		const providers = providerId
			? all('SELECT * FROM api_providers WHERE id = ?', [Number(providerId)])
			: all("SELECT * FROM api_providers WHERE is_active = 1 AND mode = 'live' AND api_key != '' ORDER BY id ASC");

		const results = await Promise.all(providers.map((p) => checkSingleProvider(p, cfg)));
		const checked = results.filter((r) => !r.skipped);
		const totalMaintained = checked.reduce((sum, r) => sum + Number(r.maintained || 0), 0);
		const totalRecovered = checked.reduce((sum, r) => sum + Number(r.recovered || 0), 0);

		state.lastRunAt = new Date().toISOString();
		state.lastCheckedProviders = checked.length;
		state.lastAutoMaintained = totalMaintained;
		state.lastAutoRecovered = totalRecovered;
		state.runCount += 1;

		return {
			skipped: false,
			checked: checked.length,
			maintained: totalMaintained,
			recovered: totalRecovered,
			results,
		};
	} catch (err) {
		state.lastError = err.message || 'Lỗi Watchdog';
		return { skipped: false, error: state.lastError };
	} finally {
		state.isRunning = false;
	}
}

/**
 * Real-Time Order Circuit Breaker:
 * Called directly from orderService when a LIVE checkout fails on primary provider.
 */
function recordServiceOrderFailure({ service, provider, errorMessage }) {
	try {
		if (!service || !service.id) return { tripped: false };
		const cfg = getWatchdogConfig();
		if (!cfg.enabled) return { tripped: false };

		const msg = String(errorMessage || '').trim();
		const currentRow = get('SELECT * FROM services WHERE id = ?', [service.id]);
		if (!currentRow) return { tripped: false };

		const nextErrCount = Number(currentRow.consecutive_order_errors || 0) + 1;
		const isHardDead = HARD_DEAD_SERVICE_REGEX.test(msg);
		const isLowBalance = LOW_BALANCE_REGEX.test(msg);
		const shouldTrip = isHardDead || isLowBalance || nextErrCount >= cfg.orderBreakerThreshold;

		if (isLowBalance && provider && provider.id) {
			run(
				`UPDATE api_providers
				 SET health_status = 'down', last_health_check_at = ?, last_health_error = ?, updated_at = datetime('now')
				 WHERE id = ?`,
				[new Date().toISOString(), `Hết số dư nguồn API: ${msg.slice(0, 140)}`, provider.id],
			);
		}

		if (shouldTrip && (currentRow.service_status || 'active') !== 'maintenance') {
			const note = isLowBalance
				? `[Auto-Guard] Nguồn "${provider?.name || 'API'}" tạm hết số dư — vui lòng chọn Server khác.`
				: `[Auto-Guard] Tự động bảo trì sau khi nguồn báo lỗi: ${msg.slice(0, 120)}`;
			run(
				`UPDATE services
				 SET service_status = 'maintenance', status_note = ?, auto_status_locked = 1,
				     consecutive_order_errors = ?, updated_at = datetime('now')
				 WHERE id = ?`,
				[note, nextErrCount, service.id],
			);
			recordServiceChange({
				serviceId: currentRow.id,
				providerServiceId: currentRow.provider_service_id,
				serviceName: currentRow.name,
				platform: currentRow.platform,
				changeType: 'disabled',
				oldValue: currentRow.service_status === 'slow' ? 'Đang chậm' : 'Hoạt động tốt',
				newValue: 'Tự động bảo trì',
				note,
			});
			telegramService.notifySystemAlert(
				`Circuit Breaker: Đã tự đóng bảo trì gói #${currentRow.provider_service_id}`,
				`Gói "${currentRow.name}" gặp lỗi từ nguồn "${provider?.name || 'API'}": ${msg}\nHệ thống đã tự khóa đặt mới để tránh khách đặt lỗi liên tiếp.`,
			);
			return { tripped: true, note };
		}

		run(
			`UPDATE services SET consecutive_order_errors = ?, updated_at = datetime('now') WHERE id = ?`,
			[nextErrCount, service.id],
		);
		return { tripped: false, consecutive_order_errors: nextErrCount };
	} catch (_err) {
		return { tripped: false };
	}
}

function recordServiceOrderSuccess(serviceId) {
	try {
		if (!serviceId) return;
		run(
			`UPDATE services SET consecutive_order_errors = 0 WHERE id = ? AND consecutive_order_errors > 0`,
			[Number(serviceId)],
		);
	} catch (_err) {
		// non-fatal
	}
}

/**
 * Admin 1-Click Incident Simulator (works on Demo or Live providers so Admin can test Auto-Guard live).
 */
function simulateProviderIncident(providerId, targetState) {
	const provider = get('SELECT * FROM api_providers WHERE id = ?', [Number(providerId)]);
	if (!provider) {
		throw Object.assign(new Error('Không tìm thấy nguồn API cần mô phỏng.'), { status: 404 });
	}
	const cfg = getWatchdogConfig();
	const nowIso = new Date().toISOString();
	const mode = String(targetState || '').toLowerCase();

	if (mode === 'down') {
		const reason = 'Mô phỏng API ngắt kết nối / 502 Bad Gateway';
		run(
			`UPDATE api_providers
			 SET health_status = 'down', last_latency_ms = 20000, consecutive_failures = ?,
			     last_health_check_at = ?, last_health_error = ?, updated_at = datetime('now')
			 WHERE id = ?`,
			[cfg.failThreshold, nowIso, reason, provider.id],
		);
		const diff = applyProviderDownTransition(provider, reason);
		return {
			state: 'down',
			provider_name: provider.name,
			...diff,
			message: `Đã mô phỏng "${provider.name}" ngắt kết nối → tự động chuyển ${diff.maintained} dịch vụ sang 🔴 Bảo trì${
				diff.slowed > 0 ? ` (${diff.slowed} dịch vụ chạy dự phòng)` : ''
			}!`,
		};
	}

	if (mode === 'slow') {
		const slowLatency = cfg.slowMs + 1850;
		run(
			`UPDATE api_providers
			 SET health_status = 'slow', last_latency_ms = ?, consecutive_failures = 0,
			     last_health_check_at = ?, last_health_error = '', updated_at = datetime('now')
			 WHERE id = ?`,
			[slowLatency, nowIso, provider.id],
		);
		const diff = applyProviderUpTransition(provider, {
			isSlow: true,
			latencyMs: slowLatency,
			remoteIdSet: null,
			autoRecover: false,
		});
		return {
			state: 'slow',
			provider_name: provider.name,
			...diff,
			message: `Đã mô phỏng "${provider.name}" phản hồi chậm (${slowLatency}ms) → tự động gắn nhãn 🟡 Đang chậm cho ${diff.slowed} dịch vụ!`,
		};
	}

	if (mode === 'recover') {
		run(
			`UPDATE api_providers
			 SET health_status = 'healthy', last_latency_ms = 420, consecutive_failures = 0,
			     last_health_check_at = ?, last_health_error = '', updated_at = datetime('now')
			 WHERE id = ?`,
			[nowIso, provider.id],
		);
		const diff = applyProviderUpTransition(provider, {
			isSlow: false,
			latencyMs: 420,
			remoteIdSet: null,
			autoRecover: true,
		});
		return {
			state: 'recover',
			provider_name: provider.name,
			...diff,
			message: `Đã mô phỏng "${provider.name}" ổn định trở lại → tự động mở bán lại ${diff.recovered} dịch vụ (giữ nguyên các gói Admin khóa thủ công)!`,
		};
	}

	throw Object.assign(new Error('Trạng thái mô phỏng không hợp lệ (chọn down, slow hoặc recover).'), { status: 400 });
}

function stopWatchdog() {
	if (state.timer) {
		clearInterval(state.timer);
		state.timer = null;
	}
}

function startWatchdog() {
	stopWatchdog();
	const cfg = getWatchdogConfig();
	if (!cfg.enabled) return;

	state.timer = setInterval(() => {
		runWatchdogCycle().catch(() => {});
	}, cfg.intervalSec * 1000);

	if (typeof state.timer.unref === 'function') {
		state.timer.unref();
	}
}

function updateWatchdogConfig(patch = {}) {
	execTransaction(() => {
		if (patch.enabled !== undefined) {
			setSetting('watchdog_enabled', patch.enabled ? '1' : '0', { skipSave: true });
		}
		if (patch.interval_sec !== undefined) {
			const v = Math.max(60, Math.min(3600, Math.round(Number(patch.interval_sec) || 300)));
			setSetting('watchdog_interval_sec', String(v), { skipSave: true });
		}
		if (patch.fail_threshold !== undefined) {
			const v = Math.max(1, Math.min(5, Math.round(Number(patch.fail_threshold) || 2)));
			setSetting('watchdog_fail_threshold', String(v), { skipSave: true });
		}
		if (patch.slow_ms !== undefined) {
			const v = Math.max(2000, Math.min(20000, Math.round(Number(patch.slow_ms) || 6000)));
			setSetting('watchdog_slow_ms', String(v), { skipSave: true });
		}
		if (patch.auto_recover !== undefined) {
			setSetting('watchdog_auto_recover', patch.auto_recover ? '1' : '0', { skipSave: true });
		}
		if (patch.order_breaker_threshold !== undefined) {
			const v = Math.max(1, Math.min(5, Math.round(Number(patch.order_breaker_threshold) || 2)));
			setSetting('watchdog_order_breaker_threshold', String(v), { skipSave: true });
		}
		if (patch.min_balance_vnd !== undefined) {
			const v = Math.max(0, Math.round(Number(patch.min_balance_vnd) || 0));
			setSetting('watchdog_min_balance_vnd', String(v), { skipSave: true });
		}
		if (patch.funding_queue_enabled !== undefined) {
			setSetting('funding_queue_enabled', patch.funding_queue_enabled ? '1' : '0', { skipSave: true });
		}
	});
	startWatchdog();
	return getWatchdogStatus();
}

function getWatchdogStatus() {
	const cfg = getWatchdogConfig();
	const providers = all('SELECT id, is_active, mode, api_key, health_status FROM api_providers');
	const liveProviders = providers.filter((p) => p.is_active && p.mode === 'live' && p.api_key);
	const downProviders = providers.filter((p) => p.health_status === 'down').length;
	const slowProviders = providers.filter((p) => p.health_status === 'slow').length;
	const healthyProviders = providers.filter((p) => p.health_status === 'healthy').length;

	const autoMaintCount =
		get("SELECT COUNT(*) AS count FROM services WHERE auto_status_locked = 1 AND service_status = 'maintenance'")
			?.count || 0;
	const autoSlowCount =
		get("SELECT COUNT(*) AS count FROM services WHERE auto_status_locked = 1 AND service_status = 'slow'")
			?.count || 0;

	return {
		enabled: cfg.enabled,
		interval_sec: cfg.intervalSec,
		fail_threshold: cfg.failThreshold,
		slow_ms: cfg.slowMs,
		auto_recover: cfg.autoRecover,
		funding_queue_enabled: cfg.fundingQueueEnabled,
		order_breaker_threshold: cfg.orderBreakerThreshold,
		min_balance_vnd: cfg.minBalanceVnd,
		is_running: state.isRunning,
		last_run_at: state.lastRunAt,
		last_checked_providers: state.lastCheckedProviders,
		last_auto_maintained: state.lastAutoMaintained,
		last_auto_recovered: state.lastAutoRecovered,
		last_error: state.lastError,
		run_count: state.runCount,
		live_provider_count: liveProviders.length,
		healthy_providers: healthyProviders,
		slow_providers: slowProviders,
		down_providers: downProviders,
		auto_maintenance_services: Number(autoMaintCount),
		auto_slow_services: Number(autoSlowCount),
	};
}

module.exports = {
	getWatchdogConfig,
	updateWatchdogConfig,
	getWatchdogStatus,
	startWatchdog,
	stopWatchdog,
	checkSingleProvider,
	runWatchdogCycle,
	recordServiceOrderFailure,
	recordServiceOrderSuccess,
	simulateProviderIncident,
};
