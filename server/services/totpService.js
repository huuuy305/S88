const crypto = require('crypto');
const { decryptSecret } = require('./cryptoVault');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buffer) {
	let bits = 0;
	let value = 0;
	let output = '';
	for (let i = 0; i < buffer.length; i += 1) {
		value = (value << 8) | buffer[i];
		bits += 8;
		while (bits >= 5) {
			output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) {
		output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
	}
	return output;
}

function base32Decode(str) {
	const clean = String(str || '')
		.toUpperCase()
		.replace(/[^A-Z2-7]/g, '');
	let bits = 0;
	let value = 0;
	const bytes = [];
	for (let i = 0; i < clean.length; i += 1) {
		const idx = BASE32_ALPHABET.indexOf(clean[i]);
		if (idx === -1) continue;
		value = (value << 5) | idx;
		bits += 5;
		if (bits >= 8) {
			bytes.push((value >>> (bits - 8)) & 0xff);
			bits -= 8;
		}
	}
	return Buffer.from(bytes);
}

function generateTotpSecret(byteLength = 20) {
	return base32Encode(crypto.randomBytes(byteLength));
}

function hotp(secret, counter) {
	const key = base32Decode(secret);
	const buf = Buffer.alloc(8);
	let tmp = BigInt(counter);
	for (let i = 7; i >= 0; i -= 1) {
		buf[i] = Number(tmp & 0xffn);
		tmp >>= 8n;
	}
	const hmac = crypto.createHmac('sha1', key).update(buf).digest();
	const offset = hmac[hmac.length - 1] & 0x0f;
	const binCode =
		((hmac[offset] & 0x7f) << 24) |
		((hmac[offset + 1] & 0xff) << 16) |
		((hmac[offset + 2] & 0xff) << 8) |
		(hmac[offset + 3] & 0xff);
	return String(binCode % 1000000).padStart(6, '0');
}

function generateTotpCode(secret, timeMs = Date.now(), stepSec = 30) {
	const plainSecret = decryptSecret(secret);
	const counter = Math.floor(timeMs / 1000 / stepSec);
	return hotp(plainSecret, counter);
}

function verifyTotpCode(secret, code, window = 1, stepSec = 30) {
	const plainSecret = decryptSecret(secret);
	const cleanCode = String(code || '').replace(/\s+/g, '');
	if (!plainSecret || !/^\d{6}$/.test(cleanCode)) return false;
	const currentCounter = Math.floor(Date.now() / 1000 / stepSec);
	const inputBuf = Buffer.from(cleanCode, 'utf8');

	for (let offset = -window; offset <= window; offset += 1) {
		const expected = hotp(plainSecret, currentCounter + offset);
		const expectedBuf = Buffer.from(expected, 'utf8');
		if (expectedBuf.length === inputBuf.length && crypto.timingSafeEqual(expectedBuf, inputBuf)) {
			return true;
		}
	}
	return false;
}

function buildOtpAuthUri({ secret, accountName, issuer = 'S88 Social Media' }) {
	const label = encodeURIComponent(`${issuer}:${accountName}`);
	const params = new URLSearchParams({
		secret,
		issuer,
		algorithm: 'SHA1',
		digits: '6',
		period: '30',
	});
	return `otpauth://totp/${label}?${params.toString()}`;
}

function buildQrImageUrl(otpAuthUri) {
	return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(
		otpAuthUri,
	)}`;
}

module.exports = {
	generateTotpSecret,
	generateTotpCode,
	verifyTotpCode,
	buildOtpAuthUri,
	buildQrImageUrl,
};
