const { all, run } = require('../db');

/**
 * Compute real-time Server Health Score from actual S88 order history
 * (completion/stability rate & real average execution speed).
 */
function getServiceHealthMap() {
	const rows = all(
		`SELECT
			service_id,
			COUNT(*) AS total_orders,
			SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed_orders,
			SUM(CASE WHEN status IN ('Canceled', 'Cancelled') THEN 1 ELSE 0 END) AS canceled_orders,
			SUM(CASE WHEN status = 'Partial' THEN 1 ELSE 0 END) AS partial_orders,
			AVG(CASE
				WHEN status = 'Completed'
				THEN MAX(1, ROUND((julianday(updated_at) - julianday(created_at)) * 1440))
				ELSE NULL
			END) AS avg_minutes
		 FROM orders
		 WHERE created_at >= datetime('now', '-30 days')
		 GROUP BY service_id`,
	);

	const map = {};
	rows.forEach((r) => {
		const total = Number(r.total_orders || 0);
		const canceled = Number(r.canceled_orders || 0);
		const partial = Number(r.partial_orders || 0);
		const stable = Math.max(0, total - canceled - partial * 0.5);
		const successRate = total > 0 ? Math.max(0, Math.min(100, Math.round((stable / total) * 100))) : 99;
		const avgMinutes = r.avg_minutes ? Math.max(1, Math.round(Number(r.avg_minutes))) : null;

		let status = 'fast';
		let label = 'Ổn định';
		if (total >= 3 && successRate < 70) {
			status = 'issue';
			label = 'Hay lỗi / Nghẽn';
		} else if (total >= 3 && successRate < 90) {
			status = 'slow';
			label = 'Tải cao';
		}

		map[Number(r.service_id)] = {
			status,
			label,
			success_rate: successRate,
			avg_minutes: avgMinutes,
			sample_size: total,
		};
	});
	return map;
}

function getDefaultHealth() {
	return {
		status: 'fast',
		label: 'Ổn định',
		success_rate: 99,
		avg_minutes: null,
		sample_size: 0,
	};
}

/**
 * Append a changelog entry whenever an admin updates price, toggles status, or creates a service.
 */
