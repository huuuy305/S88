const express = require('express');
const { all, get, run, execTransaction, getAllSettings, hasActiveLiveProvider } = require('../db');
const { requireAuth, sanitizeUser, getTierConfigMap } = require('../middleware/auth');
const {
	applyWalletDelta,
	getEffectiveDepositBonus,
	getVisiblePaymentChannels,
} = require('../services/walletService');
const {
	creditReferralCommission,
	getF1WelcomeBonusStatus,
	computeF1WelcomeBonus,
	applyF1WelcomeBonus,
} = require('../services/affiliateService');
const { getUserTierRetentionStatus } = require('../services/tierReviewService');
const { sanitizeOrderForCustomer } = require('../services/orderService');
const { maskUsername } = require('../services/leaderboardService');
const telegramService = require('../services/telegramService');
const { getLiveUsdtVndRate, applyUsdtRatePolicy } = require('../services/usdtRateService');
const { DEFAULT_CMS } = require('../config/cmsDefaults');

const router = express.Router();

function buildVietQrUrl({ bankId, accountNo, accountName, amount, transferCode }) {
	const params = new URLSearchParams();
	if (amount && Number(amount) > 0) params.set('amount', String(Math.round(Number(amount))));
	if (transferCode) params.set('addInfo', transferCode);
	if (accountName) params.set('accountName', accountName);
	return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(
		accountNo,
	)}-compact2.png?${params.toString()}`;
}

router.get('/summary', requireAuth, async (req, res) => {
	const settings = getAllSettings();
	const prefix = String(settings.deposit_prefix ?? 'S88').trim().toUpperCase();
	const transferCode = prefix
		? `${prefix} ${req.user.username.toUpperCase()}`
		: req.user.username.toUpperCase();
	const bonusPromo = getEffectiveDepositBonus(settings);

	const orderStats = get(
		`SELECT
			COUNT(*) AS total_orders,
			SUM(CASE WHEN status IN ('Pending', 'Processing', 'In progress') THEN 1 ELSE 0 END) AS active_orders,
			SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed_orders
		 FROM orders WHERE user_id = ?`,
		[req.user.id],
	);

	// 7-day daily spending series for dashboard ApexChart
	const dailyRows = all(
		`SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS orders, SUM(charge) AS spent
		 FROM orders
		 WHERE user_id = ? AND created_at >= datetime('now', '-6 days')
		 GROUP BY substr(created_at, 1, 10)
		 ORDER BY day ASC`,
		[req.user.id],
	);

	const days = [];
	const spentSeries = [];
	const orderSeries = [];
	const rowMap = {};
	dailyRows.forEach((r) => {
		rowMap[r.day] = r;
	});
	for (let i = 6; i >= 0; i -= 1) {
		const d = new Date(Date.now() - i * 86400000);
		const iso = d.toISOString().slice(0, 10);
		const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
		days.push(label);
		spentSeries.push(Math.round(Number(rowMap[iso]?.spent || 0)));
		orderSeries.push(Number(rowMap[iso]?.orders || 0));
	}

	const recentOrders = all(
		'SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 20',
		[req.user.id],
	).map(sanitizeOrderForCustomer);

	// Privacy-safe live system orders feed (masked username, zero private customer links or provider info)
	const systemRecentOrders = all(
		`SELECT o.id, o.platform, o.service_name, o.quantity, o.charge, o.status, o.created_at, u.username
		 FROM orders o
		 JOIN users u ON u.id = o.user_id
		 ORDER BY o.id DESC
		 LIMIT 20`,
	).map((o) => ({
		id: o.id,
		platform: o.platform,
		service_name: o.service_name,
		quantity: o.quantity,
		charge: o.charge,
		status: o.status,
		created_at: o.created_at,
		buyer_masked: maskUsername(o.username),
	}));
	const announcements = all(
		`SELECT id, title, content, level, category, badge_text, promo_code, cta_label, cta_url,
		        is_pinned, show_popup, show_on_home, is_active, expires_at, created_at, updated_at
		 FROM announcements
		 WHERE is_active = 1
		   AND (expires_at IS NULL OR expires_at = '' OR datetime(REPLACE(expires_at, 'T', ' ')) > datetime('now'))
		 ORDER BY is_pinned DESC, id DESC LIMIT 12`,
	);

	const visibleChannels = getVisiblePaymentChannels(settings);
	const primaryChannel = visibleChannels[0] || {
		id: 'ch_primary',
		type: 'bank',
		bank_id: settings.bank_id || 'VCB',
		bank_name: settings.bank_name || 'Vietcombank',
		account_no: settings.bank_account_no || '',
		account_name: settings.bank_account_name || '',
		note: '',
		qr_image_url: '',
		is_active: true,
	};

	const bankInfo = {
		bank_id: primaryChannel.bank_id,
		bank_name: primaryChannel.bank_name,
		bank_account_no: primaryChannel.account_no,
		bank_account_name: primaryChannel.account_name,
		channels: visibleChannels,
		transfer_code: transferCode,
		bonus_percent: bonusPromo.effective_percent,
		bonus_promo: bonusPromo,
		min_amount: Number(settings.deposit_min_amount || 10000),
		provider_mode: hasActiveLiveProvider() ? 'live' : 'demo',
		webhook_enabled: settings.webhook_enabled === '1',
		webhook_provider: settings.webhook_provider || 'sepay',
	};

	const tierMap = getTierConfigMap();
	const tierOrder = ['member', 'ctv', 'agency', 'npp'];
	const currentIdx = tierOrder.indexOf(req.user.tier);
	const nextTierKey = currentIdx >= 0 && currentIdx < tierOrder.length - 1 ? tierOrder[currentIdx + 1] : null;
	const nextTier = nextTierKey ? tierMap[nextTierKey] : null;

	const configuredUsdtRate = Number(settings.usdt_rate_vnd || 25500);
	const configuredUsdtMode = String(settings.usdt_rate_mode || 'auto_spread');
	const configuredUsdtSpread =
		settings.usdt_rate_spread_vnd !== undefined &&
		String(settings.usdt_rate_spread_vnd).trim() !== ''
			? Number(settings.usdt_rate_spread_vnd)
			: -300;
	const configuredUsdtBonus =
		settings.usdt_bonus_percent !== undefined && String(settings.usdt_bonus_percent).trim() !== ''
			? Number(settings.usdt_bonus_percent)
			: 0;
	const rawMarketQuote =
		settings.usdt_enabled === '1'
			? await getLiveUsdtVndRate({ fallbackRate: configuredUsdtRate })
			: {
					rate_vnd: configuredUsdtRate,
					buy_vnd: configuredUsdtRate,
					sell_vnd: configuredUsdtRate,
					source: 'Cấu hình S88',
					is_live: false,
					updated_at: null,
			  };
	const liveMarketQuote = applyUsdtRatePolicy(rawMarketQuote, {
		mode: configuredUsdtMode,
		spreadVnd: configuredUsdtSpread,
		manualRate: configuredUsdtRate,
	});

	return res.json({
		user: sanitizeUser(req.user),
		order_stats: {
			total_orders: Number(orderStats?.total_orders || 0),
			active_orders: Number(orderStats?.active_orders || 0),
			completed_orders: Number(orderStats?.completed_orders || 0),
		},
		chart: {
			categories: days,
			spent: spentSeries,
			orders: orderSeries,
		},
		bank: {
			...bankInfo,
			deposit_notice:
				settings.deposit_notice && String(settings.deposit_notice).trim() !== ''
					? settings.deposit_notice
					: DEFAULT_CMS.deposit_notice,
			default_qr_url: buildVietQrUrl({
				bankId: bankInfo.bank_id,
				accountNo: bankInfo.bank_account_no,
				accountName: bankInfo.bank_account_name,
				amount: 100000,
				transferCode,
			}),
		},
		crypto: {
			enabled: settings.usdt_enabled === '1',
			wallet_trc20: settings.usdt_wallet_trc20 || '',
			wallet_bep20: settings.usdt_wallet_bep20 || '',
			rate_vnd: liveMarketQuote.rate_vnd || configuredUsdtRate,
			rate_raw_vnd: liveMarketQuote.rate_raw_vnd || liveMarketQuote.rate_vnd,
			rate_spread_vnd: liveMarketQuote.rate_spread_vnd ?? configuredUsdtSpread,
			rate_mode: liveMarketQuote.rate_mode || configuredUsdtMode,
			rate_buy_vnd: liveMarketQuote.buy_vnd || liveMarketQuote.rate_vnd,
			rate_sell_vnd: liveMarketQuote.sell_vnd || liveMarketQuote.rate_vnd,
			rate_source: liveMarketQuote.source,
			rate_is_live: Boolean(liveMarketQuote.is_live),
			rate_updated_at: liveMarketQuote.updated_at,
			bonus_percent: configuredUsdtBonus,
			min_amount: Number(settings.usdt_min_amount || 5),
		},
		next_tier: nextTier,
		tiers: Object.values(tierMap),
		tier_retention: getUserTierRetentionStatus(req.user, settings),
		f1_welcome_bonus: getF1WelcomeBonusStatus(req.user, settings),
		recent_orders: recentOrders,
		system_recent_orders: systemRecentOrders,
		announcements,
	});
});

router.get('/usdt-rate', requireAuth, async (req, res) => {
	try {
		const settings = getAllSettings();
		const fallbackRate = Number(settings.usdt_rate_vnd || 25500);
		const mode = String(settings.usdt_rate_mode || 'auto_spread');
		const spreadVnd =
			settings.usdt_rate_spread_vnd !== undefined &&
			String(settings.usdt_rate_spread_vnd).trim() !== ''
				? Number(settings.usdt_rate_spread_vnd)
				: -300;
		const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
		const rawQuote = await getLiveUsdtVndRate({ fallbackRate, forceRefresh });
		const quote = applyUsdtRatePolicy(rawQuote, {
			mode,
			spreadVnd,
			manualRate: fallbackRate,
		});
		return res.json({ quote });
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.get('/deposits', requireAuth, (req, res) => {
	const deposits = all('SELECT * FROM deposits WHERE user_id = ? ORDER BY id DESC LIMIT 100', [
		req.user.id,
	]);
	return res.json({ deposits });
});

router.post('/deposits', requireAuth, async (req, res) => {
	try {
		const settings = getAllSettings();
		const rawMethod = String(req.body.method || 'vietqr').toLowerCase();
		const visibleChannels = getVisiblePaymentChannels(settings);
		const requestedChannelId = String(req.body.channel_id || '').trim();
		const selectedChannel =
			(requestedChannelId && visibleChannels.find((c) => c.id === requestedChannelId)) ||
			visibleChannels[0] ||
			null;
		const method =
			rawMethod === 'usdt'
				? 'usdt'
				: rawMethod === 'momo' || selectedChannel?.type === 'momo'
				? 'momo'
				: 'vietqr';
		const prefix = String(settings.deposit_prefix ?? 'S88').trim().toUpperCase();
		const transferCode = prefix
			? `${prefix} ${req.user.username.toUpperCase()}`
			: req.user.username.toUpperCase();
		const note = String(req.body.note || '').trim();
		const isDemoInstant = !!req.body.demo_instant && !hasActiveLiveProvider();
		const bonusPromo = getEffectiveDepositBonus(settings);

		let amount = 0;
		let bonus = 0;
		let bankName = selectedChannel?.bank_name || settings.bank_name || 'Vietcombank';
		const channelAccountNo = selectedChannel?.account_no || settings.bank_account_no || '';
		let usdtAmount = 0;
		let network = '';
		let txHash = '';

		if (method === 'usdt') {
			if (settings.usdt_enabled !== '1') {
				return res.status(400).json({ error: 'Cổng nạp USDT Crypto hiện đang tạm tắt.' });
			}
			usdtAmount = Number(req.body.usdt_amount || 0);
			const minUsdt = Number(settings.usdt_min_amount || 5);
			const fallbackUsdtRate = Number(settings.usdt_rate_vnd || 25500);
			const rawQuote = await getLiveUsdtVndRate({ fallbackRate: fallbackUsdtRate });
			const liveQuote = applyUsdtRatePolicy(rawQuote, {
				mode: String(settings.usdt_rate_mode || 'auto_spread'),
				spreadVnd:
					settings.usdt_rate_spread_vnd !== undefined &&
					String(settings.usdt_rate_spread_vnd).trim() !== ''
						? Number(settings.usdt_rate_spread_vnd)
						: -300,
				manualRate: fallbackUsdtRate,
			});
			const rateVnd = Number(liveQuote.rate_vnd || fallbackUsdtRate);
			const cryptoBonusPct =
				settings.usdt_bonus_percent !== undefined &&
				String(settings.usdt_bonus_percent).trim() !== ''
					? Number(settings.usdt_bonus_percent)
					: 0;
			network = String(req.body.network || 'TRC20').toUpperCase() === 'BEP20' ? 'BEP20' : 'TRC20';
			const activeWallet =
				network === 'BEP20'
					? String(settings.usdt_wallet_bep20 || '').trim()
					: String(settings.usdt_wallet_trc20 || '').trim();
			if (!activeWallet) {
				return res.status(400).json({
					error: `Mạng USDT (${network}) hiện chưa cấu hình địa chỉ ví nhận. Vui lòng chọn mạng khả dụng.`,
				});
			}
			txHash = String(req.body.tx_hash || '').trim();

			if (!Number.isFinite(usdtAmount) || usdtAmount < minUsdt) {
				return res.status(400).json({ error: `Số lượng nạp USDT tối thiểu là ${minUsdt} USDT.` });
			}
			if (usdtAmount > 50000) {
				return res.status(400).json({ error: 'Số lượng nạp mỗi giao dịch tối đa 50.000 USDT.' });
			}
			if (!isDemoInstant && txHash.length < 8) {
				return res.status(400).json({ error: 'Vui lòng nhập mã giao dịch (TxHash / TxID) để đối soát.' });
			}
			amount = Math.round(usdtAmount * rateVnd);
			bonus = Math.round((amount * cryptoBonusPct) / 100);
			bankName = `USDT (${network})`;
		} else {
			amount = Math.round(Number(req.body.amount || 0));
			const minAmount = Number(settings.deposit_min_amount || 10000);
			if (!Number.isFinite(amount) || amount < minAmount) {
				return res.status(400).json({
					error: `Số tiền nạp tối thiểu là ${minAmount.toLocaleString('vi-VN')} đ.`,
				});
			}
			if (amount > 1000000000) {
				return res.status(400).json({
					error: 'Số tiền nạp mỗi giao dịch không vượt quá 1.000.000.000 đ.',
				});
			}
			bonus = Math.round((amount * bonusPromo.effective_percent) / 100);
		}

		// Anti-spam guard for pending deposit notifications (prevents Telegram flooding!)
		if (!isDemoInstant) {
			const recentPending = get(
				`SELECT id, amount, created_at FROM deposits
				 WHERE user_id = ? AND status = 'pending'
				 ORDER BY id DESC LIMIT 1`,
				[req.user.id],
			);
			if (recentPending && recentPending.created_at) {
				const createdMs = new Date(
					String(recentPending.created_at).includes('T')
						? recentPending.created_at
						: `${String(recentPending.created_at).replace(' ', 'T')}Z`,
				).getTime();
				const elapsedSec = Number.isNaN(createdMs)
					? 999
					: Math.floor((Date.now() - createdMs) / 1000);
				if (elapsedSec < 60) {
					const waitSec = Math.max(1, 60 - elapsedSec);
					return res.status(429).json({
						error: `Yêu cầu nạp trước của bạn đang được đối soát tự động. Vui lòng chờ ${waitSec} giây trước khi gửi lại.`,
						retry_after: waitSec,
					});
				}
				// Prevent duplicate pending spam of exact same amount within 10 minutes
				if (elapsedSec < 600 && Number(recentPending.amount) === amount) {
					return res.status(429).json({
						error: `Giao dịch nạp ${amount.toLocaleString('vi-VN')} đ của bạn đang trong hàng đợi đối soát. Hệ thống sẽ tự động cộng số dư ngay khi hoàn tất.`,
						retry_after: 60,
					});
				}
			}

			const pendingCountRow = get(
				"SELECT COUNT(*) AS cnt FROM deposits WHERE user_id = ? AND status = 'pending'",
				[req.user.id],
			);
			if (Number(pendingCountRow?.cnt || 0) >= 2) {
				return res.status(429).json({
					error: 'Bạn đang có giao dịch nạp chờ đối soát. Vui lòng đợi hệ thống xử lý xong trước khi gửi thêm yêu cầu mới.',
					retry_after: 60,
				});
			}
		}

		const depositId = execTransaction(() => {
			const status = isDemoInstant ? 'approved' : 'pending';
			const depNote =
				method === 'usdt'
					? note || `Nạp ${usdtAmount} USDT (${network})${txHash ? ` · TxHash: ${txHash}` : ''}`
					: isDemoInstant
					? note || 'Nạp thử tức thì (Chế độ Demo)'
					: note ||
					  (method === 'momo'
							? `Khách xác nhận đã chuyển Ví MoMo (${channelAccountNo})`
							: `Khách xác nhận đã chuyển khoản ${bankName}${
									channelAccountNo ? ` (${channelAccountNo})` : ''
							  }`);
			const depRes = run(
				`INSERT INTO deposits (user_id, amount, bonus, method, bank_name, transfer_code, usdt_amount, network, tx_hash, status, note)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				[
					req.user.id,
					amount,
					bonus,
					method,
					bankName,
					method === 'usdt' ? `${usdtAmount} USDT (${network})` : transferCode,
					usdtAmount,
					network,
					txHash,
					status,
					depNote,
				],
				{ skipSave: true },
			);

			if (isDemoInstant) {
				const preUser = get(
					'SELECT id, referred_by, total_deposited, f1_welcome_bonus_claimed FROM users WHERE id = ?',
					[req.user.id],
				);
				const preparedF1Bonus = computeF1WelcomeBonus(preUser, amount, settings);

				applyWalletDelta({
					userId: req.user.id,
					type: 'deposit',
					delta: amount + bonus,
					countAsDepositAmount: amount,
					description:
						method === 'usdt'
							? `Nạp USDT (${network}) #${depRes.lastInsertRowid} (${usdtAmount} USDT)${
									bonus > 0 ? ` + thưởng ${bonus.toLocaleString('vi-VN')} đ` : ''
							  }`
							: `Nạp tiền VietQR #${depRes.lastInsertRowid} (${transferCode})${
									bonus > 0 ? ` + thưởng ${bonus.toLocaleString('vi-VN')} đ` : ''
							  }`,
					refId: `DEP-${depRes.lastInsertRowid}`,
					inTransaction: true,
				});
				if (preparedF1Bonus) {
					applyF1WelcomeBonus({
						userId: req.user.id,
						depositId: depRes.lastInsertRowid,
						preparedBonus: preparedF1Bonus,
						inTransaction: true,
					});
				}
				creditReferralCommission({
					depositorUserId: req.user.id,
					depositId: depRes.lastInsertRowid,
					depositAmount: amount,
					inTransaction: true,
				});
			}

			return depRes.lastInsertRowid;
		});

		const deposit = get('SELECT * FROM deposits WHERE id = ?', [depositId]);
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);

		if (isDemoInstant) {
			telegramService.notifyDeposit({
				username: req.user.username,
				amount,
				bonus,
				source: method === 'usdt' ? `USDT ${network} (Demo tức thì)` : 'VietQR (Demo tức thì)',
				transferCode: method === 'usdt' ? `${usdtAmount} USDT` : transferCode,
			});
		} else {
			const explorerUrl =
				method === 'usdt' && txHash
					? network === 'BEP20'
						? `https://bscscan.com/tx/${txHash}`
						: `https://tronscan.org/#/transaction/${txHash}`
					: '';
			telegramService.notifyPendingDeposit({
				depositId,
				username: req.user.username,
				amount,
				bonus,
				bankName:
					method === 'usdt'
						? `USDT (${network})`
						: `${bankName}${channelAccountNo ? ` (${channelAccountNo})` : ''}`,
				transferCode: method === 'usdt' ? `${usdtAmount} USDT · ${txHash}` : transferCode,
				note: explorerUrl ? `${note ? `${note} | ` : ''}Kiểm tra on-chain: ${explorerUrl}` : note,
			});
		}

		return res.status(201).json({
			deposit,
			user: sanitizeUser(updatedUser),
			message: isDemoInstant
				? `Đã cộng ${(amount + bonus).toLocaleString('vi-VN')} đ vào ví (chế độ Demo)!`
				: method === 'usdt'
				? `Đã tiếp nhận giao dịch nạp ${usdtAmount} USDT (${network}) ≈ ${(amount + bonus).toLocaleString(
						'vi-VN',
				  )} đ. Hệ thống đang tự động đối soát trên Blockchain!`
				: `Đã tiếp nhận giao dịch nạp ${amount.toLocaleString('vi-VN')} đ. Hệ thống đang tự động đối soát và cộng số dư vào ví của bạn!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.get('/transactions', requireAuth, (req, res) => {
	const transactions = all(
		'SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 150',
		[req.user.id],
	);
	return res.json({ transactions });
});

module.exports = router;
