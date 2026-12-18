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
	lastMarginAdjusted: 0,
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
	const marginGuardRaw = getSetting('margin_guard_enabled', '1');
	const marginMinPctRaw = Number(getSetting('margin_guard_min_profit_percent', '20'));
	const marginActionRaw = String(getSetting('margin_guard_action', 'reprice')).toLowerCase();

	return {
		enabled: enabledRaw === '1' || enabledRaw === 'true',
		intervalSec: Number.isFinite(intervalRaw) ? Math.max(60, Math.min(3600, Math.round(intervalRaw))) : 300,
		failThreshold: Number.isFinite(failRaw) ? Math.max(1, Math.min(5, Math.round(failRaw))) : 2,
		slowMs: Number.isFinite(slowRaw) ? Math.max(2000, Math.min(20000, Math.round(slowRaw))) : 6000,
		autoRecover: recoverRaw === '1' || recoverRaw === 'true',
		orderBreakerThreshold: Number.isFinite(breakerRaw) ? Math.max(1, Math.min(5, Math.round(breakerRaw))) : 2,
		minBalanceVnd: Number.isFinite(minBalRaw) ? Math.max(0, Math.round(minBalRaw)) : 50000,
		fundingQueueEnabled: fundingQueueRaw === '1' || fundingQueueRaw === 'true',
		marginGuardEnabled: marginGuardRaw === '1' || marginGuardRaw === 'true',
		marginMinProfitPercent: Number.isFinite(marginMinPctRaw)
			? Math.max(5, Math.min(300, Math.round(marginMinPctRaw)))
			: 20,
		marginGuardAction: marginActionRaw === 'pause' ? 'pause' : 'reprice',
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
					const note = 'Hệ thống S88 đang tự động cân bằng tải để duy trì tốc độ ổn định.';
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
				const note = 'Server đang tạm bảo trì nâng cấp — hệ thống S88 sẽ tự mở lại ngay khi ổn định.';
				run(
					`UPDATE services
					 SET service_status = 'maintenance', status_note = ?, auto_status_locked = 1, updated_at = datetime('now')
					 WHERE id = ?`,
					[note, svc.id],
					{ skipSave: true },
				);
				recordServiceChange({
					serviceId: svc.id,
					providerServiceId: String(svc.id),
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
					const note = 'Gói này đang tạm bảo trì định kỳ — hệ thống S88 sẽ tự mở bán lại khi hoàn tất.';
					run(
						`UPDATE services
						 SET service_status = 'maintenance', status_note = ?, auto_status_locked = 1, updated_at = datetime('now')
						 WHERE id = ?`,
						[note, svc.id],
						{ skipSave: true },
					);
					recordServiceChange({
						serviceId: svc.id,
						providerServiceId: String(svc.id),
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
					const note = 'Server hiện đang có lượng đơn cao nên tốc độ lên có thể chậm hơn bình thường.';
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
					providerServiceId: String(svc.id),
					serviceName: svc.name,
					platform: svc.platform,
					changeType: 'enabled',
					oldValue: curStatus === 'maintenance' ? 'Tự động bảo trì' : 'Đang chậm',
					newValue: 'Hoạt động tốt',
					note: 'Server S88 đã ổn định trở lại — tự động mở bán bình thường.',
					skipSave: true,
				});
				recovered += 1;
			}
		});
	});

	return { maintainedMissing, slowed, recovered };
}

/**
 * Auto-Margin Guard (Anti-Loss Protection):
 * Compares live upstream cost from `action=services` against current `sell_rate`.
 * Accounts for the highest customer tier discount (NPP, default 10%) so you NEVER sell at a loss
 * when an external provider silently raises prices.
 */
