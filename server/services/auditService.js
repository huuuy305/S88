const { all, get, run } = require('../db');

/**
 * Immutable Admin & Security Audit Log service.
 * Records every sensitive administrative action (manual balance adjustments, deposit approvals,
 * exclusive giftcodes, password resets, account locks, security incidents) with IP & detail.
 */
function recordAuditLog({
	actorId = null,
	actorUsername = 'system',
	adminUser = null,
	action = 'unknown',
	targetType = '',
	targetId = '',
	summary = '',
	detail = null,
	details = null,
	ip = '',
	ipAddress = '',
	skipSave = false,
} = {}) {
	try {
		const resolvedActorId = actorId ?? adminUser?.id ?? null;
		const resolvedActorUsername =
			actorUsername && actorUsername !== 'system'
				? actorUsername
				: adminUser?.username || 'system';
		const resolvedDetail = detail !== null ? detail : details;
		const resolvedIp = ip || ipAddress || '';
		const detailJson =
			resolvedDetail && typeof resolvedDetail === 'object'
				? JSON.stringify(resolvedDetail)
				: String(resolvedDetail || '');
		run(
			`INSERT INTO admin_audit_logs
			 (actor_id, actor_username, action, target_type, target_id, summary, detail_json, ip)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			[
				resolvedActorId ? Number(resolvedActorId) : null,
				String(resolvedActorUsername || 'system').slice(0, 64),
				String(action || 'unknown').slice(0, 64),
				String(targetType || '').slice(0, 48),
				String(targetId ?? '').slice(0, 64),
				String(summary || '').slice(0, 300),
				detailJson.slice(0, 2000),
				String(resolvedIp).slice(0, 64),
			],
			{ skipSave },
		);
	} catch (_err) {
		// Audit logging must never break core financial mutations
	}
}

function listAuditLogs({ page = 1, limit = 30, action = '', q = '' } = {}) {
	const safeLimit = Math.max(5, Math.min(100, Number(limit) || 30));
	const safePage = Math.max(1, Number(page) || 1);
	const offset = (safePage - 1) * safeLimit;

	const clauses = [];
	const params = [];
	if (action && action !== 'all') {
		clauses.push('action = ?');
		params.push(String(action).trim());
	}
	const search = String(q || '').trim().toLowerCase();
	if (search) {
		clauses.push(
			'(LOWER(actor_username) LIKE ? OR LOWER(summary) LIKE ? OR LOWER(target_id) LIKE ? OR LOWER(action) LIKE ?)',
		);
		const like = `%${search}%`;
		params.push(like, like, like, like);
	}

	const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
	const totalRow = get(`SELECT COUNT(*) AS cnt FROM admin_audit_logs ${whereSql}`, params);
	const total = Number(totalRow?.cnt || 0);
	const logs = all(
		`SELECT * FROM admin_audit_logs ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
		[...params, safeLimit, offset],
	);

	return {
		logs,
		pagination: {
			page: safePage,
			limit: safeLimit,
			total,
			total_pages: Math.max(1, Math.ceil(total / safeLimit)),
		},
	};
}

module.exports = {
	recordAuditLog,
	listAuditLogs,
};
