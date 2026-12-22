const { all, get, run, execTransaction } = require('../db');
const { getEffectiveRate, getTierConfigMap } = require('../middleware/auth');
const { applyWalletDelta } = require('./walletService');
const { encryptSecret, decryptSecret } = require('./cryptoVault');
const { recordAuditLog } = require('./auditService');
const telegramService = require('./telegramService');

const VALID_ADAPTERS = ['cmsnt_shopclone', 'taphoammo', 'generic_json', 'mock_sandbox'];
const VALID_SOURCE_MODES = ['local_only', 'hybrid', 'api_only'];

function parseConfigJson(raw) {
	if (!raw) return {};
	if (typeof raw === 'object') return raw;
	try {
		const parsed = JSON.parse(String(raw));
		return parsed && typeof parsed === 'object' ? parsed : {};
	} catch {
		return {};
	}
}

function getByPath(obj, dotPath) {
	if (!obj || !dotPath) return undefined;
	return String(dotPath)
		.split('.')
		.reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj);
}

function isLowBalanceError(msg) {
	const s = String(msg || '').toLowerCase();
	return (
		s.includes('insufficient') ||
		s.includes('not enough') ||
		s.includes('low balance') ||
		s.includes('no balance') ||
		s.includes('không đủ tiền') ||
		s.includes('số dư không đủ') ||
		s.includes('hết tiền') ||
		s.includes('nạp thêm')
	);
}

function isOutOfStockError(msg) {
	const s = String(msg || '').toLowerCase();
	return (
		s.includes('out of stock') ||
		s.includes('hết hàng') ||
		s.includes('không đủ hàng') ||
		s.includes('số lượng không đủ') ||
		s.includes('sold out')
	);
}