function recordServiceChange({
	serviceId = null,
	providerServiceId = '',
	serviceName = '',
	platform = 'other',
	changeType = 'info',
	oldValue = '',
	newValue = '',
	note = '',
	skipSave = false,
}) {
	if (!serviceName) return;
	run(
		`INSERT INTO service_updates
		 (service_id, provider_service_id, service_name, platform, change_type, old_value, new_value, note)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		[
			serviceId ? Number(serviceId) : null,
			String(providerServiceId || ''),
			String(serviceName),
			String(platform || 'other'),
			String(changeType || 'info'),
			String(oldValue || ''),
			String(newValue || ''),
			String(note || ''),
		],
		{ skipSave },
	);
}

/**
 * Compute Net Profit Intelligence across SMM orders, Digital Resource orders, and VIP Subscriptions,
 * plus Top Profitable Services and Provider Reliability Scorecard.
 */
function getProfitAnalytics(days = 14) {
	const safeDays = Math.max(7, Math.min(90, Number(days) || 14));
	const dateFilter = `-${safeDays - 1} days`;

	const smmDaily = all(
		`SELECT substr(created_at, 1, 10) AS day,
		        SUM(charge) AS revenue,
		        SUM(provider_cost) AS cost,
		        COUNT(*) AS order_count
		 FROM orders
		 WHERE status NOT IN ('Canceled', 'Cancelled')
		   AND created_at >= datetime('now', ?)
		 GROUP BY substr(created_at, 1, 10)`,
		[dateFilter],
	);
	const resDaily = all(
		`SELECT substr(created_at, 1, 10) AS day,
		        SUM(total_price) AS revenue,
		        COUNT(*) AS order_count
		 FROM resource_orders
		 WHERE status = 'completed'
		   AND created_at >= datetime('now', ?)
		 GROUP BY substr(created_at, 1, 10)`,
		[dateFilter],
	);
	const vipDaily = all(
		`SELECT substr(created_at, 1, 10) AS day,
		        SUM(total_charge) AS revenue,
		        SUM(provider_cost) AS cost
		 FROM vip_subscriptions
		 WHERE status != 'canceled'
		   AND created_at >= datetime('now', ?)
		 GROUP BY substr(created_at, 1, 10)`,
		[dateFilter],
	);

	const smmMap = Object.fromEntries(smmDaily.map((r) => [r.day, r]));
	const resMap = Object.fromEntries(resDaily.map((r) => [r.day, r]));
	const vipMap = Object.fromEntries(vipDaily.map((r) => [r.day, r]));

	const categories = [];
	const revenueSeries = [];
	const costSeries = [];
	const profitSeries = [];
	let periodRevenue = 0;
	let periodCost = 0;

	for (let i = safeDays - 1; i >= 0; i -= 1) {
		const d = new Date(Date.now() - i * 86400000);
		const iso = d.toISOString().slice(0, 10);
		const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
			2,
			'0',
		)}`;
		const rev = Math.round(
			Number(smmMap[iso]?.revenue || 0) +
				Number(resMap[iso]?.revenue || 0) +
				Number(vipMap[iso]?.revenue || 0),
		);
		const cost = Math.round(Number(smmMap[iso]?.cost || 0) + Number(vipMap[iso]?.cost || 0));
		const prof = Math.max(0, rev - cost);
		categories.push(label);
		revenueSeries.push(rev);
		costSeries.push(cost);
		profitSeries.push(prof);
		periodRevenue += rev;
		periodCost += cost;
	}

	// Top profitable SMM services
	const topServices = all(
		`SELECT
			o.service_id,
			o.service_name,
			o.platform,
			COUNT(*) AS order_count,
			SUM(o.charge) AS revenue,
			SUM(o.provider_cost) AS cost,
			SUM(o.charge - o.provider_cost) AS profit
		 FROM orders o
		 WHERE o.status NOT IN ('Canceled', 'Cancelled')
		 GROUP BY o.service_id, o.service_name, o.platform
		 ORDER BY profit DESC
		 LIMIT 8`,
	).map((r) => {
		const rev = Math.round(Number(r.revenue || 0));
		const cost = Math.round(Number(r.cost || 0));
		const profit = Math.round(Number(r.profit || 0));
		return {
			service_id: r.service_id,
			service_name: r.service_name,
			platform: r.platform,
			order_count: Number(r.order_count || 0),
			revenue: rev,
			cost,
			profit,
			margin_percent: rev > 0 ? Math.round((profit / rev) * 100) : 0,
		};
	});

	// Provider reliability & margin scorecard
	const providerScorecard = all(
		`SELECT
			p.id,
			p.name,
			p.mode,
			COUNT(o.id) AS total_orders,
			SUM(CASE WHEN o.status IN ('Canceled', 'Cancelled') THEN 1 ELSE 0 END) AS canceled_orders,
			SUM(CASE WHEN o.status = 'Partial' THEN 1 ELSE 0 END) AS partial_orders,
			SUM(CASE WHEN o.status NOT IN ('Canceled', 'Cancelled') THEN o.charge ELSE 0 END) AS revenue,
			SUM(CASE WHEN o.status NOT IN ('Canceled', 'Cancelled') THEN o.provider_cost ELSE 0 END) AS cost
		 FROM api_providers p
		 LEFT JOIN orders o ON o.provider_id = p.id
		 GROUP BY p.id, p.name, p.mode
		 ORDER BY total_orders DESC, p.id ASC`,
	).map((r) => {
		const total = Number(r.total_orders || 0);
		const canceled = Number(r.canceled_orders || 0);
		const rev = Math.round(Number(r.revenue || 0));
		const cost = Math.round(Number(r.cost || 0));
		const cancelRate = total > 0 ? Math.round((canceled / total) * 100) : 0;
		return {
			id: r.id,
			name: r.name,
			mode: r.mode,
			total_orders: total,
			canceled_orders: canceled,
			partial_orders: Number(r.partial_orders || 0),
			cancel_rate: cancelRate,
			revenue: rev,
			profit: Math.max(0, rev - cost),
			health: cancelRate >= 25 && total >= 3 ? 'warning' : 'healthy',
		};
	});

	const periodProfit = Math.max(0, periodRevenue - periodCost);
	return {
		days: safeDays,
		summary: {
			revenue: periodRevenue,
			cost: periodCost,
			profit: periodProfit,
			margin_percent: periodRevenue > 0 ? Math.round((periodProfit / periodRevenue) * 100) : 0,
		},
		chart: {
			categories,
			revenue: revenueSeries,
			cost: costSeries,
			profit: profitSeries,
		},
		top_services: topServices,
		provider_scorecard: providerScorecard,
	};
}

module.exports = {
	getServiceHealthMap,
	getDefaultHealth,
	recordServiceChange,
	getProfitAnalytics,
};
