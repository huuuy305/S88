const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const initSqlJs = require('sql.js');
const { syncEnvSettingsToDb } = require('./config/env');
const { DEFAULT_CMS, DEFAULT_FAQS } = require('./config/cmsDefaults');
const {
	SENSITIVE_SETTING_KEYS,
	isEncrypted,
	encryptSecret,
	decryptSecret,
} = require('./services/cryptoVault');

let BetterSqlite3 = null;
try {
	// Native C++ SQLite engine with WAL mode (50-100x faster, handles multi-GB DB & thousands of req/s)
	// eslint-disable-next-line global-require
	BetterSqlite3 = require('better-sqlite3');
} catch (_err) {
	BetterSqlite3 = null;
}

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 's88.sqlite');

let db = null;
let dbEngine = 'uninitialized'; // 'better-sqlite3' | 'sql.js'
let txDepth = 0;
let initPromise = null;

function ensureDataDir() {
	if (!fs.existsSync(DATA_DIR)) {
		fs.mkdirSync(DATA_DIR, { recursive: true });
	}
}

function normalizeParams(params = []) {
	if (!Array.isArray(params)) return [];
	return params.map((v) => {
		if (v === undefined) return null;
		if (typeof v === 'boolean') return v ? 1 : 0;
		return v;
	});
}

function execSql(sql) {
	if (dbEngine === 'better-sqlite3') {
		db.exec(sql);
	} else {
		db.run(sql);
	}
}

function saveDb() {
	if (!db) return;
	// Native better-sqlite3 WAL writes changed 4KB pages directly to disk (crash-safe & non-blocking)
	if (dbEngine === 'better-sqlite3') return;
	ensureDataDir();
	const data = db.export();
	const buffer = Buffer.from(data);
	const tmpPath = `${DB_PATH}.tmp`;
	fs.writeFileSync(tmpPath, buffer);
	fs.renameSync(tmpPath, DB_PATH);
}

async function exportBackupFile(destPath) {
	ensureDataDir();
	if (dbEngine === 'better-sqlite3' && db) {
		await db.backup(destPath);
		return;
	}
	saveDb();
	if (!fs.existsSync(DB_PATH)) {
		throw new Error('Không tìm thấy file database s88.sqlite để sao lưu.');
	}
	fs.copyFileSync(DB_PATH, destPath);
}

function closeDb() {
	if (!db) return;
	try {
		if (dbEngine === 'better-sqlite3') {
			try {
				db.pragma('wal_checkpoint(TRUNCATE)');
			} catch (_e) {
				// ignore checkpoint error during shutdown
			}
			db.close();
		} else {
			saveDb();
			db.close();
		}
	} catch (_err) {
		// ignore close errors on exit
	} finally {
		db = null;
		initPromise = null;
	}
}

function generateApiKey() {
	return `s88_${crypto.randomBytes(20).toString('hex')}`;
}

function all(sql, params = []) {
	const clean = normalizeParams(params);
	if (dbEngine === 'better-sqlite3') {
		return db.prepare(sql).all(...clean);
	}
	const stmt = db.prepare(sql);
	try {
		stmt.bind(clean);
		const rows = [];
		while (stmt.step()) {
			rows.push(stmt.getAsObject());
		}
		return rows;
	} finally {
		stmt.free();
	}
}

function get(sql, params = []) {
	const clean = normalizeParams(params);
	if (dbEngine === 'better-sqlite3') {
		const row = db.prepare(sql).get(...clean);
		return row === undefined ? null : row;
	}
	const rows = all(sql, clean);
	return rows.length > 0 ? rows[0] : null;
}

function run(sql, params = [], { skipSave = false } = {}) {
	const clean = normalizeParams(params);
	if (dbEngine === 'better-sqlite3') {
		const info = db.prepare(sql).run(...clean);
		return {
			lastInsertRowid: info.lastInsertRowid !== undefined ? Number(info.lastInsertRowid) : null,
			changes: Number(info.changes || 0),
		};
	}
	const stmt = db.prepare(sql);
	try {
		stmt.bind(clean);
		stmt.step();
	} finally {
		stmt.free();
	}
	const lastIdRow = get('SELECT last_insert_rowid() AS id');
	if (!skipSave) saveDb();
	return { lastInsertRowid: lastIdRow ? lastIdRow.id : null };
}

function execTransaction(fn) {
	const isNested = txDepth > 0;
	const spName = isNested ? `s88_sp_${txDepth}` : '';
	txDepth += 1;
	try {
		if (isNested) {
			execSql(`SAVEPOINT ${spName}`);
		} else {
			execSql(dbEngine === 'better-sqlite3' ? 'BEGIN IMMEDIATE' : 'BEGIN TRANSACTION');
		}
		const result = fn();
		if (isNested) {
			execSql(`RELEASE SAVEPOINT ${spName}`);
		} else {
			execSql('COMMIT');
			saveDb();
		}
		return result;
	} catch (err) {
		try {
			if (isNested) {
				execSql(`ROLLBACK TO SAVEPOINT ${spName}`);
				execSql(`RELEASE SAVEPOINT ${spName}`);
			} else {
				execSql('ROLLBACK');
			}
		} catch (_rollbackErr) {
			// ignore rollback errors
		}
		throw err;
	} finally {
		txDepth = Math.max(0, txDepth - 1);
	}
}

function getSetting(key, fallback = '') {
	const row = get('SELECT value FROM settings WHERE key = ?', [key]);
	if (!row) return fallback;
	return SENSITIVE_SETTING_KEYS.has(key) ? decryptSecret(row.value) : row.value;
}