function joinUrl(base, subPath) {
	const cleanBase = String(base || '')
		.trim()
		.replace(/\/+$/, '');
	const cleanPath = String(subPath || '').trim();
	if (!cleanPath) return cleanBase;
	if (/^https?:\/\//i.test(cleanPath)) return cleanPath;
	return `${cleanBase}/${cleanPath.replace(/^\/+/, '')}`;
}

function sanitizeProviderForAdmin(row) {
	if (!row) return null;
	const rawKey = row.api_key ? decryptSecret(row.api_key) : '';
	return {
		id: row.id,
		name: row.name,
		adapter_type: row.adapter_type || 'cmsnt_shopclone',
		api_url: row.api_url || '',
		username: row.username || '',
		has_key: Boolean(rawKey),
		api_key_preview: rawKey ? `${rawKey.slice(0, 4)}••••${rawKey.slice(-4)}` : '',
		currency: row.currency || 'VND',
		exchange_rate: Number(row.exchange_rate || 1),
		balance: Number(row.balance || 0),
		is_active: Boolean(row.is_active),
		config: parseConfigJson(row.config_json),
		linked_products: Number(row.linked_products || 0),
		last_synced_at: row.last_synced_at || '',
		last_error: row.last_error || '',
		created_at: row.created_at,
		updated_at: row.updated_at,
	};
}

function getActiveProviderMap() {
	const rows = all('SELECT * FROM resource_api_providers WHERE is_active = 1');
	const map = new Map();
	rows.forEach((r) => map.set(Number(r.id), r));
	return map;
}

/**
 * Computes exact customer-visible stock using the Hybrid Invariant:
 * - local_only: local_stock
 * - api_only:   api_stock (only when linked provider is active)
 * - hybrid:     local_stock + api_stock  --> NEVER reports out of stock while EITHER source has inventory!
 * - manual_fulfill: unlimited (0 stock number, handled manually on demand)
 */
function computeProductStockInfo(product, activeProviderMap) {
	const deliveryType = product.delivery_type === 'manual_fulfill' ? 'manual_fulfill' : 'instant_stock';
	const sourceMode = VALID_SOURCE_MODES.includes(product.source_mode)
		? product.source_mode
		: 'local_only';
	const localStock = Math.max(0, Number(product.local_stock ?? product.available_stock ?? product.stock_count ?? 0));

	const providerId = product.api_provider_id ? Number(product.api_provider_id) : null;
	const provider = providerId && activeProviderMap ? activeProviderMap.get(providerId) : null;
	const hasActiveApiLink = Boolean(provider && String(product.remote_product_id || '').trim());

	const apiStock =
		deliveryType !== 'manual_fulfill' &&
		(sourceMode === 'hybrid' || sourceMode === 'api_only') &&
		hasActiveApiLink
			? Math.max(0, Number(product.remote_stock || 0))
			: 0;

	let effectiveStock = localStock;
	if (deliveryType === 'manual_fulfill') {
		effectiveStock = 0;
	} else if (sourceMode === 'api_only') {
		effectiveStock = apiStock;
	} else if (sourceMode === 'hybrid') {
		effectiveStock = localStock + apiStock;
	}

	return {
		delivery_type: deliveryType,
		source_mode: sourceMode,
		local_stock: localStock,
		api_stock: apiStock,
		effective_stock: effectiveStock,
		has_active_api: hasActiveApiLink,
		provider_name: provider ? provider.name : '',
	};
}

function extractLineItemsFromPayload(payload, itemsPath = '') {
	if (!payload) return [];
	let target = itemsPath ? getByPath(payload, itemsPath) : undefined;
	if (target === undefined) {
		target =
			payload.data?.accounts ??
			payload.data?.items ??
			payload.data?.products ??
			payload.data?.proxies ??
			payload.accounts ??
			payload.items ??
			payload.products ??
			payload.proxies ??
			payload.list ??
			payload.data;
	}
	if (typeof target === 'string') {
		return target
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter(Boolean);
	}
	if (Array.isArray(target)) {
		return target
			.map((entry) => {
				if (typeof entry === 'string') return entry.trim();
				if (entry && typeof entry === 'object') {
					if (entry.account) return String(entry.account).trim();
					if (entry.content) return String(entry.content).trim();
					if (entry.product) return String(entry.product).trim();
					if (entry.proxy) return String(entry.proxy).trim();
					if (entry.value) return String(entry.value).trim();
					if (entry.ip && entry.port) {
						return entry.user
							? `${entry.ip}:${entry.port}:${entry.user}:${entry.pass || entry.password || ''}`
							: `${entry.ip}:${entry.port}`;
					}
					return JSON.stringify(entry);
				}
				return '';
			})
			.filter(Boolean);
	}
	return [];
}

async function fetchJsonSafe(url, options = {}) {
	const res = await fetch(url, {
		...options,
		signal:
			typeof AbortSignal !== 'undefined' && AbortSignal.timeout
				? AbortSignal.timeout(18000)
				: undefined,
	});
	const text = await res.text();
	let json = null;
	try {
		json = JSON.parse(text);
	} catch {
		json = { raw: text };
	}
	return { ok: res.ok, status: res.status, json, text };
}

/**
 * Fetches remote product catalog + live stock + balance from an external Resource API Provider.
 */
async function fetchRemoteCatalog(providerRow) {
	const adapter = providerRow.adapter_type || 'cmsnt_shopclone';
	const apiKey = decryptSecret(providerRow.api_key || '');
	const cfg = parseConfigJson(providerRow.config_json);
	const exchangeRate = Math.max(0.0001, Number(providerRow.exchange_rate || 1));

	// 1. Built-in Live Sandbox Adapter (for safe local testing of Hybrid local+API split)
	if (adapter === 'mock_sandbox') {
		const linked = all('SELECT * FROM resource_products WHERE api_provider_id = ?', [providerRow.id]);
		const items = linked.map((p) => ({
			remote_id: String(p.remote_product_id || `MOCK-${p.id}`),
			name: p.name,
			category: p.category,
			stock: Math.max(0, Number(p.remote_stock || 25)),
			price_raw: Number(p.remote_cost_price || Math.round(Number(p.price || 20000) * 0.65)),
			price_vnd: Math.round(
				Number(p.remote_cost_price || Math.round(Number(p.price || 20000) * 0.65)) * exchangeRate,
			),
		}));
		return {
			balance: Number(providerRow.balance || 0),
			products: items,
		};
	}

	// 2. CMSNT / ShopClone Standard (Vietnam Via / Clone / Mail shops)
	if (adapter === 'cmsnt_shopclone') {
		const productsUrl = new URL(joinUrl(providerRow.api_url, cfg.products_path || '/api/products.php'));
		if (apiKey) productsUrl.searchParams.set('api_key', apiKey);
		const resp = await fetchJsonSafe(productsUrl.toString(), { method: 'GET' });
		if (!resp.ok) {
			throw new Error(resp.json?.msg || resp.json?.message || `HTTP ${resp.status} khi tải kho CMSNT`);
		}
		const payload = resp.json || {};
		if (payload.status === 'error' || payload.status === false) {
			throw new Error(payload.msg || payload.message || 'API nguồn trả về lỗi.');
		}

		const flat = [];
		const cats = Array.isArray(payload.categories)
			? payload.categories
			: Array.isArray(payload.data?.categories)
			? payload.data.categories
			: null;
		if (cats) {
			cats.forEach((cat) => {
				const list = Array.isArray(cat.products) ? cat.products : [];
				list.forEach((p) => {
					const rawPrice = Number(p.price || p.amount || 0);
					flat.push({
						remote_id: String(p.id ?? p.product_id ?? ''),
						name: String(p.name || p.title || `SP #${p.id}`),
						category: String(cat.name || p.category || ''),
						stock: Math.max(0, Math.round(Number(p.amount ?? p.stock ?? p.quantity ?? 0))),
						price_raw: rawPrice,
						price_vnd: Math.round(rawPrice * exchangeRate),
					});
				});
			});
		} else {
			const list = Array.isArray(payload.products)
				? payload.products
				: Array.isArray(payload.data)
				? payload.data
				: [];
			list.forEach((p) => {
				const rawPrice = Number(p.price || 0);
				flat.push({
					remote_id: String(p.id ?? p.product_id ?? ''),
					name: String(p.name || p.title || `SP #${p.id}`),
					category: String(p.category || ''),
					stock: Math.max(0, Math.round(Number(p.amount ?? p.stock ?? p.quantity ?? 0))),
					price_raw: rawPrice,
					price_vnd: Math.round(rawPrice * exchangeRate),
				});
			});
		}

		let balance = Number(providerRow.balance || 0);
		if (payload.balance !== undefined) {
			balance = Number(payload.balance || 0);
		} else if (cfg.balance_path || apiKey) {
			try {
				const balUrl = new URL(joinUrl(providerRow.api_url, cfg.balance_path || '/api/profile.php'));
				if (apiKey) balUrl.searchParams.set('api_key', apiKey);
				const bResp = await fetchJsonSafe(balUrl.toString(), { method: 'GET' });
				if (bResp.ok && bResp.json) {
					const bVal = bResp.json.money ?? bResp.json.balance ?? bResp.json.data?.money ?? bResp.json.data?.balance;
					if (bVal !== undefined && Number.isFinite(Number(bVal))) {
						balance = Number(bVal);
					}
				}
			} catch {
				// non-fatal if profile endpoint differs
			}
		}

		return { balance, products: flat.filter((x) => x.remote_id) };
	}

	// 3. TaphoaMMO Standard API (per-kiosk stock polling via linked remote_product_id tokens)
	if (adapter === 'taphoammo') {
		const linked = all(
			"SELECT * FROM resource_products WHERE api_provider_id = ? AND remote_product_id != ''",
			[providerRow.id],
		);
		const results = [];
		for (const p of linked) {
			const url = new URL(joinUrl(providerRow.api_url, cfg.products_path || '/api/getStock'));
			url.searchParams.set('kioskToken', String(p.remote_product_id).trim());
			if (apiKey) url.searchParams.set('userToken', apiKey);
			const resp = await fetchJsonSafe(url.toString(), { method: 'GET' });
			if (resp.ok && resp.json && (resp.json.success === 'true' || resp.json.success === true)) {
				const rawPrice = Number(resp.json.price || p.remote_cost_price || 0);
				results.push({
					remote_id: String(p.remote_product_id).trim(),
					name: String(resp.json.name || p.name),
					category: p.category,
					stock: Math.max(0, Math.round(Number(resp.json.stock || 0))),
					price_raw: rawPrice,
					price_vnd: Math.round(rawPrice * exchangeRate),
				});
			}
		}
		return { balance: Number(providerRow.balance || 0), products: results };
	}

	// 4. Generic Customizable JSON API (ProxyVN, ZingProxy, WebShare, custom shops)
	const headers = { Accept: 'application/json' };
	const authMode = cfg.auth_mode || 'query';
	const authKeyName = cfg.auth_key_name || 'api_key';
	const url = new URL(joinUrl(providerRow.api_url, cfg.products_path || '/api/products'));
	if (apiKey) {
		if (authMode === 'bearer') headers.Authorization = `Bearer ${apiKey}`;
		else if (authMode === 'header') headers[authKeyName] = apiKey;
		else url.searchParams.set(authKeyName, apiKey);
	}
	const resp = await fetchJsonSafe(url.toString(), { method: 'GET', headers });
	if (!resp.ok) {
		throw new Error(resp.json?.message || resp.json?.error || `HTTP ${resp.status} khi đồng bộ API`);
	}
	const payload = resp.json || {};
	const rawList = cfg.products_list_field
		? getByPath(payload, cfg.products_list_field)
		: Array.isArray(payload)
		? payload
		: payload.data || payload.products || payload.items || [];
	const list = Array.isArray(rawList) ? rawList : [];

	const idField = cfg.remote_id_field || 'id';
	const stockField = cfg.stock_field || 'stock';
	const priceField = cfg.price_field || 'price';
	const nameField = cfg.name_field || 'name';

	const mapped = list
		.map((item) => {
			const rid = String(item[idField] ?? item.id ?? item.product_id ?? '').trim();
			const rawPrice = Number(item[priceField] ?? item.price ?? item.cost ?? 0);
			return {
				remote_id: rid,
				name: String(item[nameField] ?? item.name ?? item.title ?? `#${rid}`),
				category: String(item.category || ''),
				stock: Math.max(0, Math.round(Number(item[stockField] ?? item.stock ?? item.amount ?? item.quantity ?? 0))),
				price_raw: rawPrice,
				price_vnd: Math.round(rawPrice * exchangeRate),
			};
		})
		.filter((x) => x.remote_id);

	let balance = Number(providerRow.balance || 0);
	const rawBal = payload.balance ?? payload.money ?? payload.data?.balance;
	if (rawBal !== undefined && Number.isFinite(Number(rawBal))) {
		balance = Number(rawBal);
	}
	return { balance, products: mapped };
}

/**
 * Purchases `quantity` items from an external Resource API Provider.
 * Returns { items: string[], order_ref: string, unit_cost: number, remaining_balance?: number }
 */
async function purchaseFromResourceProvider(providerRow, product, quantity) {
	const adapter = providerRow.adapter_type || 'cmsnt_shopclone';
	const apiKey = decryptSecret(providerRow.api_key || '');
	const cfg = parseConfigJson(providerRow.config_json);
	const exchangeRate = Math.max(0.0001, Number(providerRow.exchange_rate || 1));
	const remoteId = String(product.remote_product_id || '').trim();
	if (!remoteId) {
		throw new Error('Sản phẩm chưa gắn ID sản phẩm từ nguồn API.');
	}

	// 1. Built-in Sandbox Provider (realistic live test with real balance check!)
	if (adapter === 'mock_sandbox') {
		const unitCost = Math.max(
			0,
			Math.round(Number(product.remote_cost_price || product.cost_price || Math.round(product.price * 0.65))),
		);
		const totalCostNeeded = unitCost * quantity;
		const currentBal = Number(providerRow.balance || 0);
		if (currentBal < totalCostNeeded) {
			throw Object.assign(
				new Error(`Số dư nguồn Sandbox không đủ (cần ${totalCostNeeded}đ, hiện còn ${currentBal}đ)`),
				{ isLowBalance: true, estimatedCost: totalCostNeeded },
			);
		}
		if (Number(product.remote_stock || 0) < quantity) {
			throw Object.assign(new Error('Nguồn API Sandbox hiện không đủ hàng.'), { isOutOfStock: true });
		}
		const batchTag = Date.now().toString(36).toUpperCase();
		const isProxy =
			String(product.group_slug || '').toLowerCase() === 'proxy' ||
			/proxy|ipv4|ipv6/i.test(product.name || '');
		const items = Array.from({ length: quantity }, (_, i) =>
			isProxy
				? `103.${120 + (i % 80)}.${45 + (i % 50)}.${10 + i}:8080:s88api_${batchTag}_${i + 1}:PxPass@${batchTag}`
				: `100099${Date.now().toString().slice(-6)}${i + 1}|ApiPass#${batchTag}|2FA_${batchTag}_${i + 1}|api_${i + 1}@source.local`,
		);
		const nextBalance = Math.max(0, currentBal - totalCostNeeded);
		run("UPDATE resource_api_providers SET balance = ?, updated_at = datetime('now') WHERE id = ?", [
			nextBalance,
			providerRow.id,
		]);
		return {
			items,
			order_ref: `API-SBX-${batchTag}`,
			unit_cost: unitCost,
			remaining_balance: nextBalance,
		};
	}

	// 2. CMSNT / ShopClone Standard Purchase
	if (adapter === 'cmsnt_shopclone') {
		const buyUrl = joinUrl(providerRow.api_url, cfg.buy_path || '/api/buy_product');
		const form = new URLSearchParams();
		form.set('action', cfg.buy_action || 'buyProduct');
		form.set(cfg.product_id_field || 'id', remoteId);
		form.set(cfg.qty_field || 'amount', String(quantity));
		if (apiKey) form.set(cfg.auth_key_name || 'api_key', apiKey);
		if (providerRow.username) form.set('username', providerRow.username);

		const resp = await fetchJsonSafe(buyUrl, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
			body: form.toString(),
		});
		const payload = resp.json || {};
		const errMsg = payload.msg || payload.message || payload.error || '';
		if (!resp.ok || payload.status === 'error' || payload.status === false) {
			throw Object.assign(new Error(errMsg || `Lỗi mua hàng từ nguồn API (HTTP ${resp.status})`), {
				isLowBalance: isLowBalanceError(errMsg),
				isOutOfStock: isOutOfStockError(errMsg),
				estimatedCost: Math.round(Number(product.remote_cost_price || 0) * quantity),
			});
		}
		const items = extractLineItemsFromPayload(payload, cfg.items_field || '');
		if (items.length < quantity) {
			throw new Error(`Nguồn API trả thiếu số lượng (${items.length}/${quantity}).`);
		}
		const totalRaw = Number(payload.total_price ?? payload.price ?? 0);
		const unitCost =
			totalRaw > 0
				? Math.round((totalRaw / quantity) * exchangeRate)
				: Math.round(Number(product.remote_cost_price || product.cost_price || 0));
		return {
			items: items.slice(0, quantity),
			order_ref: String(payload.trans_id || payload.order_id || payload.id || `API-${Date.now()}`),
			unit_cost: unitCost,
		};
	}

	// 3. TaphoaMMO Standard Purchase (buyProducts -> getProducts)
	if (adapter === 'taphoammo') {
		const buyUrl = new URL(joinUrl(providerRow.api_url, cfg.buy_path || '/api/buyProducts'));
		buyUrl.searchParams.set('kioskToken', remoteId);
		buyUrl.searchParams.set('userToken', apiKey);
		buyUrl.searchParams.set('quantity', String(quantity));
		const buyResp = await fetchJsonSafe(buyUrl.toString(), { method: 'GET' });
		const buyData = buyResp.json || {};
		const errMsg = buyData.description || buyData.message || '';
		if (!buyResp.ok || (buyData.success !== 'true' && buyData.success !== true)) {
			throw Object.assign(new Error(errMsg || 'Lỗi đặt mua từ nguồn TaphoaMMO'), {
				isLowBalance: isLowBalanceError(errMsg),
				isOutOfStock: isOutOfStockError(errMsg),
				estimatedCost: Math.round(Number(product.remote_cost_price || 0) * quantity),
			});
		}
		const remoteOrderId = String(buyData.order_id || '').trim();
		const getUrl = new URL(joinUrl(providerRow.api_url, cfg.fetch_order_path || '/api/getProducts'));
		getUrl.searchParams.set('orderId', remoteOrderId);
		getUrl.searchParams.set('userToken', apiKey);

		// Brief retry poll (TaphoaMMO sometimes processes order in 1–2s)
		let items = [];
		for (let attempt = 0; attempt < 4; attempt += 1) {
			const gResp = await fetchJsonSafe(getUrl.toString(), { method: 'GET' });
			items = extractLineItemsFromPayload(gResp.json, cfg.items_field || '');
			if (items.length >= quantity) break;
			await new Promise((r) => setTimeout(r, 900));
		}
		if (items.length < quantity) {
			throw new Error(`Đơn nguồn #${remoteOrderId} chưa trả đủ dữ liệu (${items.length}/${quantity}).`);
		}
		return {
			items: items.slice(0, quantity),
			order_ref: remoteOrderId || `THM-${Date.now()}`,
			unit_cost: Math.round(Number(product.remote_cost_price || product.cost_price || 0)),
		};
	}

	// 4. Generic Customizable JSON API Purchase
	const method = String(cfg.buy_method || 'POST').toUpperCase() === 'GET' ? 'GET' : 'POST';
	const authMode = cfg.auth_mode || 'body';
	const authKeyName = cfg.auth_key_name || 'api_key';
	const idField = cfg.product_id_field || 'product_id';
	const qtyField = cfg.qty_field || 'quantity';
	const headers = { Accept: 'application/json' };
	const url = new URL(joinUrl(providerRow.api_url, cfg.buy_path || '/api/buy'));

	if (apiKey) {
		if (authMode === 'bearer') headers.Authorization = `Bearer ${apiKey}`;
		else if (authMode === 'header') headers[authKeyName] = apiKey;
		else if (authMode === 'query' || method === 'GET') url.searchParams.set(authKeyName, apiKey);
	}

	let fetchOpts = { method, headers };
	if (method === 'GET') {
		url.searchParams.set(idField, remoteId);
		url.searchParams.set(qtyField, String(quantity));
	} else {
		headers['Content-Type'] = 'application/json';
		const bodyObj = { [idField]: remoteId, [qtyField]: quantity };
		if (apiKey && authMode === 'body') bodyObj[authKeyName] = apiKey;
		fetchOpts = { method: 'POST', headers, body: JSON.stringify(bodyObj) };
	}

	const resp = await fetchJsonSafe(url.toString(), fetchOpts);
	const payload = resp.json || {};
	const errMsg = payload.message || payload.error || payload.msg || '';
	if (!resp.ok || payload.success === false || payload.status === 'error') {
		throw Object.assign(new Error(errMsg || `Lỗi mua hàng từ nguồn API (HTTP ${resp.status})`), {
			isLowBalance: isLowBalanceError(errMsg),
			isOutOfStock: isOutOfStockError(errMsg),
			estimatedCost: Math.round(Number(product.remote_cost_price || 0) * quantity),
		});
	}
	const items = extractLineItemsFromPayload(payload, cfg.items_field || '');
	if (items.length < quantity) {
		throw new Error(`Nguồn API trả thiếu số lượng (${items.length}/${quantity}).`);
	}
	return {
		items: items.slice(0, quantity),
		order_ref: String(payload.order_id || payload.trans_id || payload.id || `API-${Date.now()}`),
		unit_cost: Math.round(Number(product.remote_cost_price || product.cost_price || 0)),
	};
}