function applyMarginGuardForProvider(provider, remoteServices, cfg) {
	if (!cfg.marginGuardEnabled || !Array.isArray(remoteServices) || remoteServices.length === 0) {
		return { adjusted: 0, paused: 0, items: [] };
	}

	const remoteMap = new Map();
	remoteServices.forEach((item) => {
		const rid = String(item.service || '').trim();
		if (rid) remoteMap.set(rid, item);
	});

	const nppDiscount = Math.max(0, Math.min(50, Number(getSetting('tier_npp_discount', '10')) || 10));
	const netMultiplier = Math.max(0.5, 1 - nppDiscount / 100);
	const minRequiredFactor = 1 + cfg.marginMinProfitPercent / 100;

	const services = all('SELECT * FROM services WHERE provider_id = ? AND is_active = 1', [provider.id]);
	const affectedItems = [];
	let adjusted = 0;
	let paused = 0;

	execTransaction(() => {
		services.forEach((svc) => {
			const rid = String(svc.remote_service_id || svc.provider_service_id || '').trim();
			const remote = remoteMap.get(rid);
			if (!remote) return;

			const rawRate = Number(remote.rate || 0);
			if (!Number.isFinite(rawRate) || rawRate <= 0) return;

			const newCostVnd = toVndCost(rawRate, provider.currency, provider.exchange_rate);
			if (!Number.isFinite(newCostVnd) || newCostVnd <= 0) return;

			const oldCostVnd = Number(svc.provider_rate || 0);
			const oldSellVnd = Number(svc.sell_rate || 0);
			const netNppRevenue = oldSellVnd * netMultiplier;

			// Breach condition: net revenue after max tier discount falls below (newCost * (1 + minProfit%))
			if (netNppRevenue < newCostVnd * minRequiredFactor) {
				if (cfg.marginGuardAction === 'pause') {
					if ((svc.service_status || 'active') !== 'maintenance') {
						const whiteNote = 'Server đang cập nhật bảng giá định kỳ — sẽ mở bán lại ngay khi hoàn tất.';
						run(
							`UPDATE services
							 SET provider_rate = ?, service_status = 'maintenance', status_note = ?,
							     auto_status_locked = 1, updated_at = datetime('now')
							 WHERE id = ?`,
							[newCostVnd, whiteNote, svc.id],
							{ skipSave: true },
						);
						recordServiceChange({
							serviceId: svc.id,
							providerServiceId: String(svc.id),
							serviceName: svc.name,
							platform: svc.platform,
							changeType: 'disabled',
							oldValue: 'Đang hoạt động',
							newValue: 'Tạm cập nhật giá',
							note: whiteNote,
							skipSave: true,
						});
						paused += 1;
						affectedItems.push({
							id: svc.id,
							name: svc.name,
							oldCost: oldCostVnd,
							newCost: newCostVnd,
							oldSell: oldSellVnd,
							newSell: oldSellVnd,
						});
					}
				} else {
					const rawTargetSell = (newCostVnd * minRequiredFactor) / netMultiplier;
					const step = rawTargetSell >= 5000 ? 500 : 100;
					const newSellVnd = Math.max(
						oldSellVnd,
						Math.ceil(rawTargetSell / step) * step,
						Math.round(newCostVnd + step),
					);
					const newMarkup =
						newCostVnd > 0 ? Math.round(((newSellVnd - newCostVnd) / newCostVnd) * 100) : 30;
					run(
						`UPDATE services
						 SET provider_rate = ?, sell_rate = ?, markup_percent = ?, updated_at = datetime('now')
						 WHERE id = ?`,
						[newCostVnd, newSellVnd, newMarkup, svc.id],
						{ skipSave: true },
					);
					if (newSellVnd !== oldSellVnd) {
						recordServiceChange({
							serviceId: svc.id,
							providerServiceId: String(svc.id),
							serviceName: svc.name,
							platform: svc.platform,
							changeType: 'price_up',
							oldValue: `${Math.round(oldSellVnd).toLocaleString('vi-VN')} đ`,
							newValue: `${Math.round(newSellVnd).toLocaleString('vi-VN')} đ`,
							note: 'Điều chỉnh bảng giá theo cập nhật hạ tầng máy chủ S88.',
							skipSave: true,
						});
						adjusted += 1;
						affectedItems.push({
							id: svc.id,
							name: svc.name,
							oldCost: oldCostVnd,
							newCost: newCostVnd,
							oldSell: oldSellVnd,
							newSell: newSellVnd,
						});
					}
				}
			} else if (oldCostVnd > 0 && Math.abs(newCostVnd - oldCostVnd) / oldCostVnd >= 0.05) {
				// Keep internal provider_rate accurate for Admin profit analytics without changing retail price
				const updatedMarkup = Math.round(((oldSellVnd - newCostVnd) / newCostVnd) * 100);
				run(
					`UPDATE services SET provider_rate = ?, markup_percent = ?, updated_at = datetime('now') WHERE id = ?`,
					[newCostVnd, updatedMarkup, svc.id],
					{ skipSave: true },
				);
			}
		});
	});

	if (affectedItems.length > 0) {
		telegramService.notifyMarginAlert({
			providerName: provider.name,
			action: cfg.marginGuardAction,
			items: affectedItems,
		});
	}

	return { adjusted, paused, items: affectedItems };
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
		const marginDiff = applyMarginGuardForProvider(provider, remoteServices, cfg);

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
			maintained: diff.maintainedMissing + marginDiff.paused,
			slowed: diff.slowed,
			recovered: diff.recovered,
			margin_adjusted: marginDiff.adjusted,
			margin_paused: marginDiff.paused,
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
		const totalMarginAdjusted = checked.reduce((sum, r) => sum + Number(r.margin_adjusted || 0), 0);

		state.lastRunAt = new Date().toISOString();
		state.lastCheckedProviders = checked.length;
		state.lastAutoMaintained = totalMaintained;
		state.lastAutoRecovered = totalRecovered;
		state.lastMarginAdjusted = totalMarginAdjusted;
		state.runCount += 1;

		return {
			skipped: false,
			checked: checked.length,
			maintained: totalMaintained,
			recovered: totalRecovered,
			margin_adjusted: totalMarginAdjusted,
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
				? 'Server đang tạm quá tải — vui lòng chọn Server ổn định khác hoặc thử lại sau ít phút.'
				: 'Server tạm đóng bảo trì tự động để đảm bảo tỷ lệ hoàn thành — vui lòng chọn Server ổn định khác.';
			run(
				`UPDATE services
				 SET service_status = 'maintenance', status_note = ?, auto_status_locked = 1,
				     consecutive_order_errors = ?, updated_at = datetime('now')
				 WHERE id = ?`,
				[note, nextErrCount, service.id],
			);
			recordServiceChange({
				serviceId: currentRow.id,
				providerServiceId: String(currentRow.id),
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
		if (patch.margin_guard_enabled !== undefined) {
			setSetting('margin_guard_enabled', patch.margin_guard_enabled ? '1' : '0', { skipSave: true });
		}
		if (patch.margin_guard_min_profit_percent !== undefined) {
			const v = Math.max(5, Math.min(300, Math.round(Number(patch.margin_guard_min_profit_percent) || 20)));
			setSetting('margin_guard_min_profit_percent', String(v), { skipSave: true });
		}
		if (patch.margin_guard_action !== undefined) {
			const act = String(patch.margin_guard_action).toLowerCase() === 'pause' ? 'pause' : 'reprice';
			setSetting('margin_guard_action', act, { skipSave: true });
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
		margin_guard_enabled: cfg.marginGuardEnabled,
		margin_guard_min_profit_percent: cfg.marginMinProfitPercent,
		margin_guard_action: cfg.marginGuardAction,
		order_breaker_threshold: cfg.orderBreakerThreshold,
		min_balance_vnd: cfg.minBalanceVnd,
		is_running: state.isRunning,
		last_run_at: state.lastRunAt,
		last_checked_providers: state.lastCheckedProviders,
		last_auto_maintained: state.lastAutoMaintained,
		last_auto_recovered: state.lastAutoRecovered,
		last_margin_adjusted: state.lastMarginAdjusted,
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
	applyMarginGuardForProvider,
	recordServiceOrderFailure,
	recordServiceOrderSuccess,
	simulateProviderIncident,
};