function setSetting(key, value, opts) {
	const raw = String(value ?? '');
	const stored = SENSITIVE_SETTING_KEYS.has(key) && raw ? encryptSecret(raw) : raw;
	run(
		`INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
		 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
		[key, stored],
		opts,
	);
}

function getAllSettings() {
	const rows = all('SELECT key, value FROM settings');
	const map = {};
	rows.forEach((r) => {
		map[r.key] = SENSITIVE_SETTING_KEYS.has(r.key) ? decryptSecret(r.value) : r.value;
	});
	return map;
}

function getDbHealthStats() {
	let fileSizeBytes = 0;
	let walSizeBytes = 0;
	try {
		if (fs.existsSync(DB_PATH)) fileSizeBytes = fs.statSync(DB_PATH).size;
		if (fs.existsSync(`${DB_PATH}-wal`)) walSizeBytes = fs.statSync(`${DB_PATH}-wal`).size;
	} catch (_err) {
		// ignore stat error
	}
	let journalMode = 'memory';
	if (dbEngine === 'better-sqlite3' && db) {
		try {
			journalMode = String(db.pragma('journal_mode', { simple: true }) || 'wal');
		} catch (_e) {
			journalMode = 'wal';
		}
	}
	const indexesRow = get(
		"SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'",
	);
	return {
		engine: dbEngine,
		journal_mode: journalMode,
		file_size_bytes: fileSizeBytes,
		wal_size_bytes: walSizeBytes,
		custom_indexes: Number(indexesRow?.cnt || 0),
		encryption_at_rest: 'AES-256-GCM',
		users_count: Number(get('SELECT COUNT(*) AS cnt FROM users')?.cnt || 0),
		orders_count: Number(get('SELECT COUNT(*) AS cnt FROM orders')?.cnt || 0),
		transactions_count: Number(get('SELECT COUNT(*) AS cnt FROM transactions')?.cnt || 0),
		audit_logs_count: Number(get('SELECT COUNT(*) AS cnt FROM admin_audit_logs')?.cnt || 0),
	};
}

function createSchema() {
	execSql(`
		CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT UNIQUE NOT NULL,
			email TEXT UNIQUE NOT NULL,
			full_name TEXT NOT NULL,
			password_hash TEXT NOT NULL,
			role TEXT NOT NULL DEFAULT 'user',
			tier TEXT NOT NULL DEFAULT 'member',
			balance REAL NOT NULL DEFAULT 0,
			total_deposited REAL NOT NULL DEFAULT 0,
			total_spent REAL NOT NULL DEFAULT 0,
			api_key TEXT UNIQUE NOT NULL,
			phone TEXT DEFAULT '',
			is_active INTEGER NOT NULL DEFAULT 1,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS api_providers (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			name TEXT NOT NULL,
			api_url TEXT NOT NULL,
			api_key TEXT NOT NULL DEFAULT '',
			mode TEXT NOT NULL DEFAULT 'demo',
			currency TEXT NOT NULL DEFAULT 'VND',
			exchange_rate REAL NOT NULL DEFAULT 27000,
			default_markup REAL NOT NULL DEFAULT 25,
			last_balance REAL NOT NULL DEFAULT 0,
			last_balance_currency TEXT NOT NULL DEFAULT 'VND',
			last_synced_at TEXT DEFAULT '',
			note TEXT DEFAULT '',
			is_active INTEGER NOT NULL DEFAULT 1,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS services (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			provider_id INTEGER NOT NULL DEFAULT 1,
			remote_service_id TEXT DEFAULT '',
			provider_service_id TEXT UNIQUE NOT NULL,
			platform TEXT NOT NULL,
			category TEXT NOT NULL,
			name TEXT NOT NULL,
			description TEXT DEFAULT '',
			type TEXT NOT NULL DEFAULT 'Default',
			provider_rate REAL NOT NULL DEFAULT 0,
			sell_rate REAL NOT NULL DEFAULT 0,
			markup_percent REAL NOT NULL DEFAULT 25,
			min_qty INTEGER NOT NULL DEFAULT 100,
			max_qty INTEGER NOT NULL DEFAULT 50000,
			refill INTEGER NOT NULL DEFAULT 0,
			cancel INTEGER NOT NULL DEFAULT 0,
			average_time TEXT DEFAULT '15 - 60 phút',
			is_active INTEGER NOT NULL DEFAULT 1,
			sort_order INTEGER NOT NULL DEFAULT 0,
			updated_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS orders (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			service_id INTEGER NOT NULL,
			provider_id INTEGER NOT NULL DEFAULT 1,
			provider_name TEXT DEFAULT 'Baostar SMM',
			provider_service_id TEXT NOT NULL,
			provider_order_id TEXT DEFAULT '',
			platform TEXT NOT NULL,
			service_name TEXT NOT NULL,
			link TEXT NOT NULL,
			quantity INTEGER NOT NULL,
			comments TEXT DEFAULT '',
			note TEXT DEFAULT '',
			unit_rate REAL NOT NULL,
			provider_cost REAL NOT NULL DEFAULT 0,
			charge REAL NOT NULL,
			start_count INTEGER NOT NULL DEFAULT 0,
			remains INTEGER NOT NULL DEFAULT 0,
			status TEXT NOT NULL DEFAULT 'Pending',
			refill_available INTEGER NOT NULL DEFAULT 0,
			refill_id TEXT DEFAULT '',
			refill_status TEXT DEFAULT '',
			mode TEXT NOT NULL DEFAULT 'demo',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id),
			FOREIGN KEY (service_id) REFERENCES services(id)
		);

		CREATE TABLE IF NOT EXISTS deposits (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			amount REAL NOT NULL,
			bonus REAL NOT NULL DEFAULT 0,
			method TEXT NOT NULL DEFAULT 'vietqr',
			bank_name TEXT DEFAULT '',
			transfer_code TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending',
			note TEXT DEFAULT '',
			approved_by INTEGER,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		CREATE TABLE IF NOT EXISTS transactions (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			type TEXT NOT NULL,
			amount REAL NOT NULL,
			balance_before REAL NOT NULL,
			balance_after REAL NOT NULL,
			description TEXT NOT NULL,
			ref_id TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		CREATE TABLE IF NOT EXISTS tickets (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			order_id INTEGER,
			category TEXT NOT NULL DEFAULT 'warranty',
			subject TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'open',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		CREATE TABLE IF NOT EXISTS ticket_messages (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			ticket_id INTEGER NOT NULL,
			sender_id INTEGER NOT NULL,
			sender_role TEXT NOT NULL,
			message TEXT NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (ticket_id) REFERENCES tickets(id)
		);

		CREATE TABLE IF NOT EXISTS announcements (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			title TEXT NOT NULL,
			content TEXT NOT NULL,
			level TEXT NOT NULL DEFAULT 'info',
			is_pinned INTEGER NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS settings (
			key TEXT PRIMARY KEY,
			value TEXT NOT NULL DEFAULT '',
			updated_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS resource_products (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			category TEXT NOT NULL,
			name TEXT NOT NULL,
			description TEXT DEFAULT '',
			country TEXT DEFAULT 'VN',
			warranty TEXT DEFAULT 'Bảo hành đăng nhập lần đầu 24h',
			format_hint TEXT DEFAULT 'UID|PASS|2FA|MAIL',
			price REAL NOT NULL DEFAULT 0,
			original_price REAL NOT NULL DEFAULT 0,
			badge TEXT DEFAULT '',
			is_active INTEGER NOT NULL DEFAULT 1,
			sold_count INTEGER NOT NULL DEFAULT 0,
			sort_order INTEGER NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS resource_stock_items (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			product_id INTEGER NOT NULL,
			content TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'available',
			order_id INTEGER,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			sold_at TEXT,
			FOREIGN KEY (product_id) REFERENCES resource_products(id)
		);

		CREATE TABLE IF NOT EXISTS resource_orders (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_code TEXT UNIQUE NOT NULL,
			user_id INTEGER NOT NULL,
			product_id INTEGER NOT NULL,
			product_name TEXT NOT NULL,
			category TEXT NOT NULL,
			quantity INTEGER NOT NULL,
			unit_price REAL NOT NULL,
			total_price REAL NOT NULL,
			discount_percent REAL NOT NULL DEFAULT 0,
			status TEXT NOT NULL DEFAULT 'completed',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id),
			FOREIGN KEY (product_id) REFERENCES resource_products(id)
		);

		CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
		CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
		CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id);
		CREATE INDEX IF NOT EXISTS idx_deposits_user ON deposits(user_id);
		CREATE INDEX IF NOT EXISTS idx_services_platform ON services(platform);
		CREATE INDEX IF NOT EXISTS idx_stock_prod_status ON resource_stock_items(product_id, status);
		CREATE INDEX IF NOT EXISTS idx_res_orders_user ON resource_orders(user_id);
	`);
}

const SEED_SERVICES = [
	// Facebook
	{
		provider_service_id: '101',
		platform: 'facebook',
		category: 'Facebook - Like bài viết',
		name: 'SV1 - Like bài viết Facebook Việt Nam [Nhanh - Ổn định]',
		description: 'Like từ tài khoản Việt Nam thật, lên nhanh sau 5-15 phút. Bài viết cần để chế độ Công khai (Public).',
		provider_rate: 16000,
		sell_rate: 22000,
		min_qty: 50,
		max_qty: 50000,
		refill: 0,
		cancel: 0,
		average_time: '10 - 30 phút',
	},
	{
		provider_service_id: '102',
		platform: 'facebook',
		category: 'Facebook - Like bài viết',
		name: 'SV2 - Cảm xúc bài viết (Tim, Haha, Wow) [Bảo hành 7 ngày]',
		description: 'Hỗ trợ chọn cảm xúc tự nhiên, tương tác thật chất lượng cao. Không hủy sau khi đã vào hàng đợi.',
		provider_rate: 24000,
		sell_rate: 32000,
		min_qty: 50,
		max_qty: 20000,
		refill: 1,
		cancel: 0,
		average_time: '15 - 45 phút',
	},
	{
		provider_service_id: '103',
		platform: 'facebook',
		category: 'Facebook - Tăng Follow cá nhân',
		name: 'SV3 - Sub / Follow trang cá nhân Việt [Bảo hành 30 ngày]',
		description: 'Tăng người theo dõi thật, ổn định, tỉ lệ tụt thấp. Yêu cầu bật nút Theo dõi công khai trên trang cá nhân.',
		provider_rate: 32000,
		sell_rate: 45000,
		min_qty: 100,
		max_qty: 100000,
		refill: 1,
		cancel: 1,
		average_time: '30 - 90 phút',
	},
	{
		provider_service_id: '104',
		platform: 'facebook',
		category: 'Facebook - Like & Follow Fanpage',
		name: 'SV4 - Like + Follow Fanpage Profile Việt [Bảo hành 30 ngày]',
		description: 'Tăng đồng thời lượt thích và theo dõi cho Fanpage mới/cũ, hỗ trợ nút bảo hành tự động khi tụt.',
		provider_rate: 38000,
		sell_rate: 52000,
		min_qty: 100,
		max_qty: 100000,
		refill: 1,
		cancel: 1,
		average_time: '1 - 2 giờ',
	},
	{
		provider_service_id: '105',
		platform: 'facebook',
		category: 'Facebook - Mắt Livestream',
		name: 'SV5 - Mắt xem Livestream Facebook (30 phút) [Lên siêu tốc]',
		description: 'Lên mắt sau 1-3 phút đặt đơn, ổn định suốt 30 phút phát trực tiếp. Dán link livestream đang phát.',
		provider_rate: 28000,
		sell_rate: 39000,
		min_qty: 50,
		max_qty: 5000,
		refill: 0,
		cancel: 0,
		average_time: '1 - 5 phút',
	},
	{
		provider_service_id: '106',
		platform: 'facebook',
		category: 'Facebook - Bình luận & Chia sẻ',
		name: 'SV6 - Bình luận bài viết Facebook tùy chọn nội dung [Việt]',
		description: 'Mỗi dòng trong ô nội dung bình luận tương ứng 1 bình luận. Không hỗ trợ nội dung vi phạm pháp luật.',
		type: 'Custom Comments',
		provider_rate: 220000,
		sell_rate: 290000,
		min_qty: 10,
		max_qty: 1000,
		refill: 0,
		cancel: 0,
		average_time: '15 - 40 phút',
	},
	// TikTok
	{
		provider_service_id: '201',
		platform: 'tiktok',
		category: 'TikTok - Tăng Tim (Like Video)',
		name: 'SV1 - Tim Video TikTok Tốc độ cao [Bảo hành 30 ngày]',
		description: 'Tăng tim video ổn định, lên ngay sau 5 phút. Dán đúng link video công khai (không đặt cho video riêng tư).',
		provider_rate: 15000,
		sell_rate: 21000,
		min_qty: 100,
		max_qty: 200000,
		refill: 1,
		cancel: 1,
		average_time: '10 - 25 phút',
	},
	{
		provider_service_id: '202',
		platform: 'tiktok',
		category: 'TikTok - Tăng Follow kênh',
		name: 'SV2 - Follow TikTok Chất lượng cao [Bảo hành 30 ngày]',
		description: 'Tăng Follow bật Live & mở giỏ hàng TikTok Shop, tỉ lệ tụt cực thấp, hỗ trợ Refill tự động.',
		provider_rate: 45000,
		sell_rate: 62000,
		min_qty: 100,
		max_qty: 100000,
		refill: 1,
		cancel: 1,
		average_time: '30 - 60 phút',
	},
	{
		provider_service_id: '203',
		platform: 'tiktok',
		category: 'TikTok - Tăng View Video',
		name: 'SV3 - View Video TikTok Siêu rẻ [Lên tức thì]',
		description: 'Tốc độ lên nhanh 50k - 200k view/ngày, hỗ trợ đẩy đề xuất xu hướng hiệu quả.',
		provider_rate: 1800,
		sell_rate: 2800,
		min_qty: 1000,
		max_qty: 10000000,
		refill: 0,
		cancel: 0,
		average_time: '5 - 15 phút',
	},
	{
		provider_service_id: '204',
		platform: 'tiktok',
		category: 'TikTok - Mắt Livestream',
		name: 'SV4 - Mắt xem Livestream TikTok (60 phút) [Ổn định]',
		description: 'Tăng mắt xem trực tiếp kèm tương tác tim nhẹ giúp kéo đề xuất phòng Live bán hàng.',
		provider_rate: 42000,
		sell_rate: 58000,
		min_qty: 50,
		max_qty: 5000,
		refill: 0,
		cancel: 0,
		average_time: '2 - 5 phút',
	},
	{
		provider_service_id: '205',
		platform: 'tiktok',
		category: 'TikTok - Lưu & Chia sẻ Video',
		name: 'SV5 - Lưu Video (Save / Favorite) TikTok [Đẩy xu hướng]',
		description: 'Tăng lượt lưu video giúp thuật toán TikTok đánh giá nội dung hữu ích và phân phối rộng hơn.',
		provider_rate: 9000,
		sell_rate: 14000,
		min_qty: 100,
		max_qty: 500000,
		refill: 0,
		cancel: 1,
		average_time: '10 - 30 phút',
	},
	// Instagram
	{
		provider_service_id: '301',
		platform: 'instagram',
		category: 'Instagram - Tăng Like bài viết',
		name: 'SV1 - Like bài viết / Reels Instagram [Nhanh - Ổn định]',
		description: 'Hỗ trợ cả ảnh, album và Reels. Tài khoản Instagram phải để chế độ Công khai.',
		provider_rate: 14000,
		sell_rate: 19500,
		min_qty: 50,
		max_qty: 100000,
		refill: 1,
		cancel: 1,
		average_time: '10 - 20 phút',
	},
	{
		provider_service_id: '302',
		platform: 'instagram',
		category: 'Instagram - Tăng Follow',
		name: 'SV2 - Follow Instagram Quốc tế chất lượng [Bảo hành 30 ngày]',
		description: 'Tài khoản có avatar và bài viết đầy đủ, tự động bảo hành 30 ngày qua nút Refill.',
		provider_rate: 28000,
		sell_rate: 39000,
		min_qty: 100,
		max_qty: 200000,
		refill: 1,
		cancel: 1,
		average_time: '20 - 60 phút',
	},
	{
		provider_service_id: '303',
		platform: 'instagram',
		category: 'Instagram - View Reels / Story',
		name: 'SV3 - View Reels / Video Instagram Siêu tốc',
		description: 'Lên view nhanh ngay sau khi đặt, phù hợp kéo reach cho video Reels.',
		provider_rate: 3500,
		sell_rate: 5500,
		min_qty: 500,
		max_qty: 2000000,
		refill: 0,
		cancel: 0,
		average_time: '5 - 15 phút',
	},
	// YouTube
	{
		provider_service_id: '401',
		platform: 'youtube',
		category: 'YouTube - Tăng View Video',
		name: 'SV1 - View YouTube Ổn định [Bảo hành trọn đời - Không tụt]',
		description: 'Nguồn view chất lượng cao từ đề xuất và tìm kiếm, hỗ trợ video dài và Shorts.',
		provider_rate: 48000,
		sell_rate: 65000,
		min_qty: 500,
		max_qty: 500000,
		refill: 1,
		cancel: 1,
		average_time: '1 - 4 giờ',
	},
	{
		provider_service_id: '402',
		platform: 'youtube',
		category: 'YouTube - Tăng Subscribe kênh',
		name: 'SV2 - Subscribe kênh YouTube [Bảo hành 30 ngày]',
		description: 'Yêu cầu kênh có tối thiểu 1 video công khai và không ẩn số người đăng ký.',
		provider_rate: 240000,
		sell_rate: 320000,
		min_qty: 100,
		max_qty: 20000,
		refill: 1,
		cancel: 0,
		average_time: '6 - 24 giờ',
	},
	{
		provider_service_id: '403',
		platform: 'youtube',
		category: 'YouTube - Like Video / Shorts',
		name: 'SV3 - Like Video & YouTube Shorts [Bảo hành 30 ngày]',
		description: 'Tăng lượt thích nhanh, ổn định, có nút bảo hành khi tụt.',
		provider_rate: 26000,
		sell_rate: 36000,
		min_qty: 50,
		max_qty: 100000,
		refill: 1,
		cancel: 1,
		average_time: '15 - 45 phút',
	},
	// Telegram
	{
		provider_service_id: '501',
		platform: 'telegram',
		category: 'Telegram - Thành viên Channel / Group',
		name: 'SV1 - Member Channel/Group Telegram [Không tụt - Bảo hành 30 ngày]',
		description: 'Tăng thành viên kênh hoặc nhóm Telegram công khai, tốc độ lên đều tự nhiên.',
		provider_rate: 36000,
		sell_rate: 49000,
		min_qty: 100,
		max_qty: 100000,
		refill: 1,
		cancel: 1,
		average_time: '15 - 60 phút',
	},
	{
		provider_service_id: '502',
		platform: 'telegram',
		category: 'Telegram - View bài viết Channel',
		name: 'SV2 - View bài viết Telegram Channel [Lên ngay]',
		description: 'Dán link bài viết công khai dạng https://t.me/channel/123.',
		provider_rate: 3000,
		sell_rate: 4800,
		min_qty: 500,
		max_qty: 1000000,
		refill: 0,
		cancel: 0,
		average_time: '3 - 10 phút',
	},
	// Shopee
	{
		provider_service_id: '601',
		platform: 'shopee',
		category: 'Shopee - Tăng Follow Shop',
		name: 'SV1 - Follow Gian hàng Shopee Việt [Uy tín - Ổn định]',
		description: 'Tăng lượt theo dõi gian hàng Shopee từ tài khoản Việt, giúp tăng độ tin cậy khi khách xem shop.',
		provider_rate: 52000,
		sell_rate: 69000,
		min_qty: 100,
		max_qty: 50000,
		refill: 1,
		cancel: 0,
		average_time: '1 - 3 giờ',
	},
	{
		provider_service_id: '602',
		platform: 'shopee',
		category: 'Shopee - Tym sản phẩm',
		name: 'SV2 - Tym (Yêu thích) Sản phẩm Shopee [Nhanh]',
		description: 'Tăng lượt yêu thích sản phẩm giúp tăng tỷ lệ chuyển đổi trên sàn.',
		provider_rate: 38000,
		sell_rate: 52000,
		min_qty: 50,
		max_qty: 20000,
		refill: 0,
		cancel: 0,
		average_time: '30 - 90 phút',
	},
	// Threads
	{
		provider_service_id: '701',
		platform: 'threads',
		category: 'Threads - Follow & Like',
		name: 'SV1 - Follow tài khoản Threads [Bảo hành 30 ngày]',
		description: 'Tăng người theo dõi Threads ổn định, hỗ trợ xây kênh thương hiệu cá nhân.',
		provider_rate: 48000,
		sell_rate: 66000,
		min_qty: 100,
		max_qty: 50000,
		refill: 1,
		cancel: 1,
		average_time: '30 - 90 phút',
	},
	{
		provider_service_id: '702',
		platform: 'threads',
		category: 'Threads - Follow & Like',
		name: 'SV2 - Like bài viết Threads [Nhanh]',
		description: 'Tăng tim bài đăng Threads công khai, lên nhanh sau 10 phút.',
		provider_rate: 25000,
		sell_rate: 35000,
		min_qty: 50,
		max_qty: 50000,
		refill: 0,
		cancel: 1,
		average_time: '10 - 30 phút',
	},
	// Twitter / X
	{
		provider_service_id: '801',
		platform: 'twitter',
		category: 'X (Twitter) - Follow & Tương tác',
		name: 'SV1 - Follow X (Twitter) [Bảo hành 30 ngày]',
		description: 'Tăng người theo dõi tài khoản X/Twitter công khai, thích hợp cho dự án Web3/Global.',
		provider_rate: 65000,
		sell_rate: 88000,
		min_qty: 100,
		max_qty: 50000,
		refill: 1,
		cancel: 1,
		average_time: '1 - 3 giờ',
	},
	{
		provider_service_id: '802',
		platform: 'twitter',
		category: 'X (Twitter) - Follow & Tương tác',
		name: 'SV2 - View & Impression bài viết X (Twitter) [Siêu tốc]',
		description: 'Kéo lượt hiển thị bài đăng trên X tức thì.',
		provider_rate: 6000,
		sell_rate: 9500,
		min_qty: 500,
		max_qty: 1000000,
		refill: 0,
		cancel: 0,
		average_time: '5 - 15 phút',
	},
];

function seedInitialData() {
	const userCount = get('SELECT COUNT(*) AS count FROM users');
	if (userCount && userCount.count > 0) return;

	execTransaction(() => {
		// Default settings (pre-populated from canonical CMS defaults)
		const defaultSettings = {
			...DEFAULT_CMS,
			faqs_json: JSON.stringify(DEFAULT_FAQS),
			tiers_json: JSON.stringify([
				{ key: 'member', label: 'Thành viên', discountPercent: 0, minDeposit: 0, color: 'secondary' },
				{ key: 'ctv', label: 'Cộng tác viên', discountPercent: 3, minDeposit: 1000000, color: 'info' },
				{ key: 'agency', label: 'Đại lý', discountPercent: 6, minDeposit: 5000000, color: 'primary' },
				{ key: 'npp', label: 'Nhà phân phối', discountPercent: 10, minDeposit: 20000000, color: 'warning' },
			]),
			provider_api_url: 'https://smm.baostar.net/api/v2',
			provider_api_key: '',
			provider_mode: 'demo', // 'demo' | 'live'
			provider_currency: 'VND', // 'VND' | 'USD'
			usd_to_vnd: '27000',
			default_markup_percent: '25',
			bank_id: 'MB',
			bank_name: 'MB Bank (Quân Đội)',
			bank_account_no: '0988888888',
			bank_account_name: 'S88 SOCIAL MEDIA',
			deposit_prefix: 'S88',
			deposit_bonus_percent: '0',
			deposit_min_amount: '10000',
			webhook_provider: 'sepay',
			webhook_secret: `s88_wh_${crypto.randomBytes(12).toString('hex')}`,
			webhook_enabled: '1',
			telegram_bot_token: '',
			telegram_chat_id: '',
			telegram_notify_deposit: '1',
			telegram_notify_order: '1',
			telegram_notify_ticket: '1',
			telegram_notify_error: '1',
			affiliate_enabled: '1',
			affiliate_percent: '5',
		};
		Object.entries(defaultSettings).forEach(([k, v]) => {
			setSetting(k, v, { skipSave: true });
		});

		// Seed users: admin & demo customer
		const adminHash = bcrypt.hashSync('admin123', 10);
		const demoHash = bcrypt.hashSync('demo123', 10);

		const adminRes = run(
			`INSERT INTO users (username, email, full_name, password_hash, role, tier, balance, total_deposited, total_spent, api_key, phone)
			 VALUES (?, ?, ?, ?, 'admin', 'npp', 10000000, 10000000, 0, ?, '0988888888')`,
			['admin', 'admin@s88.vn', 'Quản trị viên S88', adminHash, generateApiKey()],
			{ skipSave: true },
		);

		const demoRes = run(
			`INSERT INTO users (username, email, full_name, password_hash, role, tier, balance, total_deposited, total_spent, api_key, phone)
			 VALUES (?, ?, ?, ?, 'user', 'ctv', 585000, 1000000, 415000, ?, '0912345678')`,
			['demo', 'demo@s88.vn', 'Khách hàng Demo', demoHash, generateApiKey()],
			{ skipSave: true },
		);
		const demoUserId = demoRes.lastInsertRowid;

		// Seed services
		const insertedServices = [];
		SEED_SERVICES.forEach((svc, idx) => {
			const markup =
				svc.provider_rate > 0
					? Math.round(((svc.sell_rate - svc.provider_rate) / svc.provider_rate) * 100)
					: 25;
			const res = run(
				`INSERT INTO services (provider_service_id, platform, category, name, description, type, provider_rate, sell_rate, markup_percent, min_qty, max_qty, refill, cancel, average_time, is_active, sort_order)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
				[
					svc.provider_service_id,
					svc.platform,
					svc.category,
					svc.name,
					svc.description,
					svc.type || 'Default',
					svc.provider_rate,
					svc.sell_rate,
					markup,
					svc.min_qty,
					svc.max_qty,
					svc.refill ? 1 : 0,
					svc.cancel ? 1 : 0,
					svc.average_time || '15 - 60 phút',
					idx + 1,
				],
				{ skipSave: true },
			);
			insertedServices.push({ ...svc, id: res.lastInsertRowid });
		});

		// Seed sample orders for demo user across recent days
		const sampleOrders = [
			{
				svcIdx: 0,
				link: 'https://www.facebook.com/s88official/posts/1029384756',
				quantity: 1000,
				status: 'Completed',
				start_count: 145,
				remains: 0,
				daysAgo: 5,
			},
			{
				svcIdx: 6,
				link: 'https://www.tiktok.com/@s88.media/video/73918273645123',
				quantity: 5000,
				status: 'Completed',
				start_count: 320,
				remains: 0,
				daysAgo: 3,
			},
			{
				svcIdx: 7,
				link: 'https://www.tiktok.com/@s88.media',
				quantity: 2000,
				status: 'In progress',
				start_count: 1250,
				remains: 480,
				daysAgo: 1,
			},
			{
				svcIdx: 12,
				link: 'https://www.instagram.com/s88.studio',
				quantity: 1500,
				status: 'Processing',
				start_count: 890,
				remains: 1500,
				daysAgo: 0,
			},
		];

		sampleOrders.forEach((o, i) => {
			const svc = insertedServices[o.svcIdx];
			if (!svc) return;
			const charge = Math.round((svc.sell_rate * o.quantity) / 1000);
			const providerCost = Math.round((svc.provider_rate * o.quantity) / 1000);
			const createdExpr = `datetime('now', '-${o.daysAgo} days')`;
			run(
				`INSERT INTO orders (user_id, service_id, provider_service_id, provider_order_id, platform, service_name, link, quantity, unit_rate, provider_cost, charge, start_count, remains, status, refill_available, mode, created_at, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo', ${createdExpr}, ${createdExpr})`,
				[
					demoUserId,
					svc.id,
					svc.provider_service_id,
					`BS-${98010 + i}`,
					svc.platform,
					svc.name,
					o.link,
					o.quantity,
					svc.sell_rate,
					providerCost,
					charge,
					o.start_count,
					o.remains,
					o.status,
					svc.refill ? 1 : 0,
				],
				{ skipSave: true },
			);
		});

		// Seed sample deposit & transactions
		run(
			`INSERT INTO deposits (user_id, amount, bonus, method, bank_name, transfer_code, status, note, approved_by, created_at, updated_at)
			 VALUES (?, 1000000, 0, 'vietqr', 'MB Bank (Quân Đội)', 'S88 DEMO', 'approved', 'Nạp tiền tự động qua VietQR', ?, datetime('now', '-5 days'), datetime('now', '-5 days'))`,
			[demoUserId, adminRes.lastInsertRowid],
			{ skipSave: true },
		);

		run(
			`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id, created_at)
			 VALUES (?, 'deposit', 1000000, 0, 1000000, 'Nạp tiền thành công qua VietQR (S88 DEMO)', 'DEP-1', datetime('now', '-5 days'))`,
			[demoUserId],
			{ skipSave: true },
		);
		run(
			`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id, created_at)
			 VALUES (?, 'order', -415000, 1000000, 585000, 'Thanh toán các đơn hàng dịch vụ MXH', 'ORD-BATCH', datetime('now', '-1 days'))`,
			[demoUserId],
			{ skipSave: true },
		);

		// Seed announcements
		const announcements = [
			{
				title: 'Chào mừng đến với hệ thống S88 Social Media!',
				content:
					'Hệ thống hỗ trợ tự động tăng tương tác Facebook, TikTok, Instagram, YouTube, Telegram, Shopee & Kho Tài Nguyên Số tốc độ cao. Nạp tiền qua VietQR xử lý nhanh chóng, hỗ trợ kết nối S88 API V2 dành cho Đại lý.',
				level: 'primary',
				is_pinned: 1,
			},
			{
				title: 'Cập nhật Server TikTok & Facebook ổn định tốc độ cao',
				content:
					'Các gói SV1, SV2 TikTok và SV3, SV4 Facebook đã mở lại tính năng bảo hành tự động 30 ngày (nút Refill ngay tại trang Lịch sử đơn hàng).',
				level: 'success',
				is_pinned: 1,
			},
			{
				title: 'Lưu ý quan trọng khi đặt đơn & yêu cầu bảo hành',
				content:
					'Vui lòng mở công khai tài khoản/bài viết trước khi chạy. Không đặt trùng nhiều đơn cho cùng 1 link khi đơn cũ chưa hoàn thành để tránh sai số liệu đếm ban đầu.',
				level: 'warning',
				is_pinned: 0,
			},
		];
		announcements.forEach((a) => {
			run(
				`INSERT INTO announcements (title, content, level, is_pinned) VALUES (?, ?, ?, ?)`,
				[a.title, a.content, a.level, a.is_pinned],
				{ skipSave: true },
			);
		});

		// Seed sample support ticket
		const tRes = run(
			`INSERT INTO tickets (user_id, order_id, category, subject, status)
			 VALUES (?, 3, 'speed', 'Hỏi về tiến độ đơn Follow TikTok #3', 'answered')`,
			[demoUserId],
			{ skipSave: true },
		);
		run(
			`INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message)
			 VALUES (?, ?, 'user', 'Chào admin, đơn #3 của mình đang chạy rất ổn, cho mình hỏi còn khoảng bao lâu thì xong ạ?')`,
			[tRes.lastInsertRowid, demoUserId],
			{ skipSave: true },
		);
		run(
			`INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message)
			 VALUES (?, ?, 'admin', 'Chào bạn! Đơn #3 đã chạy được hơn 75%, dự kiến hoàn thành trong khoảng 20-30 phút tới nhé. Cảm ơn bạn đã sử dụng S88 Social Media!')`,
			[tRes.lastInsertRowid, adminRes.lastInsertRowid],
			{ skipSave: true },
		);
	});
}

const SEED_RESOURCE_PRODUCTS = [
	{
		category: 'Tài khoản Facebook / Fanpage',
		name: 'Tài khoản Facebook Cổ Việt (2018 - 2021, Xác minh danh tính)',
		description: 'Tài khoản người dùng thật lâu năm, có bạn bè và lịch sử hoạt động tự nhiên, thích hợp quản lý Fanpage & chạy quảng cáo.',
		country: 'VN',
		warranty: 'Bảo hành login lần đầu 24h (1 đổi 1 nếu sai pass/checkpoint)',
		format_hint: 'UID|PASS|2FA|EMAIL|PASSMAIL',
		price: 65000,
		original_price: 85000,
		badge: 'Bán chạy',
		sold_count: 142,
		stockCount: 12,
		sampleGen: (n) =>
			`100088450${100 + n}|S88FbPass@${2026 + n}|JBSWY3DPEHPK${1000 + n}|fbco${n}@s88mail.vn|MailPass#${n}`,
	},
	{
		category: 'Tài khoản Facebook / Fanpage',
		name: 'Fanpage Facebook Profile Kháng (5.000+ Follow sẵn)',
		description: 'Fanpage giao diện mới đã có sẵn hơn 5.000 người theo dõi thật, đổi tên được ngay, thích hợp bán hàng online.',
		country: 'VN',
		warranty: 'Bàn giao full quyền quản trị viên, bảo hành 7 ngày',
		format_hint: 'LINK_FANPAGE|UID_ADMIN|NOTE',
		price: 180000,
		original_price: 240000,
		badge: 'Hot',
		sold_count: 38,
		stockCount: 6,
		sampleGen: (n) =>
			`https://facebook.com/s88page.shop${n}|AdminUID:100099110${n}|Da bat khang - san 5k follow`,
	},
	{
		category: 'Tài khoản TikTok / Kênh',
		name: 'Kênh TikTok Việt bật Live & TikTok Shop (1.000+ Follow)',
		description: 'Kênh sạch không gậy vi phạm, đã mở đủ điều kiện bật Livestream và gắn giỏ hàng Affiliate TikTok Shop.',
		country: 'VN',
		warranty: 'Bảo hành đăng nhập & kiểm tra thông số 24h',
		format_hint: 'USERNAME|PASS|EMAIL|PASSMAIL',
		price: 95000,
		original_price: 130000,
		badge: 'Phổ biến',
		sold_count: 89,
		stockCount: 10,
		sampleGen: (n) =>
			`s88.tiktok.vn${n}|TkS88Pass#${100 + n}|tiktokvn${n}@s88mail.vn|MailTk@${n}`,
	},
	{
		category: 'Tài khoản TikTok / Kênh',
		name: 'Tài khoản TikTok Ads Business Center (Agency Verified)',
		description: 'Tài khoản quảng cáo TikTok trả trước đã xác minh doanh nghiệp, nạp tiền chạy mượt, hạn chế đình chỉ.',
		country: 'Global',
		warranty: 'Bảo hành login & quyền tạo chiến dịch trong 48h',
		format_hint: 'EMAIL|PASS|BC_ID',
		price: 150000,
		original_price: 195000,
		badge: 'Chuyên nghiệp',
		sold_count: 27,
		stockCount: 5,
		sampleGen: (n) => `ads.bc${n}@s88agency.vn|BcPass2026!${n}|BC-739200${100 + n}`,
	},
	{
		category: 'Proxy IPv4 / IPv6',
		name: 'Proxy Dân Cư Việt Nam IPv4 Private (30 ngày - Không giới hạn)',
		description: 'IPv4 riêng biệt 1 người dùng/IP, băng thông không giới hạn, độ trễ thấp, phù hợp nuôi tài khoản & automation.',
		country: 'VN',
		warranty: 'Bảo hành đổi IP miễn phí suốt 30 ngày nếu lỗi mạng',
		format_hint: 'IP:PORT:USER:PASS',
		price: 35000,
		original_price: 45000,
		badge: 'Tốc độ cao',
		sold_count: 315,
		stockCount: 20,
		sampleGen: (n) => `103.142.26.${50 + n}:8080:s88user${n}:PrxVN@${7000 + n}`,
	},
	{
		category: 'Proxy IPv4 / IPv6',
		name: 'Proxy IPv6 Private Siêu Rẻ (30 ngày - Hỗ trợ HTTP/SOCKS5)',
		description: 'Giải pháp tối ưu chi phí cho hệ thống nhiều luồng, hỗ trợ cả HTTP và SOCKS5, kích hoạt dùng ngay.',
		country: 'US',
		warranty: 'Bảo hành kết nối ổn định 30 ngày',
		format_hint: 'IP:PORT:USER:PASS',
		price: 8000,
		original_price: 12000,
		badge: 'Giá sỉ',
		sold_count: 540,
		stockCount: 30,
		sampleGen: (n) => `45.90.18.${10 + n}:1080:s88v6_${n}:V6Pass#${2000 + n}`,
	},
	{
		category: 'Công cụ Marketing & AI',
		name: 'Tài khoản Canva Pro / CapCut Pro (Gói 1 Tháng - Riêng tư)',
		description: 'Mở khóa toàn bộ kho mẫu thiết kế, xuất video 4K không logo, công cụ AI xóa nền hỗ trợ làm content MXH.',
		country: 'Global',
		warranty: 'Bảo hành trọn gói 30 ngày sử dụng',
		format_hint: 'EMAIL|PASS|LOAI_GOI',
		price: 45000,
		original_price: 79000,
		badge: 'Tiện ích',
		sold_count: 210,
		stockCount: 15,
		sampleGen: (n) => `creator.pro${n}@s88tools.vn|ToolPro@${900 + n}|Canva+CapCut-30D`,
	},
	{
		category: 'Email & Tài nguyên khác',
		name: 'Gmail Cổ 2020 - 2022 (Đã xác minh, kèm Mail khôi phục)',
		description: 'Gmail tạo lâu năm độ tin cậy cao, dùng đăng ký dịch vụ, tạo kênh YouTube/TikTok ổn định, ít đòi xác minh.',
		country: 'VN',
		warranty: 'Bảo hành login đầu tiên 24h',
		format_hint: 'EMAIL|PASS|RECOVERY_EMAIL',
		price: 15000,
		original_price: 22000,
		badge: 'Ổn định',
		sold_count: 460,
		stockCount: 25,
		sampleGen: (n) => `s88.vintage.${2020 + (n % 3)}.${n}@gmail.com|GmPass!${500 + n}|rec${n}@s88backup.vn`,
	},
];

function seedResourcesIfEmpty() {
	const countRow = get('SELECT COUNT(*) AS count FROM resource_products');
	if (countRow && countRow.count > 0) return;

	execTransaction(() => {
		SEED_RESOURCE_PRODUCTS.forEach((p, idx) => {
			const res = run(
				`INSERT INTO resource_products (category, name, description, country, warranty, format_hint, price, original_price, badge, is_active, sold_count, sort_order)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
				[
					p.category,
					p.name,
					p.description,
					p.country,
					p.warranty,
					p.format_hint,
					p.price,
					p.original_price,
					p.badge,
					p.sold_count,
					idx + 1,
				],
				{ skipSave: true },
			);
			const prodId = res.lastInsertRowid;
			for (let i = 1; i <= p.stockCount; i += 1) {
				run(
					`INSERT INTO resource_stock_items (product_id, content, status) VALUES (?, ?, 'available')`,
					[prodId, p.sampleGen(i)],
					{ skipSave: true },
				);
			}
		});
	});
}

function ensureColumn(table, column, definition) {
	const cols = all(`PRAGMA table_info(${table})`);
	if (!cols.some((c) => c.name === column)) {
		execSql(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
	}
}

function migrateMultiProvider() {
	ensureColumn('services', 'provider_id', 'INTEGER NOT NULL DEFAULT 1');
	ensureColumn('services', 'remote_service_id', "TEXT DEFAULT ''");
	ensureColumn('orders', 'provider_id', 'INTEGER NOT NULL DEFAULT 1');
	ensureColumn('orders', 'provider_name', "TEXT DEFAULT 'Baostar SMM'");

	// Ensure default Baostar provider #1 exists
	const countRow = get('SELECT COUNT(*) AS count FROM api_providers');
	if (!countRow || countRow.count === 0) {
		const settings = getAllSettings();
		run(
			`INSERT INTO api_providers (name, api_url, api_key, mode, currency, exchange_rate, default_markup, last_balance, last_balance_currency, note, is_active)
			 VALUES (?, ?, ?, ?, ?, ?, ?, 15000000, 'VND', ?, 1)`,
			[
				'Baostar SMM (Nguồn chính)',
				settings.provider_api_url || 'https://smm.baostar.net/api/v2',
				settings.provider_api_key || '',
				settings.provider_mode || 'demo',
				settings.provider_currency || 'VND',
				Number(settings.usd_to_vnd || 27000),
				Number(settings.default_markup_percent || 25),
				'Nguồn API V2 mặc định tương thích smm.baostar.net. Bạn có thể thêm nhiều nguồn giá rẻ khác bất cứ lúc nào.',
			],
		);
	}

	// Backfill remote_service_id for any legacy services
	run(
		`UPDATE services SET remote_service_id = provider_service_id WHERE remote_service_id IS NULL OR remote_service_id = ''`,
	);
}

function migrateGrowthAndAutomation() {
	// User affiliate columns
	ensureColumn('users', 'referred_by', 'INTEGER DEFAULT NULL');
	ensureColumn('users', 'affiliate_earned', 'REAL NOT NULL DEFAULT 0');

	// Service Auto-Failover & Drip-Feed columns
	ensureColumn('services', 'backup_provider_id', 'INTEGER DEFAULT NULL');
	ensureColumn('services', 'backup_remote_service_id', "TEXT DEFAULT ''");
	ensureColumn('services', 'backup_provider_rate', 'REAL NOT NULL DEFAULT 0');
	ensureColumn('services', 'dripfeed', 'INTEGER NOT NULL DEFAULT 0');

	// Order Voucher, Drip-Feed & Failover audit columns
	ensureColumn('orders', 'voucher_code', "TEXT DEFAULT ''");
	ensureColumn('orders', 'discount_amount', 'REAL NOT NULL DEFAULT 0');
	ensureColumn('orders', 'drip_runs', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('orders', 'drip_interval', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('orders', 'failover_used', 'INTEGER NOT NULL DEFAULT 0');

	// Deposit external transaction id for Bank Webhook idempotency
	ensureColumn('deposits', 'external_tx_id', "TEXT DEFAULT ''");

	execSql(`
		CREATE TABLE IF NOT EXISTS vouchers (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			code TEXT UNIQUE NOT NULL,
			type TEXT NOT NULL DEFAULT 'order_percent',
			value REAL NOT NULL DEFAULT 10,
			min_order REAL NOT NULL DEFAULT 0,
			max_discount REAL NOT NULL DEFAULT 0,
			max_uses INTEGER NOT NULL DEFAULT 100,
			used_count INTEGER NOT NULL DEFAULT 0,
			expires_at TEXT DEFAULT '',
			is_active INTEGER NOT NULL DEFAULT 1,
			note TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS voucher_redemptions (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			voucher_id INTEGER NOT NULL,
			user_id INTEGER NOT NULL,
			order_id INTEGER,
			amount_saved REAL NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (voucher_id) REFERENCES vouchers(id),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		CREATE TABLE IF NOT EXISTS affiliate_commissions (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			referrer_id INTEGER NOT NULL,
			referred_user_id INTEGER NOT NULL,
			deposit_id INTEGER,
			deposit_amount REAL NOT NULL DEFAULT 0,
			commission_percent REAL NOT NULL DEFAULT 5,
			commission_amount REAL NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (referrer_id) REFERENCES users(id),
			FOREIGN KEY (referred_user_id) REFERENCES users(id)
		);

		CREATE TABLE IF NOT EXISTS user_favorite_services (
			user_id INTEGER NOT NULL,
			service_id INTEGER NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			PRIMARY KEY (user_id, service_id),
			FOREIGN KEY (user_id) REFERENCES users(id),
			FOREIGN KEY (service_id) REFERENCES services(id)
		);

		CREATE INDEX IF NOT EXISTS idx_deposits_ext_tx ON deposits(external_tx_id);
		CREATE INDEX IF NOT EXISTS idx_aff_referrer ON affiliate_commissions(referrer_id);
		CREATE INDEX IF NOT EXISTS idx_voucher_red_user ON voucher_redemptions(voucher_id, user_id);
	`);

	// Ensure default integration settings exist on upgraded DBs
	const ensureDefaults = {
		webhook_provider: 'sepay',
		webhook_secret: `s88_wh_${crypto.randomBytes(12).toString('hex')}`,
		webhook_enabled: '1',
		telegram_bot_token: '',
		telegram_chat_id: '',
		telegram_notify_deposit: '1',
		telegram_notify_order: '1',
		telegram_notify_ticket: '1',
		telegram_notify_error: '1',
		affiliate_enabled: '1',
		affiliate_percent: '5',
	};
	Object.entries(ensureDefaults).forEach(([k, v]) => {
		const existing = get('SELECT key FROM settings WHERE key = ?', [k]);
		if (!existing) setSetting(k, v, { skipSave: true });
	});

	// Enable Drip-Feed by default on major View/Like/Follow packages if none enabled yet
	const dripCount = get('SELECT COUNT(*) AS count FROM services WHERE dripfeed = 1');
	if (!dripCount || dripCount.count === 0) {
		run(
			`UPDATE services SET dripfeed = 1 WHERE platform IN ('facebook', 'tiktok', 'instagram', 'youtube') AND type = 'Default'`,
			[],
			{ skipSave: true },
		);
	}

	// Seed 2 starter Vouchers / Giftcodes if empty
	const vCount = get('SELECT COUNT(*) AS count FROM vouchers');
	if (!vCount || vCount.count === 0) {
		run(
			`INSERT INTO vouchers (code, type, value, min_order, max_discount, max_uses, note, is_active)
			 VALUES (?, 'order_percent', 10, 10000, 50000, 500, 'Giảm 10% đơn MXH cho thành viên mới (tối đa 50.000đ)', 1)`,
			['S88WELCOME'],
			{ skipSave: true },
		);
		run(
			`INSERT INTO vouchers (code, type, value, min_order, max_discount, max_uses, note, is_active)
			 VALUES (?, 'wallet_gift', 20000, 0, 20000, 200, 'Giftcode trải nghiệm cộng thẳng 20.000đ vào ví S88', 1)`,
			['S88GIFT20K'],
			{ skipSave: true },
		);
	}
}

function migratePhase2Competitive() {
	// Crypto deposit metadata on deposits table
	ensureColumn('deposits', 'usdt_amount', 'REAL DEFAULT 0');
	ensureColumn('deposits', 'network', "TEXT DEFAULT ''");
	ensureColumn('deposits', 'tx_hash', "TEXT DEFAULT ''");

	// 3-State Operational Status (active / slow / maintenance) + status_note on services & resource_products
	ensureColumn('services', 'service_status', "TEXT NOT NULL DEFAULT 'active'");
	ensureColumn('services', 'status_note', "TEXT DEFAULT ''");
	ensureColumn('resource_products', 'service_status', "TEXT NOT NULL DEFAULT 'active'");
	ensureColumn('resource_products', 'status_note', "TEXT DEFAULT ''");

	execSql(`
		-- Gói A: Service Changelog / Updates Feed
		CREATE TABLE IF NOT EXISTS service_updates (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			service_id INTEGER,
			provider_service_id TEXT DEFAULT '',
			service_name TEXT NOT NULL,
			platform TEXT DEFAULT 'other',
			change_type TEXT NOT NULL DEFAULT 'info',
			old_value TEXT DEFAULT '',
			new_value TEXT DEFAULT '',
			note TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		-- Gói B: VIP Monthly Auto-Like / Auto-View Subscriptions
		CREATE TABLE IF NOT EXISTS vip_subscriptions (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			service_id INTEGER NOT NULL,
			platform TEXT NOT NULL DEFAULT 'facebook',
			service_name TEXT NOT NULL,
			target_link TEXT NOT NULL,
			target_label TEXT DEFAULT '',
			posts_per_day INTEGER NOT NULL DEFAULT 5,
			qty_per_post INTEGER NOT NULL DEFAULT 100,
			duration_days INTEGER NOT NULL DEFAULT 30,
			reactions TEXT DEFAULT 'like',
			unit_rate REAL NOT NULL DEFAULT 0,
			total_charge REAL NOT NULL DEFAULT 0,
			provider_cost REAL NOT NULL DEFAULT 0,
			posts_delivered INTEGER NOT NULL DEFAULT 0,
			status TEXT NOT NULL DEFAULT 'active',
			expires_at TEXT NOT NULL,
			note TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id),
			FOREIGN KEY (service_id) REFERENCES services(id)
		);

		-- Gói C: 1-Click Digital Resource Warranty Replacement Claims
		CREATE TABLE IF NOT EXISTS resource_warranty_claims (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			order_code TEXT NOT NULL,
			user_id INTEGER NOT NULL,
			product_id INTEGER NOT NULL,
			product_name TEXT NOT NULL,
			stock_item_id INTEGER NOT NULL,
			faulty_content TEXT NOT NULL,
			reason TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending',
			replacement_stock_id INTEGER,
			replacement_content TEXT DEFAULT '',
			refund_amount REAL NOT NULL DEFAULT 0,
			admin_note TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (order_id) REFERENCES resource_orders(id),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		-- Gói C: Agency Saved Client Links / Targets
		CREATE TABLE IF NOT EXISTS saved_targets (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			platform TEXT NOT NULL DEFAULT 'facebook',
			label TEXT NOT NULL,
			link TEXT NOT NULL,
			note TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		-- Gói D: 7-Day Daily Check-in Streak Rewards
		CREATE TABLE IF NOT EXISTS daily_checkins (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			checkin_date TEXT NOT NULL,
			streak_day INTEGER NOT NULL DEFAULT 1,
			reward_amount REAL NOT NULL DEFAULT 500,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			UNIQUE(user_id, checkin_date),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		-- Gói D: White-Label Child Panel Reseller Rental
		CREATE TABLE IF NOT EXISTS child_panel_requests (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			domain TEXT NOT NULL,
			brand_name TEXT NOT NULL,
			admin_username TEXT NOT NULL DEFAULT 'admin',
			currency TEXT NOT NULL DEFAULT 'VND',
			monthly_price REAL NOT NULL DEFAULT 299000,
			status TEXT NOT NULL DEFAULT 'pending',
			nameservers TEXT DEFAULT '',
			admin_note TEXT DEFAULT '',
			expires_at TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		CREATE INDEX IF NOT EXISTS idx_service_updates_created ON service_updates(id DESC);
		CREATE INDEX IF NOT EXISTS idx_vip_subs_user ON vip_subscriptions(user_id, status);
		CREATE INDEX IF NOT EXISTS idx_res_warranty_status ON resource_warranty_claims(status, user_id);
		CREATE INDEX IF NOT EXISTS idx_saved_targets_user ON saved_targets(user_id);
		CREATE INDEX IF NOT EXISTS idx_daily_checkins_user ON daily_checkins(user_id, checkin_date);
		CREATE INDEX IF NOT EXISTS idx_child_panels_user ON child_panel_requests(user_id, status);
	`);

	// Default settings for USDT Crypto (Remitano TRC20), Daily Check-in & Child Panel
	const phase2Defaults = {
		usdt_enabled: '1',
		usdt_wallet_trc20: 'TBRqQMxULDh87RFXPHqTvVNyMjVH3p6ayy',
		usdt_wallet_bep20: '',
		usdt_rate_vnd: '25500',
		usdt_rate_mode: 'auto_spread',
		usdt_rate_spread_vnd: '-300',
		usdt_bonus_percent: '0',
		usdt_min_amount: '5',
		checkin_enabled: '1',
		checkin_rewards: '100,100,100,100,100,100,100',
		vip_discount_percent: '10',
		child_panel_price_monthly: '299000',
		child_panel_nameservers: 'ns1.s88cloud.vn\nns2.s88cloud.vn',
	};
	Object.entries(phase2Defaults).forEach(([k, v]) => {
		const existing = get('SELECT key FROM settings WHERE key = ?', [k]);
		if (!existing) setSetting(k, v, { skipSave: true });
	});

	// Replace legacy placeholder demo USDT wallets with real Remitano TRC20 wallet (never overwrites custom Admin edits)
	const curTrc20 = get("SELECT value FROM settings WHERE key = 'usdt_wallet_trc20'");
	if (curTrc20 && curTrc20.value === 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE') {
		setSetting('usdt_wallet_trc20', 'TBRqQMxULDh87RFXPHqTvVNyMjVH3p6ayy', { skipSave: true });
	}
	const curBep20 = get("SELECT value FROM settings WHERE key = 'usdt_wallet_bep20'");
	if (curBep20 && curBep20.value === '0x71C7656EC7ab88b098defB751B7401B5f6d8976F') {
		setSetting('usdt_wallet_bep20', '', { skipSave: true });
	}

	// Migrate legacy default check-in rewards to sustainable 100đ/day weekly auto-reset cycle
	const curCheckinRewards = get("SELECT value FROM settings WHERE key = 'checkin_rewards'");
	if (
		curCheckinRewards &&
		(curCheckinRewards.value === '500,800,1000,1500,2000,3000,5000' ||
			curCheckinRewards.value === '200,200,200,200,200,200,200')
	) {
		setSetting('checkin_rewards', '100,100,100,100,100,100,100', { skipSave: true });
	}

	// Seed initial realistic service changelog entries if empty
	const updCount = get('SELECT COUNT(*) AS count FROM service_updates');
	if (!updCount || updCount.count === 0) {
		const starterUpdates = [
			[
				1,
				'101',
				'SV1 - Like bài viết Facebook Việt Nam [Nhanh - Ổn định]',
				'facebook',
				'price_down',
				'26.000 đ',
				'22.000 đ',
				'Ưu đãi giảm trực tiếp 15% sau khi tối ưu hạ tầng máy chủ S88.',
			],
			[
				4,
				'201',
				'SV1 - Follow TikTok Quốc tế [Tốc độ cao - Bảo hành 30 ngày]',
				'tiktok',
				'new',
				'',
				'35.000 đ',
				'Hỗ trợ chạy nhỏ giọt Drip-Feed & bảo hành 1 chạm Refill ổn định.',
			],
			[
				7,
				'301',
				'SV1 - Follow Instagram Cao cấp [Ổn định - BH 30 ngày]',
				'instagram',
				'enabled',
				'Tạm bảo trì',
				'Đang hoạt động',
				'Server đã hoàn tất nâng cấp thuật toán chống tụt, hoạt động mượt mà ổn định.',
			],
			[
				9,
				'401',
				'SV1 - View YouTube Ổn định [Hỗ trợ đề xuất]',
				'youtube',
				'price_down',
				'48.000 đ',
				'38.000 đ',
				'Tối ưu giá tốt cho Đại lý & nâng cấp cụm máy chủ S88 hoạt động ổn định.',
			],
		];
		starterUpdates.forEach((row) => {
			run(
				`INSERT INTO service_updates (service_id, provider_service_id, service_name, platform, change_type, old_value, new_value, note)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
				row,
				{ skipSave: true },
			);
		});
	}

	// Seed 2 demo saved client links for `demo` user if empty
	const demoUser = get("SELECT id FROM users WHERE username = 'demo'");
	if (demoUser) {
		const savedCount = get('SELECT COUNT(*) AS count FROM saved_targets WHERE user_id = ?', [
			demoUser.id,
		]);
		if (!savedCount || savedCount.count === 0) {
			run(
				`INSERT INTO saved_targets (user_id, platform, label, link, note)
				 VALUES (?, 'facebook', 'Fanpage S88 Chính', 'https://www.facebook.com/s88socialmedia', 'Khách VIP chạy đều mỗi ngày')`,
				[demoUser.id],
				{ skipSave: true },
			);
			run(
				`INSERT INTO saved_targets (user_id, platform, label, link, note)
				 VALUES (?, 'tiktok', 'Kênh TikTok Shop Demo', 'https://www.tiktok.com/@s88socialmedia', 'Chạy view + thả tim video mới')`,
				[demoUser.id],
				{ skipSave: true },
			);
		}
	}
}

function migrateCombosAndTrial() {
	execSql(`
		CREATE TABLE IF NOT EXISTS service_combos (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			platform TEXT NOT NULL DEFAULT 'tiktok',
			name TEXT NOT NULL,
			badge TEXT DEFAULT '',
			description TEXT DEFAULT '',
			items_json TEXT NOT NULL DEFAULT '[]',
			original_price REAL NOT NULL DEFAULT 0,
			combo_price REAL NOT NULL DEFAULT 0,
			is_active INTEGER NOT NULL DEFAULT 1,
			sold_count INTEGER NOT NULL DEFAULT 0,
			sort_order INTEGER NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS combo_orders (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			combo_id INTEGER NOT NULL,
			combo_name TEXT NOT NULL,
			user_id INTEGER NOT NULL,
			link TEXT NOT NULL,
			total_charge REAL NOT NULL DEFAULT 0,
			discount_percent REAL NOT NULL DEFAULT 0,
			child_order_ids TEXT NOT NULL DEFAULT '[]',
			status TEXT NOT NULL DEFAULT 'processing',
			note TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (combo_id) REFERENCES service_combos(id),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		CREATE TABLE IF NOT EXISTS free_trial_claims (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER UNIQUE NOT NULL,
			order_id INTEGER,
			service_id INTEGER NOT NULL,
			service_name TEXT NOT NULL,
			link TEXT NOT NULL,
			quantity INTEGER NOT NULL,
			client_ip TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);

		CREATE INDEX IF NOT EXISTS idx_combo_orders_user ON combo_orders(user_id, id DESC);
		CREATE INDEX IF NOT EXISTS idx_free_trial_ip ON free_trial_claims(client_ip);
		CREATE INDEX IF NOT EXISTS idx_free_trial_link ON free_trial_claims(link);
	`);

	// Default Free Trial 0đ settings (100% Admin-editable)
	const defaultTrialSvc =
		get("SELECT id FROM services WHERE is_active = 1 AND platform = 'tiktok' ORDER BY sell_rate ASC LIMIT 1") ||
		get('SELECT id FROM services WHERE is_active = 1 ORDER BY sell_rate ASC LIMIT 1');

	const trialDefaults = {
		free_trial_enabled: '1',
		free_trial_service_id: defaultTrialSvc ? String(defaultTrialSvc.id) : '1',
		free_trial_quantity: '100',
		free_trial_max_per_ip: '2',
		free_trial_title: 'Quà Tặng Dùng Thử Miễn Phí 0đ - Kiểm Chứng Tốc Độ Thật',
		free_trial_note:
			'Mỗi tài khoản mới nhận ngay 1 lượt chạy miễn phí 0đ để kiểm chứng tốc độ lên thật trước khi nạp tiền!',
		module_resources: '1',
		module_combos: '1',
		module_vip: '1',
		module_tools: '1',
		module_updates: '1',
		show_demo_login: '1',
	};
	Object.entries(trialDefaults).forEach(([k, v]) => {
		const existing = get('SELECT key FROM settings WHERE key = ?', [k]);
		if (!existing) setSetting(k, v, { skipSave: true });
	});

	// Seed 4 high-converting Smart Growth Combos if table is empty
	const comboCount = get('SELECT COUNT(*) AS count FROM service_combos');
	if (!comboCount || comboCount.count === 0) {
		const allSvcs = all('SELECT id, platform, sell_rate, name FROM services WHERE is_active = 1 ORDER BY id ASC');
		const pickByPlatform = (plat) => allSvcs.filter((s) => s.platform === plat);

		const tk = pickByPlatform('tiktok');
		const fb = pickByPlatform('facebook');
		const ig = pickByPlatform('instagram');
		const yt = pickByPlatform('youtube');

		const buildComboRow = (platform, name, badge, description, pairs, discountPct, sortOrder) => {
			const validItems = pairs.filter(([svc]) => Boolean(svc)).map(([svc, qty]) => ({
				service_id: svc.id,
				quantity: qty,
			}));
			if (validItems.length === 0) return;
			const orig = validItems.reduce((sum, it) => {
				const svc = allSvcs.find((s) => s.id === it.service_id);
				return sum + Math.round(((svc?.sell_rate || 0) * it.quantity) / 1000);
			}, 0);
			const comboPrice = Math.max(5000, Math.round((orig * (100 - discountPct)) / 100 / 1000) * 1000);
			run(
				`INSERT INTO service_combos (platform, name, badge, description, items_json, original_price, combo_price, is_active, sort_order)
				 VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
				[platform, name, badge, description, JSON.stringify(validItems), orig, comboPrice, sortOrder],
				{ skipSave: true },
			);
		};

		if (tk.length >= 2) {
			buildComboRow(
				'tiktok',
				'🔥 Combo Đẩy Xu Hướng TikTok (FYP Booster)',
				'Bán chạy nhất',
				'Tăng đồng thời View + Tim + Follow tự nhiên chỉ bằng 1 link video/kênh - giúp video dễ cắn đề xuất FYP hơn 3 lần.',
				[
					[tk[0], 1000],
					[tk[1], 5000],
					...(tk[2] ? [[tk[2], 500]] : []),
				],
				15,
				1,
			);
		}
		if (fb.length >= 2) {
			buildComboRow(
				'facebook',
				'🚀 Combo Bùng Nổ Tương Tác Bài Viết Facebook',
				'Tiết kiệm 15%',
				'Dành cho chủ shop bán hàng & Fanpage: dán 1 link bài viết chạy ngay Like Việt + Follow/Tương tác tăng uy tín chốt đơn.',
				[
					[fb[0], 500],
					[fb[1], 500],
					...(fb[2] ? [[fb[2], 300]] : []),
				],
				15,
				2,
			);
		}
		if (ig.length >= 2) {
			buildComboRow(
				'instagram',
				'✨ Combo Tăng Uy Tín Tài Khoản Instagram',
				'Khuyên dùng',
				'Kết hợp Follow chất lượng cao & Tim bài viết cho thương hiệu cá nhân, KOL và shop thời trang/mỹ phẩm.',
				[
					[ig[0], 500],
					[ig[1], 500],
				],
				15,
				3,
			);
		}
		if (yt.length >= 1) {
			buildComboRow(
				'youtube',
				'🎬 Combo Đề Xuất Video YouTube Chuẩn SEO',
				'Ổn định',
				'Tăng lượt xem ổn định kèm tương tác để đẩy video lên top tìm kiếm & đề xuất YouTube.',
				[
					[yt[0], 2000],
					...(yt[1] ? [[yt[1], 200]] : []),
				],
				12,
				4,
			);
		}
	}
}

function migrateProviderWatchdog() {
	// Service auto-maintenance lock & real-time order circuit-breaker columns
	ensureColumn('services', 'auto_status_locked', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('services', 'consecutive_order_errors', 'INTEGER NOT NULL DEFAULT 0');

	// Provider live health monitoring columns
	ensureColumn('api_providers', 'health_status', "TEXT NOT NULL DEFAULT 'unknown'");
	ensureColumn('api_providers', 'last_latency_ms', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('api_providers', 'consecutive_failures', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('api_providers', 'last_health_check_at', "TEXT DEFAULT ''");
	ensureColumn('api_providers', 'last_health_error', "TEXT DEFAULT ''");

	// Zero-Loss Upstream Funding Queue columns on orders
	ensureColumn('orders', 'awaiting_funding', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('orders', 'funding_error', "TEXT DEFAULT ''");
	ensureColumn('orders', 'dispatch_attempts', 'INTEGER NOT NULL DEFAULT 0');

	const watchdogDefaults = {
		watchdog_enabled: '1',
		watchdog_interval_sec: '300',
		watchdog_fail_threshold: '2',
		watchdog_slow_ms: '6000',
		watchdog_auto_recover: '1',
		watchdog_order_breaker_threshold: '2',
		watchdog_min_balance_vnd: '50000',
		funding_queue_enabled: '1',
	};
	Object.entries(watchdogDefaults).forEach(([k, v]) => {
		const existing = get('SELECT key FROM settings WHERE key = ?', [k]);
		if (!existing) setSetting(k, v, { skipSave: true });
	});
}

/**
 * Idempotently pre-wire 4 verified global/hybrid SMM providers alongside Baostar
 * and expand the catalog to 60 multi-tier services across all 10 platforms
 * (matching live-verified wholesale market benchmarks).
 */
function migrateGlobalProvidersAndCatalog() {
	const alreadySeeded = get("SELECT value FROM settings WHERE key = 'global_catalog_v2_seeded'");
	if (alreadySeeded && alreadySeeded.value === '1') return;

	// 1. Ensure the 4 additional core verified providers exist (ready for user's API Key)
	const starterProviders = [
		{
			key: 'smm_vn',
			name: 'SMM.vn (Hybrid - Siêu rẻ TikTok & FB)',
			api_url: 'https://smm.vn/api/v2',
			currency: 'USD',
			exchange_rate: 25800,
			default_markup: 25,
			last_balance: 150,
			note: 'Nguồn kiểm chứng sống (788ms): TikTok View ~$0.0143 (~369đ/1k), Tim VN ~$0.20, FB Like ~$0.084. Dán API Key để bật LIVE.',
		},
		{
			key: 'smmflare',
			name: 'SMMFlare (Quốc tế - 5.900+ gói siêu rẻ)',
			api_url: 'https://smmflare.com/api/v2',
			currency: 'USD',
			exchange_rate: 25800,
			default_markup: 30,
			last_balance: 200,
			note: 'Nguồn kiểm chứng sống (1.4s): Tele Member $0.06 (~1.548đ/1k), IG Like $0.08, TikTok View $0.02, Spotify/Discord. Dán API Key để bật LIVE.',
		},
		{
			key: 'smmglobe',
			name: 'SMMGlobe (Quốc tế - YouTube Ads & FB)',
			api_url: 'https://smmglobe.com/api/v2',
			currency: 'USD',
			exchange_rate: 25800,
			default_markup: 30,
			last_balance: 180,
			note: 'Nguồn kiểm chứng sống (1.6s, 2.600+ gói): YouTube Views Google Ads Non-Drop $0.192 (~4.954đ/1k), FB Follow $0.193. Dán API Key để bật LIVE.',
		},
		{
			key: '1mm_me',
			name: '1MM.me (tên mới 1DG.me - Đa nền tảng)',
			api_url: 'https://1mm.me/api/v2',
			currency: 'USD',
			exchange_rate: 25800,
			default_markup: 25,
			last_balance: 220,
			note: 'Nguồn kiểm chứng sống (437ms - nhanh nhất): Mạnh Livestream, 4.000h YouTube, Spotify & Twitch. Dán API Key để bật LIVE.',
		},
	];

	const providerIdByKey = { baostar: 1 };
	starterProviders.forEach((p) => {
		let row = get('SELECT id FROM api_providers WHERE api_url = ?', [p.api_url]);
		if (!row) {
			const res = run(
				`INSERT INTO api_providers (name, api_url, api_key, mode, currency, exchange_rate, default_markup, last_balance, last_balance_currency, note, is_active)
				 VALUES (?, ?, '', 'demo', ?, ?, ?, ?, ?, ?, 1)`,
				[p.name, p.api_url, p.currency, p.exchange_rate, p.default_markup, p.last_balance, p.currency, p.note],
				{ skipSave: true },
			);
			providerIdByKey[p.key] = res.lastInsertRowid;
		} else {
			providerIdByKey[p.key] = row.id;
		}
	});

	// 2. Add 35 curated multi-tier services covering ALL 10 platforms (total ~60 services)
	const expandedServices = [
		// Facebook (+5)
		{
			code: '107',
			pKey: 'smm_vn',
			remoteId: '1419',
			backupKey: 'smmflare',
			backupRemoteId: '7678',
			backupCost: 2900,
			platform: 'facebook',
			category: 'Facebook - Like bài viết',
			name: 'SV7 - Like bài viết Facebook Quốc Tế [Siêu rẻ - Lên tức thì]',
			description: 'Nguồn quốc tế giá đáy dành cho đơn số lượng lớn, chạy nhanh, hỗ trợ Drip-Feed.',
			cost: 2200,
			sell: 3500,
			min: 100,
			max: 500000,
			refill: 0,
			cancel: 1,
			dripfeed: 1,
			avg: '5 - 15 phút',
		},
		{
			code: '108',
			pKey: 'smm_vn',
			remoteId: '948',
			backupKey: 'smmglobe',
			backupRemoteId: '3425',
			backupCost: 5000,
			platform: 'facebook',
			category: 'Facebook - Tăng Follow cá nhân',
			name: 'SV8 - Sub / Follow Facebook Quốc Tế [Giá đáy - Tốc độ 50k/ngày]',
			description: 'Follow quốc tế siêu tiết kiệm (chỉ ~6.500đ/1k), phù hợp tạo số lượng đẹp nhanh chóng.',
			cost: 4300,
			sell: 6500,
			min: 100,
			max: 500000,
			refill: 0,
			cancel: 1,
			dripfeed: 1,
			avg: '10 - 30 phút',
		},
		{
			code: '109',
			pKey: 'smmglobe',
			remoteId: '3425',
			backupKey: 'smm_vn',
			backupRemoteId: '948',
			backupCost: 4300,
			platform: 'facebook',
			category: 'Facebook - Like & Follow Fanpage',
			name: 'SV9 - Follow Profile / Fanpage Quốc Tế HQ [Bảo hành 30 ngày]',
			description: 'Tài khoản chất lượng cao ít tụt, có nút bảo hành Refill 30 ngày tự động.',
			cost: 5000,
			sell: 8500,
			min: 100,
			max: 300000,
			refill: 1,
			cancel: 1,
			dripfeed: 1,
			avg: '15 - 45 phút',
		},
		{
			code: '110',
			pKey: 'baostar',
			remoteId: '110',
			platform: 'facebook',
			category: 'Facebook - Bình luận & Chia sẻ',
			name: 'SV10 - Chia sẻ bài viết Facebook vào Hội nhóm [Via Việt]',
			description: 'Tăng lượt chia sẻ bài viết/livestream công khai giúp lan tỏa tiếp cận tự nhiên.',
			cost: 18000,
			sell: 25000,
			min: 50,
			max: 20000,
			refill: 0,
			cancel: 0,
			dripfeed: 1,
			avg: '10 - 30 phút',
		},
		{
			code: '111',
			pKey: 'smmflare',
			remoteId: '7678',
			platform: 'facebook',
			category: 'Facebook - View Video & Reels',
			name: 'SV11 - View Video / Facebook Reels [Siêu tốc - Giá sỉ]',
			description: 'Tăng lượt xem Video & Reels Facebook cực nhanh, hỗ trợ đẩy đề xuất.',
			cost: 1200,
			sell: 2200,
			min: 500,
			max: 5000000,
			refill: 0,
			cancel: 0,
			dripfeed: 1,
			avg: '5 - 15 phút',
		},
		// TikTok (+6)
		{
			code: '206',
			pKey: 'smm_vn',
			remoteId: '1107',
			backupKey: 'smmflare',
			backupRemoteId: '11061',
			backupCost: 520,
			platform: 'tiktok',
			category: 'TikTok - Tăng View Video',
			name: 'SV6 - View Video TikTok Giá Đáy Toàn Cầu [Chỉ 550đ/1k - Siêu tốc]',
			description: 'Gói view quốc tế rẻ vô địch, lên ngay sau 1-5 phút, hỗ trợ tối đa 10 triệu view/video.',
			cost: 370,
			sell: 550,
			min: 1000,
			max: 10000000,
			refill: 0,
			cancel: 0,
			dripfeed: 1,
			avg: '1 - 5 phút',
		},
		{
			code: '207',
			pKey: 'smmflare',
			remoteId: '11061',
			backupKey: 'smmglobe',
			backupRemoteId: '4197',
			backupCost: 620,
			platform: 'tiktok',
			category: 'TikTok - Tăng View Video',
			name: 'SV7 - View Video TikTok HQ Đề Xuất FYP [Không tụt - Lên ngay]',
			description: 'Nguồn view chất lượng cao ổn định, hỗ trợ kéo đề xuất FYP cực tốt.',
			cost: 520,
			sell: 850,
			min: 1000,
			max: 10000000,
			refill: 1,
			cancel: 0,
			dripfeed: 1,
			avg: '2 - 10 phút',
		},
		{
			code: '208',
			pKey: 'smm_vn',
			remoteId: '355',
			platform: 'tiktok',
			category: 'TikTok - Tăng Tim (Like) Video',
			name: 'SV8 - Tim (Like) Video TikTok Việt Nam Thật 🇻🇳 [Nhanh + Bonus]',
			description: 'Lượt tim từ người dùng Việt Nam thật, lên đều tự nhiên kèm bonus chống tụt.',
			cost: 5200,
			sell: 7900,
			min: 100,
			max: 50000,
			refill: 1,
			cancel: 1,
			dripfeed: 1,
			avg: '10 - 30 phút',
		},
		{
			code: '209',
			pKey: 'smm_vn',
			remoteId: '1046',
			backupKey: 'smmflare',
			backupRemoteId: '12302',
			backupCost: 22200,
			platform: 'tiktok',
			category: 'TikTok - Tăng Follow kênh',
			name: 'SV9 - Follow TikTok Quốc Tế Siêu Rẻ [Mở Live - Giá sỉ]',
			description: 'Gói follow quốc tế giá rẻ giúp nhanh chóng đạt mốc 1.000 follow mở Livestream/TikTok Shop.',
			cost: 19000,
			sell: 26500,
			min: 100,
			max: 100000,
			refill: 0,
			cancel: 1,
			dripfeed: 1,
			avg: '15 - 60 phút',
		},
		{
			code: '210',
			pKey: 'smmflare',
			remoteId: '8965',
			platform: 'tiktok',
			category: 'TikTok - Lưu & Chia sẻ Video',
			name: 'SV10 - Lưu Video (Save) + Chia sẻ TikTok [Đẩy xu hướng FYP]',
			description: 'Tăng chỉ số Save & Share giúp thuật toán TikTok đánh giá video giá trị cao.',
			cost: 600,
			sell: 1200,
			min: 200,
			max: 1000000,
			refill: 1,
			cancel: 0,
			dripfeed: 1,
			avg: '5 - 15 phút',
		},
		{
			code: '211',
			pKey: '1mm_me',
			remoteId: '2110',
			platform: 'tiktok',
			category: 'TikTok - Mắt Livestream',
			name: 'SV11 - Mắt xem Livestream TikTok (30 phút) [Lên trong 1 phút]',
			description: 'Tăng mắt xem trực tiếp ổn định suốt 30 phút phiên live bán hàng TikTok Shop.',
			cost: 24000,
			sell: 34000,
			min: 50,
			max: 5000,
			refill: 0,
			cancel: 0,
			dripfeed: 0,
			avg: '1 - 3 phút',
		},
		// Instagram (+5)
		{
			code: '304',
			pKey: 'smmflare',
			remoteId: '4598',
			backupKey: 'smm_vn',
			backupRemoteId: '198',
			backupCost: 3800,
			platform: 'instagram',
			category: 'Instagram - Tăng Like bài viết',
			name: 'SV4 - Like Bài viết Instagram Siêu Rẻ + Reach [Lên tức thì]',
			description: 'Giá gốc siêu rẻ từ nguồn quốc tế, kèm lượt tiếp cận (Impressions + Reach).',
			cost: 2100,
			sell: 3500,
			min: 50,
			max: 200000,
			refill: 0,
			cancel: 1,
			dripfeed: 1,
			avg: '3 - 10 phút',
		},
		{
			code: '305',
			pKey: 'smmflare',
			remoteId: '10425',
			backupKey: 'smm_vn',
			backupRemoteId: '124',
			backupCost: 10400,
			platform: 'instagram',
			category: 'Instagram - Tăng Follow',
			name: 'SV5 - Follow Instagram Quốc Tế Giá Sỉ [Tốc độ 50k/ngày]',
			description: 'Gói follow quốc tế giá siêu cạnh tranh cho tài khoản mới cần kéo số lượng nhanh.',
			cost: 10100,
			sell: 14500,
			min: 100,
			max: 500000,
			refill: 0,
			cancel: 1,
			dripfeed: 1,
			avg: '10 - 30 phút',
		},
		{
			code: '306',
			pKey: '1mm_me',
			remoteId: '3060',
			platform: 'instagram',
			category: 'Instagram - Tăng Follow',
			name: 'SV6 - Follow Instagram Cao Cấp HQ [Bảo hành 30 ngày - Ít tụt]',
			description: 'Tài khoản có ảnh đại diện và bài đăng thật, tỉ lệ tụt cực thấp, có nút bảo hành 30D.',
			cost: 16500,
			sell: 24000,
			min: 100,
			max: 200000,
			refill: 1,
			cancel: 1,
			dripfeed: 1,
			avg: '15 - 60 phút',
		},
		{
			code: '307',
			pKey: 'smm_vn',
			remoteId: '198',
			platform: 'instagram',
			category: 'Instagram - View Reels & Story',
			name: 'SV7 - View Instagram Reels / Video [Siêu rẻ - Lên ngay]',
			description: 'Tăng lượt xem Reels Instagram cực nhanh chỉ 1.500đ/1k.',
			cost: 800,
			sell: 1500,
			min: 500,
			max: 5000000,
			refill: 0,
			cancel: 0,
			dripfeed: 1,
			avg: '5 - 15 phút',
		},
		{
			code: '308',
			pKey: 'smmglobe',
			remoteId: '2581',
			platform: 'instagram',
			category: 'Instagram - View Reels & Story',
			name: 'SV8 - View Story Instagram + Lượt Lưu (Save) [Tự nhiên]',
			description: 'Tăng lượt xem Story và lưu bài viết tự nhiên cho shop/KOL.',
			cost: 3700,
			sell: 5900,
			min: 100,
			max: 100000,
			refill: 0,
			cancel: 0,
			dripfeed: 1,
			avg: '5 - 20 phút',
		},
		// YouTube (+4)
		{
			code: '404',
			pKey: 'smmglobe',
			remoteId: '2674',
			backupKey: 'smmflare',
			backupRemoteId: '12205',
			backupCost: 9300,
			platform: 'youtube',
			category: 'YouTube - Tăng View Video',
			name: 'SV4 - View YouTube Google Ads [100% Không tụt - Giá siêu rẻ]',
			description: 'Nguồn view chuẩn Google Ads an toàn tuyệt đối cho kênh, 100% không tụt, giá chỉ 8.500đ/1k.',
			cost: 5000,
			sell: 8500,
			min: 500,
			max: 1000000,
			refill: 1,
			cancel: 1,
			dripfeed: 1,
			avg: '1 - 4 giờ',
		},
		{
			code: '405',
			pKey: 'smmflare',
			remoteId: '12205',
			platform: 'youtube',
			category: 'YouTube - Tăng View Video',
			name: 'SV5 - View YouTube Shorts / Video Nhanh [Bảo hành 30 ngày]',
			description: 'Tốc độ lên nhanh 50k–200k/ngày, hỗ trợ tốt cho cả YouTube Shorts và video thường.',
			cost: 9300,
			sell: 14000,
			min: 500,
			max: 1000000,
			refill: 1,
			cancel: 1,
			dripfeed: 1,
			avg: '30 - 90 phút',
		},
		{
			code: '406',
			pKey: '1mm_me',
			remoteId: '4060',
			platform: 'youtube',
			category: 'YouTube - 4.000 Giờ Xem BKT',
			name: 'SV6 - Giờ Xem YouTube Bật Kiếm Tiền [An toàn - BH 30 ngày]',
			description: 'Yêu cầu video dài tối thiểu 15–60 phút. Đơn vị tính theo 1.000 giờ xem thực.',
			cost: 185000,
			sell: 255000,
			min: 100,
			max: 4000,
			refill: 1,
			cancel: 0,
			dripfeed: 0,
			avg: '12 - 48 giờ',
		},
		{
			code: '407',
			pKey: 'smm_vn',
			remoteId: '758',
			platform: 'youtube',
			category: 'YouTube - Like Video / Shorts',
			name: 'SV7 - Like Video YouTube Giá Rẻ [Bảo hành 30 ngày]',
			description: 'Tăng lượt thích giá sỉ tiết kiệm gấp đôi, bảo hành tự động 30 ngày.',
			cost: 13100,
			sell: 18500,
			min: 50,
			max: 100000,
			refill: 1,
			cancel: 1,
			dripfeed: 1,
			avg: '15 - 45 phút',
		},
		// Telegram (+4)
		{
			code: '503',
			pKey: 'smmflare',
			remoteId: '12048',
			backupKey: 'smm_vn',
			backupRemoteId: '442',
			backupCost: 6000,
			platform: 'telegram',
			category: 'Telegram - Thành viên Channel / Group',
			name: 'SV3 - Member Channel/Group Telegram Siêu Rẻ [Chỉ 2.900đ/1k]',
			description: 'Gói member quốc tế giá cực rẻ, lên tức thì chỉ sau vài phút đặt đơn.',
			cost: 1600,
			sell: 2900,
			min: 100,
			max: 200000,
			refill: 0,
			cancel: 1,
			dripfeed: 1,
			avg: '3 - 15 phút',
		},
		{
			code: '504',
			pKey: 'smmglobe',
			remoteId: '5457',
			platform: 'telegram',
			category: 'Telegram - Thành viên Channel / Group',
			name: 'SV4 - Member Telegram Real HQ [Bảo hành 30 ngày - Ít tụt]',
			description: 'Thành viên ổn định, bảo hành Refill 30 ngày, phù hợp cộng đồng Crypto/MMO/Bán hàng.',
			cost: 5600,
			sell: 9500,
			min: 100,
			max: 200000,
			refill: 1,
			cancel: 1,
			dripfeed: 1,
			avg: '10 - 30 phút',
		},
		{
			code: '505',
			pKey: 'smmflare',
			remoteId: '12055',
			platform: 'telegram',
			category: 'Telegram - View & Reaction bài viết',
			name: 'SV5 - Cảm xúc (Reaction 👍🔥❤️) Bài viết Telegram [Tức thì]',
			description: 'Tăng cảm xúc tích cực cho bài thông báo trong Channel/Group công khai.',
			cost: 1500,
			sell: 2800,
			min: 100,
			max: 500000,
			refill: 0,
			cancel: 0,
			dripfeed: 1,
			avg: '1 - 5 phút',
		},
		{
			code: '506',
			pKey: '1mm_me',
			remoteId: '5060',
			platform: 'telegram',
			category: 'Telegram - Thành viên Channel / Group',
			name: 'SV6 - Member Telegram Online + Premium Boost Channel',
			description: 'Tài khoản Telegram Premium giúp nâng cấp Level kênh và mở khóa Story cho Channel.',
			cost: 48000,
			sell: 68000,
			min: 50,
			max: 50000,
			refill: 1,
			cancel: 0,
			dripfeed: 0,
			avg: '15 - 60 phút',
		},
		// Shopee (+2)
		{
			code: '603',
			pKey: 'baostar',
			remoteId: '603',
			platform: 'shopee',
			category: 'Shopee - Livestream & Video',
			name: 'SV3 - Mắt xem Shopee Live (30 phút) [Tăng độ hot phiên Live]',
			description: 'Tăng mắt xem trực tiếp phiên Shopee Live giúp giữ chân người mua và tăng đề xuất sàn.',
			cost: 29000,
			sell: 42000,
			min: 50,
			max: 3000,
			refill: 0,
			cancel: 0,
			dripfeed: 0,
			avg: '2 - 5 phút',
		},
		{
			code: '604',
			pKey: 'baostar',
			remoteId: '604',
			platform: 'shopee',
			category: 'Shopee - Livestream & Video',
			name: 'SV4 - Lượt xem Video Shopee + Chia sẻ sản phẩm [Việt Nam]',
			description: 'Đẩy view cho Shopee Video gắn giỏ hàng tăng tỷ lệ chuyển đổi đơn hàng.',
			cost: 8500,
			sell: 13500,
			min: 200,
			max: 100000,
			refill: 0,
			cancel: 0,
			dripfeed: 1,
			avg: '15 - 45 phút',
		},
		// Threads (+2)
		{
			code: '703',
			pKey: 'smmflare',
			remoteId: '7030',
			platform: 'threads',
			category: 'Threads - Follow & Tương tác',
			name: 'SV3 - Follow Threads Quốc Tế Siêu Rẻ [Bảo hành 30 ngày]',
			description: 'Tăng người theo dõi tài khoản Threads giá sỉ quốc tế, lên đều an toàn.',
			cost: 12500,
			sell: 18500,
			min: 100,
			max: 100000,
			refill: 1,
			cancel: 1,
			dripfeed: 1,
			avg: '15 - 60 phút',
		},
		{
			code: '704',
			pKey: 'smm_vn',
			remoteId: '7040',
			platform: 'threads',
			category: 'Threads - Follow & Tương tác',
			name: 'SV4 - Like & Repost bài viết Threads [Nhanh - Ổn định]',
			description: 'Tăng tim và lượt đăng lại bài viết Threads giúp dễ lên tab Khám phá.',
			cost: 9000,
			sell: 14000,
			min: 50,
			max: 50000,
			refill: 0,
			cancel: 0,
			dripfeed: 1,
			avg: '10 - 30 phút',
		},
		// X / Twitter (+2)
		{
			code: '803',
			pKey: 'smmflare',
			remoteId: '8030',
			platform: 'twitter',
			category: 'X (Twitter) - View & Impressions',
			name: 'SV3 - View / Impressions Bài đăng X (Twitter) [Siêu rẻ - Tức thì]',
			description: 'Tăng lượt hiển thị bài tweet cực nhanh chỉ 1.800đ/1k, rất chuộng cho dự án Web3/Crypto.',
			cost: 950,
			sell: 1800,
			min: 500,
			max: 5000000,
			refill: 0,
			cancel: 0,
			dripfeed: 1,
			avg: '2 - 10 phút',
		},
		{
			code: '804',
			pKey: 'smmglobe',
			remoteId: '8040',
			platform: 'twitter',
			category: 'X (Twitter) - Follow & Retweet',
			name: 'SV4 - Follow X (Twitter) Crypto/NFT HQ [Bảo hành 30 ngày]',
			description: 'Tài khoản quốc tế có tương tác thật, bảo hành 30 ngày ổn định.',
			cost: 28000,
			sell: 42000,
			min: 100,
			max: 100000,
			refill: 1,
			cancel: 1,
			dripfeed: 1,
			avg: '30 - 90 phút',
		},
		// Spotify (+3 NEW platform!)
		{
			code: '901',
			pKey: 'smmflare',
			remoteId: '9010',
			platform: 'spotify',
			category: 'Spotify - Streams & Plays',
			name: 'SV1 - Lượt nghe (Streams / Plays) Nhạc Spotify Toàn Cầu [Ổn định]',
			description: 'Tăng lượt nghe bài hát / Album / Podcast trên Spotify chuẩn Royalty-safe, hỗ trợ Drip-Feed.',
			cost: 8500,
			sell: 13900,
			min: 1000,
			max: 1000000,
			refill: 1,
			cancel: 0,
			dripfeed: 1,
			avg: '6 - 24 giờ',
		},
		{
			code: '902',
			pKey: '1mm_me',
			remoteId: '9020',
			platform: 'spotify',
			category: 'Spotify - Follow Nghệ sĩ & Playlist',
			name: 'SV2 - Follow Nghệ sĩ / Playlist Spotify [Bảo hành 30 ngày]',
			description: 'Tăng lượt theo dõi trang Nghệ sĩ hoặc Playlist Spotify giúp tăng độ uy tín phát hành nhạc.',
			cost: 14000,
			sell: 22000,
			min: 100,
			max: 200000,
			refill: 1,
			cancel: 0,
			dripfeed: 1,
			avg: '1 - 6 giờ',
		},
		{
			code: '903',
			pKey: 'smmglobe',
			remoteId: '9030',
			platform: 'spotify',
			category: 'Spotify - Monthly Listeners',
			name: 'SV3 - Monthly Listeners Spotify (Người nghe hằng tháng) [Cao cấp]',
			description: 'Tăng chỉ số người nghe hằng tháng hiển thị nổi bật trên hồ sơ nghệ sĩ Spotify.',
			cost: 36000,
			sell: 52000,
			min: 500,
			max: 500000,
			refill: 1,
			cancel: 0,
			dripfeed: 0,
			avg: '12 - 24 giờ',
		},
		// Discord / Twitch (+2 NEW platform!)
		{
			code: '951',
			pKey: 'smmflare',
			remoteId: '9510',
			platform: 'discord',
			category: 'Discord - Thành viên Server',
			name: 'SV1 - Thành viên (Members) Server Discord [Bảo hành 30 ngày]',
			description: 'Dán link mời Server Discord không hết hạn (vĩnh viễn) để tăng thành viên cộng đồng Game/Crypto.',
			cost: 24000,
			sell: 36000,
			min: 100,
			max: 50000,
			refill: 1,
			cancel: 0,
			dripfeed: 0,
			avg: '15 - 60 phút',
		},
		{
			code: '952',
			pKey: '1mm_me',
			remoteId: '9520',
			platform: 'discord',
			category: 'Twitch - Follow & View Live',
			name: 'SV2 - Follow Kênh Twitch [Tốc độ nhanh - Bảo hành 30 ngày]',
			description: 'Tăng người theo dõi kênh Twitch nhanh chóng, hỗ trợ đủ điều kiện Twitch Affiliate.',
			cost: 18000,
			sell: 28000,
			min: 100,
			max: 100000,
			refill: 1,
			cancel: 0,
			dripfeed: 1,
			avg: '15 - 60 phút',
		},
	];

	expandedServices.forEach((s, idx) => {
		const exists = get('SELECT id FROM services WHERE provider_service_id = ?', [s.code]);
		if (exists) return;
		const pid = providerIdByKey[s.pKey] || 1;
		const backupPid = s.backupKey ? providerIdByKey[s.backupKey] || null : null;
		const markup = s.cost > 0 ? Math.round(((s.sell - s.cost) / s.cost) * 100) : 25;
		run(
			`INSERT INTO services (
				provider_id, remote_service_id, provider_service_id,
				backup_provider_id, backup_remote_service_id, backup_provider_rate,
				platform, category, name, description, type,
				provider_rate, sell_rate, markup_percent,
				min_qty, max_qty, refill, cancel, dripfeed,
				average_time, service_status, is_active, sort_order
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Default', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?)`,
			[
				pid,
				s.remoteId,
				s.code,
				backupPid,
				s.backupRemoteId || '',
				s.backupCost || 0,
				s.platform,
				s.category,
				s.name,
				s.description,
				s.cost,
				s.sell,
				markup,
				s.min,
				s.max,
				s.refill ? 1 : 0,
				s.cancel ? 1 : 0,
				s.dripfeed ? 1 : 0,
				s.avg,
				30 + idx,
			],
			{ skipSave: true },
		);
	});

	// Also switch Free Trial default to ultra-cheap TikTok View SV6 (550đ/1k) if still using higher-cost service
	const cheapView = get("SELECT id FROM services WHERE provider_service_id = '206'");
	if (cheapView) {
		setSetting('free_trial_service_id', String(cheapView.id), { skipSave: true });
	}

	setSetting('global_catalog_v2_seeded', '1', { skipSave: true });
}

function migrateSecurityAndProtection() {
	// Admin 2FA (TOTP Google Authenticator) columns on users
	ensureColumn('users', 'totp_secret', "TEXT DEFAULT ''");
	ensureColumn('users', 'totp_enabled', 'INTEGER NOT NULL DEFAULT 0');

	// Order 1-click Cancel & anti-double-refund columns on orders
	ensureColumn('orders', 'cancel_available', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('orders', 'cancel_requested', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('orders', 'refunded_on_cancel', 'INTEGER NOT NULL DEFAULT 0');

	// Backfill cancel_available from services table for existing active orders
	run(
		`UPDATE orders
		 SET cancel_available = COALESCE((SELECT cancel FROM services WHERE services.id = orders.service_id), 0)
		 WHERE cancel_available = 0`,
		[],
		{ skipSave: true },
	);

	// Password Reset OTP table (6-digit hashed OTP, 10-minute expiry, max 5 attempts)
	execSql(`
		CREATE TABLE IF NOT EXISTS password_reset_otps (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			email TEXT NOT NULL,
			otp_hash TEXT NOT NULL,
			attempts INTEGER NOT NULL DEFAULT 0,
			used INTEGER NOT NULL DEFAULT 0,
			expires_at TEXT NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (user_id) REFERENCES users(id)
		);
		CREATE INDEX IF NOT EXISTS idx_reset_otp_user ON password_reset_otps(user_id, used);
	`);

	const defaults = {
		margin_guard_enabled: '1',
		margin_guard_min_profit_percent: '20',
		margin_guard_action: 'reprice',
		backup_enabled: '1',
		backup_interval_hours: '24',
		backup_keep_count: '7',
		backup_send_telegram: '1',
		telegram_promo_chat_id: '',
		telegram_promo_cta_url: '',
		mail_provider: 'none',
		mail_from_email: '',
		mail_from_name: 'S88 Social Media',
		mail_api_key: '',
		mail_smtp_host: 'smtp.gmail.com',
		mail_smtp_port: '465',
		mail_smtp_user: '',
		mail_smtp_pass: '',
	};
	Object.entries(defaults).forEach(([k, v]) => {
		run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [k, v], { skipSave: true });
	});
}

function migrateEnterpriseBackbone() {
	// 1. Security columns on users: instant session revocation + brute-force lockout + login telemetry
	ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 1');
	ensureColumn('users', 'failed_login_attempts', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('users', 'locked_until', "TEXT DEFAULT ''");
	ensureColumn('users', 'last_login_at', "TEXT DEFAULT ''");
	ensureColumn('users', 'last_login_ip', "TEXT DEFAULT ''");

	// 2. Exclusive user-locked vouchers/giftcodes (Admin 1-click compensation or private gift)
	ensureColumn('vouchers', 'assigned_user_id', 'INTEGER DEFAULT NULL');

	// 3. Immutable Admin & Security Audit Trail + High-Scale Composite Indexes
	execSql(`
		CREATE TABLE IF NOT EXISTS admin_audit_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			actor_id INTEGER DEFAULT NULL,
			actor_username TEXT NOT NULL DEFAULT 'system',
			action TEXT NOT NULL,
			target_type TEXT DEFAULT '',
			target_id TEXT DEFAULT '',
			summary TEXT NOT NULL DEFAULT '',
			detail_json TEXT DEFAULT '',
			ip TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON admin_audit_logs(id DESC);
		CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON admin_audit_logs(action, id DESC);
		CREATE INDEX IF NOT EXISTS idx_orders_user_id_desc ON orders(user_id, id DESC);
		CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);
		CREATE INDEX IF NOT EXISTS idx_orders_provider_funding ON orders(provider_id, awaiting_funding, status);
		CREATE INDEX IF NOT EXISTS idx_tx_user_id_desc ON transactions(user_id, id DESC);
		CREATE INDEX IF NOT EXISTS idx_deposits_status_id_desc ON deposits(status, id DESC);
		CREATE INDEX IF NOT EXISTS idx_users_created_desc ON users(created_at DESC);
		CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active);
		CREATE INDEX IF NOT EXISTS idx_vouchers_assigned_user ON vouchers(assigned_user_id);
	`);

	// 4. Transparently encrypt legacy plaintext secrets at rest (AES-256-GCM, idempotent)
	const secretSettings = all('SELECT key, value FROM settings');
	secretSettings.forEach((row) => {
		if (SENSITIVE_SETTING_KEYS.has(row.key) && row.value && !isEncrypted(row.value)) {
			run("UPDATE settings SET value = ?, updated_at = datetime('now') WHERE key = ?", [
				encryptSecret(row.value),
				row.key,
			], { skipSave: true });
		}
	});

	const provRows = all("SELECT id, api_key FROM api_providers WHERE api_key != ''");
	provRows.forEach((p) => {
		if (p.api_key && !isEncrypted(p.api_key)) {
			run('UPDATE api_providers SET api_key = ? WHERE id = ?', [encryptSecret(p.api_key), p.id], {
				skipSave: true,
			});
		}
	});

	const totpRows = all("SELECT id, totp_secret FROM users WHERE totp_secret != ''");
	totpRows.forEach((u) => {
		if (u.totp_secret && !isEncrypted(u.totp_secret)) {
			run('UPDATE users SET totp_secret = ? WHERE id = ?', [encryptSecret(u.totp_secret), u.id], {
				skipSave: true,
			});
		}
	});

	// 5. Hygiene cleanup: prune expired/used OTP rows older than 7 days
	run(
		"DELETE FROM password_reset_otps WHERE created_at < datetime('now', '-7 days')",
		[],
		{ skipSave: true },
	);
}

function migrateCatalogAndSovereignty() {
	// 1. Unified dynamic catalog groups for BOTH SMM Platforms ('smm') and Digital Store Verticals ('resource')
	execSql(`
		CREATE TABLE IF NOT EXISTS catalog_groups (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			scope TEXT NOT NULL,
			slug TEXT NOT NULL,
			name TEXT NOT NULL,
			icon TEXT NOT NULL DEFAULT 'Category',
			color TEXT NOT NULL DEFAULT 'primary',
			accent_hex TEXT NOT NULL DEFAULT '#0e7490',
			description TEXT DEFAULT '',
			sort_order INTEGER NOT NULL DEFAULT 0,
			is_active INTEGER NOT NULL DEFAULT 1,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			UNIQUE(scope, slug)
		);
		CREATE INDEX IF NOT EXISTS idx_catalog_groups_scope ON catalog_groups(scope, sort_order, id);
	`);

	const defaultSmmGroups = [
		{ slug: 'facebook', name: 'Facebook', icon: 'CustomFacebook', color: 'info', accent_hex: '#1877f2', sort_order: 1 },
		{ slug: 'tiktok', name: 'TikTok', icon: 'MusicNote', color: 'dark', accent_hex: '#fe2c55', sort_order: 2 },
		{ slug: 'instagram', name: 'Instagram', icon: 'PhotoCamera', color: 'secondary', accent_hex: '#e1306c', sort_order: 3 },
		{ slug: 'youtube', name: 'YouTube', icon: 'SmartDisplay', color: 'danger', accent_hex: '#ff0000', sort_order: 4 },
		{ slug: 'telegram', name: 'Telegram', icon: 'Send', color: 'info', accent_hex: '#229ed9', sort_order: 5 },
		{ slug: 'shopee', name: 'Shopee', icon: 'Storefront', color: 'warning', accent_hex: '#ee4d2d', sort_order: 6 },
		{ slug: 'threads', name: 'Threads', icon: 'AlternateEmail', color: 'dark', accent_hex: '#1e293b', sort_order: 7 },
		{ slug: 'twitter', name: 'X (Twitter)', icon: 'Tag', color: 'primary', accent_hex: '#1da1f2', sort_order: 8 },
		{ slug: 'spotify', name: 'Spotify', icon: 'Headphones', color: 'success', accent_hex: '#1db954', sort_order: 9 },
		{ slug: 'discord', name: 'Discord / Twitch', icon: 'Forum', color: 'primary', accent_hex: '#5865f2', sort_order: 10 },
	];
	defaultSmmGroups.forEach((g) => {
		run(
			`INSERT OR IGNORE INTO catalog_groups (scope, slug, name, icon, color, accent_hex, sort_order, is_active)
			 VALUES ('smm', ?, ?, ?, ?, ?, ?, 1)`,
			[g.slug, g.name, g.icon, g.color, g.accent_hex, g.sort_order],
			{ skipSave: true },
		);
	});

	const defaultResourceGroups = [
		{
			slug: 'marketing',
			name: 'Tài nguyên Marketing & MXH',
			icon: 'Campaign',
			color: 'primary',
			accent_hex: '#0e7490',
			description: 'Via Facebook, Clone, BM Ads, Fanpage, Gmail, Hotmail, TikTok Shop...',
			sort_order: 1,
		},
		{
			slug: 'proxy',
			name: 'Proxy & VPN Tốc độ cao',
			icon: 'VpnLock',
			color: 'info',
			accent_hex: '#0284c7',
			description: 'Proxy IPv4 tĩnh, IPv6, Proxy xoay 4G/Dân cư, VPN riêng tư',
			sort_order: 2,
		},
		{
			slug: 'premium',
			name: 'Tài khoản Premium & AI',
			icon: 'WorkspacePremium',
			color: 'warning',
			accent_hex: '#d97706',
			description: 'Netflix 4K, ChatGPT Plus, Canva Pro, YouTube Premium, CapCut Pro, Spotify...',
			sort_order: 3,
		},
		{
			slug: 'software',
			name: 'Key Bản quyền & Phần mềm',
			icon: 'Key',
			color: 'success',
			accent_hex: '#059669',
			description: 'Key Windows, Office 365, Adobe Creative Cloud, Tool hỗ trợ MMO',
			sort_order: 4,
		},
	];
	defaultResourceGroups.forEach((g) => {
		run(
			`INSERT OR IGNORE INTO catalog_groups (scope, slug, name, icon, color, accent_hex, description, sort_order, is_active)
			 VALUES ('resource', ?, ?, ?, ?, ?, ?, ?, 1)`,
			[g.slug, g.name, g.icon, g.color, g.accent_hex, g.description, g.sort_order],
			{ skipSave: true },
		);
	});

	// 2. Extend resource_products for Multi-Verticals, Proxy/Netflix Expiry, Cost Accounting & Manual Upgrade Fulfillment
	ensureColumn('resource_products', 'group_slug', "TEXT NOT NULL DEFAULT 'marketing'");
	ensureColumn('resource_products', 'delivery_type', "TEXT NOT NULL DEFAULT 'instant_stock'");
	ensureColumn('resource_products', 'customer_input_label', "TEXT DEFAULT ''");
	ensureColumn('resource_products', 'customer_input_placeholder', "TEXT DEFAULT ''");
	ensureColumn('resource_products', 'cost_price', 'REAL NOT NULL DEFAULT 0');
	ensureColumn('resource_products', 'duration_days', 'INTEGER NOT NULL DEFAULT 0');

	// Backfill group_slug cleanly for existing products based on category/name keywords
	const existingProds = all("SELECT id, category, name, group_slug FROM resource_products WHERE group_slug = 'marketing'");
	existingProds.forEach((p) => {
		const txt = `${p.category || ''} ${p.name || ''}`.toLowerCase();
		let nextSlug = 'marketing';
		if (/proxy|vpn|ipv4|ipv6|sock5|socks5/.test(txt)) nextSlug = 'proxy';
		else if (/netflix|canva|chatgpt|openai|youtube premium|spotify|capcut|adobe|claude/.test(txt)) nextSlug = 'premium';
		else if (/windows|office|license|key bản quyền|phần mềm/.test(txt)) nextSlug = 'software';
		if (nextSlug !== 'marketing') {
			run('UPDATE resource_products SET group_slug = ? WHERE id = ?', [nextSlug, p.id], { skipSave: true });
		}
	});

	// 3. Extend resource_orders for Manual Upgrade Fulfillment, Cost/Profit Snapshot & Expiry Date Tracking
	ensureColumn('resource_orders', 'delivery_type', "TEXT NOT NULL DEFAULT 'instant_stock'");
	ensureColumn('resource_orders', 'customer_input', "TEXT DEFAULT ''");
	ensureColumn('resource_orders', 'fulfillment_data', "TEXT DEFAULT ''");
	ensureColumn('resource_orders', 'cost_price', 'REAL NOT NULL DEFAULT 0');
	ensureColumn('resource_orders', 'total_cost', 'REAL NOT NULL DEFAULT 0');
	ensureColumn('resource_orders', 'duration_days', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('resource_orders', 'expires_at', "TEXT DEFAULT ''");
	ensureColumn('resource_orders', 'admin_note', "TEXT DEFAULT ''");
	ensureColumn('resource_orders', 'updated_at', "TEXT DEFAULT ''");

	execSql(`
		CREATE INDEX IF NOT EXISTS idx_res_prod_group ON resource_products(group_slug, is_active, sort_order);
		CREATE INDEX IF NOT EXISTS idx_res_orders_status ON resource_orders(status, id DESC);
	`);
}

function migratePromoAnnouncements() {
	ensureColumn('announcements', 'category', "TEXT NOT NULL DEFAULT 'promo'");
	ensureColumn('announcements', 'badge_text', "TEXT DEFAULT ''");
	ensureColumn('announcements', 'promo_code', "TEXT DEFAULT ''");
	ensureColumn('announcements', 'cta_label', "TEXT DEFAULT ''");
	ensureColumn('announcements', 'cta_url', "TEXT DEFAULT ''");
	ensureColumn('announcements', 'show_popup', 'INTEGER NOT NULL DEFAULT 1');
	ensureColumn('announcements', 'show_on_home', 'INTEGER NOT NULL DEFAULT 1');
	ensureColumn('announcements', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
	ensureColumn('announcements', 'expires_at', "TEXT DEFAULT ''");
	ensureColumn('announcements', 'updated_at', "TEXT DEFAULT ''");

	// Smart backfill for existing announcements so Home Promo & Login Popup look sharp immediately
	const rows = all('SELECT id, title, content, level, badge_text, cta_label, updated_at FROM announcements');
	rows.forEach((a) => {
		const txt = `${a.title || ''} ${a.content || ''}`.toLowerCase();
		const patch = {};
		if (!a.badge_text) {
			if (/khuyến mãi|ưu đãi|giảm|tặng|voucher|nạp/.test(txt)) {
				patch.category = 'promo';
				patch.badge_text = 'KHUYẾN MÃI HOT';
				patch.cta_label = a.cta_label || 'Nạp nhận ưu đãi';
				patch.cta_url = '/deposit';
			} else if (/bảo trì|lỗi|cảnh báo|chú ý/.test(txt) || a.level === 'danger') {
				patch.category = 'system';
				patch.badge_text = 'LƯU Ý QUAN TRỌNG';
			} else {
				patch.category = 'service';
				patch.badge_text = 'CẬP NHẬT DỊCH VỤ';
				patch.cta_label = a.cta_label || 'Đặt đơn ngay';
				patch.cta_url = '/new-order';
			}
		}
		if (!a.updated_at) {
			patch.updated_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
		}
		const keys = Object.keys(patch);
		if (keys.length > 0) {
			const sets = keys.map((k) => `${k} = ?`).join(', ');
			run(`UPDATE announcements SET ${sets} WHERE id = ?`, [...keys.map((k) => patch[k]), a.id], {
				skipSave: true,
			});
		}
	});
}

function migrateMonthlyLeaderboard() {
	ensureColumn('users', 'leaderboard_excluded', 'INTEGER NOT NULL DEFAULT 0');

	// Upgrade leaderboard_payouts to support multi-category races (spend, orders, referral) + gift_item
	const hasLbTable = get(
		"SELECT name FROM sqlite_master WHERE type='table' AND name='leaderboard_payouts'",
	);
	if (hasLbTable) {
		const cols = all('PRAGMA table_info(leaderboard_payouts)').map((c) => c.name);
		if (!cols.includes('category')) {
			// Rebuild table preserving any existing rows with UNIQUE(month_key, category, user_id)
			execSql(`
				CREATE TABLE IF NOT EXISTS leaderboard_payouts_v2 (
					id INTEGER PRIMARY KEY AUTOINCREMENT,
					month_key TEXT NOT NULL,
					category TEXT NOT NULL DEFAULT 'spend',
					rank_pos INTEGER NOT NULL,
					user_id INTEGER NOT NULL,
					username TEXT NOT NULL,
					metric_value REAL NOT NULL DEFAULT 0,
					net_spend REAL NOT NULL DEFAULT 0,
					net_cost REAL NOT NULL DEFAULT 0,
					reward_amount REAL NOT NULL DEFAULT 0,
					gift_item TEXT DEFAULT '',
					reward_note TEXT DEFAULT '',
					status TEXT NOT NULL DEFAULT 'awarded',
					awarded_by INTEGER,
					awarded_at TEXT NOT NULL DEFAULT (datetime('now')),
					UNIQUE(month_key, category, user_id),
					FOREIGN KEY (user_id) REFERENCES users(id)
				);
				INSERT OR IGNORE INTO leaderboard_payouts_v2
					(id, month_key, category, rank_pos, user_id, username, metric_value, net_spend, net_cost, reward_amount, reward_note, status, awarded_by, awarded_at)
				SELECT id, month_key, 'spend', rank_pos, user_id, username, net_spend, net_spend, net_cost, reward_amount, reward_note, status, awarded_by, awarded_at
				FROM leaderboard_payouts;
				DROP TABLE leaderboard_payouts;
				ALTER TABLE leaderboard_payouts_v2 RENAME TO leaderboard_payouts;
				CREATE INDEX IF NOT EXISTS idx_lb_payouts_month ON leaderboard_payouts(month_key, category, rank_pos);
			`);
		} else {
			ensureColumn('leaderboard_payouts', 'metric_value', 'REAL NOT NULL DEFAULT 0');
			ensureColumn('leaderboard_payouts', 'gift_item', "TEXT DEFAULT ''");
		}
	} else {
		execSql(`
			CREATE TABLE IF NOT EXISTS leaderboard_payouts (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				month_key TEXT NOT NULL,
				category TEXT NOT NULL DEFAULT 'spend',
				rank_pos INTEGER NOT NULL,
				user_id INTEGER NOT NULL,
				username TEXT NOT NULL,
				metric_value REAL NOT NULL DEFAULT 0,
				net_spend REAL NOT NULL DEFAULT 0,
				net_cost REAL NOT NULL DEFAULT 0,
				reward_amount REAL NOT NULL DEFAULT 0,
				gift_item TEXT DEFAULT '',
				reward_note TEXT DEFAULT '',
				status TEXT NOT NULL DEFAULT 'awarded',
				awarded_by INTEGER,
				awarded_at TEXT NOT NULL DEFAULT (datetime('now')),
				UNIQUE(month_key, category, user_id),
				FOREIGN KEY (user_id) REFERENCES users(id)
			);
			CREATE INDEX IF NOT EXISTS idx_lb_payouts_month ON leaderboard_payouts(month_key, category, rank_pos);
		`);
	}

	const defaultCategories = {
		spend: {
			key: 'spend',
			label: 'Top Chi Tiêu Tổng',
			short_label: 'Top Chi Tiêu',
			unit: 'đ',
			description: 'Tổng chi tiêu thực tế từ đơn hoàn thành (SMM + Kho Tài Nguyên + VIP)',
			tiers: [
				{
					rank_from: 1,
					rank_to: 1,
					reward: 300000,
					gift_item: 'Tặng 1 tháng Netflix 4K / ChatGPT Plus',
					min_spend: 5000000,
					badge: '👑 Quán Quân Chi Tiêu',
					bonus_note: 'Cộng 300.000đ tiền mặt/ví + 1 tháng Netflix 4K hoặc ChatGPT Plus',
				},
				{
					rank_from: 2,
					rank_to: 2,
					reward: 150000,
					gift_item: 'Tặng 10 Proxy IPv4 Tĩnh 30 ngày',
					min_spend: 3000000,
					badge: '🥈 Á Quân Chi Tiêu',
					bonus_note: 'Cộng 150.000đ ví S88 + 10 Proxy IPv4 Tĩnh 30 ngày',
				},
				{
					rank_from: 3,
					rank_to: 3,
					reward: 80000,
					gift_item: 'Voucher giảm 10% toàn sàn',
					min_spend: 1500000,
					badge: '🥉 Hạng Ba Chi Tiêu',
					bonus_note: 'Cộng 80.000đ ví S88 + Voucher giảm 10%',
				},
				{
					rank_from: 4,
					rank_to: 5,
					reward: 30000,
					gift_item: 'Huy hiệu Top 5 Tháng',
					min_spend: 700000,
					badge: '🎖️ Top 5 Xuất Sắc',
					bonus_note: 'Cộng 30.000đ ví S88 khuyến khích',
				},
			],
		},
		orders: {
			key: 'orders',
			label: 'Top Số Lượng Đơn',
			short_label: 'Số Đơn',
			unit: 'đơn',
			min_order_value: 5000,
			description: 'Xếp hạng theo số đơn hoàn thành hợp lệ trong tháng (mỗi đơn từ 5.000đ, đã trừ đơn hủy/hoàn)',
			tiers: [
				{
					rank_from: 1,
					rank_to: 1,
					reward: 150000,
					gift_item: 'Tặng Canva Pro 3 tháng chính chủ',
					min_spend: 50,
					badge: '👑 Quán Quân Số Đơn',
					bonus_note: 'Cộng 150.000đ ví S88 + Canva Pro 3 tháng',
				},
				{
					rank_from: 2,
					rank_to: 2,
					reward: 80000,
					gift_item: 'Tặng 5 Proxy IPv4 Tĩnh 30 ngày',
					min_spend: 30,
					badge: '🥈 Á Quân Số Đơn',
					bonus_note: 'Cộng 80.000đ ví S88 + 5 Proxy IPv4',
				},
				{
					rank_from: 3,
					rank_to: 3,
					reward: 50000,
					gift_item: 'Tặng YouTube Premium 1 tháng',
					min_spend: 15,
					badge: '🥉 Hạng Ba Số Đơn',
					bonus_note: 'Cộng 50.000đ ví S88 + YouTube Premium',
				},
				{
					rank_from: 4,
					rank_to: 5,
					reward: 20000,
					gift_item: 'Voucher giảm 5%',
					min_spend: 8,
					badge: '🎖️ Top 5 Số Đơn',
					bonus_note: 'Cộng 20.000đ ví S88 khuyến khích',
				},
			],
		},
		referral: {
			key: 'referral',
			label: 'Top Đại Sứ Giới Thiệu',
			short_label: 'Top Giới Thiệu',
			unit: 'đ',
			description: 'Tổng tiền nạp thật đã duyệt từ khách hàng bạn giới thiệu (F1) trong tháng',
			tiers: [
				{
					rank_from: 1,
					rank_to: 1,
					reward: 200000,
					gift_item: 'Tiền mặt CK + Nâng cấp Đại Lý (-6%)',
					min_spend: 3000000,
					badge: '🤝 Đại Sứ Quán Quân',
					bonus_note: '200.000đ tiền mặt/ví + Đặc quyền Cấp Đại Lý',
				},
				{
					rank_from: 2,
					rank_to: 2,
					reward: 100000,
					gift_item: 'Tặng YouTube Premium 1 tháng',
					min_spend: 1500000,
					badge: '🌟 Đại Sứ Á Quân',
					bonus_note: '100.000đ ví S88 + YouTube Premium 1 tháng',
				},
				{
					rank_from: 3,
					rank_to: 3,
					reward: 50000,
					gift_item: 'Tặng 3 Proxy IPv4 30 ngày',
					min_spend: 800000,
					badge: '🏅 Đại Sứ Top 3',
					bonus_note: '50.000đ ví S88 + 3 Proxy IPv4',
				},
			],
		},
	};

	const defaults = {
		module_leaderboard: '1',
		leaderboard_title: 'Đua Top Tháng S88 — Thưởng Tiền Mặt & Quà Tặng',
		leaderboard_subtitle:
			'3 bảng xếp hạng riêng: Dịch vụ MXH, Kho Tài Nguyên và Số Lượng Đơn. Chỉ tính đơn hoàn thành thật, thưởng cộng ví S88 đầu tháng sau.',
		leaderboard_exclude_demo: '0',
		leaderboard_rules_json: JSON.stringify(defaultCategories.spend.tiers),
		leaderboard_categories_json: JSON.stringify(defaultCategories),
	};
	Object.entries(defaults).forEach(([k, v]) => {
		run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [k, v], { skipSave: true });
	});

	// One-time sample racers seed so Admin & User can immediately test a lively Top 6-7 multi-race leaderboard
	// (Admin can wipe all @demo.s88.vn test racers with 1 click when launching for real!)
	const alreadySeeded = get("SELECT value FROM settings WHERE key = 'leaderboard_demo_seeded'");
	if (!alreadySeeded) {
		const sampleRacers = [
			{
				username: 'agency_minh88',
				full_name: 'Trần Minh Quân',
				email: 'minh88@demo.s88.vn',
				tier: 'agency',
				balance: 1850000,
				orders_count: 58,
				avg_charge: 118000,
				avg_cost: 84000,
				ref_f1_deposit: 3850000,
			},
			{
				username: 'shop_thaovy',
				full_name: 'Nguyễn Thảo Vy',
				email: 'thaovy@demo.s88.vn',
				tier: 'agency',
				balance: 920000,
				orders_count: 42,
				avg_charge: 102000,
				avg_cost: 73000,
				ref_f1_deposit: 2200000,
			},
			{
				username: 'tiktok_minhquan',
				full_name: 'Lê Minh Quân',
				email: 'minhquan@demo.s88.vn',
				tier: 'ctv',
				balance: 640000,
				orders_count: 34,
				avg_charge: 74000,
				avg_cost: 53000,
				ref_f1_deposit: 1250000,
			},
			{
				username: 'mmo_hoangnam',
				full_name: 'Phạm Hoàng Nam',
				email: 'hoangnam@demo.s88.vn',
				tier: 'ctv',
				balance: 410000,
				orders_count: 21,
				avg_charge: 63000,
				avg_cost: 45000,
				ref_f1_deposit: 680000,
			},
			{
				username: 'media_khanhlinh',
				full_name: 'Vũ Khánh Linh',
				email: 'khanhlinh@demo.s88.vn',
				tier: 'member',
				balance: 280000,
				orders_count: 15,
				avg_charge: 59000,
				avg_cost: 42000,
				ref_f1_deposit: 350000,
			},
			{
				username: 'store_tuankiet',
				full_name: 'Đỗ Tuấn Kiệt',
				email: 'tuankiet@demo.s88.vn',
				tier: 'member',
				balance: 150000,
				orders_count: 10,
				avg_charge: 54000,
				avg_cost: 38000,
				ref_f1_deposit: 0,
			},
		];

		const svc = get('SELECT id, provider_service_id, platform, name FROM services WHERE is_active = 1 LIMIT 1');
		const passHash = bcrypt.hashSync('S88Demo#2026', 8);

		if (svc) {
			const racerIds = [];
			sampleRacers.forEach((r, idx) => {
				let userRow = get('SELECT id FROM users WHERE username = ?', [r.username]);
				const totalSpend = r.orders_count * r.avg_charge;
				if (!userRow) {
					const ins = run(
						`INSERT INTO users (username, email, password_hash, full_name, phone, role, tier, balance, total_deposited, total_spent, api_key, is_active)
						 VALUES (?, ?, ?, ?, ?, 'user', ?, ?, ?, ?, ?, 1)`,
						[
							r.username,
							r.email,
							passHash,
							r.full_name,
							`098800010${idx}`,
							r.tier,
							r.balance,
							totalSpend + r.balance,
							totalSpend,
							generateApiKey(),
						],
						{ skipSave: true },
					);
					userRow = { id: ins.lastInsertRowid };
				}
				racerIds.push({ ...r, id: userRow.id });

				// Insert completed orders inside current month (spread over recent days)
				for (let k = 0; k < r.orders_count; k += 1) {
					const daysBack = k % 12;
					const tsExpr = `datetime('now', '-${daysBack} days')`;
					run(
						`INSERT INTO orders
						 (user_id, service_id, provider_service_id, provider_order_id, platform, service_name, link, quantity, unit_rate, provider_cost, charge, start_count, remains, status, mode, created_at, updated_at)
						 VALUES (?, ?, ?, ?, ?, ?, ?, 1000, ?, ?, ?, 200, 0, 'Completed', 'demo', ${tsExpr}, ${tsExpr})`,
						[
							userRow.id,
							svc.id,
							svc.provider_service_id,
							`S88-TOP-${idx + 1}-${k + 1}`,
							svc.platform,
							svc.name,
							`https://tiktok.com/@${r.username}/video/${730000 + k}`,
							r.avg_charge,
							r.avg_cost,
							r.avg_charge,
						],
						{ skipSave: true },
					);
				}
			});

			// Wire F1 referrals & approved F1 deposits so the Referral Race also has a full lively Top 5!
			racerIds.forEach((r, idx) => {
				if (r.ref_f1_deposit <= 0) return;
				const f1Username = `ref_f1_${idx + 1}_s88`;
				let f1Row = get('SELECT id FROM users WHERE username = ?', [f1Username]);
				if (!f1Row) {
					const insF1 = run(
						`INSERT INTO users (username, email, password_hash, full_name, role, tier, balance, total_deposited, total_spent, referred_by, api_key, is_active)
						 VALUES (?, ?, ?, ?, 'user', 'member', 200000, ?, 0, ?, ?, 1)`,
						[
							f1Username,
							`${f1Username}@demo.s88.vn`,
							passHash,
							`Khách F1 #${idx + 1}`,
							r.ref_f1_deposit,
							r.id,
							generateApiKey(),
						],
						{ skipSave: true },
					);
					f1Row = { id: insF1.lastInsertRowid };
				}
				run(
					`INSERT INTO deposits (user_id, amount, bonus, method, bank_name, transfer_code, status, note, created_at, updated_at)
					 VALUES (?, ?, 0, 'vietqr', 'Vietcombank', ?, 'approved', 'Nạp VietQR mẫu Đua Top Giới Thiệu', datetime('now', '-2 days'), datetime('now', '-2 days'))`,
					[f1Row.id, r.ref_f1_deposit, f1Username.toUpperCase()],
					{ skipSave: true },
				);
			});
		}

		setSetting('leaderboard_demo_seeded', '1', { skipSave: true });
	}
}

function migrateHybridResourceProviders() {
	// 1. External Digital Resource API Providers (CMSNT/ShopClone, TaphoaMMO, Custom Proxy/Account JSON APIs, Sandbox)
	execSql(`
		CREATE TABLE IF NOT EXISTS resource_api_providers (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			name TEXT NOT NULL,
			adapter_type TEXT NOT NULL DEFAULT 'cmsnt_shopclone',
			api_url TEXT NOT NULL,
			api_key TEXT NOT NULL DEFAULT '',
			username TEXT DEFAULT '',
			currency TEXT NOT NULL DEFAULT 'VND',
			exchange_rate REAL NOT NULL DEFAULT 1,
			balance REAL NOT NULL DEFAULT 0,
			is_active INTEGER NOT NULL DEFAULT 1,
			config_json TEXT DEFAULT '{}',
			last_synced_at TEXT DEFAULT '',
			last_error TEXT DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now'))
		);
	`);

	// 2. Extend resource_products for Hybrid Source Routing (local_only | hybrid | api_only)
	ensureColumn('resource_products', 'source_mode', "TEXT NOT NULL DEFAULT 'local_only'");
	ensureColumn('resource_products', 'api_provider_id', 'INTEGER DEFAULT NULL');
	ensureColumn('resource_products', 'remote_product_id', "TEXT DEFAULT ''");
	ensureColumn('resource_products', 'remote_stock', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('resource_products', 'remote_cost_price', 'REAL NOT NULL DEFAULT 0');
	ensureColumn('resource_products', 'auto_sync_price', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('resource_products', 'api_markup_percent', 'REAL NOT NULL DEFAULT 30');
	ensureColumn('resource_products', 'remote_synced_at', "TEXT DEFAULT ''");
	ensureColumn('resource_products', 'is_demo_seed', 'INTEGER NOT NULL DEFAULT 0');

	// Mark original seeded demo products so Admin can wipe demo inventory in 1 click before production launch
	const seedMarkerDone = getSetting('resource_demo_marked', '0');
	if (seedMarkerDone !== '1') {
		run(
			`UPDATE resource_products SET is_demo_seed = 1
			 WHERE id IN (
				SELECT DISTINCT product_id FROM resource_stock_items
				WHERE content LIKE '%@s88mail.vn%' OR content LIKE '%s88proxy.vn%' OR content LIKE '%canva-pro%'
			 )`,
			[],
			{ skipSave: true },
		);
		setSetting('resource_demo_marked', '1', { skipSave: true });
	}

	// 3. Extend resource_stock_items for per-item source & warranty provenance
	ensureColumn('resource_stock_items', 'source_type', "TEXT NOT NULL DEFAULT 'local'");
	ensureColumn('resource_stock_items', 'provider_id', 'INTEGER DEFAULT NULL');
	ensureColumn('resource_stock_items', 'remote_order_id', "TEXT DEFAULT ''");
	ensureColumn('resource_stock_items', 'unit_cost', 'REAL NOT NULL DEFAULT 0');

	// 4. Extend resource_orders for Hybrid local+API split accounting
	ensureColumn('resource_orders', 'local_qty', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('resource_orders', 'api_qty', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn('resource_orders', 'api_provider_id', 'INTEGER DEFAULT NULL');
	ensureColumn('resource_orders', 'api_order_ref', "TEXT DEFAULT ''");
	ensureColumn('resource_orders', 'source_summary', "TEXT NOT NULL DEFAULT 'local'");

	// Release any stale 'reserved' stock items left behind by an unclean crash on startup
	run(
		"UPDATE resource_stock_items SET status = 'available' WHERE status = 'reserved' AND order_id IS NULL",
		[],
		{ skipSave: true },
	);

	execSql(`
		CREATE INDEX IF NOT EXISTS idx_res_prod_api ON resource_products(api_provider_id, source_mode);
		CREATE INDEX IF NOT EXISTS idx_res_stock_source ON resource_stock_items(order_id, source_type);
	`);

	// 5. User Avatar, Login Alert, Dual 2FA & Known Devices tables
	ensureColumn('users', 'avatar_url', "TEXT DEFAULT ''");
	ensureColumn('users', 'login_alert_email', 'INTEGER NOT NULL DEFAULT 1');
	ensureColumn('users', 'twofa_method', "TEXT NOT NULL DEFAULT 'none'");
	run(
		"UPDATE users SET twofa_method = 'totp' WHERE totp_enabled = 1 AND (twofa_method IS NULL OR twofa_method = '' OR twofa_method = 'none')",
		[],
		{ skipSave: true },
	);
	execSql(`
		CREATE TABLE IF NOT EXISTS user_known_devices (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			device_hash TEXT NOT NULL,
			device_label TEXT NOT NULL DEFAULT '',
			ip TEXT NOT NULL DEFAULT '',
			user_agent TEXT NOT NULL DEFAULT '',
			first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
			last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
			UNIQUE(user_id, device_hash)
		);
		CREATE INDEX IF NOT EXISTS idx_user_known_devices_uid ON user_known_devices(user_id);

		CREATE TABLE IF NOT EXISTS login_2fa_otps (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			otp_hash TEXT NOT NULL,
			attempts INTEGER NOT NULL DEFAULT 0,
			used INTEGER NOT NULL DEFAULT 0,
			expires_at TEXT NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);
		CREATE INDEX IF NOT EXISTS idx_login_2fa_otps_uid ON login_2fa_otps(user_id, used);
	`);
}

function migrateBrandCopyCleanup() {
	try {
		// Clean legacy seeded '24/7' & 'sub88.vn' strings from existing databases idempotently
		const settingsRows = all("SELECT key, value FROM settings WHERE value LIKE '%24/7%' OR LOWER(value) LIKE '%sub88%'");
		settingsRows.forEach((row) => {
			if (row.key === 'site_domain' && String(row.value || '').trim().toLowerCase() === 'sub88.vn') {
				run('UPDATE settings SET value = ? WHERE key = ?', [DEFAULT_CMS.site_domain, row.key], {
					skipSave: true,
				});
				return;
			}
			const cleaned = String(row.value || '')
				.replace(/\s*\(sub88\.vn\)/gi, '')
				.replace(/sub88\.vn/gi, 'S88 Social Media')
				.replace(/\s*24\/7/g, '')
				.replace(/\s{2,}/g, ' ')
				.trim();
			if (cleaned !== row.value) {
				run('UPDATE settings SET value = ? WHERE key = ?', [cleaned, row.key], {
					skipSave: true,
				});
			}
		});

		const annRows = all(
			"SELECT id, title, content FROM announcements WHERE title LIKE '%24/7%' OR content LIKE '%24/7%' OR LOWER(content) LIKE '%sub88%'",
		);
		annRows.forEach((row) => {
			const cleanTitle = String(row.title || '')
				.replace(/\s*24\/7/g, '')
				.replace(/sub88\.vn/gi, 'S88 Social Media')
				.trim();
			const cleanContent = String(row.content || '')
				.replace(/\s*\(sub88\.vn\)/gi, '')
				.replace(/sub88\.vn/gi, 'S88 Social Media')
				.replace(/\s*24\/7/g, '')
				.trim();
			run('UPDATE announcements SET title = ?, content = ? WHERE id = ?', [
				cleanTitle,
				cleanContent,
				row.id,
			], { skipSave: true });
		});

		const updRows = all("SELECT id, note FROM service_updates WHERE note LIKE '%24/7%'");
		updRows.forEach((row) => {
			const cleanNote = String(row.note || '')
				.replace(/\s*24\/7/g, '')
				.trim();
			run('UPDATE service_updates SET note = ? WHERE id = ?', [cleanNote, row.id], {
				skipSave: true,
			});
		});

		// Align legacy 20.000đ min deposit default down to 10.000đ
		const minDep = get("SELECT value FROM settings WHERE key = 'deposit_min_amount'");
		if (minDep && String(minDep.value).trim() === '20000') {
			run("UPDATE settings SET value = '10000' WHERE key = 'deposit_min_amount'", [], {
				skipSave: true,
			});
		}

		// Soften legacy manual-confirm or outdated deposit notice for Auto-Bank UX
		const depNotice = get("SELECT value FROM settings WHERE key = 'deposit_notice'");
		const depVal = String(depNotice?.value || '');
		if (
			depNotice &&
			(depVal.includes('bấm nút xác nhận để Admin duyệt tức thì') ||
				depVal.includes('bấm mục báo đối soát nhanh'))
		) {
			run(
				"UPDATE settings SET value = ? WHERE key = 'deposit_notice'",
				[DEFAULT_CMS.deposit_notice],
				{ skipSave: true },
			);
		}

		// Replace em-dash '—' in footer_text with short '-'
		const footerRow = get("SELECT value FROM settings WHERE key = 'footer_text'");
		if (footerRow && String(footerRow.value || '').includes('—')) {
			run(
				"UPDATE settings SET value = ? WHERE key = 'footer_text'",
				[String(footerRow.value).replace(/\s*—\s*/g, ' - ')],
				{ skipSave: true },
			);
		}
	} catch (_err) {
		// non-fatal cleanup
	}
}

function migrateCmsPrepopulatedDefaults() {
	try {
		Object.entries(DEFAULT_CMS).forEach(([key, defaultValue]) => {
			const row = get('SELECT value FROM settings WHERE key = ?', [key]);
			if (!row || String(row.value || '').trim() === '') {
				setSetting(key, defaultValue, { skipSave: true });
			}
		});
		const faqsRow = get("SELECT value FROM settings WHERE key = 'faqs_json'");
		if (!faqsRow || String(faqsRow.value || '').trim() === '') {
			setSetting('faqs_json', JSON.stringify(DEFAULT_FAQS), { skipSave: true });
		}
	} catch (_err) {
		// non-fatal CMS seeding
	}
}

function migrateAffiliateWalletAndRewards() {
	try {
		ensureColumn('users', 'affiliate_balance', 'REAL NOT NULL DEFAULT 0');
		ensureColumn('users', 'reward_points_spent', 'INTEGER NOT NULL DEFAULT 0');
		ensureColumn('users', 'reward_points_bonus', 'INTEGER NOT NULL DEFAULT 0');
		ensureColumn('users', 'f1_welcome_bonus_claimed', 'INTEGER NOT NULL DEFAULT 0');
		ensureColumn('users', 'aff_saved_bank_name', "TEXT NOT NULL DEFAULT ''");
		ensureColumn('users', 'aff_saved_bank_account_no', "TEXT NOT NULL DEFAULT ''");
		ensureColumn('users', 'aff_saved_bank_account_name', "TEXT NOT NULL DEFAULT ''");

		execSql(`
			CREATE TABLE IF NOT EXISTS affiliate_withdrawals (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				code TEXT NOT NULL UNIQUE,
				user_id INTEGER NOT NULL,
				type TEXT NOT NULL DEFAULT 'bank_withdraw',
				gross_amount REAL NOT NULL DEFAULT 0,
				fee_percent REAL NOT NULL DEFAULT 0,
				fee_amount REAL NOT NULL DEFAULT 0,
				bonus_amount REAL NOT NULL DEFAULT 0,
				net_amount REAL NOT NULL DEFAULT 0,
				bank_name TEXT NOT NULL DEFAULT '',
				bank_account_no TEXT NOT NULL DEFAULT '',
				bank_account_name TEXT NOT NULL DEFAULT '',
				note TEXT NOT NULL DEFAULT '',
				fraud_flags TEXT NOT NULL DEFAULT '',
				status TEXT NOT NULL DEFAULT 'pending',
				admin_note TEXT NOT NULL DEFAULT '',
				processed_at TEXT NOT NULL DEFAULT '',
				created_at TEXT NOT NULL DEFAULT (datetime('now')),
				updated_at TEXT NOT NULL DEFAULT (datetime('now'))
			);
			CREATE INDEX IF NOT EXISTS idx_aff_wd_user ON affiliate_withdrawals(user_id);
			CREATE INDEX IF NOT EXISTS idx_aff_wd_status ON affiliate_withdrawals(status);

			CREATE TABLE IF NOT EXISTS reward_gifts (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				slug TEXT NOT NULL UNIQUE,
				name TEXT NOT NULL,
				description TEXT NOT NULL DEFAULT '',
				badge_text TEXT NOT NULL DEFAULT '',
				points_cost INTEGER NOT NULL DEFAULT 500,
				stock_remaining INTEGER NOT NULL DEFAULT 10,
				image_url TEXT NOT NULL DEFAULT '',
				sort_order INTEGER NOT NULL DEFAULT 0,
				is_active INTEGER NOT NULL DEFAULT 1,
				created_at TEXT NOT NULL DEFAULT (datetime('now')),
				updated_at TEXT NOT NULL DEFAULT (datetime('now'))
			);

			CREATE TABLE IF NOT EXISTS reward_redemptions (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				code TEXT NOT NULL UNIQUE,
				user_id INTEGER NOT NULL,
				gift_id INTEGER NOT NULL,
				gift_name TEXT NOT NULL,
				points_cost INTEGER NOT NULL,
				receiver_name TEXT NOT NULL DEFAULT '',
				receiver_phone TEXT NOT NULL DEFAULT '',
				shipping_address TEXT NOT NULL DEFAULT '',
				customer_note TEXT NOT NULL DEFAULT '',
				status TEXT NOT NULL DEFAULT 'pending',
				tracking_code TEXT NOT NULL DEFAULT '',
				admin_note TEXT NOT NULL DEFAULT '',
				created_at TEXT NOT NULL DEFAULT (datetime('now')),
				updated_at TEXT NOT NULL DEFAULT (datetime('now'))
			);
			CREATE INDEX IF NOT EXISTS idx_rew_red_user ON reward_redemptions(user_id);
			CREATE INDEX IF NOT EXISTS idx_rew_red_status ON reward_redemptions(status);
		`);

		// Seed 8 bespoke S88 physical rewards only when table is empty
		const giftCount = get('SELECT COUNT(*) AS count FROM reward_gifts');
		if (!giftCount || Number(giftCount.count || 0) === 0) {
			const defaultGifts = [
				{
					slug: 'iphone-pro-max',
					name: 'iPhone 18 Pro Max 256GB',
					description: 'Phiên bản chính hãng VN/A mới nhất nguyên seal, bảo hành 12 tháng.',
					badge_text: 'VIP',
					points_cost: 10000,
					stock_remaining: 5,
					image_url: '/assets/s88/rewards/iphone-pro-max.jpg',
					sort_order: 1,
				},
				{
					slug: 'jbl-speaker',
					name: 'Loa JBL PartyBox Club 120',
					description: 'Công suất 160W, đèn LED trình diễn, pin rời 12 giờ chính hãng.',
					badge_text: 'VIP',
					points_cost: 4200,
					stock_remaining: 12,
					image_url: '/assets/s88/rewards/jbl-speaker.jpg',
					sort_order: 2,
				},
				{
					slug: 'airpods-pro',
					name: 'AirPods Pro Gen 3',
					description: 'Tai nghe chống ồn chủ động thế hệ mới nhất, hộp sạc USB-C MagSafe.',
					badge_text: 'VIP',
					points_cost: 2400,
					stock_remaining: 18,
					image_url: '/assets/s88/rewards/airpods-pro.jpg',
					sort_order: 3,
				},
				{
					slug: 's88-jacket',
					name: 'Áo Khoác Bomber S88 Limited',
					description: 'Phiên bản giới hạn đen nhám thêu nổi biểu tượng S88 cao cấp.',
					badge_text: '',
					points_cost: 450,
					stock_remaining: 50,
					image_url: '/assets/s88/rewards/s88-jacket.jpg',
					sort_order: 4,
				},
				{
					slug: 's88-backpack',
					name: 'Ba Lô Laptop 16" S88 Pro',
					description: 'Vải trượt nước cao cấp, ngăn chống sốc 16 inch, cổng sạc USB tích hợp.',
					badge_text: '',
					points_cost: 400,
					stock_remaining: 45,
					image_url: '/assets/s88/rewards/s88-backpack.jpg',
					sort_order: 5,
				},
				{
					slug: 's88-powerbank',
					name: 'Sạc Dự Phòng 20.000mAh 20W S88',
					description: 'Sạc nhanh PD 20W, màn hình LED hiển thị % pin, bảo hành 12 tháng.',
					badge_text: '',
					points_cost: 320,
					stock_remaining: 60,
					image_url: '/assets/s88/rewards/s88-powerbank.jpg',
					sort_order: 6,
				},
				{
					slug: 's88-tumbler',
					name: 'Bình Giữ Nhiệt Inox 304 S88 (750ml)',
					description: 'Inox 304 cao cấp giữ nóng/lạnh 12 giờ, phủ nhám chống trượt.',
					badge_text: '',
					points_cost: 220,
					stock_remaining: 85,
					image_url: '/assets/s88/rewards/s88-tumbler.jpg',
					sort_order: 7,
				},
				{
					slug: 's88-umbrella',
					name: 'Ô Dù Gấp Gọn Tự Động S88 Pro',
					description: 'Khung carbon chống gió ngược, bấm mở tự động, chống tia UV UPF50+.',
					badge_text: '',
					points_cost: 160,
					stock_remaining: 100,
					image_url: '/assets/s88/rewards/s88-umbrella.jpg',
					sort_order: 8,
				},
			];
			defaultGifts.forEach((g) => {
				run(
					`INSERT OR IGNORE INTO reward_gifts (slug, name, description, badge_text, points_cost, stock_remaining, image_url, sort_order, is_active)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
					[
						g.slug,
						g.name,
						g.description,
						g.badge_text,
						g.points_cost,
						g.stock_remaining,
						g.image_url,
						g.sort_order,
					],
					{ skipSave: true },
				);
			});
		}

		// Default settings for Affiliate Wallet & Reward Quest
		const defaults = {
			affiliate_withdraw_enabled: '1',
			affiliate_withdraw_min: '100000',
			affiliate_withdraw_fee_percent: '10',
			affiliate_withdraw_min_f1: '2',
			affiliate_wallet_transfer_min: '10000',
			affiliate_wallet_bonus_percent: '5',
			affiliate_rewards_enabled: '1',
			reward_quest_title: 'Đặc Quyền Đối Tác S88',
			reward_quest_subtitle:
				'Tích điểm tự động từ doanh số chi tiêu của F1 — Đổi công nghệ VIP, quà thương hiệu S88 hoặc cộng thẳng Ví S88 không trừ tiền hoa hồng.',
			reward_quest_banner_url: '/assets/s88/rewards/quest-hero-banner.jpg',
			reward_quest_end_date: '',
			reward_vnd_per_point: '100000',
			affiliate_f1_first_deposit_bonus_percent: '5',
			affiliate_f1_first_deposit_bonus_max: '200000',
		};
		Object.entries(defaults).forEach(([k, v]) => {
			const row = get('SELECT value FROM settings WHERE key = ?', [k]);
			if (!row || String(row.value || '').trim() === '') {
				setSetting(k, v, { skipSave: true });
			}
		});

		// Upgrade legacy default 3/5/7/9/12 affiliate ladder -> 5/8/10/12/15 ONLY if unchanged
		const affLevelsRow = get("SELECT value FROM settings WHERE key = 'affiliate_levels_json'");
		const shouldUpgradeLevels = (() => {
			if (!affLevelsRow || !String(affLevelsRow.value || '').trim()) return true;
			try {
				const arr = JSON.parse(affLevelsRow.value);
				if (Array.isArray(arr) && arr.length === 5) {
					const pcts = arr.map((x) => Number(x.percent)).join(',');
					return pcts === '3,5,7,9,12';
				}
			} catch (_err) {
				return true;
			}
			return false;
		})();
		if (shouldUpgradeLevels) {
			const newLadder = [
				{ level: 1, key: 'starter', name: 'Khởi đầu', percent: 5, min_active_refs: 0, min_f1_deposited: 0, badge_color: 'secondary' },
				{ level: 2, key: 'connector', name: 'Kết nối', percent: 8, min_active_refs: 2, min_f1_deposited: 1000000, badge_color: 'info' },
				{ level: 3, key: 'partner', name: 'Cộng tác', percent: 10, min_active_refs: 5, min_f1_deposited: 5000000, badge_color: 'primary' },
				{ level: 4, key: 'ambassador', name: 'Đại sứ', percent: 12, min_active_refs: 15, min_f1_deposited: 20000000, badge_color: 'warning' },
				{ level: 5, key: 'diamond', name: 'Kim Cương', percent: 15, min_active_refs: 30, min_f1_deposited: 50000000, badge_color: 'danger' },
			];
			setSetting('affiliate_levels_json', JSON.stringify(newLadder), { skipSave: true });
		}

		// Update Terms Clause 08 automatically ONLY if still holding old legacy 2-bullet Clause 08
		const termsRow = get("SELECT value FROM settings WHERE key = 'terms_content'");
		if (
			termsRow &&
			String(termsRow.value || '').includes('## 08. Chương trình Affiliate 5 Cấp, Web Con & Kết nối API V2') &&
			!String(termsRow.value || '').includes('Ví Hoa hồng riêng biệt')
		) {
			setSetting('terms_content', DEFAULT_CMS.terms_content, { skipSave: true });
		}

		// Sync legacy 12% affiliate marketing copy in CMS to match 5% -> 15% ladder
		const slide3Row = get("SELECT value FROM settings WHERE key = 'hero_slide3_desc'");
		if (slide3Row && String(slide3Row.value || '').includes('tới 12%')) {
			setSetting('hero_slide3_desc', String(slide3Row.value).replace(/tới 12%/g, 'tới 15%'), {
				skipSave: true,
			});
		}
		const faqsRow = get("SELECT value FROM settings WHERE key = 'faqs_json'");
		if (faqsRow && String(faqsRow.value || '').includes('3% → 12%')) {
			setSetting('faqs_json', String(faqsRow.value).replace(/3% → 12%/g, '5% → 15%'), {
				skipSave: true,
			});
		}

		// Clear legacy forced reward quest deadline so rewards run permanently by default
		const qEndRow = get("SELECT value FROM settings WHERE key = 'reward_quest_end_date'");
		if (qEndRow && String(qEndRow.value || '').trim() === '2027-01-31T23:59:59+07:00') {
			setSetting('reward_quest_end_date', '', { skipSave: true });
		}
	} catch (err) {
		console.error('[S88 DB] migrateAffiliateWalletAndRewards error:', err.message);
	}
}

function migrateMarketingUpgradeV2() {
	try {
		ensureColumn('users', 'tier_locked', 'INTEGER NOT NULL DEFAULT 0');
		ensureColumn('reward_gifts', 'gift_type', "TEXT NOT NULL DEFAULT 'physical'");
		ensureColumn('reward_gifts', 'wallet_credit_amount', 'INTEGER NOT NULL DEFAULT 0');
		ensureColumn('daily_checkins', 'client_ip', "TEXT NOT NULL DEFAULT ''");

		const defaults = {
			affiliate_min_f1_deposit: '100000',
			affiliate_max_combined_percent: '15',
			affiliate_block_same_ip: '1',
			tier_review_enabled: '1',
			tier_review_keep_ratio_percent: '20',
			tier_review_last_cycle: '',
		};
		Object.entries(defaults).forEach(([k, v]) => {
			const row = get('SELECT value FROM settings WHERE key = ?', [k]);
			if (!row) {
				setSetting(k, v, { skipSave: true });
			}
		});

		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v2_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		// 1. Gently tune default wallet transfer bonus from 5% -> 2% if untouched
		const bonusRow = get("SELECT value FROM settings WHERE key = 'affiliate_wallet_bonus_percent'");
		if (!bonusRow || String(bonusRow.value || '').trim() === '5') {
			setSetting('affiliate_wallet_bonus_percent', '2', { skipSave: true });
		}

		// 2. Upgrade affiliate level thresholds to anti-loss AND milestones (keeping 5% -> 15%!)
		const affLevelsRow = get("SELECT value FROM settings WHERE key = 'affiliate_levels_json'");
		const shouldUpgradeThresholds = (() => {
			if (!affLevelsRow || !String(affLevelsRow.value || '').trim()) return true;
			try {
				const arr = JSON.parse(affLevelsRow.value);
				if (Array.isArray(arr) && arr.length === 5) {
					return arr.map((x) => Number(x.min_active_refs)).join(',') === '0,2,5,15,30';
				}
			} catch (_err) {
				return true;
			}
			return false;
		})();
		if (shouldUpgradeThresholds) {
			const hardenedLadder = [
				{ level: 1, key: 'starter', name: 'Khởi đầu', percent: 5, min_active_refs: 0, min_f1_deposited: 0, badge_color: 'secondary' },
				{ level: 2, key: 'connector', name: 'Kết nối', percent: 8, min_active_refs: 3, min_f1_deposited: 2000000, badge_color: 'info' },
				{ level: 3, key: 'partner', name: 'Cộng tác', percent: 10, min_active_refs: 8, min_f1_deposited: 10000000, badge_color: 'primary' },
				{ level: 4, key: 'ambassador', name: 'Đại sứ', percent: 12, min_active_refs: 20, min_f1_deposited: 50000000, badge_color: 'warning' },
				{ level: 5, key: 'diamond', name: 'Kim Cương', percent: 15, min_active_refs: 40, min_f1_deposited: 150000000, badge_color: 'danger' },
			];
			setSetting('affiliate_levels_json', JSON.stringify(hardenedLadder), { skipSave: true });
		}

		// 3. Seed 3 instant auto-credited digital rewards (unified gallery cards with round amounts)
		const quickGifts = [
			{
				slug: 'quick-wallet-135k',
				name: 'Thẻ Ví S88 200.000đ',
				description: 'Cộng trực tiếp 200.000đ vào Ví S88 ngay sau khi đổi — không cần chờ ship.',
				badge_text: 'Tự động',
				points_cost: 150,
				stock_remaining: 500,
				image_url: '/assets/s88/rewards/s88-voucher-200k.jpg',
				sort_order: 9,
				wallet_credit_amount: 200000,
			},
			{
				slug: 'quick-wallet-65k',
				name: 'Thẻ Ví S88 100.000đ',
				description: 'Cộng trực tiếp 100.000đ vào Ví S88 ngay sau khi đổi — dùng mọi dịch vụ.',
				badge_text: 'Tự động',
				points_cost: 80,
				stock_remaining: 500,
				image_url: '/assets/s88/rewards/s88-voucher-100k.jpg',
				sort_order: 10,
				wallet_credit_amount: 100000,
			},
			{
				slug: 'quick-wallet-25k',
				name: 'Thẻ Ví S88 50.000đ',
				description: 'Cộng trực tiếp 50.000đ vào Ví S88 tức thì — mốc khởi đầu số tròn dễ đạt.',
				badge_text: 'Tự động',
				points_cost: 45,
				stock_remaining: 500,
				image_url: '/assets/s88/rewards/s88-voucher-50k.jpg',
				sort_order: 11,
				wallet_credit_amount: 50000,
			},
		];
		quickGifts.forEach((g) => {
			run(
				`INSERT OR IGNORE INTO reward_gifts
				 (slug, name, description, badge_text, points_cost, stock_remaining, image_url, sort_order, is_active, gift_type, wallet_credit_amount)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'wallet_credit', ?)`,
				[
					g.slug,
					g.name,
					g.description,
					g.badge_text,
					g.points_cost,
					g.stock_remaining,
					g.image_url,
					g.sort_order,
					g.wallet_credit_amount,
				],
				{ skipSave: true },
			);
		});

		// 4. Reset legacy leaderboard categories (spend/orders/referral) so new 3 distinct races (smm/resource/orders) load cleanly
		const lbRow = get("SELECT value FROM settings WHERE key = 'leaderboard_categories_json'");
		if (lbRow && String(lbRow.value || '').trim() !== '') {
			try {
				const parsed = JSON.parse(lbRow.value);
				if (parsed && !parsed.smm && !parsed.resource) {
					setSetting('leaderboard_categories_json', '', { skipSave: true });
				}
			} catch (_err) {
				setSetting('leaderboard_categories_json', '', { skipSave: true });
			}
		}

		setSetting('marketing_v2_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV2 error:', err.message);
	}
}

function migrateMarketingUpgradeV3() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v3_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		// 1. Update Daily Check-in default reward from 200đ -> 100đ/ngày (preserving custom Admin edits)
		const curCheckin = get("SELECT value FROM settings WHERE key = 'checkin_rewards'");
		const curVal = String(curCheckin?.value || '').trim();
		if (!curVal || curVal === '200,200,200,200,200,200,200') {
			setSetting('checkin_rewards', '100,100,100,100,100,100,100', { skipSave: true });
		}

		// 2. Refresh all 11 reward gifts with explicit latest model names, VIP badges, cash card artwork, and unified sort order 1..11
		const giftUpdates = [
			{
				slug: 'iphone-pro-max',
				name: 'iPhone 18 Pro Max 256GB',
				description: 'Phiên bản chính hãng VN/A mới nhất nguyên seal, bảo hành 12 tháng.',
				badge_text: 'VIP',
				image_url: '',
				sort_order: 1,
			},
			{
				slug: 'airpods-pro',
				name: 'AirPods Pro Gen 3',
				description: 'Tai nghe chống ồn chủ động thế hệ mới nhất, hộp sạc USB-C MagSafe.',
				badge_text: 'VIP',
				image_url: '',
				sort_order: 2,
			},
			{
				slug: 'jbl-speaker',
				name: 'Loa JBL PartyBox Club 120',
				description: 'Công suất 160W, đèn LED trình diễn, pin rời 12 giờ chính hãng.',
				badge_text: 'VIP',
				image_url: '',
				sort_order: 3,
			},
			{
				slug: 's88-jacket',
				name: 'Áo Khoác Bomber S88 Limited',
				description: 'Phiên bản giới hạn đen nhám thêu nổi biểu tượng S88 cao cấp.',
				badge_text: '',
				image_url: '',
				sort_order: 4,
			},
			{
				slug: 's88-backpack',
				name: 'Ba Lô Laptop 16" S88 Pro',
				description: 'Vải trượt nước cao cấp, ngăn chống sốc 16 inch, cổng sạc USB tích hợp.',
				badge_text: '',
				image_url: '',
				sort_order: 5,
			},
			{
				slug: 's88-powerbank',
				name: 'Sạc Dự Phòng 20.000mAh 20W S88',
				description: 'Sạc nhanh PD 20W, màn hình LED hiển thị % pin, bảo hành 12 tháng.',
				badge_text: '',
				image_url: '',
				sort_order: 6,
			},
			{
				slug: 's88-tumbler',
				name: 'Bình Giữ Nhiệt Inox 304 S88 (750ml)',
				description: 'Inox 304 cao cấp giữ nóng/lạnh 12 giờ, phủ nhám chống trượt.',
				badge_text: '',
				image_url: '',
				sort_order: 7,
			},
			{
				slug: 's88-umbrella',
				name: 'Ô Dù Gấp Gọn Tự Động S88 Pro',
				description: 'Khung carbon chống gió ngược, bấm mở tự động, chống tia UV UPF50+.',
				badge_text: '',
				image_url: '',
				sort_order: 8,
			},
			{
				slug: 'quick-wallet-135k',
				name: 'Thẻ Ví S88 +135.000đ',
				description: 'Cộng trực tiếp 135.000đ vào Ví S88 ngay sau khi đổi — không cần chờ ship.',
				badge_text: 'Tự động',
				image_url: '/assets/s88/rewards/s88-voucher-135k.jpg',
				sort_order: 9,
			},
			{
				slug: 'quick-wallet-65k',
				name: 'Thẻ Ví S88 +65.000đ',
				description: 'Cộng trực tiếp 65.000đ vào Ví S88 ngay sau khi đổi — dùng mọi dịch vụ.',
				badge_text: 'Tự động',
				image_url: '/assets/s88/rewards/s88-voucher-65k.jpg',
				sort_order: 10,
			},
			{
				slug: 'quick-wallet-25k',
				name: 'Thẻ Ví S88 +25.000đ',
				description: 'Cộng trực tiếp 25.000đ vào Ví S88 tức thì — mốc khởi đầu dễ đạt nhất.',
				badge_text: 'Tự động',
				image_url: '/assets/s88/rewards/s88-voucher-25k.jpg',
				sort_order: 11,
			},
		];
		giftUpdates.forEach((g) => {
			run(
				`UPDATE reward_gifts
				 SET name = ?,
				     description = ?,
				     badge_text = ?,
				     image_url = CASE WHEN ? != '' THEN ? ELSE image_url END,
				     sort_order = ?,
				     updated_at = datetime('now')
				 WHERE slug = ?`,
				[g.name, g.description, g.badge_text, g.image_url, g.image_url, g.sort_order, g.slug],
				{ skipSave: true },
			);
		});

		setSetting('marketing_v3_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV3 error:', err.message);
	}
}

function migrateMarketingUpgradeV4() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v4_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		// Recalibrate points strictly by Vietnamese market value (JBL 12tr > AirPods Gen 3 6.7tr),
		// round wallet cards to 200K / 100K / 50K, and raise stock counts cleanly
		const calibratedGifts = [
			{
				slug: 'iphone-pro-max',
				name: 'iPhone 18 Pro Max 256GB',
				description: 'Phiên bản chính hãng VN/A mới nhất nguyên seal, bảo hành 12 tháng.',
				badge_text: 'VIP',
				points_cost: 16000,
				stock_remaining: 5,
				wallet_credit_amount: 0,
				image_url: '',
				sort_order: 1,
			},
			{
				slug: 'jbl-speaker',
				name: 'Loa JBL PartyBox Club 120',
				description: 'Công suất 160W, đèn LED trình diễn, pin rời 12 giờ chính hãng.',
				badge_text: 'VIP',
				points_cost: 8000,
				stock_remaining: 12,
				wallet_credit_amount: 0,
				image_url: '',
				sort_order: 2,
			},
			{
				slug: 'airpods-pro',
				name: 'AirPods Pro Gen 3',
				description: 'Tai nghe chống ồn chủ động thế hệ mới nhất, hộp sạc USB-C MagSafe.',
				badge_text: 'VIP',
				points_cost: 4500,
				stock_remaining: 18,
				wallet_credit_amount: 0,
				image_url: '',
				sort_order: 3,
			},
			{
				slug: 's88-jacket',
				name: 'Áo Khoác Bomber S88 Limited',
				description: 'Phiên bản giới hạn đen nhám thêu nổi biểu tượng S88 cao cấp.',
				badge_text: '',
				points_cost: 850,
				stock_remaining: 50,
				wallet_credit_amount: 0,
				image_url: '',
				sort_order: 4,
			},
			{
				slug: 's88-backpack',
				name: 'Ba Lô Laptop 16" S88 Pro',
				description: 'Vải trượt nước cao cấp, ngăn chống sốc 16 inch, cổng sạc USB tích hợp.',
				badge_text: '',
				points_cost: 750,
				stock_remaining: 45,
				wallet_credit_amount: 0,
				image_url: '',
				sort_order: 5,
			},
			{
				slug: 's88-powerbank',
				name: 'Sạc Dự Phòng 20.000mAh 20W S88',
				description: 'Sạc nhanh PD 20W, màn hình LED hiển thị % pin, bảo hành 12 tháng.',
				badge_text: '',
				points_cost: 550,
				stock_remaining: 60,
				wallet_credit_amount: 0,
				image_url: '',
				sort_order: 6,
			},
			{
				slug: 's88-tumbler',
				name: 'Bình Giữ Nhiệt Inox 304 S88 (750ml)',
				description: 'Inox 304 cao cấp giữ nóng/lạnh 12 giờ, phủ nhám chống trượt.',
				badge_text: '',
				points_cost: 350,
				stock_remaining: 85,
				wallet_credit_amount: 0,
				image_url: '',
				sort_order: 7,
			},
			{
				slug: 's88-umbrella',
				name: 'Ô Dù Gấp Gọn Tự Động S88 Pro',
				description: 'Khung carbon chống gió ngược, bấm mở tự động, chống tia UV UPF50+.',
				badge_text: '',
				points_cost: 250,
				stock_remaining: 100,
				wallet_credit_amount: 0,
				image_url: '',
				sort_order: 8,
			},
			{
				slug: 'quick-wallet-135k',
				name: 'Thẻ Ví S88 200.000đ',
				description: 'Cộng trực tiếp 200.000đ vào Ví S88 ngay sau khi đổi — không cần chờ ship.',
				badge_text: 'Tự động',
				points_cost: 200,
				stock_remaining: 500,
				wallet_credit_amount: 200000,
				image_url: '/assets/s88/rewards/s88-voucher-200k.jpg',
				sort_order: 9,
			},
			{
				slug: 'quick-wallet-65k',
				name: 'Thẻ Ví S88 100.000đ',
				description: 'Cộng trực tiếp 100.000đ vào Ví S88 ngay sau khi đổi — dùng mọi dịch vụ.',
				badge_text: 'Tự động',
				points_cost: 110,
				stock_remaining: 500,
				wallet_credit_amount: 100000,
				image_url: '/assets/s88/rewards/s88-voucher-100k.jpg',
				sort_order: 10,
			},
			{
				slug: 'quick-wallet-25k',
				name: 'Thẻ Ví S88 50.000đ',
				description: 'Cộng trực tiếp 50.000đ vào Ví S88 tức thì — mốc khởi đầu số tròn dễ đạt.',
				badge_text: 'Tự động',
				points_cost: 60,
				stock_remaining: 500,
				wallet_credit_amount: 50000,
				image_url: '/assets/s88/rewards/s88-voucher-50k.jpg',
				sort_order: 11,
			},
		];
		calibratedGifts.forEach((g) => {
			run(
				`UPDATE reward_gifts
				 SET name = ?,
				     description = ?,
				     badge_text = ?,
				     points_cost = ?,
				     stock_remaining = ?,
				     wallet_credit_amount = ?,
				     image_url = CASE WHEN ? != '' THEN ? ELSE image_url END,
				     sort_order = ?,
				     updated_at = datetime('now')
				 WHERE slug = ?`,
				[
					g.name,
					g.description,
					g.badge_text,
					g.points_cost,
					g.stock_remaining,
					g.wallet_credit_amount,
					g.image_url,
					g.image_url,
					g.sort_order,
					g.slug,
				],
				{ skipSave: true },
			);
		});

		setSetting('marketing_v4_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV4 error:', err.message);
	}
}

function migrateMarketingUpgradeV5() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v5_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		// Rebalance points to an achievable, strictly market-proportional zero-loss scale
		const rebalancedPoints = [
			['iphone-pro-max', 10000],
			['jbl-speaker', 4200],
			['airpods-pro', 2400],
			['s88-jacket', 450],
			['s88-backpack', 400],
			['s88-powerbank', 320],
			['s88-tumbler', 220],
			['s88-umbrella', 160],
			['quick-wallet-135k', 150],
			['quick-wallet-65k', 80],
			['quick-wallet-25k', 45],
		];
		rebalancedPoints.forEach(([slug, pts]) => {
			run(
				"UPDATE reward_gifts SET points_cost = ?, updated_at = datetime('now') WHERE slug = ?",
				[pts, slug],
				{ skipSave: true },
			);
		});

		// Ensure Admin-editable banner URL exists and polish default quest title/subtitle (never overwriting custom Admin edits)
		const curBanner = get("SELECT value FROM settings WHERE key = 'reward_quest_banner_url'");
		if (!curBanner || !String(curBanner.value || '').trim()) {
			setSetting('reward_quest_banner_url', '/assets/s88/rewards/quest-hero-banner.jpg', {
				skipSave: true,
			});
		}
		const curTitle = get("SELECT value FROM settings WHERE key = 'reward_quest_title'");
		if (!curTitle || String(curTitle.value || '').trim() === 'Giới thiệu tích điểm - Đổi quà S88') {
			setSetting('reward_quest_title', 'Đặc Quyền Đối Tác S88', { skipSave: true });
		}
		const curSub = get("SELECT value FROM settings WHERE key = 'reward_quest_subtitle'");
		if (
			!curSub ||
			String(curSub.value || '').includes('đổi bộ quà tặng công nghệ độc quyền')
		) {
			setSetting(
				'reward_quest_subtitle',
				'Tích điểm tự động từ doanh số chi tiêu của F1 — Đổi công nghệ VIP, quà thương hiệu S88 hoặc cộng thẳng Ví S88 không trừ tiền hoa hồng.',
				{ skipSave: true },
			);
		}

		setSetting('marketing_v5_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV5 error:', err.message);
	}
}

function migrateMarketingUpgradeV6() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v6_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		// Polish default leaderboard title/subtitle & replace legacy "Cày Đơn Chăm Chỉ" copy cleanly
		const curLbTitle = get("SELECT value FROM settings WHERE key = 'leaderboard_title'");
		const oldTitles = [
			'Đua Top Chi Tiêu Tháng — Thưởng Nóng Về Ví S88',
			'Đua Top Tháng S88 - Săn Tiền Mặt & Quà Tặng Độc Quyền',
		];
		if (!curLbTitle || oldTitles.includes(String(curLbTitle.value || '').trim())) {
			setSetting('leaderboard_title', 'Đua Top Tháng S88 — Thưởng Tiền Mặt & Quà Tặng', {
				skipSave: true,
			});
		}
		const curLbSub = get("SELECT value FROM settings WHERE key = 'leaderboard_subtitle'");
		const subVal = String(curLbSub?.value || '').trim();
		if (!subVal || subVal.includes('Cày Đơn') || subVal.includes('loại trừ đơn hủy/hoàn')) {
			setSetting(
				'leaderboard_subtitle',
				'3 bảng xếp hạng riêng: Dịch vụ MXH, Kho Tài Nguyên và Số Lượng Đơn. Chỉ tính đơn hoàn thành thật, thưởng cộng ví S88 đầu tháng sau.',
				{ skipSave: true },
			);
		}
		const curCats = get("SELECT value FROM settings WHERE key = 'leaderboard_categories_json'");
		if (curCats && String(curCats.value || '').includes('Cày Đơn')) {
			try {
				const parsed = JSON.parse(curCats.value);
				if (parsed?.orders) {
					parsed.orders.label = 'Top Số Lượng Đơn';
					parsed.orders.short_label = 'Số Đơn';
					parsed.orders.description =
						'Xếp hạng theo số đơn hoàn thành hợp lệ trong tháng (mỗi đơn từ 5.000đ, đã trừ đơn hủy/hoàn)';
					if (Array.isArray(parsed.orders.tiers)) {
						const badgeMap = {
							'⚡ Vua Cày Đơn': '👑 Quán Quân Số Đơn',
							'🔥 Á Quân Cày Đơn': '🥈 Á Quân Số Đơn',
							'✨ Top 3 Chăm Chỉ': '🥉 Hạng Ba Số Đơn',
							'🎖️ Top 5 Chăm Chỉ': '🎖️ Top 5 Số Đơn',
						};
						parsed.orders.tiers = parsed.orders.tiers.map((t) => ({
							...t,
							badge: badgeMap[t.badge] || t.badge,
						}));
					}
					setSetting('leaderboard_categories_json', JSON.stringify(parsed), {
						skipSave: true,
					});
				}
			} catch (_err) {
				// ignore malformed json
			}
		}

		setSetting('marketing_v6_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV6 error:', err.message);
	}
}

function migrateMarketingUpgradeV7() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v7_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		// 1. Ensure rich Tài khoản Premium & AI catalog products exist (so Top Dịch Vụ AI has real products to buy!)
		const aiCatalogSeeds = [
			{
				category: 'Tài khoản AI & Trí tuệ nhân tạo',
				name: 'Tài khoản ChatGPT Plus (GPT-4o / o3 — Gói 1 Tháng)',
				description: 'Nâng cấp chính chủ hoặc cấp tài khoản riêng tư đầy đủ tính năng GPT-4o, o3, tạo ảnh & phân tích file.',
				country: 'GLOBAL',
				warranty: 'Bảo hành trọn thời gian 30 ngày',
				format_hint: 'EMAIL|PASS|NOTE',
				price: 165000,
				original_price: 520000,
				cost_price: 110000,
				badge: 'Hot AI',
				duration_days: 30,
				sort_order: 20,
			},
			{
				category: 'Tài khoản AI & Trí tuệ nhân tạo',
				name: 'Tài khoản Claude Pro Anthropic (Gói 1 Tháng Riêng tư)',
				description: 'Trợ lý lập trình & viết nội dung AI mạnh nhất hiện nay, giới hạn tin nhắn cao gấp 5 lần bản miễn phí.',
				country: 'GLOBAL',
				warranty: 'Bảo hành trọn thời gian 30 ngày',
				format_hint: 'EMAIL|PASS|NOTE',
				price: 195000,
				original_price: 520000,
				cost_price: 135000,
				badge: 'Bán chạy',
				duration_days: 30,
				sort_order: 21,
			},
			{
				category: 'Tài khoản AI & Trí tuệ nhân tạo',
				name: 'Google AI Pro (Gemini Advanced + 2TB Drive — 1 Tháng)',
				description: 'Nâng cấp trực tiếp trên Gmail cá nhân, mở khóa Gemini 2.5 Pro, Veo, NotebookLM Plus & 2TB Google One.',
				country: 'GLOBAL',
				warranty: 'Bảo hành 30 ngày',
				format_hint: 'EMAIL|NOTE',
				price: 95000,
				original_price: 489000,
				cost_price: 60000,
				badge: 'Ưu đãi',
				duration_days: 30,
				sort_order: 22,
			},
			{
				category: 'Giải trí & Thiết kế Premium',
				name: 'Netflix Premium 4K Ultra HD (Profile Riêng — 1 Tháng)',
				description: 'Xem phim 4K HDR không quảng cáo, hỗ trợ TV, điện thoại, máy tính, có mã PIN profile riêng.',
				country: 'GLOBAL',
				warranty: 'Bảo hành 1 đổi 1 suốt 30 ngày',
				format_hint: 'EMAIL|PASS|PROFILE|PIN',
				price: 69000,
				original_price: 260000,
				cost_price: 42000,
				badge: '4K HDR',
				duration_days: 30,
				sort_order: 23,
			},
			{
				category: 'Giải trí & Thiết kế Premium',
				name: 'YouTube Premium + YouTube Music (Chính chủ — 1 Tháng)',
				description: 'Xem video không quảng cáo, phát nhạc nền khi tắt màn hình, nâng cấp thẳng trên Gmail của bạn.',
				country: 'GLOBAL',
				warranty: 'Bảo hành trọn 30 ngày',
				format_hint: 'INVITE_LINK|NOTE',
				price: 39000,
				original_price: 79000,
				cost_price: 22000,
				badge: 'Giá tốt',
				duration_days: 30,
				sort_order: 24,
			},
		];

		aiCatalogSeeds.forEach((p, idx) => {
			const exists = get('SELECT id FROM resource_products WHERE name = ?', [p.name]);
			if (!exists) {
				const ins = run(
					`INSERT INTO resource_products
					 (category, name, description, country, warranty, format_hint, price, original_price, cost_price, badge, group_slug, duration_days, is_active, sort_order)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'premium', ?, 1, ?)`,
					[
						p.category,
						p.name,
						p.description,
						p.country,
						p.warranty,
						p.format_hint,
						p.price,
						p.original_price,
						p.cost_price,
						p.badge,
						p.duration_days,
						p.sort_order,
					],
					{ skipSave: true },
				);
				const pid = ins.lastInsertRowid;
				for (let s = 1; s <= 15; s += 1) {
					run(
						`INSERT INTO resource_stock_items (product_id, content, status) VALUES (?, ?, 'available')`,
						[
							pid,
							`s88ai_${idx + 1}_${String(s).padStart(2, '0')}@s88cloud.vn|S88Pass#${2027 + s}|Goi30Ngay`,
						],
						{ skipSave: true },
					);
				}
			}
		});

		// 2. Migrate leaderboard copy & categories cleanly to 3 verticals (Dịch vụ MXH / Kho Tài Nguyên / Dịch vụ AI & Premium)
		const curLbSub = get("SELECT value FROM settings WHERE key = 'leaderboard_subtitle'");
		const subVal = String(curLbSub?.value || '').trim();
		if (!subVal || subVal.includes('Số Lượng Đơn') || subVal.includes('Cày Đơn')) {
			setSetting(
				'leaderboard_subtitle',
				'3 bảng xếp hạng riêng: Dịch vụ MXH, Kho Tài Nguyên và Dịch vụ AI & Premium. Chỉ tính đơn hoàn thành thật, thưởng cộng ví S88 đầu tháng sau.',
				{ skipSave: true },
			);
		}
		const curCats = get("SELECT value FROM settings WHERE key = 'leaderboard_categories_json'");
		if (curCats && String(curCats.value || '').trim() !== '') {
			try {
				const parsed = JSON.parse(curCats.value);
				if (parsed && !parsed.ai) {
					setSetting('leaderboard_categories_json', '', { skipSave: true });
				}
			} catch (_err) {
				setSetting('leaderboard_categories_json', '', { skipSave: true });
			}
		}

		// 3. Seed realistic monthly resource & AI orders for existing @demo.s88.vn sample racers (only if demo racers still exist and have 0 resource orders)
		const demoRacers = all("SELECT id, username FROM users WHERE email LIKE '%@demo.s88.vn' ORDER BY id ASC LIMIT 6");
		const existingResOrders = get("SELECT COUNT(*) AS cnt FROM resource_orders WHERE order_code LIKE 'RES-TOP-%'");
		if (demoRacers.length > 0 && Number(existingResOrders?.cnt || 0) === 0) {
			const adsProd =
				get("SELECT id, name, category, price, cost_price FROM resource_products WHERE COALESCE(group_slug, 'marketing') != 'premium' AND is_active = 1 ORDER BY price DESC LIMIT 1");
			const aiProd =
				get("SELECT id, name, category, price, cost_price FROM resource_products WHERE group_slug = 'premium' AND is_active = 1 ORDER BY price DESC LIMIT 1");

			const adsQtys = [24, 15, 9, 5, 3, 2];
			const aiQtys = [20, 12, 7, 4, 3, 2];

			demoRacers.forEach((u, idx) => {
				if (adsProd) {
					const qty = adsQtys[idx] || 2;
					const total = qty * Number(adsProd.price || 150000);
					const cost = qty * Math.round(Number(adsProd.cost_price || Number(adsProd.price || 150000) * 0.65));
					run(
						`INSERT OR IGNORE INTO resource_orders
						 (order_code, user_id, product_id, product_name, category, quantity, unit_price, total_price, cost_price, total_cost, discount_percent, status, created_at)
						 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'completed', datetime('now', ?))`,
						[
							`RES-TOP-ADS-${idx + 1}`,
							u.id,
							adsProd.id,
							adsProd.name,
							adsProd.category,
							qty,
							adsProd.price,
							total,
							Math.round(cost / qty),
							cost,
							`-${(idx % 5) + 1} days`,
						],
						{ skipSave: true },
					);
				}
				if (aiProd) {
					const qty = aiQtys[idx] || 2;
					const total = qty * Number(aiProd.price || 165000);
					const cost = qty * Math.round(Number(aiProd.cost_price || Number(aiProd.price || 165000) * 0.65));
					run(
						`INSERT OR IGNORE INTO resource_orders
						 (order_code, user_id, product_id, product_name, category, quantity, unit_price, total_price, cost_price, total_cost, discount_percent, status, created_at)
						 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'completed', datetime('now', ?))`,
						[
							`RES-TOP-AI-${idx + 1}`,
							u.id,
							aiProd.id,
							aiProd.name,
							aiProd.category,
							qty,
							aiProd.price,
							total,
							Math.round(cost / qty),
							cost,
							`-${(idx % 4) + 1} days`,
						],
						{ skipSave: true },
					);
				}
			});
		}

		setSetting('marketing_v7_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV7 error:', err.message);
	}
}

function migrateMarketingUpgradeV8() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v8_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		// 1. Add 3 calibrated 24K 9999 Gold bullion rewards (market-proportional zero-loss points)
		const goldRewards = [
			{
				slug: 'gold-1-cay',
				name: '1 Cây Vàng 9999 (1 Lượng)',
				description:
					'Vàng miếng 24K 9999 chuẩn 1 lượng (10 chỉ) nguyên vỉ, có hóa đơn & kiểm định chính hãng.',
				badge_text: 'Vàng 9999',
				points_cost: 28000,
				stock_remaining: 3,
				image_url: '/assets/s88/rewards/gold-1-cay.jpg',
				sort_order: 1,
			},
			{
				slug: 'gold-1-chi',
				name: '1 Chỉ Vàng 9999 (Nhẫn 24K)',
				description:
					'Nhẫn tròn trơn 1 chỉ vàng 24K 9999 ép vỉ hộp nhung sang trọng, đủ hóa đơn kiểm định.',
				badge_text: 'Vàng 9999',
				points_cost: 3600,
				stock_remaining: 15,
				image_url: '/assets/s88/rewards/gold-1-chi.jpg',
				sort_order: 4,
			},
			{
				slug: 'gold-1-phan',
				name: '1 Phân Vàng 9999 (0.1 Chỉ)',
				description:
					'Miếng vàng mini 1 phân 24K 9999 ép vỉ sang trọng — mốc thưởng vàng dễ chạm nhất.',
				badge_text: 'Vàng 9999',
				points_cost: 550,
				stock_remaining: 30,
				image_url: '/assets/s88/rewards/gold-1-phan.jpg',
				sort_order: 6,
			},
		];

		goldRewards.forEach((g) => {
			run(
				`INSERT OR IGNORE INTO reward_gifts
				 (slug, name, description, badge_text, points_cost, stock_remaining, image_url, sort_order, is_active, gift_type, wallet_credit_amount)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'physical', 0)`,
				[
					g.slug,
					g.name,
					g.description,
					g.badge_text,
					g.points_cost,
					g.stock_remaining,
					g.image_url,
					g.sort_order,
				],
				{ skipSave: true },
			);
		});

		// Re-order display cleanly from highest value -> starter wallet cards
		const orderedSlugs = [
			['gold-1-cay', 1],
			['iphone-pro-max', 2],
			['jbl-speaker', 3],
			['gold-1-chi', 4],
			['airpods-pro', 5],
			['gold-1-phan', 6],
			['s88-jacket', 7],
			['s88-backpack', 8],
			['s88-powerbank', 9],
			['s88-tumbler', 10],
			['s88-umbrella', 11],
			['quick-wallet-135k', 12],
			['quick-wallet-65k', 13],
			['quick-wallet-25k', 14],
		];
		orderedSlugs.forEach(([slug, order]) => {
			run(
				"UPDATE reward_gifts SET sort_order = ?, updated_at = datetime('now') WHERE slug = ?",
				[order, slug],
				{ skipSave: true },
			);
		});

		// 2. Shorten verbose default leaderboard title & subtitle
		const curLbTitle = get("SELECT value FROM settings WHERE key = 'leaderboard_title'");
		if (
			!curLbTitle ||
			String(curLbTitle.value || '').trim() === 'Đua Top Tháng S88 — Thưởng Tiền Mặt & Quà Tặng'
		) {
			setSetting('leaderboard_title', 'Đua Top Tháng S88', { skipSave: true });
		}
		const curLbSub = get("SELECT value FROM settings WHERE key = 'leaderboard_subtitle'");
		if (
			!curLbSub ||
			String(curLbSub.value || '').includes('3 bảng xếp hạng riêng:') ||
			String(curLbSub.value || '').includes('Đua Top vinh danh theo từng mảng')
		) {
			setSetting(
				'leaderboard_subtitle',
				'Vinh danh theo 3 mảng dịch vụ • Reset 00:00 mùng 1 hàng tháng',
				{ skipSave: true },
			);
		}

		setSetting('marketing_v8_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV8 error:', err.message);
	}
}

function migrateMarketingUpgradeV9() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v9_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		// Upgrade the 3 Gold 9999 rewards to prestigious Vietnamese auspicious names
		const goldRenames = [
			[
				'gold-1-cay',
				'Hoàng Kim Đại Lộc — 1 Cây Vàng 9999',
				'Vàng miếng 1 lượng 24K 9999 nguyên vỉ, có hóa đơn & kiểm định chính hãng.',
			],
			[
				'gold-1-chi',
				'Phú Quý Kim Hoàn — 1 Chỉ Vàng 9999',
				'Nhẫn tròn trơn 1 chỉ vàng 24K 9999 hộp nhung cao cấp, đủ hóa đơn kiểm định.',
			],
			[
				'gold-1-phan',
				'Tiểu Kim Cát — 1 Phân Vàng 9999',
				'Miếng vàng mini 0.1 chỉ 24K 9999 ép vỉ tinh xảo — mở lộc đầu tay dễ chạm.',
			],
		];
		goldRenames.forEach(([slug, name, desc]) => {
			run(
				"UPDATE reward_gifts SET name = ?, description = ?, updated_at = datetime('now') WHERE slug = ?",
				[name, desc, slug],
				{ skipSave: true },
			);
		});

		setSetting('marketing_v9_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV9 error:', err.message);
	}
}

function migrateMarketingUpgradeV10() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v10_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		// Add 0.3 chỉ & 0.5 chỉ 9999 Gold rewards to bridge the gap between 550đ (0.1 chỉ) and 2.400đ (AirPods)
		const midGoldRewards = [
			{
				slug: 'gold-5-phan',
				name: 'Ngũ Phúc Kim Bảo — Nửa Chỉ Vàng 9999',
				description:
					'0.5 Chỉ Vàng 24K 9999 nguyên vỉ sang trọng, có hóa đơn & kiểm định chính hãng.',
				badge_text: 'Vàng 9999',
				points_cost: 1950,
				stock_remaining: 20,
				image_url: '/assets/s88/rewards/gold-5-phan.jpg',
				sort_order: 6,
			},
			{
				slug: 'gold-3-phan',
				name: 'Tam Tài Kim Lộc — 3 Phân Vàng 9999',
				description:
					'0.3 Chỉ Vàng 24K 9999 ép vỉ tinh xảo — bậc tăng tốc hấp dẫn cho đối tác mới.',
				badge_text: 'Vàng 9999',
				points_cost: 1250,
				stock_remaining: 25,
				image_url: '/assets/s88/rewards/gold-3-phan.jpg',
				sort_order: 7,
			},
		];

		midGoldRewards.forEach((g) => {
			run(
				`INSERT OR IGNORE INTO reward_gifts
				 (slug, name, description, badge_text, points_cost, stock_remaining, image_url, sort_order, is_active, gift_type, wallet_credit_amount)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'physical', 0)`,
				[
					g.slug,
					g.name,
					g.description,
					g.badge_text,
					g.points_cost,
					g.stock_remaining,
					g.image_url,
					g.sort_order,
				],
				{ skipSave: true },
			);
		});

		const orderedSlugs = [
			['gold-1-cay', 1],
			['iphone-pro-max', 2],
			['jbl-speaker', 3],
			['gold-1-chi', 4],
			['airpods-pro', 5],
			['gold-5-phan', 6],
			['gold-3-phan', 7],
			['gold-1-phan', 8],
			['s88-jacket', 9],
			['s88-backpack', 10],
			['s88-powerbank', 11],
			['s88-tumbler', 12],
			['s88-umbrella', 13],
			['quick-wallet-135k', 14],
			['quick-wallet-65k', 15],
			['quick-wallet-25k', 16],
		];
		orderedSlugs.forEach(([slug, order]) => {
			run(
				"UPDATE reward_gifts SET sort_order = ?, updated_at = datetime('now') WHERE slug = ?",
				[order, slug],
				{ skipSave: true },
			);
		});

		setSetting('marketing_v10_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV10 error:', err.message);
	}
}

function migrateMarketingUpgradeV11() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v11_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		const conciseRenames = [
			['s88-backpack', 'Ba Lô Laptop S88'],
			['s88-umbrella', 'Ô Dù Gấp Gọn Tự Động S88'],
			['quick-wallet-135k', 'Thẻ S88 - 200.000đ'],
			['quick-wallet-65k', 'Thẻ S88 - 100.000đ'],
			['quick-wallet-25k', 'Thẻ S88 - 50.000đ'],
			['s88-voucher-200k', 'Thẻ S88 - 200.000đ'],
			['s88-voucher-100k', 'Thẻ S88 - 100.000đ'],
			['s88-voucher-50k', 'Thẻ S88 - 50.000đ'],
			['gold-1-cay', 'Hoàng Kim Đại Lộc - 1 Cây 24K'],
			['gold-1-chi', 'Phú Quý Kim Hoàn - 1 Chỉ 24K'],
			['gold-5-phan', 'Ngũ Phúc Kim Bảo - Nửa Chỉ 24K'],
			['gold-3-phan', 'Tam Tài Kim Lộc - 3 Phân 24K'],
			['gold-1-phan', 'Tiểu Kim Cát - 1 Phân 24K'],
		];
		conciseRenames.forEach(([slug, name]) => {
			run(
				"UPDATE reward_gifts SET name = ?, updated_at = datetime('now') WHERE slug = ?",
				[name, slug],
				{ skipSave: true },
			);
		});

		// Clean any em-dashes in reward_gifts descriptions
		const gifts = all('SELECT id, name, description FROM reward_gifts');
		gifts.forEach((g) => {
			const cleanName = String(g.name || '').replace(/\s*—\s*/g, ' - ');
			const cleanDesc = String(g.description || '').replace(/\s*—\s*/g, ' - ');
			if (cleanName !== g.name || cleanDesc !== g.description) {
				run(
					"UPDATE reward_gifts SET name = ?, description = ?, updated_at = datetime('now') WHERE id = ?",
					[cleanName, cleanDesc, g.id],
					{ skipSave: true },
				);
			}
		});

		setSetting('marketing_v11_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateMarketingUpgradeV11 error:', err.message);
	}
}

function migrateSupportLiveChatAndGoldV12() {
	try {
		const tkCols = all('PRAGMA table_info(tickets)').map((c) => c.name);
		if (!tkCols.includes('mode')) {
			run("ALTER TABLE tickets ADD COLUMN mode TEXT DEFAULT 'staff'", [], { skipSave: true });
		}
		const msgCols = all('PRAGMA table_info(ticket_messages)').map((c) => c.name);
		if (!msgCols.includes('attachments')) {
			run("ALTER TABLE ticket_messages ADD COLUMN attachments TEXT DEFAULT '[]'", [], {
				skipSave: true,
			});
		}

		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v12_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		run(
			"UPDATE reward_gifts SET badge_text = 'GOLD 24K', updated_at = datetime('now') WHERE slug LIKE 'gold-%' OR badge_text LIKE '%9999%'",
			[],
			{ skipSave: true },
		);

		const gifts = all('SELECT id, name, description FROM reward_gifts');
		gifts.forEach((g) => {
			const cleanName = String(g.name || '')
				.replace(/24K\s*9999/gi, '24K')
				.replace(/\b9999\b/g, '24K')
				.replace(/\s*—\s*/g, ' - ');
			const cleanDesc = String(g.description || '')
				.replace(/24K\s*9999/gi, '24K')
				.replace(/\b9999\b/g, '24K')
				.replace(/\s*—\s*/g, ' - ');
			if (cleanName !== g.name || cleanDesc !== g.description) {
				run(
					"UPDATE reward_gifts SET name = ?, description = ?, updated_at = datetime('now') WHERE id = ?",
					[cleanName, cleanDesc, g.id],
					{ skipSave: true },
				);
			}
		});

		setSetting('marketing_v12_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateSupportLiveChatAndGoldV12 error:', err.message);
	}
}

function migrateGiftCardHyphenV13() {
	try {
		const alreadyMigrated = get("SELECT value FROM settings WHERE key = 'marketing_v13_migrated'");
		if (alreadyMigrated && alreadyMigrated.value === '1') return;

		const gifts = all('SELECT id, name, description FROM reward_gifts');
		gifts.forEach((g) => {
			const cleanName = String(g.name || '')
				.replace(/^Thẻ\s+S88\s+(\d)/i, 'Thẻ S88 - $1')
				.replace(/\s*—\s*/g, ' - ');
			const cleanDesc = String(g.description || '').replace(/\s*—\s*/g, ' - ');
			if (cleanName !== g.name || cleanDesc !== g.description) {
				run(
					"UPDATE reward_gifts SET name = ?, description = ?, updated_at = datetime('now') WHERE id = ?",
					[cleanName, cleanDesc, g.id],
					{ skipSave: true },
				);
			}
		});

		setSetting('marketing_v13_migrated', '1', { skipSave: true });
	} catch (err) {
		console.error('[S88 DB] migrateGiftCardHyphenV13 error:', err.message);
	}
}

function migrateExpandedDiverseCatalog() {
	try {
		const extraServices = [
			// Facebook (diverse tiers & formats)
			{
				provider_service_id: '112',
				platform: 'facebook',
				category: 'Facebook - Like bài viết',
				name: 'SV12 - Like bài viết Facebook Việt Nam Giá Rẻ [Tốc độ cao]',
				description: 'Tài khoản Việt Nam tự nhiên, tiết kiệm chi phí cho bài bán hàng & seeding số lượng lớn.',
				cost_rate: 8500,
				sell_rate: 12000,
				min_qty: 50,
				max_qty: 100000,
				refill: 0,
				cancel: 1,
				dripfeed: 1,
				average_time: '5 - 15 phút',
			},
			{
				provider_service_id: '113',
				platform: 'facebook',
				category: 'Facebook - Like bài viết',
				name: 'SV13 - Like bài viết Facebook VIP Việt [Bảo hành 30 ngày]',
				description: 'Nick Việt tương tác thật, độ ổn định cao, có nút bảo hành 30 ngày nếu tụt.',
				cost_rate: 22000,
				sell_rate: 29500,
				min_qty: 50,
				max_qty: 50000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '10 - 20 phút',
			},
			{
				provider_service_id: '114',
				platform: 'facebook',
				category: 'Facebook - Like bài viết',
				name: 'SV14 - Like Bình luận (Comment) Facebook Việt Nam [Nhanh]',
				description: 'Tăng lượt thích cho bình luận chỉ định giúp đẩy top bình luận trên bài viết hoặc fanpage.',
				cost_rate: 24000,
				sell_rate: 32000,
				min_qty: 20,
				max_qty: 20000,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '10 - 30 phút',
			},
			{
				provider_service_id: '115',
				platform: 'facebook',
				category: 'Facebook - Tăng Follow cá nhân',
				name: 'SV15 - Follow Facebook Việt Nam Siêu Tốc [Bảo hành 60 ngày]',
				description: 'Follow từ tài khoản Việt hoạt động thật, ít tụt, bảo hành tự động 60 ngày.',
				cost_rate: 44000,
				sell_rate: 58000,
				min_qty: 100,
				max_qty: 100000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '15 - 45 phút',
			},
			{
				provider_service_id: '116',
				platform: 'facebook',
				category: 'Facebook - Tăng Follow cá nhân',
				name: 'SV16 - Follow Facebook Việt Nam Giá Tiết Kiệm [Ổn định]',
				description: 'Lựa chọn tối ưu chi phí cho tài khoản cá nhân mới xây dựng độ uy tín ban đầu.',
				cost_rate: 24000,
				sell_rate: 33000,
				min_qty: 100,
				max_qty: 200000,
				refill: 0,
				cancel: 1,
				dripfeed: 1,
				average_time: '10 - 30 phút',
			},
			{
				provider_service_id: '117',
				platform: 'facebook',
				category: 'Facebook - Like & Follow Fanpage',
				name: 'SV17 - Like + Follow Fanpage Việt Cao Cấp [Bảo hành 90 ngày]',
				description: 'Phù hợp Fanpage thương hiệu & cửa hàng cần độ tin cậy lâu dài, bảo hành 90 ngày.',
				cost_rate: 52000,
				sell_rate: 69000,
				min_qty: 100,
				max_qty: 100000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '15 - 40 phút',
			},
			{
				provider_service_id: '118',
				platform: 'facebook',
				category: 'Facebook - Like & Follow Fanpage',
				name: 'SV18 - Đánh giá Fanpage 5 Sao kèm nội dung [Việt Nam]',
				description: 'Tăng đánh giá đề xuất tích cực cho Fanpage bán hàng với nội dung tự chọn.',
				cost_rate: 210000,
				sell_rate: 275000,
				min_qty: 5,
				max_qty: 500,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '30 - 90 phút',
			},
			{
				provider_service_id: '119',
				platform: 'facebook',
				category: 'Facebook - Thành viên Group',
				name: 'SV19 - Thành viên (Member) Group Facebook Việt [Bảo hành 30 ngày]',
				description: 'Tăng thành viên nhóm Facebook công khai từ tài khoản Việt, giúp cộng đồng phát triển nhanh.',
				cost_rate: 42000,
				sell_rate: 56000,
				min_qty: 100,
				max_qty: 100000,
				refill: 1,
				cancel: 1,
				dripfeed: 1,
				average_time: '20 - 60 phút',
			},
			{
				provider_service_id: '120',
				platform: 'facebook',
				category: 'Facebook - Thành viên Group',
				name: 'SV20 - Thành viên (Member) Group Facebook Quốc Tế [Giá sỉ]',
				description: 'Tốc độ nạp nhanh, chi phí thấp cho các cộng đồng quốc tế.',
				cost_rate: 16000,
				sell_rate: 23000,
				min_qty: 100,
				max_qty: 200000,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '15 - 45 phút',
			},
			{
				provider_service_id: '121',
				platform: 'facebook',
				category: 'Facebook - View Video & Reels',
				name: 'SV21 - View Story Facebook Việt Nam [Lên nhanh]',
				description: 'Tăng lượt xem tin Story Facebook tự nhiên, kích hoạt ngay sau vài phút.',
				cost_rate: 12000,
				sell_rate: 17500,
				min_qty: 100,
				max_qty: 50000,
				refill: 0,
				cancel: 0,
				dripfeed: 0,
				average_time: '5 - 15 phút',
			},
			{
				provider_service_id: '122',
				platform: 'facebook',
				category: 'Facebook - Mắt Livestream',
				name: 'SV22 - Mắt xem Livestream Facebook (60 phút) [Ổn định cao]',
				description: 'Duy trì lượng mắt xem ổn định suốt 60 phút livestream bán hàng.',
				cost_rate: 54000,
				sell_rate: 72000,
				min_qty: 50,
				max_qty: 10000,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '1 - 3 phút',
			},
			{
				provider_service_id: '123',
				platform: 'facebook',
				category: 'Facebook - Bình luận & Chia sẻ',
				name: 'SV23 - Chia sẻ bài viết Facebook Công khai [Siêu tốc - Giá rẻ]',
				description: 'Tăng lượt chia sẻ công khai giúp mở rộng độ phủ bài viết bán hàng.',
				cost_rate: 11000,
				sell_rate: 16000,
				min_qty: 50,
				max_qty: 50000,
				refill: 0,
				cancel: 1,
				dripfeed: 1,
				average_time: '10 - 25 phút',
			},

			// TikTok (rich variety)
			{
				provider_service_id: '212',
				platform: 'tiktok',
				category: 'TikTok - Tăng Tim (Like Video)',
				name: 'SV12 - Tim Video TikTok Quốc Tế Siêu Rẻ [Lên ngay]',
				description: 'Chi phí cực thấp, phù hợp đẩy số lượng tim lớn cho video ngắn.',
				cost_rate: 3200,
				sell_rate: 4900,
				min_qty: 50,
				max_qty: 500000,
				refill: 0,
				cancel: 1,
				dripfeed: 1,
				average_time: '3 - 10 phút',
			},
			{
				provider_service_id: '213',
				platform: 'tiktok',
				category: 'TikTok - Tăng Tim (Like Video)',
				name: 'SV13 - Tim Video TikTok Việt Nam Cao Cấp [Bảo hành 60 ngày]',
				description: 'Tài khoản Việt Nam thật, lên đều tự nhiên kèm bảo hành dài hạn 60 ngày.',
				cost_rate: 18500,
				sell_rate: 25500,
				min_qty: 50,
				max_qty: 100000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '5 - 15 phút',
			},
			{
				provider_service_id: '214',
				platform: 'tiktok',
				category: 'TikTok - Tăng Follow kênh',
				name: 'SV14 - Follow TikTok Việt Nam Thật [Mở Live - BH 30 ngày]',
				description: 'Follow từ người dùng Việt Nam giúp đủ điều kiện mở Live & gắn giỏ hàng TikTok Shop.',
				cost_rate: 62000,
				sell_rate: 82000,
				min_qty: 100,
				max_qty: 100000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '15 - 45 phút',
			},
			{
				provider_service_id: '215',
				platform: 'tiktok',
				category: 'TikTok - Tăng Follow kênh',
				name: 'SV15 - Follow TikTok VIP Ít Tụt [Bảo hành 90 ngày]',
				description: 'Server chất lượng cao độ bền tốt nhất cho kênh thương hiệu và KOL.',
				cost_rate: 76000,
				sell_rate: 99000,
				min_qty: 100,
				max_qty: 200000,
				refill: 1,
				cancel: 1,
				dripfeed: 1,
				average_time: '15 - 40 phút',
			},
			{
				provider_service_id: '216',
				platform: 'tiktok',
				category: 'TikTok - Tăng View Video',
				name: 'SV16 - View Video TikTok Việt Nam Tự Nhiên [Đề xuất FYP]',
				description: 'Lượt xem từ IP Việt Nam giúp hỗ trợ phân phối video đúng tệp khán giả nội địa.',
				cost_rate: 1900,
				sell_rate: 2900,
				min_qty: 500,
				max_qty: 5000000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '2 - 10 phút',
			},
			{
				provider_service_id: '217',
				platform: 'tiktok',
				category: 'TikTok - Bình luận Video',
				name: 'SV17 - Bình luận TikTok Tùy Chỉnh Nội Dung [Việt Nam]',
				description: 'Nhập danh sách bình luận tự soạn (mỗi dòng 1 bình luận) từ tài khoản Việt.',
				cost_rate: 220000,
				sell_rate: 295000,
				min_qty: 10,
				max_qty: 5000,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '15 - 45 phút',
			},
			{
				provider_service_id: '218',
				platform: 'tiktok',
				category: 'TikTok - Lưu & Chia sẻ Video',
				name: 'SV18 - Chia sẻ (Share) Video TikTok Siêu Tốc [Giá đáy]',
				description: 'Tăng nhanh chỉ số chia sẻ video để cải thiện tín hiệu thuật toán.',
				cost_rate: 900,
				sell_rate: 1600,
				min_qty: 100,
				max_qty: 500000,
				refill: 0,
				cancel: 0,
				dripfeed: 1,
				average_time: '5 - 15 phút',
			},
			{
				provider_service_id: '219',
				platform: 'tiktok',
				category: 'TikTok - Mắt Livestream',
				name: 'SV19 - Mắt xem Livestream TikTok (90 phút) [Bán hàng VIP]',
				description: 'Giữ mắt xem đều trong 90 phút phiên Live bán hàng, kèm tương tác thả tim.',
				cost_rate: 62000,
				sell_rate: 84000,
				min_qty: 50,
				max_qty: 10000,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '1 - 3 phút',
			},

			// Instagram
			{
				provider_service_id: '309',
				platform: 'instagram',
				category: 'Instagram - Tăng Follow',
				name: 'SV9 - Follow Instagram Việt Nam Thật [Bảo hành 30 ngày]',
				description: 'Tài khoản Instagram người dùng Việt, có avatar và bài đăng tự nhiên.',
				cost_rate: 48000,
				sell_rate: 64000,
				min_qty: 100,
				max_qty: 50000,
				refill: 1,
				cancel: 1,
				dripfeed: 1,
				average_time: '15 - 45 phút',
			},
			{
				provider_service_id: '310',
				platform: 'instagram',
				category: 'Instagram - Tăng Like bài viết',
				name: 'SV10 - Like bài viết / Reels Instagram Việt Nam [Ổn định]',
				description: 'Tăng tim từ tài khoản Việt Nam, phù hợp local brand & thời trang.',
				cost_rate: 24000,
				sell_rate: 32000,
				min_qty: 50,
				max_qty: 50000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '10 - 25 phút',
			},
			{
				provider_service_id: '311',
				platform: 'instagram',
				category: 'Instagram - Bình luận & Tương tác',
				name: 'SV11 - Bình luận Instagram Tùy Chỉnh [Việt Nam]',
				description: 'Seeding bình luận theo nội dung mong muốn cho bài viết và Reels Instagram.',
				cost_rate: 230000,
				sell_rate: 310000,
				min_qty: 10,
				max_qty: 2000,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '20 - 60 phút',
			},
			{
				provider_service_id: '312',
				platform: 'instagram',
				category: 'Instagram - View Reels & Story',
				name: 'SV12 - Chia sẻ (Share) + Reach Reels Instagram [Đẩy Explore]',
				description: 'Tăng lượt tiếp cận & chia sẻ giúp Reels dễ vào tab Khám phá.',
				cost_rate: 4500,
				sell_rate: 6900,
				min_qty: 100,
				max_qty: 500000,
				refill: 0,
				cancel: 0,
				dripfeed: 1,
				average_time: '5 - 15 phút',
			},

			// YouTube
			{
				provider_service_id: '408',
				platform: 'youtube',
				category: 'YouTube - Tăng Subscribe kênh',
				name: 'SV8 - Subscribe YouTube Giá Rẻ [Tốc độ ổn định - BH 30 ngày]',
				description: 'Lựa chọn tối ưu chi phí để đạt mốc 1.000 người đăng ký kênh.',
				cost_rate: 165000,
				sell_rate: 215000,
				min_qty: 50,
				max_qty: 20000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '1 - 3 giờ',
			},
			{
				provider_service_id: '409',
				platform: 'youtube',
				category: 'YouTube - Bình luận & Chia sẻ',
				name: 'SV9 - Bình luận Video YouTube Tùy Chỉnh [Việt Nam]',
				description: 'Bình luận nội dung tự soạn giúp tăng tương tác và độ tin cậy dưới video.',
				cost_rate: 240000,
				sell_rate: 320000,
				min_qty: 10,
				max_qty: 2000,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '30 - 90 phút',
			},
			{
				provider_service_id: '410',
				platform: 'youtube',
				category: 'YouTube - Mắt Livestream',
				name: 'SV10 - Mắt xem Livestream YouTube (30 phút) [Lên tức thì]',
				description: 'Tăng mắt xem trực tiếp cho sự kiện hoặc buổi phát sóng trên YouTube.',
				cost_rate: 42000,
				sell_rate: 56000,
				min_qty: 50,
				max_qty: 10000,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '2 - 5 phút',
			},

			// Telegram
			{
				provider_service_id: '507',
				platform: 'telegram',
				category: 'Telegram - Member Channel / Group',
				name: 'SV7 - Member Telegram Không Tụt Cao Cấp [Bảo hành 60 ngày]',
				description: 'Thành viên Channel/Group Telegram công khai độ bền cực cao, bảo hành 60 ngày.',
				cost_rate: 32000,
				sell_rate: 44000,
				min_qty: 100,
				max_qty: 200000,
				refill: 1,
				cancel: 1,
				dripfeed: 1,
				average_time: '10 - 30 phút',
			},
			{
				provider_service_id: '508',
				platform: 'telegram',
				category: 'Telegram - View & Cảm xúc bài viết',
				name: 'SV8 - Cảm xúc (Reaction 👍🔥❤️) Bài viết Telegram [Nhanh]',
				description: 'Tăng tương tác biểu cảm tích cực cho bài đăng trên Channel Telegram.',
				cost_rate: 3500,
				sell_rate: 5500,
				min_qty: 50,
				max_qty: 100000,
				refill: 0,
				cancel: 0,
				dripfeed: 1,
				average_time: '2 - 10 phút',
			},
			{
				provider_service_id: '509',
				platform: 'telegram',
				category: 'Telegram - View & Cảm xúc bài viết',
				name: 'SV9 - View 10 bài viết gần nhất Channel Telegram [Tự nhiên]',
				description: 'Phân bổ lượt xem đều cho 10 bài đăng mới nhất của kênh.',
				cost_rate: 6500,
				sell_rate: 9500,
				min_qty: 100,
				max_qty: 200000,
				refill: 0,
				cancel: 0,
				dripfeed: 0,
				average_time: '5 - 15 phút',
			},

			// Shopee
			{
				provider_service_id: '605',
				platform: 'shopee',
				category: 'Shopee - Follow & Tim sản phẩm',
				name: 'SV5 - Follow Gian hàng Shopee Việt Nam [Bảo hành 30 ngày]',
				description: 'Tăng lượt theo dõi gian hàng Shopee từ tài khoản Việt thật giúp tăng độ uy tín shop.',
				cost_rate: 38000,
				sell_rate: 52000,
				min_qty: 100,
				max_qty: 50000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '15 - 45 phút',
			},
			{
				provider_service_id: '606',
				platform: 'shopee',
				category: 'Shopee - Mắt Shopee Live',
				name: 'SV6 - Mắt xem Shopee Live (30 phút) [Việt Nam - Lên nhanh]',
				description: 'Tăng mắt xem trực tiếp cho phiên Shopee Live bán hàng, kích hoạt nhanh.',
				cost_rate: 36000,
				sell_rate: 49000,
				min_qty: 50,
				max_qty: 5000,
				refill: 0,
				cancel: 1,
				dripfeed: 0,
				average_time: '2 - 5 phút',
			},

			// Threads, X (Twitter), Spotify, Discord
			{
				provider_service_id: '705',
				platform: 'threads',
				category: 'Threads - Follow & Tương tác',
				name: 'SV5 - Follow Threads Việt Nam Thật [Bảo hành 30 ngày]',
				description: 'Tăng người theo dõi Threads từ tài khoản Việt Nam hoạt động ổn định.',
				cost_rate: 46000,
				sell_rate: 62000,
				min_qty: 50,
				max_qty: 50000,
				refill: 1,
				cancel: 1,
				dripfeed: 1,
				average_time: '15 - 45 phút',
			},
			{
				provider_service_id: '706',
				platform: 'threads',
				category: 'Threads - Follow & Tương tác',
				name: 'SV6 - Tim (Like) Bài viết Threads [Nhanh - Giá tốt]',
				description: 'Tăng tim bài viết trên Threads giúp bài nổi bật trên bảng tin.',
				cost_rate: 14000,
				sell_rate: 19500,
				min_qty: 50,
				max_qty: 50000,
				refill: 0,
				cancel: 0,
				dripfeed: 1,
				average_time: '5 - 15 phút',
			},
			{
				provider_service_id: '805',
				platform: 'twitter',
				category: 'X (Twitter) - Follow & Retweet',
				name: 'SV5 - Like + Retweet Bài viết X (Twitter) [Nhanh - Ổn định]',
				description: 'Tăng lượt thích và chia sẻ lại cho bài đăng trên X (Twitter).',
				cost_rate: 22000,
				sell_rate: 31000,
				min_qty: 50,
				max_qty: 50000,
				refill: 1,
				cancel: 1,
				dripfeed: 1,
				average_time: '10 - 30 phút',
			},
			{
				provider_service_id: '904',
				platform: 'spotify',
				category: 'Spotify - Play & Follow Nghệ sĩ',
				name: 'SV4 - Lượt Nghe (Plays) Bài hát Spotify [Ổn định - Không tụt]',
				description: 'Tăng lượt phát nhạc Spotify giúp cải thiện chỉ số bài hát & playlist.',
				cost_rate: 24000,
				sell_rate: 34000,
				min_qty: 500,
				max_qty: 500000,
				refill: 1,
				cancel: 0,
				dripfeed: 1,
				average_time: '1 - 6 giờ',
			},
			{
				provider_service_id: '953',
				platform: 'discord',
				category: 'Discord - Thành viên Server',
				name: 'SV3 - Thành viên Online Server Discord [Bảo hành 30 ngày]',
				description: 'Thành viên hiển thị trạng thái Online giúp Server Discord trông sôi động hơn.',
				cost_rate: 58000,
				sell_rate: 78000,
				min_qty: 50,
				max_qty: 20000,
				refill: 1,
				cancel: 1,
				dripfeed: 0,
				average_time: '15 - 45 phút',
			},
		];

		extraServices.forEach((svc) => {
			const exists = get('SELECT id FROM services WHERE provider_service_id = ?', [
				svc.provider_service_id,
			]);
			if (!exists) {
				const isCustomComments =
					/tùy chỉnh|tùy chọn|đánh giá/i.test(svc.name) &&
					/bình luận|comment|đánh giá/i.test(svc.name);
				run(
					`INSERT INTO services (provider_id, remote_service_id, provider_service_id, platform, category, name, description, type, provider_rate, sell_rate, min_qty, max_qty, refill, cancel, dripfeed, average_time, is_active)
					 VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
					[
						svc.provider_service_id,
						svc.provider_service_id,
						svc.platform,
						svc.category,
						svc.name,
						svc.description,
						isCustomComments ? 'Custom Comments' : 'Default',
						svc.cost_rate,
						svc.sell_rate,
						svc.min_qty,
						svc.max_qty,
						svc.refill ? 1 : 0,
						svc.cancel ? 1 : 0,
						svc.dripfeed ? 1 : 0,
						svc.average_time,
					],
					{ skipSave: true },
				);
			}
		});
	} catch (_err) {
		// non-fatal migration
	}
}

async function migrateShopeeTierCycleDefault() {
	try {
		const done = get("SELECT value FROM settings WHERE key = 'shopee_tier_cycle_default_v1'");
		if (!done || done.value !== '1') {
			const cur = get("SELECT value FROM settings WHERE key = 'tier_review_enabled'");
			if (!cur || String(cur.value || '') === '0') {
				setSetting('tier_review_enabled', '1', { skipSave: true });
			}
			const ratio = get(
				"SELECT value FROM settings WHERE key = 'tier_review_keep_ratio_percent'",
			);
			if (!ratio || !Number(ratio.value)) {
				setSetting('tier_review_keep_ratio_percent', '20', { skipSave: true });
			}
			setSetting('shopee_tier_cycle_default_v1', '1', { skipSave: true });
		}

		// Lower default 6-month retention threshold from 30% -> 20% (still max 1-tier downgrade)
		const done20 = get("SELECT value FROM settings WHERE key = 'shopee_tier_cycle_keep20_v1'");
		if (!done20 || done20.value !== '1') {
			const ratio = get(
				"SELECT value FROM settings WHERE key = 'tier_review_keep_ratio_percent'",
			);
			if (!ratio || !Number(ratio.value) || Number(ratio.value) === 30) {
				setSetting('tier_review_keep_ratio_percent', '20', { skipSave: true });
			}
			setSetting('shopee_tier_cycle_keep20_v1', '1', { skipSave: true });
		}

		// Upgrade legacy default Terms of Service to streamlined 8-clause 2027 Vietnam-compliant version
		// (only updates if still holding the old unedited default text; never overwrites custom Admin edits)
		const doneTermsV2 = get("SELECT value FROM settings WHERE key = 'terms_v2_legal_clean'");
		if (!doneTermsV2 || doneTermsV2.value !== '1') {
			const termsRow = get("SELECT value FROM settings WHERE key = 'terms_content'");
			const rawTerms = String(termsRow?.value || '');
			if (
				!rawTerms.trim() ||
				rawTerms.includes('## 01. Phạm vi dịch vụ & Vai trò hạ tầng trung gian')
			) {
				setSetting('terms_content', DEFAULT_CMS.terms_content, { skipSave: true });
			}
			setSetting('terms_v2_legal_clean', '1', { skipSave: true });
		}

		// Sync unedited legacy Landing Page CMS defaults to full 2027 ecosystem (AI & Premium, Reward Quest, 3-Race Leaderboard, 5% -> 15% Affiliate)
		const doneLandingSync = get("SELECT value FROM settings WHERE key = 'landing_cms_sync_v2'");
		if (!doneLandingSync || doneLandingSync.value !== '1') {
			const legacyChecks = [
				['site_tagline', ['Hệ sinh thái tăng tương tác Mạng Xã Hội & Kho Tài Nguyên Số tự động']],
				['hero_badge', ['S88 SOCIAL MEDIA • GIẢI PHÁP TĂNG TƯƠNG TÁC SỐ']],
				['hero_description', ['Giúp bài viết, video và livestream trên Facebook, TikTok, Instagram nổi bật chỉ sau 30 giây']],
				['hero_slide2_badge', ['BẢO HÀNH RÕ RÀNG • ĐỒNG HÀNH LÂU DÀI']],
				['hero_slide2_title', ['Chạy Đủ Số - Bảo Hành Thật\nAn Tâm Từng Đơn Hàng']],
				['hero_slide2_desc', ['Công khai tốc độ và thời hạn bảo hành ngay trước khi đặt']],
				['hero_slide3_badge', ['ĐẶC QUYỀN ĐỐI TÁC • WEB CON & AFFILIATE']],
				['hero_slide3_title', ['Bán Hàng Nhàn Hơn\nThu Nhập Tăng Đều Mỗi Tháng']],
				['hero_slide3_desc', ['Kho tài nguyên sẵn hàng giao sau 1 giây', 'hoa hồng giới thiệu tới 12%']],
				['promo_section_title', ['Các ưu đãi đặc biệt cho thành công của bạn']],
				['promo_section_desc', ['Tối ưu chi phí quảng bá mỗi ngày với bảng giá giảm tự động theo tổng nạp']],
				['footer_text', ['S88 Social Media - Nền tảng tăng tương tác Mạng Xã Hội và Kho Tài Nguyên Số tự động dành cho nhà sáng tạo']],
			];
			legacyChecks.forEach(([key, legacyPrefixes]) => {
				const row = get('SELECT value FROM settings WHERE key = ?', [key]);
				const val = String(row?.value || '').trim();
				if (!val || legacyPrefixes.some((p) => val.includes(p))) {
					setSetting(key, DEFAULT_CMS[key], { skipSave: true });
				}
			});
			const faqsRow = get("SELECT value FROM settings WHERE key = 'faqs_json'");
			const rawFaqs = String(faqsRow?.value || '');
			if (
				!rawFaqs.trim() ||
				rawFaqs.includes('3% → 12%') ||
				rawFaqs.includes('Phiên bản nâng cấp mới của S88 Social Media có những tiện ích nổi bật nào?')
			) {
				setSetting('faqs_json', JSON.stringify(DEFAULT_FAQS), { skipSave: true });
			}
			setSetting('landing_cms_sync_v2', '1', { skipSave: true });
		}

		// Method A Unified Storefront + Community Free MMO Tools Hub migration
		run(`
			CREATE TABLE IF NOT EXISTS shared_free_tools (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				title TEXT NOT NULL,
				category TEXT NOT NULL DEFAULT 'Tool & Extension',
				version TEXT NOT NULL DEFAULT 'v1.0',
				platform TEXT NOT NULL DEFAULT 'Web / Chrome',
				description TEXT NOT NULL DEFAULT '',
				download_url TEXT NOT NULL DEFAULT '',
				guide_note TEXT NOT NULL DEFAULT '',
				badge TEXT NOT NULL DEFAULT 'Miễn phí',
				icon TEXT NOT NULL DEFAULT 'Extension',
				downloads_count INTEGER NOT NULL DEFAULT 0,
				is_featured INTEGER NOT NULL DEFAULT 0,
				is_active INTEGER NOT NULL DEFAULT 1,
				sort_order INTEGER NOT NULL DEFAULT 0,
				created_at TEXT NOT NULL DEFAULT (datetime('now')),
				updated_at TEXT NOT NULL DEFAULT (datetime('now'))
			);
		`, [], { skipSave: true });

		const donePillarA = get("SELECT value FROM settings WHERE key = 'pillar_a_unified_v1'");
		if (!donePillarA || donePillarA.value !== '1') {
			// 1. Align catalog_groups names cleanly
			run(
				"UPDATE catalog_groups SET name = 'Phần mềm & AI Bản quyền', description = 'Tài khoản AI, Thiết kế, Giải trí & Key bản quyền có thời hạn bảo hành trọn gói' WHERE scope = 'resource' AND slug = 'premium'",
				[],
				{ skipSave: true },
			);
			run(
				"UPDATE catalog_groups SET name = 'Kho Tài Nguyên MMO', description = 'Via Facebook, Clone, BM Ads, Proxy IPv4/IPv6 & Mail giao file .TXT sau 1 giây' WHERE scope = 'resource' AND slug = 'marketing'",
				[],
				{ skipSave: true },
			);

			// 2. Expand Phần mềm & AI Bản quyền catalog with realistic high-demand subscriptions & license keys
			const extraSoftwareSeeds = [
				{
					category: 'Tài khoản AI & Trí tuệ nhân tạo',
					name: 'Cursor Pro IDE AI (Gói 1 Tháng - Riêng tư)',
					description: 'Trình soạn thảo code tích hợp AI Claude / GPT thế hệ mới cho lập trình viên, 500 Fast Requests/tháng.',
					country: 'GLOBAL',
					warranty: 'Bảo hành trọn 30 ngày',
					format_hint: 'EMAIL|PASS|NOTE',
					price: 265000,
					original_price: 520000,
					cost_price: 185000,
					badge: 'Dev Hot',
					duration_days: 30,
					sort_order: 25,
				},
				{
					category: 'Giải trí & Thiết kế Premium',
					name: 'Adobe Creative Cloud Full Apps (100GB - 1 Tháng)',
					description: 'Mở khóa Photoshop, Premiere Pro, After Effects, Illustrator, Firefly AI chính chủ trên tài khoản của bạn.',
					country: 'GLOBAL',
					warranty: 'Bảo hành trọn 30 ngày',
					format_hint: 'EMAIL|PASS|NOTE',
					price: 149000,
					original_price: 1490000,
					cost_price: 95000,
					badge: 'Tiết kiệm',
					duration_days: 30,
					sort_order: 26,
				},
				{
					category: 'Giải trí & Thiết kế Premium',
					name: 'Spotify Premium Individual (Chính chủ - 3 Tháng)',
					description: 'Nghe nhạc chất lượng cao không quảng cáo, tải nhạc offline, nâng cấp trực tiếp trên tài khoản cá nhân.',
					country: 'GLOBAL',
					warranty: 'Bảo hành trọn 90 ngày',
					format_hint: 'EMAIL|INVITE_NOTE',
					price: 99000,
					original_price: 177000,
					cost_price: 58000,
					badge: '3 Tháng',
					duration_days: 90,
					sort_order: 27,
				},
				{
					category: 'Key Bản quyền & Văn phòng',
					name: 'Key Windows 11 Pro + Office 365 Chính Hãng (1 Năm)',
					description: 'Kích hoạt bản quyền online chính hãng Microsoft, kèm 1TB OneDrive dùng cho 5 thiết bị Windows/Mac.',
					country: 'GLOBAL',
					warranty: 'Bảo hành 1 đổi 1 suốt 12 tháng',
					format_hint: 'LICENSE_KEY|GUIDE',
					price: 185000,
					original_price: 1290000,
					cost_price: 110000,
					badge: '1 Năm',
					duration_days: 365,
					sort_order: 28,
				},
			];
			extraSoftwareSeeds.forEach((p, idx) => {
				const exists = get('SELECT id FROM resource_products WHERE name = ?', [p.name]);
				if (!exists) {
					const ins = run(
						`INSERT INTO resource_products
						 (category, name, description, country, warranty, format_hint, price, original_price, cost_price, badge, group_slug, duration_days, is_active, sort_order)
						 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'premium', ?, 1, ?)`,
						[
							p.category,
							p.name,
							p.description,
							p.country,
							p.warranty,
							p.format_hint,
							p.price,
							p.original_price,
							p.cost_price,
							p.badge,
							p.duration_days,
							p.sort_order,
						],
						{ skipSave: true },
					);
					const pid = ins.lastInsertRowid;
					for (let s = 1; s <= 12; s += 1) {
						run(
							"INSERT INTO resource_stock_items (product_id, content, status) VALUES (?, ?, 'available')",
							[
								pid,
								`s88sw_${idx + 1}_${String(s).padStart(2, '0')}@s88cloud.vn|S88Pro#${2027 + s}|Goi${p.duration_days}Ngay`,
							],
							{ skipSave: true },
						);
					}
				}
			});

			// 3. Ensure Canva / CapCut product also has duration_days = 30 & group_slug = 'premium'
			run(
				"UPDATE resource_products SET group_slug = 'premium', duration_days = CASE WHEN COALESCE(duration_days, 0) = 0 THEN 30 ELSE duration_days END WHERE LOWER(name) LIKE '%canva%' OR LOWER(name) LIKE '%capcut%' OR LOWER(name) LIKE '%chatgpt%' OR LOWER(name) LIKE '%netflix%' OR LOWER(name) LIKE '%claude%' OR LOWER(name) LIKE '%gemini%' OR LOWER(name) LIKE '%youtube premium%' OR LOWER(name) LIKE '%spotify%'",
				[],
				{ skipSave: true },
			);

			// 4. Sync leaderboard subtitle & category labels for Method A
			const curLbSub = get("SELECT value FROM settings WHERE key = 'leaderboard_subtitle'");
			const lbSubVal = String(curLbSub?.value || '');
			if (!lbSubVal || lbSubVal.includes('Dịch vụ AI & Premium')) {
				setSetting(
					'leaderboard_subtitle',
					'3 bảng xếp hạng tách biệt: Dịch vụ MXH, Kho Tài Nguyên MMO và Phần mềm & AI Bản quyền. Chỉ tính đơn hoàn thành thật, cộng thưởng ví S88 đầu tháng sau.',
					{ skipSave: true },
				);
			}

			// 5. Seed starter Community Free MMO Tools (fully editable/deletable by Admin)
			const existingToolsCnt = get('SELECT COUNT(*) AS cnt FROM shared_free_tools')?.cnt || 0;
			if (existingToolsCnt === 0) {
				const starterTools = [
					{
						title: 'Extension Lấy Cookie & 2FA Nhanh',
						category: 'Tool & Extension',
						version: 'v2.4',
						platform: 'Chrome / Edge',
						description: 'Tiện ích mở rộng trình duyệt hỗ trợ xuất Cookie chuẩn JSON/Header và nhập tài khoản 1 chạm cho dân quản trị đa kênh.',
						download_url: 'https://chromewebstore.google.com',
						guide_note: 'Cài đặt từ Chrome Web Store hoặc giải nén tải tiện ích ở chế độ Developer Mode.',
						badge: 'Nổi bật',
						icon: 'Extension',
						downloads_count: 418,
						is_featured: 1,
						sort_order: 1,
					},
					{
						title: 'Bảng Tính Lợi Nhuận Ads & Giá Đại Lý 2027',
						category: 'Template & Sheet',
						version: 'v2027',
						platform: 'Google Sheet / Excel',
						description: 'Mẫu bảng tính tự động quy đổi biên lợi nhuận khi bán lẻ dịch vụ MXH, chiết khấu 4 hạng VIP và doanh số F1.',
						download_url: 'https://sheets.google.com',
						guide_note: 'Mở link → Chọn Tệp (File) → Tạo bản sao (Make a copy) về Google Drive cá nhân để sử dụng.',
						badge: 'Phổ biến',
						icon: 'TableChart',
						downloads_count: 356,
						is_featured: 1,
						sort_order: 2,
					},
					{
						title: 'Bộ 120+ Kịch Bản Seeding & Comment Bán Hàng',
						category: 'Tài liệu & Kịch bản',
						version: 'v3.1',
						platform: 'TikTok / Facebook',
						description: 'Tổng hợp mẫu bình luận tự nhiên theo 15 ngành hàng (Mỹ phẩm, Thời trang, F&B, Công nghệ, BĐS) tăng tỷ lệ chốt đơn.',
						download_url: 'https://docs.google.com',
						guide_note: 'Phù hợp dùng kèm dịch vụ Comment & Tăng tương tác Drip-Feed trên S88 Social Media.',
						badge: 'Mới',
						icon: 'Description',
						downloads_count: 294,
						is_featured: 1,
						sort_order: 3,
					},
					{
						title: 'Bộ Khung Ảnh Bìa & Avatar Chuẩn Tỉ Lệ MXH',
						category: 'Template & Sheet',
						version: 'v2.0',
						platform: 'Canva / PSD',
						description: 'Kích thước chuẩn hiển thị Mobile & Desktop cho Fanpage Facebook, TikTok Shop, YouTube Channel và Zalo OA.',
						download_url: 'https://www.canva.com',
						guide_note: 'Dùng tốt nhất với tài khoản Canva Pro trong mục Phần mềm & AI Bản quyền của S88.',
						badge: 'Miễn phí',
						icon: 'Brush',
						downloads_count: 219,
						is_featured: 0,
						sort_order: 4,
					},
					{
						title: 'Checklist Kháng Bóp Tương Tác & Chạy Drip-Feed',
						category: 'Tài liệu & Kịch bản',
						version: 'v2027',
						platform: 'Tài liệu S88',
						description: 'Hướng dẫn chọn tỉ lệ Like/View/Share tự nhiên, cách chia khung giờ chạy nhỏ giọt giúp video dễ vào đề xuất.',
						download_url: 'https://t.me/s88support',
						guide_note: 'Cập nhật thường xuyên theo thuật toán mới của TikTok, Reels và Facebook 2027.',
						badge: 'Khuyên đọc',
						icon: 'MenuBook',
						downloads_count: 512,
						is_featured: 0,
						sort_order: 5,
					},
					{
						title: 'Script Lọc Proxy Live & Check Tốc Độ (Python)',
						category: 'Script / Utility',
						version: 'v1.5',
						platform: 'Windows / Python',
						description: 'Đoạn mã nhẹ giúp kiểm tra danh sách Proxy HTTP/SOCKS5 còn sống, đo ping nhanh và xuất file .TXT sạch.',
						download_url: 'https://github.com',
						guide_note: 'Yêu cầu Python 3.9+, chạy lệnh python check_proxy.py proxies.txt trên máy cá nhân.',
						badge: 'Miễn phí',
						icon: 'Code',
						downloads_count: 178,
						is_featured: 0,
						sort_order: 6,
					},
				];
				starterTools.forEach((t) => {
					run(
						`INSERT INTO shared_free_tools
						 (title, category, version, platform, description, download_url, guide_note, badge, icon, downloads_count, is_featured, is_active, sort_order)
						 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
						[
							t.title,
							t.category,
							t.version,
							t.platform,
							t.description,
							t.download_url,
							t.guide_note,
							t.badge,
							t.icon,
							t.downloads_count,
							t.is_featured,
							t.sort_order,
						],
						{ skipSave: true },
					);
				});
			}

			setSetting('pillar_a_unified_v1', '1', { skipSave: true });
		}

		// Clean any remaining "Đua Top 3 bảng" / "3 bảng xếp hạng" strings stored in SQLite settings
		const doneCleanDuaTop = get("SELECT value FROM settings WHERE key = 'clean_duatop_copy_v1'");
		if (!doneCleanDuaTop || doneCleanDuaTop.value !== '1') {
			const keysToClean = [
				'promo_section_title',
				'promo_section_desc',
				'leaderboard_subtitle',
				'faqs_json',
			];
			keysToClean.forEach((key) => {
				const row = get('SELECT value FROM settings WHERE key = ?', [key]);
				const val = String(row?.value || '');
				if (/3 bảng|3 Bảng/i.test(val)) {
					const cleaned = val
						.replace(/Đua Top 3 bảng riêng biệt/gi, 'Đua Top thưởng tháng hấp dẫn')
						.replace(/Đua Top 3 bảng thưởng tháng/gi, 'Đua Top thưởng tháng hấp dẫn')
						.replace(/Đua Top tháng 3 bảng riêng/gi, 'Đua Top vinh danh từng mảng')
						.replace(/Đua Top 3 bảng/gi, 'Đua Top Tháng')
						.replace(/3 bảng xếp hạng tách biệt:/gi, 'Đua Top vinh danh theo từng mảng:')
						.replace(/3 bảng xếp hạng riêng:/gi, 'Đua Top vinh danh theo từng mảng:');
					setSetting(key, cleaned, { skipSave: true });
				}
			});
			setSetting('clean_duatop_copy_v1', '1', { skipSave: true });
		}

		// Upgrade starter Shared Free Tools into full readable Blog Guides + ready-to-copy templates/scripts
		const doneBlogUpgrade = get("SELECT value FROM settings WHERE key = 'shared_tools_blog_v2'");
		if (!doneBlogUpgrade || doneBlogUpgrade.value !== '1') {
			const blogUpgrades = [
				{
					matchTitle: 'Extension Lấy Cookie & 2FA Nhanh',
					title: 'Hướng dẫn Đăng nhập VIA / Clone bằng Cookie & 2FA an toàn',
					category: 'Tài liệu & Kịch bản',
					platform: 'Chrome / GPM / AdsPower',
					download_url: '',
					badge: 'Hướng dẫn chuẩn',
					guide_note: `### 1. Vì sao nên đăng nhập bằng Cookie + 2FA thay vì mật khẩu thuần?
- Đăng nhập trực tiếp bằng UID|PASS trên IP lạ rất dễ bị Checkpoint 956 hoặc khóa phiên xác minh ảnh.
- Sử dụng **Cookie chuẩn JSON** kết hợp **Proxy dân cư sạch** giúp giữ phiên đăng nhập tự nhiên như thiết bị gốc.

### 2. Quy trình 4 bước đăng nhập an toàn sau khi mua tại Kho Tài Nguyên S88
1. **Tách định dạng file .TXT:** Mở tab **Công cụ Web → Tách cột Tài nguyên** để tách riêng \`UID\`, \`2FA\` và \`Cookie\`.
2. **Chuyển Cookie sang JSON:** Dán chuỗi \`c_user=...; xs=...\` vào công cụ **Chuyển đổi Cookie** ngay trên S88 để lấy mảng JSON chuẩn cho Cookie-Editor hoặc GPM/AdsPower.
3. **Gán Proxy trước khi mở profile:** Dùng công cụ **Chuẩn hóa Proxy** chuyển về chuẩn \`IP:PORT:USER:PASS\`, gắn vào trình duyệt antidetect rồi mới nạp Cookie.
4. **Lấy mã 2FA (nếu yêu cầu):** Dán mã Secret vào mục **Lấy mã 2FA (TOTP)** để lấy mã 6 số trực tiếp mà không lo lộ key.

> Mẹo nhỏ: Sau khi đăng nhập ổn định khoảng 24–48 giờ trên cùng 1 IP sạch mới nên đổi mật khẩu hoặc thêm email khôi phục để tránh bị checkpoint bất thường.`,
				},
				{
					matchTitle: 'Bảng Tính Lợi Nhuận Ads & Giá Đại Lý 2027',
					title: 'Công thức Tính Giá Bán Lẻ Dịch vụ MXH & Biên Lợi Nhuận Đại Lý',
					category: 'Template & Sheet',
					platform: 'Áp dụng cho CTV / Đại lý / NPP',
					download_url: '',
					badge: 'Phổ biến',
					guide_note: `### 1. Bảng tham chiếu chiết khấu tự động 4 cấp bậc tại S88
- **Thành viên (0%):** Giá gốc tiêu chuẩn trên hệ thống.
- **Cộng tác viên (-3%):** Đạt tổng nạp tích lũy từ \`1.000.000 đ\`.
- **Đại lý (-6%):** Đạt tổng nạp tích lũy từ \`5.000.000 đ\`.
- **Nhà phân phối (-10%):** Đạt tổng nạp tích lũy từ \`20.000.000 đ\`.

### 2. Công thức tính giá bán lẻ gợi ý (biên lãi 25% – 45%)
\`\`\`text
Giá nhập thực tế = Giá gốc S88 × (1 - % Chiết khấu VIP)
Giá bán đề xuất  = Giá nhập thực tế × 1.35   (lãi ròng ~35%)
Lãi / 1.000 đơn  = (Giá bán - Giá nhập) × Số lượng (nghìn)
\`\`\`

### 3. Mẹo tối ưu doanh thu cho CTV & Chủ Web Con
1. **Gom gói Combo theo tháng:** Thay vì bán lẻ từng đơn 100 like, hãy đóng gói *"Gói chăm sóc Fanpage / TikTok 30 ngày"* gồm Like + View + Comment tự nhiên để tăng giá trị mỗi khách lên gấp 5–8 lần.
2. **Kết hợp hoa hồng giới thiệu F1:** Mời các bạn làm dịch vụ khác đăng ký qua link đối tác để nhận thêm hoa hồng nạp tự động song song với lãi bán lẻ.

> Lưu ý: Luôn ưu tiên các server có nhãn **Bảo hành (Refill)** khi báo giá cho khách doanh nghiệp để đảm bảo uy tín lâu dài.`,
				},
				{
					matchTitle: 'Bộ 120+ Kịch Bản Seeding & Comment Bán Hàng',
					title: 'Bộ Kịch Bản Seeding & Comment Tự Nhiên Tăng Tỷ Lệ Chốt Đơn',
					category: 'Tài liệu & Kịch bản',
					platform: 'TikTok / Facebook / Reels',
					download_url: '',
					badge: 'Thực chiến',
					guide_note: `### 1. Nguyên tắc vàng khi chạy Comment Seeding
- **Không khen quá lố cùng 1 kiểu câu:** Trộn đều 3 nhóm: *Hỏi giá/chi tiết (40%)* — *Feedback đã mua thật (35%)* — *Tag bạn bè / hỏi địa chỉ (25%)*.
- **Độ dài đa dạng:** Xen kẽ câu ngắn 4–7 chữ và câu chi tiết 15–25 chữ, hạn chế lặp emoji giống nhau liên tiếp.

### 2. Mẫu Comment sẵn dùng — Ngành Thời Trang / Mỹ Phẩm
\`\`\`text
Shop check tin nhắn mình hỏi size M mẫu này với ạ
Mình mới nhận hàng hôm qua, chất vải mát hơn tưởng tượng nhiều luôn
Mẫu này còn màu be không shop ơi?
Chốt đơn lần 2 rồi vẫn ưng cái đóng gói cẩn thận của shop
Inbox giá sỉ giúp mình nha
@Linh đẹp quá nè đặt chung đỡ phí ship đi bà
\`\`\`

### 3. Mẫu Comment sẵn dùng — Ngành F&B / Dịch Vụ / Công Nghệ
\`\`\`text
Cuối tuần ghé thử liền mới được, nhìn hấp dẫn quá
Bên mình làm việc tới mấy giờ vậy shop?
Đã dùng thử tuần trước, nhân viên tư vấn cực kỳ nhiệt tình
Cho mình xin bảng giá gói cơ bản với ạ
Quán này gần nhà mình, ăn mấy lần rồi vị vẫn giữ chuẩn
\`\`\`

> Mẹo chạy mượt: Dùng công cụ **Lọc trùng & Trộn ngẫu nhiên** trong tab Công cụ Web để xáo trộn thứ tự mẫu comment trước khi dán vào đơn hàng.`,
				},
				{
					matchTitle: 'Bộ Khung Ảnh Bìa & Avatar Chuẩn Tỉ Lệ MXH',
					title: 'Cẩm Nang Kích Thước Ảnh Bìa, Avatar & Video Chuẩn MXH 2027',
					category: 'Template & Sheet',
					platform: 'Facebook / TikTok / YouTube / Zalo',
					download_url: '',
					badge: 'Miễn phí',
					guide_note: `### 1. Bảng kích thước chuẩn hiển thị sắc nét (không bị cắt viền Mobile/PC)
\`\`\`text
Facebook Avatar      : 1080 × 1080 px (vùng an toàn hình tròn giữa 85%)
Facebook Ảnh bìa     : 1640 × 624 px  (giữ chữ & logo trong khung giữa 1280 × 520 px)
Facebook Bài viết    : 1200 × 1200 px (vuông) hoặc 1080 × 1350 px (dọc 4:5 đẹp trên mobile)
TikTok / Reels Video : 1080 × 1920 px (tỉ lệ 9:16 — chừa trống 220px đáy cho mô tả)
YouTube Thumbnail    : 1280 × 720 px  (tỉ lệ 16:9, dung lượng < 2MB)
Zalo OA Ảnh bìa      : 1280 × 720 px  (tập trung nội dung trong vùng an toàn giữa)
\`\`\`

### 2. Lưu ý xuất file để giữ độ nét căng trên mạng xã hội
- Xuất định dạng **PNG** cho ảnh có nhiều chữ/logo vector và **JPG chất lượng 90%** cho ảnh chụp sản phẩm để tránh bị Facebook nén mờ.
- Luôn kiểm tra vùng che khuất bởi **nút Like/Comment bên phải** trên TikTok & Reels trước khi đặt chữ CTA.`,
				},
				{
					matchTitle: 'Checklist Kháng Bóp Tương Tác & Chạy Drip-Feed',
					title: 'Checklist Kháng Bóp Tương Tác & Tỉ Lệ Chạy Drip-Feed Chuẩn Đề Xuất',
					category: 'Tài liệu & Kịch bản',
					platform: 'TikTok / Reels / Facebook',
					download_url: '',
					badge: 'Khuyên đọc',
					guide_note: `### 1. Tỉ lệ tương tác tự nhiên giúp video dễ lọt đề xuất
- **View : Like:** Giữ tỉ lệ hợp lý khoảng **10 : 1 đến 15 : 1** (VD: 5.000 View kèm 300–500 Like).
- **Like : Comment / Share / Save:** Khoảng **100 Like kèm 3–8 Comment & 5–12 Save** để thuật toán đánh giá nội dung giữ chân người xem.

### 2. Quy tắc chia nhịp tăng tốc 3 giai đoạn (Drip-Feed)
1. **30 phút đầu sau đăng:** Chạy mồi nhẹ 300–500 View + 30–50 Like + 3–5 Comment tự nhiên.
2. **Giờ thứ 2 – 4:** Nếu video bắt đầu có lượt xem tự nhiên tăng, tiếp tục bơm đợt 2 gấp 2–3 lần để đẩy đà viral.
3. **Sau 24 giờ:** Duy trì nhịp nhẹ nếu muốn giữ bài đăng nổi bật lâu trên trang cá nhân/Fanpage.

### 3. Những lỗi khiến bài dễ tụt reach cần tránh
- Không chạy cùng lúc 2 đơn giống nhau trên cùng 1 link khi đơn đầu chưa hoàn tất.
- Luôn mở chế độ **Công khai (Public)** và không đổi \`@username\` trong thời gian hệ thống đang chạy đơn.`,
				},
				{
					matchTitle: 'Script Lọc Proxy Live & Check Tốc Độ (Python)',
					title: 'Script Python Kiểm Tra Proxy Live & Đo Ping Đa Luồng (Copy Chạy Ngay)',
					category: 'Script / Utility',
					platform: 'Windows / macOS / Python 3.9+',
					download_url: '',
					badge: 'Code mẫu',
					guide_note: `### 1. Chuẩn bị nhanh
1. Cài Python 3.9+ và thư viện requests: \`pip install requests pysocks\`
2. Dùng công cụ **Chuẩn hóa Proxy** trong tab Công cụ Web để xuất danh sách dạng \`http://user:pass@ip:port\` lưu thành file \`proxies.txt\`.
3. Tạo file \`check_proxy.py\` cùng thư mục rồi dán đoạn mã bên dưới và chạy lệnh \`python check_proxy.py\`.

### 2. Mã nguồn Python đa luồng (20 luồng, xuất live_proxies.txt)
\`\`\`python
import time
from concurrent.futures import ThreadPoolExecutor
import requests

TEST_URL = "https://api.ipify.org?format=json"
TIMEOUT = 6

def check_one(proxy: str):
    p = proxy.strip()
    if not p:
        return None
    url = p if "://" in p else f"http://{p}"
    t0 = time.perf_counter()
    try:
        r = requests.get(TEST_URL, proxies={"http": url, "https": url}, timeout=TIMEOUT)
        if r.status_code == 200:
            ms = int((time.perf_counter() - t0) * 1000)
            print(f"[LIVE {ms}ms] {p}")
            return p
    except Exception:
        pass
    print(f"[DEAD] {p}")
    return None

if __name__ == "__main__":
    with open("proxies.txt", "r", encoding="utf-8") as f:
        lines = [line.strip() for line in f if line.strip()]
    with ThreadPoolExecutor(max_workers=20) as ex:
        live = [res for res in ex.map(check_one, lines) if res]
    with open("live_proxies.txt", "w", encoding="utf-8") as out:
        out.write("\\n".join(live))
    print(f"Hoan tat: {len(live)}/{len(lines)} proxy LIVE -> live_proxies.txt")
\`\`\`

> Mẹo: Nếu bạn kiểm tra Proxy SOCKS5, chỉ cần chuyển định dạng sang \`socks5://user:pass@ip:port\` bằng công cụ **Chuẩn hóa Proxy** trước khi chạy script.`,
				},
			];

			blogUpgrades.forEach((u) => {
				const existing = get('SELECT id, guide_note FROM shared_free_tools WHERE title = ?', [
					u.matchTitle,
				]);
				if (existing && String(existing.guide_note || '').length < 220) {
					run(
						`UPDATE shared_free_tools
						 SET title = ?, category = ?, platform = ?, download_url = ?, badge = ?, guide_note = ?, updated_at = datetime('now')
						 WHERE id = ?`,
						[
							u.title,
							u.category,
							u.platform,
							u.download_url,
							u.badge,
							u.guide_note,
							existing.id,
						],
						{ skipSave: true },
					);
				}
			});
			setSetting('shared_tools_blog_v2', '1', { skipSave: true });
		}
	} catch (err) {
		console.error('[S88 DB] migrateShopeeTierCycleDefault error:', err.message);
	}
}

function initDb() {
	if (db) return db;
	if (initPromise) return initPromise;

	initPromise = (async () => {
		ensureDataDir();
		if (BetterSqlite3) {
			db = new BetterSqlite3(DB_PATH);
			dbEngine = 'better-sqlite3';
			// Enterprise WAL tuning: non-blocking reads, fast 4KB page writes, 64MB page cache, 10s lock wait
			db.pragma('journal_mode = WAL');
			db.pragma('synchronous = NORMAL');
			db.pragma('foreign_keys = ON');
			db.pragma('temp_store = MEMORY');
			db.pragma('cache_size = -64000');
			db.pragma('busy_timeout = 10000');
		} else {
			const SQL = await initSqlJs();
			dbEngine = 'sql.js';
			if (fs.existsSync(DB_PATH)) {
				const fileBuffer = fs.readFileSync(DB_PATH);
				db = new SQL.Database(fileBuffer);
			} else {
				db = new SQL.Database();
			}
		}
		createSchema();
		seedInitialData();
		seedResourcesIfEmpty();
		migrateMultiProvider();
		migrateGrowthAndAutomation();
		migratePhase2Competitive();
		migrateCombosAndTrial();
		migrateProviderWatchdog();
		migrateGlobalProvidersAndCatalog();
		migrateSecurityAndProtection();
		migrateEnterpriseBackbone();
		migrateCatalogAndSovereignty();
		migratePromoAnnouncements();
		migrateMonthlyLeaderboard();
		migrateHybridResourceProviders();
		migrateBrandCopyCleanup();
		migrateCmsPrepopulatedDefaults();
		migrateAffiliateWalletAndRewards();
		migrateMarketingUpgradeV2();
		migrateMarketingUpgradeV3();
		migrateMarketingUpgradeV4();
		migrateMarketingUpgradeV5();
		migrateMarketingUpgradeV6();
		migrateMarketingUpgradeV7();
		migrateMarketingUpgradeV8();
		migrateMarketingUpgradeV9();
		migrateMarketingUpgradeV10();
		migrateMarketingUpgradeV11();
		migrateSupportLiveChatAndGoldV12();
		migrateGiftCardHyphenV13();
		migrateExpandedDiverseCatalog();
		migrateShopeeTierCycleDefault();
		syncEnvSettingsToDb({ getSetting, setSetting, get, run });
		saveDb();
		return db;
	})();

	return initPromise;
}

function hasActiveLiveProvider() {
	const liveRow = get(
		"SELECT id FROM api_providers WHERE is_active = 1 AND mode = 'live' AND api_key != '' LIMIT 1",
	);
	if (liveRow) return true;
	const settings = getAllSettings();
	return settings.provider_mode === 'live' && Boolean(settings.provider_api_key);
}

module.exports = {
	initDb,
	all,
	get,
	run,
	execTransaction,
	saveDb,
	exportBackupFile,
	closeDb,
	getDbHealthStats,
	getSetting,
	setSetting,
	getAllSettings,
	hasActiveLiveProvider,
	generateApiKey,
	DATA_DIR,
	DB_PATH,
};