/**
 * Syncs balance, stock & optional markup sell prices for a single Resource API provider.
 */
async function syncResourceProvider(providerId) {
	const provider = get('SELECT * FROM resource_api_providers WHERE id = ?', [Number(providerId)]);
	if (!provider) throw Object.assign(new Error('Không tìm thấy nguồn API tài nguyên.'), { status: 404 });

	try {
		const { balance, products: remoteList } = await fetchRemoteCatalog(provider);
		const remoteMap = new Map();
		remoteList.forEach((item) => remoteMap.set(String(item.remote_id), item));

		const linkedProducts = all('SELECT * FROM resource_products WHERE api_provider_id = ?', [provider.id]);
		let updatedCount = 0;

		execTransaction(() => {
			run(
				`UPDATE resource_api_providers
				 SET balance = ?, last_synced_at = datetime('now'), last_error = '', updated_at = datetime('now')
				 WHERE id = ?`,
				[Number(balance || 0), provider.id],
				{ skipSave: true },
			);

			linkedProducts.forEach((p) => {
				const hit = remoteMap.get(String(p.remote_product_id || '').trim());
				if (!hit) return;
				let nextSellPrice = Number(p.price || 0);
				if (Number(p.auto_sync_price) === 1 && hit.price_vnd > 0) {
					const markup = Math.max(0, Number(p.api_markup_percent || 30));
					nextSellPrice = Math.ceil((hit.price_vnd * (1 + markup / 100)) / 100) * 100;
				}
				run(
					`UPDATE resource_products
					 SET remote_stock = ?, remote_cost_price = ?, price = ?,
					     remote_synced_at = datetime('now'), updated_at = datetime('now')
					 WHERE id = ?`,
					[hit.stock, hit.price_vnd, nextSellPrice, p.id],
					{ skipSave: true },
				);
				updatedCount += 1;
			});
		});

		return {
			provider: sanitizeProviderForAdmin(get('SELECT * FROM resource_api_providers WHERE id = ?', [provider.id])),
			remote_catalog_count: remoteList.length,
			linked_updated: updatedCount,
			remote_products: remoteList.slice(0, 150),
		};
	} catch (err) {
		run(
			`UPDATE resource_api_providers SET last_error = ?, updated_at = datetime('now') WHERE id = ?`,
			[String(err.message || 'Sync error').slice(0, 300), provider.id],
		);
		throw err;
	}
}

