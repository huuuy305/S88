const fs = require('fs');
const path = require('path');

const SERVER_DIR = path.join(__dirname, '..');
const ENV_FILE_PATH = path.join(SERVER_DIR, '.env');
const ENV_LOCAL_PATH = path.join(SERVER_DIR, '.env.local');

let loaded = false;

/**
 * Lightweight zero-dependency .env parser supporting:
 * - Comments (# ...)
 * - Double or single quoted values
 * - Export prefix (export KEY=VALUE)
 * - Escaped newlines (\n) inside double quotes
 */
function parseEnvFile(filePath) {
	if (!fs.existsSync(filePath)) return {};
	const content = fs.readFileSync(filePath, 'utf8');
	const result = {};

	content.split(/\r?\n/).forEach((rawLine) => {
		const line = rawLine.trim();
		if (!line || line.startsWith('#')) return;
		const cleaned = line.startsWith('export ') ? line.slice(7).trim() : line;
		const eqIdx = cleaned.indexOf('=');
		if (eqIdx <= 0) return;

		const key = cleaned.slice(0, eqIdx).trim();
		if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return;

		let val = cleaned.slice(eqIdx + 1).trim();
		if (
			(val.startsWith('"') && val.endsWith('"')) ||
			(val.startsWith("'") && val.endsWith("'"))
		) {
			const quote = val[0];
			val = val.slice(1, -1);
			if (quote === '"') {
				val = val.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\"/g, '"');
			}
		} else {
			// Strip inline comments preceded by whitespace
			const hashIdx = val.indexOf(' #');
			if (hashIdx >= 0) val = val.slice(0, hashIdx).trim();
		}

		result[key] = val;
	});

	return result;
}

/**
 * Load environment variables from server/.env (and optional server/.env.local).
 * System/process environment variables always take highest priority.
 */
function loadServerEnv() {
	if (loaded) return;
	loaded = true;

	const merged = {
		...parseEnvFile(ENV_FILE_PATH),
		...parseEnvFile(ENV_LOCAL_PATH),
	};

	Object.entries(merged).forEach(([key, val]) => {
		if (process.env[key] === undefined && val !== '') {
			process.env[key] = val;
		}
	});
}

// Automatically load immediately on first require()
loadServerEnv();

const envStr = (key, fallback = '') => String(process.env[key] ?? fallback).trim();
const envBool = (key, fallback = false) => {
	const raw = envStr(key).toLowerCase();
	if (!raw) return fallback;
	return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
};

/**
 * Mapping between server/.env variables and SQLite `settings` keys.
 * - By default (ENV_OVERRIDE_DB=false), non-empty .env values fill any empty DB settings
 *   so Admin UI changes remain persistent.
 * - When ENV_OVERRIDE_DB=true, non-empty .env values become the source of truth on startup.
 */
const ENV_TO_SETTING_MAP = [
	// Email / Brevo / SMTP
	{ envKey: 'MAIL_PROVIDER', settingKey: 'mail_provider' },
	{ envKey: 'BREVO_API_KEY', settingKey: 'mail_api_key' },
	{ envKey: 'MAIL_API_KEY', settingKey: 'mail_api_key' },
	{ envKey: 'MAIL_FROM_EMAIL', settingKey: 'mail_from_email' },
	{ envKey: 'MAIL_FROM_NAME', settingKey: 'mail_from_name' },
	{ envKey: 'SMTP_HOST', settingKey: 'mail_smtp_host' },
	{ envKey: 'SMTP_PORT', settingKey: 'mail_smtp_port' },
	{ envKey: 'SMTP_USER', settingKey: 'mail_smtp_user' },
	{ envKey: 'SMTP_PASS', settingKey: 'mail_smtp_pass' },

	// Telegram Bot & Channels
	{ envKey: 'TELEGRAM_BOT_TOKEN', settingKey: 'telegram_bot_token' },
	{ envKey: 'TELEGRAM_CHAT_ID', settingKey: 'telegram_chat_id' },
	{ envKey: 'TELEGRAM_PROMO_CHAT_ID', settingKey: 'telegram_promo_chat_id' },

	// VietQR Bank & Crypto USDT
	{ envKey: 'BANK_CODE', settingKey: 'bank_code' },
	{ envKey: 'BANK_ACCOUNT_NO', settingKey: 'bank_account_no' },
	{ envKey: 'BANK_ACCOUNT_NAME', settingKey: 'bank_account_name' },
	{ envKey: 'BANK_MIN_DEPOSIT', settingKey: 'bank_min_deposit' },
	{ envKey: 'USDT_WALLET_TRC20', settingKey: 'usdt_wallet_trc20' },
	{ envKey: 'USDT_WALLET_BEP20', settingKey: 'usdt_wallet_bep20' },
	{ envKey: 'USDT_EXCHANGE_RATE', settingKey: 'usdt_rate_vnd' },
	{ envKey: 'USDT_BONUS_PERCENT', settingKey: 'usdt_bonus_percent' },

	// Webhook Auto-Bank
	{ envKey: 'WEBHOOK_PROVIDER', settingKey: 'webhook_provider' },
	{ envKey: 'WEBHOOK_SECRET', settingKey: 'webhook_secret' },
	{ envKey: 'WEBHOOK_ENABLED', settingKey: 'webhook_enabled' },
];

