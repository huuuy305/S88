const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const MASTER_KEY_PATH = path.join(DATA_DIR, '.master.key');
const ENC_PREFIX = 'enc:v1:';

const SENSITIVE_SETTING_KEYS = new Set([
	'provider_api_key',
	'telegram_bot_token',
	'mail_api_key',
	'mail_smtp_pass',
	'webhook_secret',
]);

let cachedKey = null;

function getMasterKey() {
	if (cachedKey) return cachedKey;

	const envKey = String(process.env.S88_MASTER_KEY || '').trim();
	if (envKey) {
		cachedKey = crypto.createHash('sha256').update(envKey, 'utf8').digest();
		return cachedKey;
	}

	if (!fs.existsSync(DATA_DIR)) {
		fs.mkdirSync(DATA_DIR, { recursive: true });
	}
	if (fs.existsSync(MASTER_KEY_PATH)) {
		const hex = fs.readFileSync(MASTER_KEY_PATH, 'utf8').trim();
		if (/^[0-9a-f]{64}$/i.test(hex)) {
			cachedKey = Buffer.from(hex, 'hex');
			return cachedKey;
		}
	}

	const keyBuf = crypto.randomBytes(32);
	fs.writeFileSync(MASTER_KEY_PATH, keyBuf.toString('hex'), { mode: 0o600 });
	cachedKey = keyBuf;
	return cachedKey;
}

function isEncrypted(value) {
	return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

/**
 * Encrypt sensitive string at rest using authenticated AES-256-GCM.
 * Idempotent: already-encrypted or empty values are returned untouched.
 */
function encryptSecret(plaintext) {
	const raw = String(plaintext ?? '');
	if (!raw) return '';
	if (isEncrypted(raw)) return raw;

	const key = getMasterKey();
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
	const encrypted = Buffer.concat([cipher.update(raw, 'utf8'), cipher.final()]);
	const tag = cipher.getAuthTag();
	return `${ENC_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString(
		'base64',
	)}`;
}

/**
 * Decrypt AES-256-GCM ciphertext. Transparently passes through legacy plaintext so
 * existing databases never break during zero-downtime upgrade.
 */
function decryptSecret(stored) {
	const raw = String(stored ?? '');
	if (!raw) return '';
	if (!isEncrypted(raw)) return raw;

	try {
		const parts = raw.slice(ENC_PREFIX.length).split(':');
		if (parts.length !== 3) return '';
		const iv = Buffer.from(parts[0], 'base64');
		const tag = Buffer.from(parts[1], 'base64');
		const ciphertext = Buffer.from(parts[2], 'base64');
		const decipher = crypto.createDecipheriv('aes-256-gcm', getMasterKey(), iv);
		decipher.setAuthTag(tag);
		const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
		return decrypted.toString('utf8');
	} catch (_err) {
		return '';
	}
}

/**
 * Constant-time string comparison (hashes both inputs to fixed 32-byte digests first
 * so neither content nor length can leak via timing side channels).
 */
function safeEqual(a, b) {
	const sa = String(a ?? '');
	const sb = String(b ?? '');
	if (!sa || !sb) return false;
	const da = crypto.createHash('sha256').update(sa, 'utf8').digest();
	const db = crypto.createHash('sha256').update(sb, 'utf8').digest();
	return crypto.timingSafeEqual(da, db);
}

module.exports = {
	SENSITIVE_SETTING_KEYS,
	isEncrypted,
	encryptSecret,
	decryptSecret,
	safeEqual,
};