async function syncAllActiveResourceProviders() {
	const providers = all("SELECT id FROM resource_api_providers WHERE is_active = 1 AND adapter_type != 'mock_sandbox'");
	let synced = 0;
	for (const p of providers) {
		try {
			await syncResourceProvider(p.id);
			synced += 1;
		} catch {
			// errors already recorded in last_error
		}
	}
	return { checked: providers.length, synced };
}

/**
 * ATOMIC HYBRID CHECKOUT ENGINE:
 * 1. manual_fulfill -> records pending order + Telegram notification
 * 2. local_only     -> fulfills strictly from own resource_stock_items (FIFO)
 * 3. api_only       -> fulfills strictly from linked active Resource API provider
 * 4. hybrid         -> PRIORITY 1: takes all available own stock first (FIFO, locked via 'reserved')
 *                      PRIORITY 2: buys ONLY the remaining shortage (Q - localTake) from Resource API
 *                      FAIL-SAFE : if API fails -> releases reserved own stock, zero money charged, Telegram alert!
 */
async function executeResourcePurchase({ user, productId, quantity, customerInput = '' }) {
	const product = get('SELECT * FROM resource_products WHERE id = ? AND is_active = 1', [productId]);
	if (!product) {
		throw Object.assign(new Error('Sản phẩm tài nguyên không tồn tại hoặc đang tạm ẩn.'), { status: 404 });
	}
	if (product.service_status === 'maintenance') {
		throw Object.assign(
			new Error(
				product.status_note
					? `Sản phẩm này đang bảo trì: ${product.status_note}`
					: 'Sản phẩm này hiện đang tạm bảo trì. Vui lòng chọn sản phẩm khác!',
			),
			{ status: 400 },
		);
	}

	const deliveryType = product.delivery_type === 'manual_fulfill' ? 'manual_fulfill' : 'instant_stock';
	const sourceMode = VALID_SOURCE_MODES.includes(product.source_mode) ? product.source_mode : 'local_only';

	if (deliveryType === 'manual_fulfill') {
		if (quantity > 20) {
			throw Object.assign(new Error('Đơn dịch vụ nâng cấp / cấp thủ công tối đa 20 gói mỗi lần.'), { status: 400 });
		}
		if (!customerInput || customerInput.length < 3) {
			throw Object.assign(
				new Error(`Vui lòng nhập đầy đủ: ${product.customer_input_label || 'Thông tin tài khoản / Email cần xử lý'}.`),
				{ status: 400 },
			);
		}
	}

	const tierMap = getTierConfigMap();
	const discountPercent = (tierMap[user.tier] || tierMap.member).discountPercent;
	const unitPrice = getEffectiveRate(product.price, user.tier);
	const totalPrice = unitPrice * quantity;
	const localUnitCost = Math.max(0, Math.round(Number(product.cost_price || 0)));
	const durationDays = Math.max(0, Math.round(Number(product.duration_days || 0)));
	const expiresAt =
		durationDays > 0 && deliveryType === 'instant_stock'
			? new Date(Date.now() + durationDays * 86400000).toISOString().slice(0, 19).replace('T', ' ')
			: '';

	// Pre-check wallet balance before touching inventory or external API
	const freshUser = get('SELECT balance FROM users WHERE id = ?', [user.id]);
	if (!freshUser || Number(freshUser.balance || 0) < totalPrice) {
		throw Object.assign(
			new Error(
				`Số dư tài khoản không đủ (cần ${totalPrice.toLocaleString('vi-VN')} đ, hiện có ${Math.round(
					Number(freshUser?.balance || 0),
				).toLocaleString('vi-VN')} đ).`,
			),
			{ status: 400 },
		);
	}

	const provider =
		deliveryType !== 'manual_fulfill' &&
		(sourceMode === 'hybrid' || sourceMode === 'api_only') &&
		product.api_provider_id
			? get('SELECT * FROM resource_api_providers WHERE id = ? AND is_active = 1', [product.api_provider_id])
			: null;
	const hasActiveApi = Boolean(provider && String(product.remote_product_id || '').trim());
	const apiAvailable = hasActiveApi ? Math.max(0, Number(product.remote_stock || 0)) : 0;

	// PHASE 1: Atomic Reservation of Local Stock (Priority #1 for local_only & hybrid)
	let reservedLocalRows = [];
	let apiNeed = 0;

	if (deliveryType === 'instant_stock') {
		execTransaction(() => {
			if (sourceMode === 'local_only') {
				const rows = all(
					`SELECT id, content FROM resource_stock_items
					 WHERE product_id = ? AND status = 'available'
					 ORDER BY id ASC LIMIT ?`,
					[productId, quantity],
				);
				if (rows.length < quantity) {
					throw Object.assign(
						new Error(
							rows.length === 0
								? 'Sản phẩm hiện đang tạm hết hàng.'
								: `Kho hiện chỉ còn ${rows.length} sản phẩm, không đủ số lượng ${quantity} bạn chọn.`,
						),
						{ status: 400 },
					);
				}
				reservedLocalRows = rows;
				apiNeed = 0;
			} else if (sourceMode === 'api_only') {
				if (!hasActiveApi || apiAvailable < quantity) {
					throw Object.assign(
						new Error(
							apiAvailable === 0
								? 'Sản phẩm hiện đang tạm hết hàng.'
								: `Kho hiện chỉ còn ${apiAvailable} sản phẩm, không đủ số lượng ${quantity} bạn chọn.`,
						),
						{ status: 400 },
					);
				}
				reservedLocalRows = [];
				apiNeed = quantity;
			} else {
				// HYBRID MODE: Own Stock FIRST -> API Fallback for remainder ONLY!
				const rows = all(
					`SELECT id, content FROM resource_stock_items
					 WHERE product_id = ? AND status = 'available'
					 ORDER BY id ASC LIMIT ?`,
					[productId, quantity],
				);
				const localTake = rows.length;
				const remainder = quantity - localTake;
				const combinedAvailable = localTake + apiAvailable;

				if (remainder > 0 && (!hasActiveApi || apiAvailable < remainder)) {
					throw Object.assign(
						new Error(
							combinedAvailable === 0
								? 'Sản phẩm hiện đang tạm hết hàng.'
								: `Kho hiện chỉ còn ${combinedAvailable} sản phẩm, không đủ số lượng ${quantity} bạn chọn.`,
						),
						{ status: 400 },
					);
				}
				reservedLocalRows = rows;
				apiNeed = remainder;
			}

			// Lock reserved own stock items so concurrent buyers cannot grab them during upstream API call
			if (reservedLocalRows.length > 0 && apiNeed > 0) {
				reservedLocalRows.forEach((row) => {
					run(`UPDATE resource_stock_items SET status = 'reserved' WHERE id = ?`, [row.id], {
						skipSave: true,
					});
				});
			}
		});
	}

	// PHASE 2: If API top-up is needed, call external Resource API safely outside SQLite transaction
	let apiPurchaseResult = null;
	if (apiNeed > 0) {
		try {
			apiPurchaseResult = await purchaseFromResourceProvider(provider, product, apiNeed);
		} catch (apiErr) {
			// Immediately release any reserved own stock!
			if (reservedLocalRows.length > 0) {
				execTransaction(() => {
					reservedLocalRows.forEach((row) => {
						run(
							`UPDATE resource_stock_items SET status = 'available' WHERE id = ? AND status = 'reserved'`,
							[row.id],
							{ skipSave: true },
						);
					});
				});
			}
			// Alert Admin privately via Telegram if upstream balance is insufficient
			if (apiErr.isLowBalance) {
				telegramService.notifyResourceApiLowBalance({
					providerName: provider.name,
					productName: product.name,
					apiQty: apiNeed,
					estimatedCost: apiErr.estimatedCost || Math.round(Number(product.remote_cost_price || 0) * apiNeed),
					username: user.username,
					reason: apiErr.message,
				});
			}
			if (apiErr.isOutOfStock) {
				run("UPDATE resource_products SET remote_stock = 0, updated_at = datetime('now') WHERE id = ?", [
					product.id,
				]);
			}
			// 100% White-Label customer-facing error (never exposes upstream provider name or balance!)
			throw Object.assign(
				new Error(
					apiErr.isOutOfStock
						? 'Kho hàng vừa thay đổi số lượng - vui lòng tải lại trang và chọn số lượng phù hợp!'
						: 'Hệ thống xuất kho đang tạm quá tải trong giây lát, số dư của bạn CHƯA bị trừ. Vui lòng thử lại sau ít phút!',
				),
				{ status: 503 },
			);
		}
	}

	// PHASE 3: Final Atomic Commit (Wallet deduction + Order creation + Local & API item persistence)
	const localTake = reservedLocalRows.length;
	const apiUnitCost = apiPurchaseResult
		? Math.max(0, Math.round(Number(apiPurchaseResult.unit_cost || product.remote_cost_price || localUnitCost)))
		: 0;
	const totalCost = localTake * localUnitCost + apiNeed * apiUnitCost;
	const avgUnitCost = quantity > 0 ? Math.round(totalCost / quantity) : localUnitCost;
	const sourceSummary =
		deliveryType === 'manual_fulfill'
			? 'manual'
			: localTake > 0 && apiNeed > 0
			? 'hybrid'
			: apiNeed > 0
			? 'api'
			: 'local';

	let purchaseResult;
	try {
		purchaseResult = execTransaction(() => {
			// Verify local items are still available/reserved right before final commit
			if (deliveryType === 'instant_stock' && localTake > 0) {
				const expectedStatus = apiNeed > 0 ? 'reserved' : 'available';
				const ids = reservedLocalRows.map((r) => r.id);
				const placeholders = ids.map(() => '?').join(',');
				const validCount = Number(
					get(
						`SELECT COUNT(*) AS c FROM resource_stock_items WHERE id IN (${placeholders}) AND status = ?`,
						[...ids, expectedStatus],
					)?.c || 0,
				);
				if (validCount < localTake) {
					throw Object.assign(new Error('Tồn kho vừa được khách khác mua, vui lòng thử lại!'), {
						status: 409,
					});
				}
			}

			const orderCode = `RES-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;
			const initialStatus = deliveryType === 'manual_fulfill' ? 'pending' : 'completed';

			applyWalletDelta({
				userId: user.id,
				type: 'resource',
				delta: -totalPrice,
				spentDelta: totalPrice,
				description: `Mua ${deliveryType === 'manual_fulfill' ? 'gói nâng cấp' : 'tài nguyên'} ${orderCode} - ${
					product.name
				} (SL: ${quantity})`,
				refId: orderCode,
				inTransaction: true,
			});

			const orderRes = run(
				`INSERT INTO resource_orders
				 (order_code, user_id, product_id, product_name, category, quantity, unit_price, total_price, discount_percent,
				  status, delivery_type, customer_input, cost_price, total_cost, duration_days, expires_at,
				  local_qty, api_qty, api_provider_id, api_order_ref, source_summary, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
				[
					orderCode,
					user.id,
					product.id,
					product.name,
					product.category,
					quantity,
					unitPrice,
					totalPrice,
					discountPercent,
					initialStatus,
					deliveryType,
					customerInput,
					avgUnitCost,
					totalCost,
					durationDays,
					expiresAt,
					localTake,
					apiNeed,
					apiNeed > 0 && provider ? provider.id : null,
					apiPurchaseResult?.order_ref || '',
					sourceSummary,
				],
				{ skipSave: true },
			);
			const orderId = orderRes.lastInsertRowid;

			// 1. Mark local items as sold with exact provenance & cost
			reservedLocalRows.forEach((row) => {
				run(
					`UPDATE resource_stock_items
					 SET status = 'sold', order_id = ?, source_type = 'local', unit_cost = ?, sold_at = datetime('now')
					 WHERE id = ?`,
					[orderId, localUnitCost, row.id],
					{ skipSave: true },
				);
			});

			// 2. Persist API-delivered items into resource_stock_items (enables unified viewer, .txt download & 1-click Warranty!)
			const apiItems = apiPurchaseResult?.items || [];
			apiItems.forEach((contentLine) => {
				run(
					`INSERT INTO resource_stock_items
					 (product_id, content, status, order_id, source_type, provider_id, remote_order_id, unit_cost, sold_at)
					 VALUES (?, ?, 'sold', ?, 'api', ?, ?, ?, datetime('now'))`,
					[
						product.id,
						contentLine,
						orderId,
						provider ? provider.id : null,
						apiPurchaseResult?.order_ref || '',
						apiUnitCost,
					],
					{ skipSave: true },
				);
			});

			// 3. Decrement cached remote_stock & bump sold_count
			if (apiNeed > 0) {
				run(
					`UPDATE resource_products
					 SET remote_stock = MAX(0, remote_stock - ?), sold_count = sold_count + ?, updated_at = datetime('now')
					 WHERE id = ?`,
					[apiNeed, quantity, product.id],
					{ skipSave: true },
				);
			} else {
				run(
					`UPDATE resource_products SET sold_count = sold_count + ?, updated_at = datetime('now') WHERE id = ?`,
					[quantity, product.id],
					{ skipSave: true },
				);
			}

			return {
				orderId,
				orderCode,
				items: [...reservedLocalRows.map((r) => r.content), ...apiItems],
			};
		});
	} catch (commitErr) {
		// Recovery safety net: release reserved local items & vault any already-paid API items into local available stock so zero inventory is ever lost!
		execTransaction(() => {
			if (reservedLocalRows.length > 0 && apiNeed > 0) {
				reservedLocalRows.forEach((row) => {
					run(
						`UPDATE resource_stock_items SET status = 'available' WHERE id = ? AND status = 'reserved'`,
						[row.id],
						{ skipSave: true },
					);
				});
			}
			if (apiPurchaseResult?.items?.length > 0) {
				apiPurchaseResult.items.forEach((line) => {
					run(
						`INSERT INTO resource_stock_items
						 (product_id, content, status, source_type, provider_id, remote_order_id, unit_cost)
						 VALUES (?, ?, 'available', 'api', ?, ?, ?)`,
						[
							product.id,
							line,
							provider ? provider.id : null,
							apiPurchaseResult.order_ref || '',
							apiUnitCost,
						],
						{ skipSave: true },
					);
				});
			}
		});
		throw commitErr;
	}

	const order = get('SELECT * FROM resource_orders WHERE id = ?', [purchaseResult.orderId]);
	if (deliveryType === 'manual_fulfill') {
		telegramService.notifyManualResourceOrder({
			orderCode: purchaseResult.orderCode,
			username: user.username,
			productName: product.name,
			quantity,
			totalPrice,
			customerInput,
			durationDays,
		});
	}

	return {
		order,
		items: purchaseResult.items,
	};
}