function syncEnvSettingsToDb({ getSetting, setSetting, get, run }) {
	const forceOverride = envBool('ENV_OVERRIDE_DB', false);
	let syncedCount = 0;

	ENV_TO_SETTING_MAP.forEach(({ envKey, settingKey }) => {
		const envVal = envStr(envKey);
		if (!envVal) return;

		const currentVal = String(getSetting(settingKey, '') || '').trim();
		if (forceOverride || !currentVal) {
			if (currentVal !== envVal) {
				setSetting(settingKey, envVal, { skipSave: true });
				syncedCount += 1;
			}
		}
	});

	// Auto-select Brevo provider if BREVO_API_KEY is configured and mail_provider is unset
	if (envStr('BREVO_API_KEY') && !getSetting('mail_provider', '')) {
		setSetting('mail_provider', 'brevo', { skipSave: true });
	}

	// Optional Primary SMM Provider sync from .env
	const primaryUrl = envStr('PRIMARY_PROVIDER_API_URL');
	const primaryKey = envStr('PRIMARY_PROVIDER_API_KEY');
	const primaryMode = envStr('PRIMARY_PROVIDER_MODE');
	if (primaryUrl || primaryKey || primaryMode) {
		const row = get('SELECT id, api_url, api_key, mode FROM api_providers ORDER BY id ASC LIMIT 1');
		if (row) {
			const nextUrl =
				primaryUrl && (forceOverride || !row.api_url) ? primaryUrl : row.api_url;
			const nextKey =
				primaryKey && (forceOverride || !row.api_key) ? primaryKey : row.api_key;
			const nextMode =
				primaryMode && (forceOverride || !row.mode || row.mode === 'demo')
					? primaryMode
					: row.mode;
			if (nextUrl !== row.api_url || nextKey !== row.api_key || nextMode !== row.mode) {
				run(
					`UPDATE api_providers
					 SET api_url = ?, api_key = ?, mode = ?, updated_at = datetime('now')
					 WHERE id = ?`,
					[nextUrl, nextKey, nextMode, row.id],
					{ skipSave: true },
				);
				syncedCount += 1;
			}
		}
	}

	if (syncedCount > 0) {
		// eslint-disable-next-line no-console
		console.log(`[S88 Env] Synced ${syncedCount} integration setting(s) from server/.env`);
	}
}

const ENV_STATUS_KEYS = [
	{ key: 'BREVO_API_KEY', label: 'Brevo Email API' },
	{ key: 'TELEGRAM_BOT_TOKEN', label: 'Telegram Bot Token' },
	{ key: 'TELEGRAM_CHAT_ID', label: 'Telegram Admin Chat ID' },
	{ key: 'TELEGRAM_PROMO_CHAT_ID', label: 'Telegram Kênh KM' },
	{ key: 'USDT_WALLET_TRC20', label: 'Ví USDT TRC20' },
	{ key: 'USDT_WALLET_BEP20', label: 'Ví USDT BEP20' },
	{ key: 'BANK_ACCOUNT_NO', label: 'STK Ngân hàng VietQR' },
	{ key: 'WEBHOOK_SECRET', label: 'Webhook Secret' },
	{ key: 'PRIMARY_PROVIDER_API_KEY', label: 'API Key Nguồn SMM #1' },
	{ key: 'JWT_SECRET', label: 'JWT Secret' },
];

function getEnvIntegrationStatus() {
	const fileExists = fs.existsSync(ENV_FILE_PATH);
	const localExists = fs.existsSync(ENV_LOCAL_PATH);
	const keys = ENV_STATUS_KEYS.map(({ key, label }) => ({
		key,
		label,
		configured: Boolean(envStr(key)),
	}));
	return {
		env_file_exists: fileExists,
		env_local_exists: localExists,
		override_db: envBool('ENV_OVERRIDE_DB', false),
		configured_count: keys.filter((k) => k.configured).length,
		total_count: keys.length,
		keys,
	};
}

module.exports = {
	ENV_FILE_PATH,
	loadServerEnv,
	envStr,
	envBool,
	syncEnvSettingsToDb,
	getEnvIntegrationStatus,
	PORT: Number(process.env.API_PORT || process.env.PORT || 4000),
};