/**
 * 1-Click Demo Seed Cleanup for Digital Resource Store before going live.
 * Deletes demo stock lines & demo-only seeded products (preserves any product that has real customer orders).
 */
function clearDemoResourceData({ adminUser, ipAddress = '' }) {
	const demoProducts = all('SELECT id, name FROM resource_products WHERE is_demo_seed = 1');
	let removedStock = 0;
	let removedProducts = 0;
	let resetSoldProducts = 0;

	execTransaction(() => {
		// Always delete fake @s88mail.vn / s88proxy.vn / canva-pro unsold demo lines
		const delFake = run(
			`DELETE FROM resource_stock_items
			 WHERE status = 'available'
			   AND (content LIKE '%@s88mail.vn%' OR content LIKE '%s88proxy.vn%' OR content LIKE '%canva-pro%' OR content LIKE '%S88FbPass%')`,
			[],
			{ skipSave: true },
		);
		removedStock += Number(delFake.changes || 0);

		demoProducts.forEach((p) => {
			const orderCount = Number(
				get('SELECT COUNT(*) AS c FROM resource_orders WHERE product_id = ?', [p.id])?.c || 0,
			);
			const remainingRealStock = Number(
				get("SELECT COUNT(*) AS c FROM resource_stock_items WHERE product_id = ? AND status = 'available'", [
					p.id,
				])?.c || 0,
			);
			if (orderCount === 0 && remainingRealStock === 0) {
				run('DELETE FROM resource_stock_items WHERE product_id = ?', [p.id], { skipSave: true });
				run('DELETE FROM resource_products WHERE id = ?', [p.id], { skipSave: true });
				removedProducts += 1;
			} else {
				// Keep product if it has real orders or Admin-added stock, just reset fake seeded sold_count to actual completed orders
				const realSold = Number(
					get(
						"SELECT COALESCE(SUM(quantity), 0) AS s FROM resource_orders WHERE product_id = ? AND status = 'completed'",
						[p.id],
					)?.s || 0,
				);
				run(
					"UPDATE resource_products SET sold_count = ?, is_demo_seed = 0, updated_at = datetime('now') WHERE id = ?",
					[realSold, p.id],
					{ skipSave: true },
				);
				resetSoldProducts += 1;
			}
		});
	});

	recordAuditLog({
		actorId: adminUser?.id || null,
		actorUsername: adminUser?.username || 'admin',
		action: 'resources_clear_demo',
		targetType: 'resources',
		targetId: 'demo_cleanup',
		summary: `Dọn dữ liệu mẫu Kho Tài Nguyên: xóa ${removedProducts} SP demo, ${removedStock} dòng kho ảo, chuẩn hóa ${resetSoldProducts} SP`,
		ip: ipAddress,
	});

	return {
		removed_products: removedProducts,
		removed_stock: removedStock,
		reset_products: resetSoldProducts,
		message: `Đã dọn sạch ${removedProducts} sản phẩm mẫu & ${removedStock} dòng kho ảo - Kho Tài Nguyên sẵn sàng bán hàng thật 100%!`,
	};
}

function saveResourceProvider({ id, body }) {
	const name = String(body.name || '').trim();
	const adapterType = VALID_ADAPTERS.includes(String(body.adapter_type || '').trim())
		? String(body.adapter_type).trim()
		: 'cmsnt_shopclone';
	const apiUrl = String(body.api_url || '').trim();
	const username = String(body.username || '').trim();
	const currency = String(body.currency || 'VND').trim().toUpperCase();
	const exchangeRate = Math.max(0.0001, Number(body.exchange_rate || 1));
	const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;
	const configJson = JSON.stringify(parseConfigJson(body.config || body.config_json));
	const rawApiKey = String(body.api_key || '').trim();
	const sandboxBalance =
		adapterType === 'mock_sandbox' && body.balance !== undefined && Number.isFinite(Number(body.balance))
			? Math.max(0, Math.round(Number(body.balance)))
			: null;

	if (!name) throw Object.assign(new Error('Vui lòng nhập tên nguồn API tài nguyên.'), { status: 400 });
	if (adapterType !== 'mock_sandbox' && !apiUrl) {
		throw Object.assign(new Error('Vui lòng nhập đường dẫn (URL) API của nguồn.'), { status: 400 });
	}

	if (id) {
		const existing = get('SELECT * FROM resource_api_providers WHERE id = ?', [Number(id)]);
		if (!existing) throw Object.assign(new Error('Không tìm thấy nguồn API tài nguyên.'), { status: 404 });
		const nextEncryptedKey = rawApiKey ? encryptSecret(rawApiKey) : existing.api_key;
		const nextBal = sandboxBalance !== null ? sandboxBalance : Number(existing.balance || 0);
		run(
			`UPDATE resource_api_providers
			 SET name = ?, adapter_type = ?, api_url = ?, api_key = ?, username = ?,
			     currency = ?, exchange_rate = ?, balance = ?, is_active = ?, config_json = ?,
			     updated_at = datetime('now')
			 WHERE id = ?`,
			[
				name,
				adapterType,
				apiUrl || existing.api_url || 'https://sandbox.local',
				nextEncryptedKey,
				username,
				currency,
				exchangeRate,
				nextBal,
				isActive,
				configJson,
				existing.id,
			],
		);
		return sanitizeProviderForAdmin(get('SELECT * FROM resource_api_providers WHERE id = ?', [existing.id]));
	}

	const encryptedKey = rawApiKey ? encryptSecret(rawApiKey) : '';
	const initialBal = sandboxBalance !== null ? sandboxBalance : adapterType === 'mock_sandbox' ? 5000000 : 0;
	const r = run(
		`INSERT INTO resource_api_providers
		 (name, adapter_type, api_url, api_key, username, currency, exchange_rate, balance, is_active, config_json)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		[
			name,
			adapterType,
			apiUrl || 'https://sandbox.local',
			encryptedKey,
			username,
			currency,
			exchangeRate,
			initialBal,
			isActive,
			configJson,
		],
	);
	return sanitizeProviderForAdmin(get('SELECT * FROM resource_api_providers WHERE id = ?', [r.lastInsertRowid]));
}

module.exports = {
	VALID_ADAPTERS,
	VALID_SOURCE_MODES,
	sanitizeProviderForAdmin,
	getActiveProviderMap,
	computeProductStockInfo,
	fetchRemoteCatalog,
	purchaseFromResourceProvider,
	syncResourceProvider,
	syncAllActiveResourceProviders,
	executeResourcePurchase,
	clearDemoResourceData,
	saveResourceProvider,
};
